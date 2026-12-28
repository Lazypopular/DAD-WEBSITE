import crypto from "node:crypto";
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
import { OFFICER_PORTAL_ROLES } from "@/modules/auth/rbac";
import { calculateBuildingPermitFees } from "@/modules/building-permit/fee-calculator";
import {
  createBuildingPermitApplicationSchema,
  verifyUploadReceipt,
  type SignedUploadReceiptPayload,
} from "@/modules/building-permit/permit.schemas";
import { validateDynamicCustomFields } from "@/modules/form-builder/form-builder.schemas";
import { dispatchMultiChannelNotification } from "@/adapters/messaging/notification.adapter";
import { recordAuditLog } from "@/modules/audit/audit.service";

function generateApplicationNumber(): string {
  const buddhistYear = new Date().getFullYear() + 543;
  const suffix = String(crypto.randomInt(100000, 999999));
  return `BP-${buddhistYear}-${suffix}`;
}

export async function GET(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนใช้งาน", 401, {
      requestId: ctx.requestId,
    });
  }

  const isOfficer = OFFICER_PORTAL_ROLES.includes(session.role);
  const applications = await prisma.serviceApplication.findMany({
    where: isOfficer ? {} : { applicantId: session.userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      service: { select: { code: true, nameTh: true } },
      buildingDetail: true,
      applicant: { select: { fullNameTh: true, accountType: true } },
    },
  });

  return apiSuccess(applications, ctx.requestId);
}

