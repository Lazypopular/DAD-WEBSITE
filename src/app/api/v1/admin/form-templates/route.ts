import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { publishFormTemplateSchema } from "@/modules/form-builder/form-builder.schemas";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request) {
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
      "เฉพาะผู้ดูแลระบบกลาง (System Admin) เท่านั้นที่แก้ไข Form Builder ได้",
      403,
      {
        requestId: ctx.requestId,
      },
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

  const parsed = publishFormTemplateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "โครงสร้างแบบฟอร์มไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const { serviceCode, nameTh, categoryTh, descriptionTh, workflowId, customFields } = parsed.data;

  const workflow = await prisma.workflowDefinition.findUnique({
    where: { id: workflowId },
  });
  if (!workflow) {
    return apiError("WORKFLOW_NOT_FOUND", "ไม่พบเส้นทางอนุมัติ (Workflow) ที่ระบุ", 404, {
      requestId: ctx.requestId,
    });
  }

  const result = await prisma.$transaction(async (tx) => {
    const service = await tx.serviceDefinition.upsert({
      where: { code: serviceCode },
      update: {
        nameTh,
        categoryTh,
        descriptionTh,
        activeWorkflowId: workflow.id,
        isActive: true,
      },
      create: {
        code: serviceCode,
        nameTh,
        categoryTh,
        descriptionTh,
        activeWorkflowId: workflow.id,
        isActive: true,
      },
    });

    const latestVersion = await tx.formTemplateVersion.findFirst({
      where: { serviceId: service.id },
      orderBy: { version: "desc" },
    });

    const nextVersionNumber = (latestVersion?.version ?? 0) + 1;

    await tx.formTemplateVersion.updateMany({
      where: { serviceId: service.id, isPublished: true },
      data: { isPublished: false },
    });

    const newVersion = await tx.formTemplateVersion.create({
      data: {
        serviceId: service.id,
        version: nextVersionNumber,
        isPublished: true,
        createdById: session.userId,
        schemaJson: {
          wizardSteps: [
            { key: "applicant", titleTh: "ข้อมูลผู้ขออนุญาต" },
            { key: "location", titleTh: "สถานที่ตั้งและเอกสารสิทธิ์ที่ดิน" },
            { key: "building", titleTh: "ลักษณะอาคารและฟิลด์ข้อมูลเพิ่มเติม" },
            { key: "documents", titleTh: "แนบเอกสารรับรองและไฟล์แบบแปลน" },
          ],
          customFields,
        },
      },
    });

    await recordAuditLog(
      {
        actorId: session.userId,
        actorRole: session.role,
        actorDepartment: session.departmentCode,
        action: "FORM_TEMPLATE_PUBLISHED",
        resourceType: "FormTemplateVersion",
        resourceId: newVersion.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          serviceCode,
          version: nextVersionNumber,
          customFieldsCount: customFields.length,
        },
      },
      tx,
    );

    return { service, newVersion };
  });

  return apiSuccess(
    {
      serviceId: result.service.id,
      serviceCode: result.service.code,
      version: result.newVersion.version,
    },
    ctx.requestId,
    201,
  );
}
