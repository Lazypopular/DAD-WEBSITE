import { NotificationChannel, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES } from "@/modules/auth/rbac";
import { createDocumentMarkupSchema } from "@/modules/workflow/workflow-action.schemas";
import { dispatchMultiChannelNotification } from "@/adapters/messaging/notification.adapter";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session || !OFFICER_PORTAL_ROLES.includes(session.role)) {
    return apiError("FORBIDDEN", "เฉพาะเจ้าหน้าที่ผู้ตรวจแบบเท่านั้นที่ปักหมุดความคิดเห็นได้", 403, {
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

  const parsed = createDocumentMarkupSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลพิกัดหรือข้อความปักหมุดไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const { id } = await context.params;
  const document = await prisma.applicationDocument.findUnique({
    where: { id },
    include: {
      application: {
        select: {
          id: true,
          applicationNumber: true,
          applicantId: true,
          applicant: { select: { fullNameTh: true } },
        },
      },
    },
  });

  if (!document) {
    return apiError("NOT_FOUND", "ไม่พบไฟล์เอกสารที่ต้องการปักหมุด", 404, {
      requestId: ctx.requestId,
    });
  }

  const markup = await prisma.$transaction(async (tx) => {
    const created = await tx.documentMarkup.create({
      data: {
        documentId: document.id,
        authorId: session.userId,
        pageNumber: parsed.data.pageNumber,
        posXPercent: new Prisma.Decimal(parsed.data.posXPercent.toFixed(2)),
        posYPercent: new Prisma.Decimal(parsed.data.posYPercent.toFixed(2)),
        comment: parsed.data.comment,
      },
      include: {
        author: { select: { fullNameTh: true, positionTitle: true } },
      },
    });

    await recordAuditLog(
      {
        actorId: session.userId,
        actorRole: session.role,
        actorDepartment: session.departmentCode,
        action: "DOCUMENT_MARKUP_CREATED",
        resourceType: "DocumentMarkup",
        resourceId: created.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          applicationNumber: document.application.applicationNumber,
          documentId: document.id,
          pageNumber: parsed.data.pageNumber,
          posXPercent: parsed.data.posXPercent,
          posYPercent: parsed.data.posYPercent,
        },
      },
      tx,
    );

    return created;
  });

  await dispatchMultiChannelNotification({
    userId: document.application.applicantId,
    targetMasked: document.application.applicant.fullNameTh,
    channels: [NotificationChannel.IN_APP],
    title: `มีจุดสังเกต/ข้อคิดเห็นใหม่บนไฟล์ ${document.originalFileName}`,
    body: `เจ้าหน้าที่ปักหมุดหน้าที่ ${markup.pageNumber} (คำขอ ${document.application.applicationNumber}): "${markup.comment}"`,
  });

  return apiSuccess(
    {
      id: markup.id,
      pageNumber: markup.pageNumber,
      posXPercent: Number(markup.posXPercent),
      posYPercent: Number(markup.posYPercent),
      comment: markup.comment,
      isResolved: markup.isResolved,
      createdAt: markup.createdAt,
      author: markup.author,
    },
    ctx.requestId,
    201,
  );
}