export async function POST(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนยื่นคำขออนุญาต", 401, {
      requestId: ctx.requestId,
    });
  }

  const applicantExists = await prisma.user.findFirst({
    where: { id: session.userId, isActive: true },
    select: { id: true },
  });
  if (!applicantExists) {
    return apiError(
      "SESSION_EXPIRED",
      "เซสชันหมดอายุหรือไม่พบบัญชีผู้ใช้ กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่อีกครั้ง",
      401,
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

  const parsed = createBuildingPermitApplicationSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลคำขออนุญาตไม่ครบถ้วนหรือไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const data = parsed.data;
  const service = await prisma.serviceDefinition.findUnique({
    where: { code: data.serviceCode },
    include: {
      formVersions: {
        where: { isPublished: true },
        orderBy: { version: "desc" },
        take: 1,
      },
      activeWorkflow: {
        include: {
          steps: { orderBy: { stepOrder: "asc" } },
        },
      },
    },
  });

  const publishedForm = service?.formVersions[0];
  const workflow = service?.activeWorkflow;
  const firstStep = workflow?.steps[0];

  if (!service || !service.isActive || !publishedForm || !workflow || !firstStep) {
    return apiError("SERVICE_NOT_READY", "บริการยื่นคำขอนี้ยังไม่พร้อมเปิดรับคำร้อง", 400, {
      requestId: ctx.requestId,
    });
  }

  // Validate dynamic Form Builder fields
  const dynamicValidation = validateDynamicCustomFields(
    publishedForm.schemaJson,
    data.customFormData,
  );
  if (!dynamicValidation.valid) {
    return apiError("VALIDATION_ERROR", "ข้อมูลฟิลด์เพิ่มเติมของแบบฟอร์มไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: dynamicValidation.issues,
    });
  }

  // Verify every signed upload receipt token belongs to this user
  const verifiedReceipts: SignedUploadReceiptPayload[] = [];
  const seenKeys = new Set<string>();
  for (const token of data.uploadReceiptTokens) {
    const verified = verifyUploadReceipt(token, session.userId);
    if (!verified) {
      return apiError(
        "INVALID_UPLOAD_RECEIPT",
        "ใบรับรองไฟล์แนบไม่ถูกต้องหรือหมดอายุ กรุณาอัปโหลดไฟล์ใหม่อีกครั้ง",
        422,
        { requestId: ctx.requestId },
      );
    }
    if (!seenKeys.has(verified.storageKey)) {
      seenKeys.add(verified.storageKey);
      verifiedReceipts.push(verified);
    }
  }

  // Server-side authoritative fee recalculation (Never Trust the Client)
  const feeBreakdown = calculateBuildingPermitFees({
    workType: data.workType,
    buildingUsageType: data.buildingUsageType,
    floorsCount: data.floorsCount,
    totalAreaSqm: data.totalAreaSqm,
  });

  const applicationNumber = generateApplicationNumber();
  const now = new Date();

  const createdApp = await prisma.$transaction(async (tx) => {
    const app = await tx.serviceApplication.create({
      data: {
        applicationNumber,
        applicantId: session.userId,
        serviceId: service.id,
        formVersionId: publishedForm.id,
        workflowId: workflow.id,
        currentStepOrder: firstStep.stepOrder,
        status: ApplicationStatus.IN_REVIEW,
        calculatedFeeBaht: new Prisma.Decimal(feeBreakdown.totalFeeBaht.toFixed(2)),
        submissionNote: data.submissionNote || null,
        submittedAt: now,
        formDataJson: {
          customFields: dynamicValidation.sanitizedData,
          feeBreakdown: {
            permitFeeBaht: feeBreakdown.permitFeeBaht,
            inspectionFeeBaht: feeBreakdown.inspectionFeeBaht,
            totalFeeBaht: feeBreakdown.totalFeeBaht,
            effectiveCategory: feeBreakdown.effectiveCategory,
          },
        },
        buildingDetail: {
          create: {
            workType: data.workType,
            buildingUsageType: feeBreakdown.effectiveCategory,
            floorsCount: data.floorsCount,
            totalAreaSqm: new Prisma.Decimal(data.totalAreaSqm.toFixed(2)),
            landDeedType: data.landDeedType,
            landDeedNumber: data.landDeedNumber,
            locationAddress: data.locationAddress,
            locationSubdistrict: data.locationSubdistrict,
            locationDistrict: data.locationDistrict,
            locationProvince: data.locationProvince,
            engineerLicenseNo: data.engineerLicenseNo || null,
            architectLicenseNo: data.architectLicenseNo || null,
            inspectionFeeBaht: new Prisma.Decimal(feeBreakdown.inspectionFeeBaht.toFixed(2)),
            permitFeeBaht: new Prisma.Decimal(feeBreakdown.permitFeeBaht.toFixed(2)),
          },
        },
        documents: {
          create: verifiedReceipts.map((r) => ({
            documentCategory: r.documentCategory,
            originalFileName: r.originalFileName,
            storageKey: r.storageKey,
            mimeType: r.mimeType,
            fileSizeBytes: r.fileSizeBytes,
            sha256Hash: r.sha256Hash,
            virusScanStatus: VirusScanStatus.CLEAN,
          })),
        },
        stepHistories: {
          create: {
            stepOrder: firstStep.stepOrder,
            stepNameTh: firstStep.nameTh,
            actorId: session.userId,
            action: StepActionType.SUBMIT,
            comment: data.submissionNote || "ประชาชนยื่นคำขอและแนบเอกสารผ่านระบบออนไลน์",
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorId: session.userId,
        actorRole: session.role,
        action: "APPLICATION_SUBMITTED",
        resourceType: "ServiceApplication",
        resourceId: app.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          applicationNumber: app.applicationNumber,
          serviceCode: service.code,
          workType: data.workType,
          totalAreaSqm: data.totalAreaSqm,
          calculatedFeeBaht: feeBreakdown.totalFeeBaht,
          documentsCount: verifiedReceipts.length,
        },
      },
      tx,
    );

    return app;
  });

  await dispatchMultiChannelNotification({
    userId: session.userId,
    targetMasked: session.fullNameTh,
    channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.LINE_OA],
    title: `รับคำขอเลขที่ ${createdApp.applicationNumber} เข้าสู่ระบบแล้ว`,
    body: `ระบบได้รับคำขอของท่านแล้ว ค่าธรรมเนียมประเมินเบื้องต้น ${feeBreakdown.totalFeeBaht.toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท ขณะนี้อยู่ในขั้นตอน "${firstStep.nameTh}"`,
  });

  return apiSuccess(
    {
      id: createdApp.id,
      applicationNumber: createdApp.applicationNumber,
      status: createdApp.status,
      calculatedFeeBaht: feeBreakdown.totalFeeBaht,
    },
    ctx.requestId,
    201,
  );
}
