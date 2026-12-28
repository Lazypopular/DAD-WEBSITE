import {
  ApplicationStatus,
  NotificationChannel,
  Prisma,
  StepActionType,
  VirusScanStatus,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import {
  calculateBuildingPermitFees,
  type BuildingUsageCategory,
} from "@/modules/building-permit/fee-calculator";
import {
  resubmitApplicationSchema,
  verifyUploadReceipt,
  type SignedUploadReceiptPayload,
} from "@/modules/building-permit/permit.schemas";
import { dispatchMultiChannelNotification } from "@/adapters/messaging/notification.adapter";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนส่งคำขอฉบับแก้ไข", 401, {
      requestId: ctx.requestId,
    });
  }

  const { id } = await context.params;
  const existing = await prisma.serviceApplication.findUnique({
    where: { id },
    include: {
      buildingDetail: true,
      workflow: {
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      },
    },
  });

  if (!existing) {
    return apiError("NOT_FOUND", "ไม่พบคำขออนุญาตนี้ในระบบ", 404, {
      requestId: ctx.requestId,
    });
  }

  if (existing.applicantId !== session.userId) {
    return apiError("FORBIDDEN", "คุณไม่มีสิทธิ์แก้ไขคำขอของผู้อื่น", 403, {
      requestId: ctx.requestId,
    });
  }

  if (existing.status !== ApplicationStatus.REVISION_REQUIRED) {
    return apiError(
      "INVALID_STATE",
      "สามารถส่งเอกสารแก้ไขได้เฉพาะเมื่อคำขออยู่ในสถานะ 'ส่งคืนให้แก้ไข' เท่านั้น",
      409,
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

  const parsed = resubmitApplicationSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลการส่งคำขอฉบับแก้ไขไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const verifiedReceipts: SignedUploadReceiptPayload[] = [];
  for (const token of parsed.data.uploadReceiptTokens) {
    const receipt = verifyUploadReceipt(token, session.userId);
    if (!receipt) {
      return apiError("INVALID_UPLOAD_RECEIPT", "ใบรับรองไฟล์แนบฉบับแก้ไขไม่ถูกต้อง", 422, {
        requestId: ctx.requestId,
      });
    }
    verifiedReceipts.push(receipt);
  }

  const currentStep =
    existing.workflow.steps.find((s) => s.stepOrder === existing.currentStepOrder) ??
    existing.workflow.steps[0];

  await prisma.$transaction(async (tx) => {
    let updatedTotalFee = existing.calculatedFeeBaht;

    if (
      existing.buildingDetail &&
      (parsed.data.totalAreaSqm !== undefined || parsed.data.floorsCount !== undefined)
    ) {
      const nextArea = parsed.data.totalAreaSqm ?? Number(existing.buildingDetail.totalAreaSqm);
      const nextFloors = parsed.data.floorsCount ?? existing.buildingDetail.floorsCount;
      const usageCat = (existing.buildingDetail.buildingUsageType ||
        "RESIDENTIAL_SMALL") as BuildingUsageCategory;

      const recalc = calculateBuildingPermitFees({
        workType: existing.buildingDetail.workType,
        buildingUsageType: usageCat,
        floorsCount: nextFloors,
        totalAreaSqm: nextArea,
      });

      updatedTotalFee = new Prisma.Decimal(recalc.totalFeeBaht.toFixed(2));
      await tx.buildingPermitDetail.update({
        where: { id: existing.buildingDetail.id },
        data: {
          totalAreaSqm: new Prisma.Decimal(nextArea.toFixed(2)),
          floorsCount: nextFloors,
          buildingUsageType: recalc.effectiveCategory,
          inspectionFeeBaht: new Prisma.Decimal(recalc.inspectionFeeBaht.toFixed(2)),
          permitFeeBaht: new Prisma.Decimal(recalc.permitFeeBaht.toFixed(2)),
        },
      });
    }

    if (verifiedReceipts.length > 0) {
      await tx.applicationDocument.createMany({
        data: verifiedReceipts.map((r) => ({
          applicationId: existing.id,
          documentCategory: r.documentCategory,
          originalFileName: r.originalFileName,
          storageKey: r.storageKey,
          mimeType: r.mimeType,
          fileSizeBytes: r.fileSizeBytes,
          sha256Hash: r.sha256Hash,
          virusScanStatus: VirusScanStatus.CLEAN,
        })),
      });
    }

    await tx.serviceApplication.update({
      where: { id: existing.id },
      data: {
        status: ApplicationStatus.IN_REVIEW,
        calculatedFeeBaht: updatedTotalFee,
        submissionNote: parsed.data.submissionNote,
      },
    });

    await tx.applicationStepHistory.create({
      data: {
        applicationId: existing.id,
        stepOrder: existing.currentStepOrder,
        stepNameTh: currentStep?.nameTh ?? "ส่งคำขอฉบับแก้ไข",
        actorId: session.userId,
        action: StepActionType.RESUBMIT,
        comment: parsed.data.submissionNote,
      },
    });

    await recordAuditLog(
      {
        actorId: session.userId,
        actorRole: session.role,
        action: "APPLICATION_RESUBMITTED",
        resourceType: "ServiceApplication",
        resourceId: existing.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          applicationNumber: existing.applicationNumber,
          addedDocumentsCount: verifiedReceipts.length,
        },
      },
      tx,
    );
  });

  await dispatchMultiChannelNotification({
    userId: session.userId,
    targetMasked: session.fullNameTh,
    channels: [NotificationChannel.IN_APP, NotificationChannel.LINE_OA],
    title: `ส่งเอกสารแก้ไขคำขอ ${existing.applicationNumber} เรียบร้อยแล้ว`,
    body: `ระบบส่งแฟ้มคำขอฉบับแก้ไขกลับเข้าสู่ขั้นตอน "${currentStep?.nameTh ?? "ตรวจพิจารณา"}" แล้ว`,
  });

  return apiSuccess(
    {
      id: existing.id,
      applicationNumber: existing.applicationNumber,
      status: ApplicationStatus.IN_REVIEW,
    },
    ctx.requestId,
  );
}
