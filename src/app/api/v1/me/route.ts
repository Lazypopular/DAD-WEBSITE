import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext } from "@/lib/api-response";
import { maskCitizenIdFromLast4 } from "@/lib/crypto";
import { ROLE_LABELS_TH } from "@/modules/auth/rbac";
import { getCurrentSession } from "@/modules/auth/session";

export async function GET(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนใช้งาน", 401, {
      requestId: ctx.requestId,
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      accountType: true,
      role: true,
      fullNameTh: true,
      fullNameEn: true,
      email: true,
      positionTitle: true,
      canSignPermit: true,
      citizenIdLast4: true,
      phoneMasked: true,
      identityProvider: true,
      verifiedAt: true,
      department: {
        select: {
          code: true,
          nameTh: true,
        },
      },
    },
  });

  if (!user) {
    return apiError("NOT_FOUND", "ไม่พบบัญชีผู้ใช้งานในระบบ", 404, {
      requestId: ctx.requestId,
    });
  }

  return apiSuccess(
    {
      id: user.id,
      accountType: user.accountType,
      role: user.role,
      roleLabelTh: ROLE_LABELS_TH[user.role],
      fullNameTh: user.fullNameTh,
      fullNameEn: user.fullNameEn,
      email: user.email,
      positionTitle: user.positionTitle,
      canSignPermit: user.canSignPermit,
      citizenIdMasked: user.citizenIdLast4 ? maskCitizenIdFromLast4(user.citizenIdLast4) : null,
      phoneMasked: user.phoneMasked,
      identityProvider: user.identityProvider,
      verifiedAt: user.verifiedAt,
      department: user.department,
    },
    ctx.requestId,
  );
}
