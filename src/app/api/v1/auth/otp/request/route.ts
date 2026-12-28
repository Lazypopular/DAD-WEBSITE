import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { blindIndexPii, maskPhone } from "@/lib/crypto";
import { hashSecret } from "@/lib/password";
import { checkRateLimit } from "@/lib/rate-limit";
import { citizenOtpRequestSchema } from "@/modules/auth/auth.schemas";
import { dispatchOtpSms } from "@/adapters/messaging/notification.adapter";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request) {
  const ctx = extractClientContext(request);

  const rate = checkRateLimit(`otp_req:${ctx.ipAddress}`, 6, 600);
  if (!rate.allowed) {
    return apiError(
      "RATE_LIMITED",
      `ส่งคำขอรหัส OTP ถี่เกินกำหนด กรุณารอ ${rate.retryAfterSeconds} วินาที`,
      429,
      { requestId: ctx.requestId },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError("INVALID_JSON", "รูปแบบข้อมูล JSON ไม่ถูกต้อง", 400, {
      requestId: ctx.requestId,
    });
  }

  const parsed = citizenOtpRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลไม่ถูกต้องครบถ้วน", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const { mode, citizenOrTaxId, phone } = parsed.data;
  const recipientHash = blindIndexPii(citizenOrTaxId);
  const existingUser = await prisma.user.findUnique({
    where: { citizenIdHash: recipientHash },
    select: { id: true, isActive: true },
  });

  if (mode === "LOGIN" && !existingUser) {
    return apiError(
      "ACCOUNT_NOT_FOUND",
      "ไม่พบบัญชีผู้ใช้งานนี้ในระบบ กรุณาลงทะเบียนใหม่หรือเข้าสู่ระบบผ่านแอปพลิเคชัน ThaID",
      404,
      { requestId: ctx.requestId },
    );
  }

  if (mode === "LOGIN" && existingUser && !existingUser.isActive) {
    return apiError("ACCOUNT_DISABLED", "บัญชีผู้ใช้งานนี้ถูกระงับชั่วคราว", 403, {
      requestId: ctx.requestId,
    });
  }

  if (mode === "REGISTER" && existingUser) {
    return apiError(
      "ACCOUNT_ALREADY_EXISTS",
      "เลขประจำตัวนี้ได้ลงทะเบียนไว้แล้ว กรุณาเลือกแท็บเข้าสู่ระบบ",
      409,
      { requestId: ctx.requestId },
    );
  }

  const otpCode = String(crypto.randomInt(100000, 999999));
  const refCode = crypto.randomBytes(2).toString("hex").toUpperCase();
  const otpCodeHash = await hashSecret(otpCode);
  const phoneMasked = maskPhone(phone);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  const challenge = await prisma.otpChallenge.create({
    data: {
      recipientHash,
      recipientMasked: phoneMasked,
      purpose: mode,
      otpCodeHash,
      refCode,
      expiresAt,
      ipAddress: ctx.ipAddress,
    },
  });

  const smsResult = await dispatchOtpSms({
    userId: existingUser?.id,
    phoneMasked,
    otpCode,
    refCode,
  });

  await recordAuditLog({
    actorId: existingUser?.id ?? null,
    actorRole: "CITIZEN",
    action: "OTP_CHALLENGE_REQUESTED",
    resourceType: "OtpChallenge",
    resourceId: challenge.id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
    metadata: {
      purpose: mode,
      refCode,
      phoneMasked,
    },
  });

  return apiSuccess(
    {
      challengeId: challenge.id,
      refCode,
      phoneMasked,
      expiresInSeconds: 300,
      ...(smsResult.devPreviewOtp ? { devPreviewOtp: smsResult.devPreviewOtp } : {}),
    },
    ctx.requestId,
  );
}
