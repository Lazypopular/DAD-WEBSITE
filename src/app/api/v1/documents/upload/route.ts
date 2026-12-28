import { VirusScanStatus } from "@prisma/client";
import { apiError, apiSuccess, extractClientContext } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCurrentSession } from "@/modules/auth/session";
import { inspectUploadedBuffer, type AllowedFileKind } from "@/adapters/antivirus/scanner.adapter";
import { getStorageProvider } from "@/adapters/storage/storage.adapter";
import { signUploadReceipt } from "@/modules/building-permit/permit.schemas";
import { DOCUMENT_CATEGORY_LABELS_TH } from "@/modules/building-permit/fee-calculator";
import { recordAuditLog } from "@/modules/audit/audit.service";

const KIND_TO_MIME_AND_EXT: Record<AllowedFileKind, { mime: string; ext: string }> = {
  PDF: { mime: "application/pdf", ext: "pdf" },
  PNG: { mime: "image/png", ext: "png" },
  JPEG: { mime: "image/jpeg", ext: "jpg" },
  DWG: { mime: "application/acad", ext: "dwg" },
  DXF: { mime: "application/dxf", ext: "dxf" },
};

export async function POST(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนอัปโหลดเอกสาร", 401, {
      requestId: ctx.requestId,
    });
  }

  const rate = checkRateLimit(`doc_upload:${session.userId}`, 25, 600);
  if (!rate.allowed) {
    return apiError(
      "RATE_LIMITED",
      `อัปโหลดไฟล์เกินความถี่ที่กำหนด กรุณารอ ${rate.retryAfterSeconds} วินาที`,
      429,
      { requestId: ctx.requestId },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError("INVALID_MULTIPART", "ข้อมูลการอัปโหลดไฟล์ไม่ถูกต้อง", 400, {
      requestId: ctx.requestId,
    });
  }

  const fileEntry = formData.get("file");
  const rawCategory = String(formData.get("documentCategory") ?? "BLUEPRINT_PDF").trim();
  const documentCategory = DOCUMENT_CATEGORY_LABELS_TH[rawCategory] ? rawCategory : "BLUEPRINT_PDF";

  if (!(fileEntry instanceof File)) {
    return apiError("MISSING_FILE", "กรุณาเลือกไฟล์ที่ต้องการอัปโหลด", 400, {
      requestId: ctx.requestId,
    });
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const inspection = await inspectUploadedBuffer(buffer);

  if (inspection.status !== VirusScanStatus.CLEAN || !inspection.detectedKind) {
    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "DOCUMENT_UPLOAD_REJECTED",
      resourceType: "ApplicationDocument",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: {
        originalFileName: fileEntry.name.slice(0, 120),
        scanStatus: inspection.status,
        reason: inspection.reason ?? "Rejected",
        sha256Hash: inspection.sha256Hash,
      },
    });

    return apiError(
      inspection.status === VirusScanStatus.INFECTED ? "MALWARE_DETECTED" : "UNSUPPORTED_FILE",
      inspection.reason ?? "ไฟล์ไม่ผ่านการตรวจสอบความปลอดภัย",
      422,
      { requestId: ctx.requestId },
    );
  }

  const { mime, ext } = KIND_TO_MIME_AND_EXT[inspection.detectedKind];
  const storage = getStorageProvider();
  const stored = await storage.putPrivateObject({
    category: documentCategory,
    extension: ext,
    buffer,
  });

  const safeOriginalName =
    fileEntry.name.replace(/[^\w.\-\u0E00-\u0E7F ]/g, "_").slice(0, 140) || `document.${ext}`;

  const uploadReceiptToken = signUploadReceipt({
    uploaderUserId: session.userId,
    documentCategory,
    originalFileName: safeOriginalName,
    storageKey: stored.storageKey,
    mimeType: mime,
    fileSizeBytes: stored.sizeBytes,
    sha256Hash: inspection.sha256Hash,
    issuedAtMs: Date.now(),
  });

  await recordAuditLog({
    actorId: session.userId,
    actorRole: session.role,
    action: "DOCUMENT_UPLOAD_SCANNED_CLEAN",
    resourceType: "ApplicationDocument",
    resourceId: stored.storageKey,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
    metadata: {
      documentCategory,
      detectedKind: inspection.detectedKind,
      fileSizeBytes: stored.sizeBytes,
      sha256Hash: inspection.sha256Hash,
    },
  });

  return apiSuccess(
    {
      uploadReceiptToken,
      documentCategory,
      originalFileName: safeOriginalName,
      detectedKind: inspection.detectedKind,
      mimeType: mime,
      fileSizeBytes: stored.sizeBytes,
      sha256Hash: inspection.sha256Hash,
      virusScanStatus: inspection.status,
    },
    ctx.requestId,
    201,
  );
}
