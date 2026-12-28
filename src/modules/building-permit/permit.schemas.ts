import crypto from "node:crypto";
import { z } from "zod";

export const feeCalculationInputSchema = z.object({
  workType: z.enum(["CONSTRUCTION", "MODIFICATION", "DEMOLITION", "RELOCATION", "CHANGE_OF_USE"]),
  buildingUsageType: z.enum(["RESIDENTIAL_SMALL", "COMMERCIAL_GENERAL", "LARGE_OR_SPECIAL"]),
  floorsCount: z.coerce
    .number()
    .int("จำนวนชั้นต้องเป็นจำนวนเต็ม")
    .min(1, "จำนวนชั้นต้องอย่างน้อย 1 ชั้น")
    .max(200, "จำนวนชั้นเกินขอบเขตที่กำหนด"),
  totalAreaSqm: z.coerce
    .number()
    .positive("พื้นที่อาคารรวมต้องมากกว่า 0 ตารางเมตร")
    .max(1_000_000, "พื้นที่อาคารรวมเกินขอบเขตสูงสุด"),
});

export interface SignedUploadReceiptPayload {
  uploaderUserId: string;
  documentCategory: string;
  originalFileName: string;
  storageKey: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  issuedAtMs: number;
}

function getReceiptSigningKey(): string {
  return process.env.AUTH_SECRET ?? "dev_only_session_secret_key_change_in_production_32b";
}

/**
 * Signs an immutable upload receipt after a file passes Zero-Trust Magic-Byte & Malware inspection,
 * preventing clients from forging storageKeys or attaching unverified files.
 */
export function signUploadReceipt(payload: SignedUploadReceiptPayload): string {
  const jsonB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getReceiptSigningKey())
    .update(jsonB64)
    .digest("base64url");
  return `${jsonB64}.${sig}`;
}

export function verifyUploadReceipt(
  token: string,
  expectedUserId: string,
): SignedUploadReceiptPayload | null {
  const parts = token.split(".");
  const jsonB64 = parts[0];
  const sig = parts[1];
  if (parts.length !== 2 || !jsonB64 || !sig) {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", getReceiptSigningKey())
    .update(jsonB64)
    .digest("base64url");

  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(jsonB64, "base64url").toString("utf8"),
    ) as SignedUploadReceiptPayload;

    // Valid for 12 hours and strictly bound to the authenticated uploader
    const maxAgeMs = 12 * 60 * 60 * 1000;
    if (
      parsed.uploaderUserId !== expectedUserId ||
      typeof parsed.storageKey !== "string" ||
      Date.now() - parsed.issuedAtMs > maxAgeMs
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export const createBuildingPermitApplicationSchema = z.object({
  serviceCode: z.string().min(2).max(64).default("BUILDING_PERMIT_A1"),
  workType: z.enum(["CONSTRUCTION", "MODIFICATION", "DEMOLITION", "RELOCATION", "CHANGE_OF_USE"]),
  buildingUsageType: z.enum(["RESIDENTIAL_SMALL", "COMMERCIAL_GENERAL", "LARGE_OR_SPECIAL"]),
  floorsCount: z.coerce.number().int().min(1).max(200),
  totalAreaSqm: z.coerce.number().positive().max(1_000_000),
  landDeedType: z.enum(["CHANOTE_NS4", "NS3K", "STATE_LAND_LEASE", "OTHER"]),
  landDeedNumber: z.string().trim().min(1, "กรุณาระบุเลขที่โฉนด/เอกสารสิทธิ์").max(80),
  locationAddress: z.string().trim().min(3, "กรุณาระบุบ้านเลขที่/หมู่ที่/ถนนของสถานที่ก่อสร้าง").max(250),
  locationSubdistrict: z.string().trim().min(2, "กรุณาระบุตำบล/แขวง").max(100),
  locationDistrict: z.string().trim().min(2, "กรุณาระบุอำเภอ/เขต").max(100),
  locationProvince: z.string().trim().min(2, "กรุณาระบุจังหวัด").max(100),
  engineerLicenseNo: z.string().trim().max(60).optional().or(z.literal("")),
  architectLicenseNo: z.string().trim().max(60).optional().or(z.literal("")),
  submissionNote: z.string().trim().max(1000).optional().or(z.literal("")),
  customFormData: z.record(z.string(), z.unknown()).default({}),
  uploadReceiptTokens: z
    .array(z.string().min(20))
    .min(1, "กรุณาแนบไฟล์เอกสารสิทธิ์หรือแบบแปลนอย่างน้อย 1 รายการ")
    .max(15),
});

export const resubmitApplicationSchema = z.object({
  submissionNote: z.string().trim().min(3, "กรุณาระบุรายละเอียดการแก้ไขเอกสารหรือแบบแปลน").max(1000),
  totalAreaSqm: z.coerce.number().positive().max(1_000_000).optional(),
  floorsCount: z.coerce.number().int().min(1).max(200).optional(),
  uploadReceiptTokens: z.array(z.string().min(20)).max(15).default([]),
});
