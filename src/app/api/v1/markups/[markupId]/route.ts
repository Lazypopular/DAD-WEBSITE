import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES } from "@/modules/auth/rbac";
import { toggleMarkupResolvedSchema } from "@/modules/workflow/workflow-action.schemas";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function PATCH(request: Request, context: { params: Promise<{ markupId: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session || !OFFICER_PORTAL_ROLES.includes(session.role)) {
    return apiError("FORBIDDEN", "เฉพาะเจ้าหน้าที่เท่านั้นที่เปลี่ยนสถานะการตรวจจุดแก้ไขได้", 403, {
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

  const parsed = toggleMarkupResolvedSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลสถานะจุดแก้ไขไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const { markupId } = await context.params;
  const existing = await prisma.documentMarkup.findUnique({
    where: { id: markupId },
  });

  if (!existing) {
    return apiError("NOT_FOUND", "ไม่พบหมุดข้อคิดเห็นที่ระบุ", 404, {
      requestId: ctx.requestId,
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const item = await tx.documentMarkup.update({
      where: { id: existing.id },
      data: { isResolved: parsed.data.isResolved },
    });

    await recordAuditLog(
      {
        actorId: session.userId,
        actorRole: session.role,
        actorDepartment: session.departmentCode,
        action: "DOCUMENT_MARKUP_RESOLVED_TOGGLED",
        resourceType: "DocumentMarkup",
        resourceId: item.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { isResolved: item.isResolved },
      },
      tx,
    );

    return item;
  });

  return apiSuccess(
    {
      id: updated.id,
      isResolved: updated.isResolved,
    },
    ctx.requestId,
  );
}

export async function DELETE(request: Request, context: { params: Promise<{ markupId: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session || !OFFICER_PORTAL_ROLES.includes(session.role)) {
    return apiError("FORBIDDEN", "ไม่มีสิทธิ์ลบหมุดข้อคิดเห็น", 403, {
      requestId: ctx.requestId,
    });
  }

  const { markupId } = await context.params;
  const existing = await prisma.documentMarkup.findUnique({
    where: { id: markupId },
  });

  if (!existing) {
    return apiError("NOT_FOUND", "ไม่พบหมุดข้อคิดเห็นที่ระบุ", 404, {
      requestId: ctx.requestId,
    });
  }

  if (existing.authorId !== session.userId && session.role !== "SYSTEM_ADMIN") {
    return apiError("FORBIDDEN", "ลบได้เฉพาะหมุดที่คุณเป็นผู้ปักหรือโดยผู้ดูแลระบบเท่านั้น", 403, {
      requestId: ctx.requestId,
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.documentMarkup.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorId: session.userId,
        actorRole: session.role,
        actorDepartment: session.departmentCode,
        action: "DOCUMENT_MARKUP_DELETED",
        resourceType: "DocumentMarkup",
        resourceId: existing.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      tx,
    );
  });

  return apiSuccess({ deletedId: existing.id }, ctx.requestId);
}
