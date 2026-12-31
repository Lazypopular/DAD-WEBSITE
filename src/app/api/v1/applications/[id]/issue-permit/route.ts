import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { ROLE_LABELS_TH } from "@/modules/auth/rbac";
import { issueSignedPermitForApplication } from "@/modules/license/permit-pdf.service";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session || (!session.canSignPermit && session.role !== "SYSTEM_ADMIN")) {
    return apiError(
      "FORBIDDEN",
      "เฉพาะผู้บริหารที่มีอำนาจลงนามใบอนุญาต อ.1 หรือผู้ดูแลระบบเท่านั้นที่ออกเอกสารใบอนุญาตได้",
      403,
      { requestId: ctx.requestId },
    );
  }

  const { id } = await context.params;
  const app = await prisma.serviceApplication.findUnique({
    where: { id },
    select: { id: true, applicationNumber: true, status: true },
  });

  if (!app) {
    return apiError("NOT_FOUND", "ไม่พบคำขออนุญาตที่ระบุ", 404, {
      requestId: ctx.requestId,
    });
  }

  if (app.status !== "APPROVED") {
    return apiError(
      "INVALID_STATE",
      "สามารถออกเอกสารใบอนุญาต อ.1 ได้เฉพาะคำขอที่ผ่านการอนุมัติครบทุกขั้นตอนแล้วเท่านั้น",
      409,
      { requestId: ctx.requestId },
    );
  }

  const issued = await issueSignedPermitForApplication({
    applicationId: app.id,
    signerUserId: session.userId,
    signerNameTh: session.fullNameTh,
    signerPositionTh: session.positionTitle ?? ROLE_LABELS_TH[session.role],
  });

  await recordAuditLog({
    actorId: session.userId,
    actorRole: session.role,
    actorDepartment: session.departmentCode,
    action: "PERMIT_A1_GENERATED",
    resourceType: "IssuedPermit",
    resourceId: issued.id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
    metadata: {
      permitNumber: issued.permitNumber,
      applicationNumber: app.applicationNumber,
      documentSha256: issued.documentSha256,
    },
  });

  return apiSuccess(
    {
      id: issued.id,
      permitNumber: issued.permitNumber,
      verificationToken: issued.verificationToken,
    },
    ctx.requestId,
    201,
  );
}
