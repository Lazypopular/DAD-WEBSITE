import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyPermitSignature } from "@/adapters/signature/signature.adapter";
import { PERMIT_WORK_TYPE_LABELS_TH } from "@/modules/building-permit/fee-calculator";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const ctx = extractClientContext(request);
  const rate = checkRateLimit(`public_verify:${ctx.ipAddress}`, 30, 300);
  if (!rate.allowed) {
    return apiError(
      "RATE_LIMITED",
      `ตรวจสอบใบอนุญาตถี่เกินกำหนด กรุณารอ ${rate.retryAfterSeconds} วินาที`,
      429,
      { requestId: ctx.requestId },
    );
  }

  const { token } = await context.params;
  const permit = await prisma.issuedPermit.findUnique({
    where: { verificationToken: token.trim() },
    include: {
      signedBy: {
        select: { id: true, fullNameTh: true, positionTitle: true },
      },
      application: {
        select: {
          applicationNumber: true,
          status: true,
          applicant: { select: { fullNameTh: true, accountType: true } },
          buildingDetail: {
            select: {
              workType: true,
              floorsCount: true,
              totalAreaSqm: true,
              locationSubdistrict: true,
              locationDistrict: true,
              locationProvince: true,
            },
          },
        },
      },
    },
  });

  if (!permit) {
    return apiError(
      "PERMIT_NOT_FOUND",
      "ไม่พบข้อมูลใบอนุญาตที่ตรงกับรหัสตรวจสอบนี้ โปรดระวังเอกสารปลอมแปลง",
      404,
      { requestId: ctx.requestId },
    );
  }

  const isSignatureCryptographicallyValid = verifyPermitSignature({
    documentSha256: permit.documentSha256,
    signerUserId: permit.signedBy.id,
    permitNumber: permit.permitNumber,
    digitalSignature: permit.digitalSignature,
  });

  const isExpired = permit.expiresAt.getTime() < Date.now();

  return apiSuccess(
    {
      authentic: isSignatureCryptographicallyValid && !permit.isRevoked,
      isSignatureCryptographicallyValid,
      isRevoked: permit.isRevoked,
      isExpired,
      permitNumber: permit.permitNumber,
      applicationNumber: permit.application.applicationNumber,
      licenseeNameTh: permit.application.applicant.fullNameTh,
      workTypeLabelTh: permit.application.buildingDetail
        ? PERMIT_WORK_TYPE_LABELS_TH[permit.application.buildingDetail.workType]
        : "ใบอนุญาตตาม พ.ร.บ. ควบคุมอาคาร",
      floorsCount: permit.application.buildingDetail?.floorsCount ?? null,
      totalAreaSqm: permit.application.buildingDetail
        ? Number(permit.application.buildingDetail.totalAreaSqm)
        : null,
      publicLocationSummaryTh: permit.application.buildingDetail
        ? `ต.${permit.application.buildingDetail.locationSubdistrict} อ.${permit.application.buildingDetail.locationDistrict} จ.${permit.application.buildingDetail.locationProvince}`
        : null,
      signerNameTh: permit.signedBy.fullNameTh,
      signerPositionTh: permit.signedBy.positionTitle,
      documentSha256: permit.documentSha256,
      signerCertificateThumbprint: permit.signerCertificateThumbprint,
      issuedAt: permit.issuedAt,
      expiresAt: permit.expiresAt,
      pdfDownloadUrl: `/api/v1/permits/${permit.id}/download?token=${encodeURIComponent(
        permit.verificationToken,
      )}`,
    },
    ctx.requestId,
  );
}
