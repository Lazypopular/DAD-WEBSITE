import { z } from "zod";

export const officerWorkflowActionSchema = z
  .object({
    decision: z.enum(["APPROVE_STEP", "REQUEST_REVISION", "REJECT"]),
    comment: z.string().trim().max(1500).default(""),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "REQUEST_REVISION" && data.comment.length < 5) {
      ctx.addIssue({
        code: "custom",
        path: ["comment"],
        message: "กรุณาระบุเหตุผลและรายการที่ต้องการให้ผู้ยื่นคำขอแก้ไข (อย่างน้อย 5 ตัวอักษร)",
      });
    }
    if (data.decision === "REJECT" && data.comment.length < 10) {
      ctx.addIssue({
        code: "custom",
        path: ["comment"],
        message: "กรุณาระบุเหตุผลทางกฎหมายหรือวิศวกรรมในการไม่อนุญาตคำขอ (อย่างน้อย 10 ตัวอักษร)",
      });
    }
  });

export const createDocumentMarkupSchema = z.object({
  pageNumber: z.coerce
    .number()
    .int()
    .min(1, "เลขหน้าต้องตั้งแต่หน้า 1 ขึ้นไป")
    .max(500, "เลขหน้าเกินขอบเขตที่กำหนด")
    .default(1),
  posXPercent: z.coerce
    .number()
    .min(0, "พิกัดแกน X ต้องอยู่ระหว่าง 0-100%")
    .max(100, "พิกัดแกน X ต้องอยู่ระหว่าง 0-100%"),
  posYPercent: z.coerce
    .number()
    .min(0, "พิกัดแกน Y ต้องอยู่ระหว่าง 0-100%")
    .max(100, "พิกัดแกน Y ต้องอยู่ระหว่าง 0-100%"),
  comment: z
    .string()
    .trim()
    .min(2, "กรุณาระบุข้อคิดเห็นหรือจุดที่ต้องแก้ไขบนแบบแปลน")
    .max(600, "ข้อความยาวเกิน 600 ตัวอักษร"),
});

export const toggleMarkupResolvedSchema = z.object({
  isResolved: z.boolean(),
});
