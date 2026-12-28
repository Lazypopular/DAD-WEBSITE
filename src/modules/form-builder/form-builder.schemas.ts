import { z } from "zod";

export const dynamicFieldTypeSchema = z.enum(["text", "number", "textarea", "select", "checkbox"]);

export type DynamicFieldType = z.infer<typeof dynamicFieldTypeSchema>;

export const dynamicFieldDefinitionSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-zA-Z][a-zA-Z0-9_]{1,40}$/, "รหัสฟิลด์ต้องเป็นภาษาอังกฤษ (เช่น roofStructureType)"),
  labelTh: z.string().trim().min(2, "กรุณาระบุชื่อฟิลด์ภาษาไทย").max(150),
  type: dynamicFieldTypeSchema,
  required: z.boolean().default(false),
  placeholderTh: z.string().trim().max(150).optional(),
  options: z.array(z.string().trim().min(1)).max(30).optional(),
});

export type DynamicFieldDefinition = z.infer<typeof dynamicFieldDefinitionSchema>;

export const dynamicFormSchemaObject = z.object({
  wizardSteps: z
    .array(
      z.object({
        key: z.string(),
        titleTh: z.string(),
      }),
    )
    .optional(),
  customFields: z.array(dynamicFieldDefinitionSchema).max(40).default([]),
});

export type DynamicFormSchema = z.infer<typeof dynamicFormSchemaObject>;

export const publishFormTemplateSchema = z.object({
  serviceCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{3,50}$/, "รหัสบริการต้องเป็นตัวพิมพ์ใหญ่ A-Z, 0-9 หรือ _"),
  nameTh: z.string().trim().min(4, "กรุณาระบุชื่อบริการ").max(200),
  categoryTh: z.string().trim().min(2, "กรุณาระบุหมวดหมู่บริการ").max(120),
  descriptionTh: z.string().trim().min(5, "กรุณาระบุคำอธิบายบริการ").max(600),
  workflowId: z.string().min(5, "กรุณาเลือกเส้นทางอนุมัติ (Workflow)"),
  customFields: z.array(dynamicFieldDefinitionSchema).max(40),
});

/**
 * Validates citizen-submitted customFormData against the published Form Builder fields.
 */
export function validateDynamicCustomFields(
  rawSchemaJson: unknown,
  submittedData: Record<string, unknown>,
): {
  valid: boolean;
  sanitizedData: Record<string, string | number | boolean>;
  issues: Array<{ field: string; issue: string }>;
} {
  const parsedSchema = dynamicFormSchemaObject.safeParse(rawSchemaJson);
  const customFields = parsedSchema.success ? parsedSchema.data.customFields : [];

  const sanitizedData: Record<string, string | number | boolean> = {};
  const issues: Array<{ field: string; issue: string }> = [];

  for (const field of customFields) {
    const rawValue = submittedData[field.key];

    if (field.type === "checkbox") {
      const boolVal = Boolean(rawValue);
      if (field.required && !boolVal) {
        issues.push({
          field: `customFormData.${field.key}`,
          issue: `กรุณายืนยันหัวข้อ "${field.labelTh}"`,
        });
      }
      sanitizedData[field.key] = boolVal;
      continue;
    }

    const isEmpty =
      rawValue === undefined ||
      rawValue === null ||
      (typeof rawValue === "string" && rawValue.trim() === "");

    if (isEmpty) {
      if (field.required) {
        issues.push({
          field: `customFormData.${field.key}`,
          issue: `กรุณากรอก "${field.labelTh}"`,
        });
      }
      continue;
    }

    if (field.type === "number") {
      const num = Number(rawValue);
      if (!Number.isFinite(num)) {
        issues.push({
          field: `customFormData.${field.key}`,
          issue: `"${field.labelTh}" ต้องเป็นตัวเลข`,
        });
      } else {
        sanitizedData[field.key] = num;
      }
      continue;
    }

    const strVal = String(rawValue).trim().slice(0, 1000);
    if (field.type === "select" && field.options && field.options.length > 0) {
      if (!field.options.includes(strVal)) {
        issues.push({
          field: `customFormData.${field.key}`,
          issue: `ค่าที่เลือกใน "${field.labelTh}" ไม่ถูกต้อง`,
        });
        continue;
      }
    }

    sanitizedData[field.key] = strVal;
  }

  return {
    valid: issues.length === 0,
    sanitizedData,
    issues,
  };
}
