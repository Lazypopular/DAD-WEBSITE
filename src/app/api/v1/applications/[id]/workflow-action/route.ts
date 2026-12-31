import { NotificationChannel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES, ROLE_LABELS_TH } from "@/modules/auth/rbac";
import { resolveOfficerWorkflowTransition } from "@/modules/workflow/workflow-engine";
import { officerWorkflowActionSchema } from "@/modules/workflow/workflow-action.schemas";
import { dispatchMultiChannelNotification } from "@/adapters/messaging/notification.adapter";
import { issueSignedPermitForApplication } from "@/modules/license/permit-pdf.service";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session || !OFFICER_PORTAL_ROLES.includes(session.role)) {
    return apiError("FORBIDDEN", "เฉพาะเจ้าหน้าที่ อปท. เท่านั้นที่ดำเนินการในส่วนนี้ได้", 403, {
      requestId: ctx.requestId,
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError("INVALID_JSON", "รูปแบบข้อมูล JSON ไม่ถูกต้อง", 400, {
      requestId: ctx.requestId,
    });
  }

  const parsed = officerWorkflowActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลคำสั่งพิจารณาไม่ครบถ้วน", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const { id } = await context.params;
  const application = await prisma.serviceApplication.findUnique({
    where: { id },
    include: {
      applicant: {
        select: { id: true, fullNameTh: true, phoneMasked: true, email: true },
      },
      workflow: {
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      },
    },
  });

  if (!application) {
    return apiError("NOT_FOUND", "ไม่พบแฟ้มคำขออนุญาตนี้ในระบบ", 404, {
      requestId: ctx.requestId,
    });
  }

  const transition = resolveOfficerWorkflowTransition({
    session,
    currentStatus: application.status,
    currentStepOrder: application.currentStepOrder,
    orderedSteps: application.workflow.steps,
    decision: parsed.data.decision,
  });

  if (!transition.ok) {
    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      actorDepartment: session.departmentCode,
      action: "WORKFLOW_ACTION_DENIED",
      resourceType: "ServiceApplication",
      resourceId: application.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: {
        applicationNumber: application.applicationNumber,
        attemptedDecision: parsed.data.decision,
        errorCode: transition.errorCode,
      },
    });

    return apiError(transition.errorCode, transition.messageTh, transition.httpStatus, {
      requestId: ctx.requestId,
    });
  }

  const defaultComment =
    parsed.data.decision === "APPROVE_STEP"
      ? transition.isFinalApproval
        ? "ตรวจสอบครบถ้วนและอนุมัติคำขอตามระเบียบ"
        : `ผ่านการตรวจพิจารณาขั้นตอนที่ ${transition.currentStep.stepOrder} ส่งต่อตามสายงาน`
      : parsed.data.comment;

  const finalComment = parsed.data.comment || defaultComment;
  const isTerminal = transition.isFinalApproval || transition.nextStatus === "REJECTED";

  await prisma.$transaction(async (tx) => {
    await tx.serviceApplication.update({
      where: { id: application.id },
      data: {
        status: transition.nextStatus,
        currentStepOrder: transition.nextStepOrder,
        completedAt: isTerminal ? new Date() : null,
      },
    });

    await tx.applicationStepHistory.create({
      data: {
        applicationId: application.id,
        stepOrder: transition.currentStep.stepOrder,
        stepNameTh: transition.currentStep.nameTh,
        actorId: session.userId,
        action: transition.historyAction,
        comment: finalComment,
      },
    });

    await recordAuditLog(
      {
        actorId: session.userId,
        actorRole: session.role,
        actorDepartment: session.departmentCode,
        action: "WORKFLOW_DECISION_RECORDED",
        resourceType: "ServiceApplication",
        resourceId: application.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          applicationNumber: application.applicationNumber,
          decision: parsed.data.decision,
          fromStepOrder: transition.currentStep.stepOrder,
          toStepOrder: transition.nextStepOrder,
          nextStatus: transition.nextStatus,
        },
      },
      tx,
    );
  });

  // 1. Automatically generate & digitally sign Official Permit A.1 PDF on final approval
  let issuedPermitInfo: {
    id: string;
    permitNumber: string;
    verificationToken: string;
  } | null = null;

  if (transition.isFinalApproval) {
    const issued = await issueSignedPermitForApplication({
      applicationId: application.id,
      signerUserId: session.userId,
      signerNameTh: session.fullNameTh,
      signerPositionTh: session.positionTitle ?? ROLE_LABELS_TH[session.role],
    });
    issuedPermitInfo = {
      id: issued.id,
      permitNumber: issued.permitNumber,
      verificationToken: issued.verificationToken,
    };

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      actorDepartment: session.departmentCode,
      action: "PERMIT_A1_ISSUED_AND_SIGNED",
      resourceType: "IssuedPermit",
      resourceId: issued.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: {
        permitNumber: issued.permitNumber,
        applicationNumber: application.applicationNumber,
        documentSha256: issued.documentSha256,
      },
    });
  }

  // 2. Multi-Channel Notification to Citizen Applicant
  const citizenTarget =
    application.applicant.phoneMasked ??
    application.applicant.email ??
    application.applicant.fullNameTh;

  if (parsed.data.decision === "REQUEST_REVISION") {
    await dispatchMultiChannelNotification({
      userId: application.applicant.id,
      targetMasked: citizenTarget,
      channels: [
        NotificationChannel.IN_APP,
        NotificationChannel.SMS,
        NotificationChannel.EMAIL,
        NotificationChannel.LINE_OA,
      ],
      title: `แจ้งแก้ไขเอกสาร/แบบแปลน คำขอเลขที่ ${application.applicationNumber}`,
      body: `${ROLE_LABELS_TH[session.role]} ส่งคำขอคืนเพื่อให้แก้ไขเพิ่มเติม: "${finalComment}" กรุณาตรวจสอบจุดปักหมุดบนแบบแปลนและส่งเอกสารฉบับแก้ไขในระบบ`,
    });
  } else if (parsed.data.decision === "REJECT") {
    await dispatchMultiChannelNotification({
      userId: application.applicant.id,
      targetMasked: citizenTarget,
      channels: [
        NotificationChannel.IN_APP,
        NotificationChannel.SMS,
        NotificationChannel.EMAIL,
        NotificationChannel.LINE_OA,
      ],
      title: `ผลการพิจารณาคำขอเลขที่ ${application.applicationNumber}: ไม่อนุญาต`,
      body: `คำขอไม่ผ่านการอนุมัติ เหตุผล: "${finalComment}"`,
    });
  } else if (transition.isFinalApproval) {
    await dispatchMultiChannelNotification({
      userId: application.applicant.id,
      targetMasked: citizenTarget,
      channels: [
        NotificationChannel.IN_APP,
        NotificationChannel.SMS,
        NotificationChannel.EMAIL,
        NotificationChannel.LINE_OA,
      ],
      title: `ออกใบอนุญาตดิจิทัล ${issuedPermitInfo?.permitNumber ?? ""} (คำขอ ${application.applicationNumber})`,
      body: `ผู้มีอำนาจลงนามได้อนุมัติและลงลายมือชื่อดิจิทัลออกใบอนุญาต อ.1 เรียบร้อยแล้ว สามารถดาวน์โหลดไฟล์ PDF พร้อม QR Code ได้ทันที`,
    });
  } else if (transition.nextStep) {
    await dispatchMultiChannelNotification({
      userId: application.applicant.id,
      targetMasked: citizenTarget,
      channels: [
        NotificationChannel.IN_APP,
        NotificationChannel.EMAIL,
        NotificationChannel.LINE_OA,
      ],
      title: `ความคืบหน้าคำขอ ${application.applicationNumber}: ส่งต่อขั้นตอนที่ ${transition.nextStep.stepOrder}`,
      body: `ผ่านการตรวจจาก ${ROLE_LABELS_TH[session.role]} แล้ว ขณะนี้ส่งต่อให้ "${ROLE_LABELS_TH[transition.nextStep.requiredRole]}" พิจารณาต่อ`,
    });

    // 2. Notify Next-Step Responsible Municipal Officers
    const nextOfficers = await prisma.user.findMany({
      where: {
        isActive: true,
        role: transition.nextStep.requiredRole,
        ...(transition.nextStep.departmentCode
          ? { department: { code: transition.nextStep.departmentCode } }
          : {}),
      },
      select: { id: true, email: true, fullNameTh: true },
    });

    await Promise.all(
      nextOfficers.map((officer) =>
        dispatchMultiChannelNotification({
          userId: officer.id,
          targetMasked: officer.email ?? officer.fullNameTh,
          channels: [NotificationChannel.IN_APP, NotificationChannel.EMAIL],
          title: `งานใหม่รอพิจารณา: คำขอเลขที่ ${application.applicationNumber}`,
          body: `แฟ้มคำขอของ ${application.applicant.fullNameTh} ถูกส่งต่อมายังขั้นตอน "${transition.nextStep!.nameTh}" (กรอบเวลา SLA ${transition.nextStep!.slaHours} ชม.)`,
        }),
      ),
    );
  }

  return apiSuccess(
    {
      applicationId: application.id,
      applicationNumber: application.applicationNumber,
      nextStatus: transition.nextStatus,
      nextStepOrder: transition.nextStepOrder,
      isFinalApproval: transition.isFinalApproval,
      issuedPermit: issuedPermitInfo,
    },
    ctx.requestId,
  );
}
