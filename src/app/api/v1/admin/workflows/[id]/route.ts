import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { updateWorkflowDefinitionSchema } from "@/modules/workflow/workflow.schemas";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนใช้งาน", 401, {
      requestId: ctx.requestId,
    });
  }

  if (session.role !== "SYSTEM_ADMIN") {
    return apiError(
      "FORBIDDEN",
      "เฉพาะผู้ดูแลระบบกลาง (System Admin) เท่านั้นที่ปรับแต่งเส้นทางอนุมัติ (Workflow) ได้",
      403,
      { requestId: ctx.requestId },
    );
  }

  const { id } = await context.params;
  const existing = await prisma.workflowDefinition.findUnique({ where: { id } });
  if (!existing) {
    return apiError("NOT_FOUND", "ไม่พบ Workflow ที่ต้องการแก้ไข", 404, {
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

  const parsed = updateWorkflowDefinitionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลขั้นตอน Workflow ไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const normalizedSteps = parsed.data.steps.map((step, index) => ({
    ...step,
    stepOrder: index + 1,
    departmentCode: step.departmentCode || null,
  }));

  const updated = await prisma.$transaction(async (tx) => {
    await tx.workflowStep.deleteMany({ where: { workflowId: existing.id } });

    const wf = await tx.workflowDefinition.update({
      where: { id: existing.id },
      data: {
        nameTh: parsed.data.nameTh,
        description: parsed.data.description || null,
        version: { increment: 1 },
        steps: {
          create: normalizedSteps,
        },
      },
      include: {
        steps: { orderBy: { stepOrder: "asc" } },
      },
    });

    await recordAuditLog(
      {
        actorId: session.userId,
        actorRole: session.role,
        actorDepartment: session.departmentCode,
        action: "WORKFLOW_DEFINITION_UPDATED",
        resourceType: "WorkflowDefinition",
        resourceId: wf.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          workflowCode: wf.code,
          newVersion: wf.version,
          stepsCount: normalizedSteps.length,
        },
      },
      tx,
    );

    return wf;
  });

  return apiSuccess(updated, ctx.requestId);
}
