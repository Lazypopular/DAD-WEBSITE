import { z } from "zod";
import { isValidThaiCitizenId, normalizeDigits } from "@/lib/crypto";

export const citizenOtpRequestSchema = z
  .object({
    mode: z.enum(["LOGIN", "REGISTER"]),
    accountType: z.enum(["CITIZEN", "JURISTIC"]).default("CITIZEN"),
    citizenOrTaxId: z
      .string()
      .transform((val) => normalizeDigits(val))
      .refine((val) => /^\d{13}$/.test(val), {
        message: "กรุณากรอกเลขประจำตัวประชาชนหรือเลขทะเบียนนิติบุคคล 13 หลัก",
      }),
    phone: z
      .string()
      .transform((val) => normalizeDigits(val))
      .refine((val) => /^0[689]\d{8}$/.test(val), {
        message: "กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักที่ถูกต้อง (เช่น 0812345678)",
      }),
    fullNameTh: z.string().trim().max(150).optional(),
    email: z.string().trim().email("รูปแบบอีเมลไม่ถูกต้อง").optional().or(z.literal("")),
    pdpaAccepted: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === "CITIZEN" && !isValidThaiCitizenId(data.citizenOrTaxId)) {
      ctx.addIssue({
        code: "custom",
        path: ["citizenOrTaxId"],
        message: "เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามหลักการตรวจสอบ (Checksum)",
      });
    }

    if (data.mode === "REGISTER") {
      if (!data.fullNameTh || data.fullNameTh.length < 4) {
        ctx.addIssue({
          code: "custom",
          path: ["fullNameTh"],
          message: "กรุณาระบุชื่อ-นามสกุล หรือชื่อนิติบุคคลให้ครบถ้วน",
        });
      }
      if (data.pdpaAccepted !== true) {
        ctx.addIssue({
          code: "custom",
          path: ["pdpaAccepted"],
          message: "ต้องยอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนลงทะเบียน",
        });
      }
    }
  });

export const citizenOtpVerifySchema = z.object({
  challengeId: z.string().min(5, "รหัสอ้างอิง Challenge ไม่ถูกต้อง"),
  otpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "กรุณากรอกรหัส OTP ตัวเลข 6 หลัก"),
  mode: z.enum(["LOGIN", "REGISTER"]),
  accountType: z.enum(["CITIZEN", "JURISTIC"]).default("CITIZEN"),
  citizenOrTaxId: z
    .string()
    .transform((val) => normalizeDigits(val))
    .refine((val) => /^\d{13}$/.test(val), "เลขประจำตัว 13 หลักไม่ถูกต้อง"),
  phone: z
    .string()
    .transform((val) => normalizeDigits(val))
    .refine((val) => /^0[689]\d{8}$/.test(val), "เบอร์โทรศัพท์มือถือไม่ถูกต้อง"),
  fullNameTh: z.string().trim().max(150).optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
});

export const staffLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("กรุณากรอกอีเมลเจ้าหน้าที่ให้ถูกต้อง"),
  password: z.string().min(8, "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร").max(128),
});
