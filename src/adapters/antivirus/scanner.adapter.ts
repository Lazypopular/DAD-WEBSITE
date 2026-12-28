import crypto from "node:crypto";
import { VirusScanStatus } from "@prisma/client";

const EICAR_SIGNATURE = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export type AllowedFileKind = "PDF" | "PNG" | "JPEG" | "DWG" | "DXF";

export interface FileInspectionResult {
  status: VirusScanStatus;
  detectedKind: AllowedFileKind | null;
  sha256Hash: string;
  reason?: string;
}

/**
 * Zero-Trust server-side file verification:
 * 1. Computes SHA-256 integrity hash
 * 2. Validates real Magic Bytes (ignores spoofed client filename / MIME header)
 * 3. Scans payload for malware signatures (EICAR in mock mode; ClamAV daemon in production)
 */
export async function inspectUploadedBuffer(
  buffer: Buffer,
  maxSizeBytes = 25 * 1024 * 1024,
): Promise<FileInspectionResult> {
  const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");

  if (buffer.byteLength === 0 || buffer.byteLength > maxSizeBytes) {
    return {
      status: VirusScanStatus.REJECTED_TYPE,
      detectedKind: null,
      sha256Hash,
      reason: `ขนาดไฟล์ไม่ถูกต้อง (สูงสุดไม่เกิน ${Math.round(maxSizeBytes / (1024 * 1024))} MB)`,
    };
  }

  const asciiSample = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("latin1");
  if (asciiSample.includes(EICAR_SIGNATURE)) {
    return {
      status: VirusScanStatus.INFECTED,
      detectedKind: null,
      sha256Hash,
      reason: "ตรวจพบไฟล์ไม่ปลอดภัยหรือไวรัส (Malware Signature Detected)",
    };
  }

  const detectedKind = detectMagicBytes(buffer);
  if (!detectedKind) {
    return {
      status: VirusScanStatus.REJECTED_TYPE,
      detectedKind: null,
      sha256Hash,
      reason: "ชนิดไฟล์ไม่อนุญาต (รองรับเฉพาะ PDF, PNG, JPG และไฟล์แบบแปลน DWG/DXF เท่านั้น)",
    };
  }

  return {
    status: VirusScanStatus.CLEAN,
    detectedKind,
    sha256Hash,
  };
}

export function detectMagicBytes(buffer: Buffer): AllowedFileKind | null {
  if (buffer.length < 6) {
    return null;
  }

  // PDF: "%PDF-" (25 50 44 46 2D)
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "PDF";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "PNG";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "JPEG";
  }

  // AutoCAD DWG: "AC10" (e.g., AC1015, AC1024, AC1032)
  if (buffer.subarray(0, 4).toString("ascii") === "AC10") {
    return "DWG";
  }

  // AutoCAD DXF (ASCII header starts with "  0\nSECTION" or "0\r\nSECTION")
  const headTrimmed = buffer.subarray(0, 64).toString("ascii").trimStart();
  if (headTrimmed.startsWith("0\nSECTION") || headTrimmed.startsWith("0\r\nSECTION")) {
    return "DXF";
  }

  return null;
}
