import type { ApplicationStatus } from "@prisma/client";
import { z } from "zod";

export const APPLICATION_STATUS_LABELS_TH: Record<ApplicationStatus, string> = {
  DRAFT: "ฉบับร่าง",
  SUBMITTED: "ยื่นคำขอแล้ว (รอรับเรื่องตรวจแบบ)",
  IN_REVIEW: "อยู่ระหว่างการตรวจพิจารณาตามสายงาน อปท.",
  REVISION_REQUIRED: "ส่งคืนให้ผู้ยื่นคำขอแก้ไขเอกสาร/แบบแปลน",
  PENDING_SIGNATURE: "รอผู้บริหารท้องถิ่นลงนามดิจิทัล (ใบ อ.1)",
  APPROVED: "อนุมัติและออกใบอนุญาตดิจิทัลแล้ว",
  REJECTED: "ไม่อนุญาต",
  CANCELLED: "ยกเลิกคำขอ",
};

export const LAND_DEED_TYPE_LABELS_TH: Record<string, string> = {
  CHANOTE_NS4: "โฉนดที่ดิน (น.ส. 4 จ.)",
  NS3K: "หนังสือรับรองการทำประโยชน์ (น.ส. 3 ก.)",
  STATE_LAND_LEASE: "สัญญาเช่าที่ดินราชพัสดุ / หน่วยงานรัฐ",
  OTHER: "เอกสารสิทธิ์ที่ดินประเภทอื่นตามกฎหมาย",
};

export const workflowStepConfigSchema = z.object({
  stepOrder: z.number().int().min(1).max(20),
  stepKey: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{3,50}$/, "รหัสขั้นตอนต้องเป็นภาษาอังกฤษพิมพ์ใหญ่"),
  nameTh: z.string().trim().min(4, "กรุณาระบุชื่อขั้นตอนภาษาไทย").max(200),
  requiredRole: z.enum([
    "ENGINEER_REVIEWER",
    "SECTION_HEAD",
    "DIVISION_DIRECTOR",
    "MUNICIPAL_CLERK",
    "MAYOR_APPROVER",
    "SYSTEM_ADMIN",
  ]),
  departmentCode: z.string().trim().max(50).nullable().optional(),
  slaHours: z.coerce.number().int().min(1).max(720),
  allowReturnForRevision: z.boolean().default(true),
  requiresDigitalSignature: z.boolean().default(false),
});

export const updateWorkflowDefinitionSchema = z.object({
  nameTh: z.string().trim().min(5).max(200),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  steps: z.array(workflowStepConfigSchema).min(1, "ต้องมีอย่างน้อย 1 ขั้นตอนอนุมัติ").max(12),
});
