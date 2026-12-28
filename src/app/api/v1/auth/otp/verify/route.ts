import { AccountType, IdentityProvider, RoleCode } from "@prisma/client";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { blindIndexPii, encryptPii, getCitizenIdLast4, maskPhone } from "@/lib/crypto";
import { verifySecret } from "@/lib/password";
import { checkRateLimit } from "@/lib/rate-limit";
import { citizenOtpVerifySchema } from "@/modules/auth/auth.schemas";
import {
  buildSessionCookieOptions,
  createSessionToken,
  getDefaultPortalPath,
} from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request) {
  const ctx = extractClientContext(request);

  const rate = checkRateLimit(`otp_verify:${ctx.ipAddress}`, 10, 600);
  if (!rate.allowed) {
    return apiError(
      "RATE_LIMITED",
      `ตรวจสอบรหัส OTP เกินจำนวนครั้งที่กำหนด กรุณารอ ${rate.retryAfterSeconds} วินาที`,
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

  const parsed = citizenOtpVerifySchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลยืนยันรหัส OTP ไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const { challengeId, otpCode, mode, accountType, citizenOrTaxId, phone, fullNameTh, email } =
    parsed.data;

  const recipientHash = blindIndexPii(citizenOrTaxId);
  const challenge = await prisma.otpChallenge.findUnique({
    where: { id: challengeId },
  });

  if (
    !challenge ||
    challenge.consumedAt !== null ||
    challenge.purpose !== mode ||
    challenge.recipientHash !== recipientHash
  ) {
    return apiError("INVALID_CHALLENGE", "รายการยืนยันรหัส OTP ไม่ถูกต้องหรือถูกใช้งานไปแล้ว", 400, {
      requestId: ctx.requestId,
    });
  }

  if (challenge.expiresAt.getTime() < Date.now()) {
    return apiError("OTP_EXPIRED", "รหัส OTP หมดอายุแล้ว กรุณากดขอรหัสใหม่อีกครั้ง", 400, {
      requestId: ctx.requestId,
    });
  }

  if (challenge.attempts >= 5) {
    return apiError("OTP_MAX_ATTEMPTS", "กรอกรหัส OTP ผิดเกิน 5 ครั้ง กรุณากดขอรหัส OTP ใหม่", 429, {
      requestId: ctx.requestId,
    });
  }

  const isOtpValid = await verifySecret(otpCode, challenge.otpCodeHash);
  if (!isOtpValid) {
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    return apiError("OTP_MISMATCH", "รหัส OTP ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง", 401, {
      requestId: ctx.requestId,
    });
  }

  const user = await prisma.$transaction(async (tx) => {
    await tx.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    const now = new Date();
    const existing = await tx.user.findUnique({
      where: { citizenIdHash: recipientHash },
    });

    if (mode === "REGISTER") {
      if (existing) {
        throw new Error("DUPLICATE_CITIZEN_ID");
      }
      const created = await tx.user.create({
        data: {
          accountType: accountType === "JURISTIC" ? AccountType.JURISTIC : AccountType.CITIZEN,
          role: RoleCode.CITIZEN,
          fullNameTh: fullNameTh ?? "ผู้ยื่นคำขออนุญาต",
          email: email ? email.toLowerCase() : null,
          citizenIdEncrypted: encryptPii(citizenOrTaxId),
          citizenIdHash: recipientHash,
          citizenIdLast4: getCitizenIdLast4(citizenOrTaxId),
          phoneEncrypted: encryptPii(phone),
          phoneMasked: maskPhone(phone),
          identityProvider: IdentityProvider.LOCAL_OTP,
          verifiedAt: now,
          pdpaConsentedAt: now,
          lastLoginAt: now,
        },
      });

      await recordAuditLog(
        {
          actorId: created.id,
          actorRole: created.role,
          action: "CITIZEN_REGISTERED_OTP",
          resourceType: "User",
          resourceId: created.id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
          metadata: { accountType: created.accountType, citizenIdLast4: created.citizenIdLast4 },
        },
        tx,
      );

      return created;
    }

    if (!existing) {
      throw new Error("ACCOUNT_NOT_FOUND");
    }

    const updated = await tx.user.update({
      where: { id: existing.id },
      data: {
        lastLoginAt: now,
        phoneEncrypted: encryptPii(phone),
        phoneMasked: maskPhone(phone),
      },
    });

    await recordAuditLog(
      {
        actorId: updated.id,
        actorRole: updated.role,
        action: "CITIZEN_LOGIN_OTP",
        resourceType: "User",
        resourceId: updated.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { refCode: challenge.refCode },
      },
      tx,
    );

    return updated;
  });

  const token = await createSessionToken({
    userId: user.id,
    accountType: user.accountType,
    role: user.role,
    departmentCode: null,
    fullNameTh: user.fullNameTh,
    positionTitle: user.positionTitle,
    canSignPermit: user.canSignPermit,
  });

  const redirectTo = getDefaultPortalPath(user.role);
  const response = apiSuccess(
    {
      redirectTo,
      user: {
        id: user.id,
        fullNameTh: user.fullNameTh,
        role: user.role,
        accountType: user.accountType,
      },
    },
    ctx.requestId,
  );

  response.cookies.set({
    ...buildSessionCookieOptions(),
    value: token,
  });

  return response;
}
