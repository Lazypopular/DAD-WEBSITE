import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { verifySecret } from "@/lib/password";
import { checkRateLimit } from "@/lib/rate-limit";
import { staffLoginSchema } from "@/modules/auth/auth.schemas";
import {
  buildSessionCookieOptions,
  createSessionToken,
  getDefaultPortalPath,
} from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request) {
  const ctx = extractClientContext(request);

  const rate = checkRateLimit(`staff_login:${ctx.ipAddress}`, 10, 600);
  if (!rate.allowed) {
    return apiError(
      "RATE_LIMITED",
      `พยายามเข้าสู่ระบบเกินจำนวนครั้งที่กำหนด กรุณารอ ${rate.retryAfterSeconds} วินาที`,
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

  const parsed = staffLoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "กรุณากรอกอีเมลและรหัสผ่านให้ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({
    where: { email },
    include: { department: true },
  });

  if (
    !user ||
    !user.isActive ||
    !user.passwordHash ||
    (user.accountType !== "OFFICER" && user.accountType !== "ADMIN")
  ) {
    await recordAuditLog({
      actorId: user?.id ?? null,
      action: "STAFF_LOGIN_FAILED",
      resourceType: "User",
      resourceId: user?.id ?? null,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { attemptedEmail: email, reason: "INVALID_ACCOUNT" },
    });
    return apiError("INVALID_CREDENTIALS", "อีเมลหรือรหัสผ่านเจ้าหน้าที่ไม่ถูกต้อง", 401, {
      requestId: ctx.requestId,
    });
  }

  const isPasswordValid = await verifySecret(password, user.passwordHash);
  if (!isPasswordValid) {
    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      actorDepartment: user.department?.code ?? null,
      action: "STAFF_LOGIN_FAILED",
      resourceType: "User",
      resourceId: user.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { attemptedEmail: email, reason: "WRONG_PASSWORD" },
    });
    return apiError("INVALID_CREDENTIALS", "อีเมลหรือรหัสผ่านเจ้าหน้าที่ไม่ถูกต้อง", 401, {
      requestId: ctx.requestId,
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await recordAuditLog(
      {
        actorId: user.id,
        actorRole: user.role,
        actorDepartment: user.department?.code ?? null,
        action: "STAFF_LOGIN_SUCCESS",
        resourceType: "User",
        resourceId: user.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { positionTitle: user.positionTitle },
      },
      tx,
    );
  });

  const token = await createSessionToken({
    userId: user.id,
    accountType: user.accountType,
    role: user.role,
    departmentCode: user.department?.code ?? null,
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
        departmentNameTh: user.department?.nameTh ?? null,
        positionTitle: user.positionTitle,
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
