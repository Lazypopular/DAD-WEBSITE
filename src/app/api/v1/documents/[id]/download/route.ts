import { prisma } from "@/lib/db";
import { apiError, extractClientContext } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES } from "@/modules/auth/rbac";
import { getStorageProvider } from "@/adapters/storage/storage.adapter";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนดาวน์โหลดเอกสาร", 401, {
      requestId: ctx.requestId,
    });
  }

  const { id } = await context.params;
  const doc = await prisma.applicationDocument.findUnique({
    where: { id },
    include: {
      application: {
        select: { id: true, applicantId: true, applicationNumber: true },
      },
    },
  });

  if (!doc) {
    return apiError("NOT_FOUND", "ไม่พบเอกสารที่ร้องขอ", 404, {
      requestId: ctx.requestId,
    });
  }

  const isOwner = doc.application.applicantId === session.userId;
  const isOfficer = OFFICER_PORTAL_ROLES.includes(session.role);

  if (!isOwner && !isOfficer) {
    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "DOCUMENT_DOWNLOAD_DENIED",
      resourceType: "ApplicationDocument",
      resourceId: doc.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });
    return apiError("FORBIDDEN", "คุณไม่มีสิทธิ์เข้าถึงเอกสารของคำขอนี้", 403, {
      requestId: ctx.requestId,
    });
  }

  try {
    const storage = getStorageProvider();
    const fileBuffer = await storage.readPrivateObject(doc.storageKey);

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      actorDepartment: session.departmentCode,
      action: "DOCUMENT_DOWNLOADED",
      resourceType: "ApplicationDocument",
      resourceId: doc.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: {
        applicationNumber: doc.application.applicationNumber,
        documentCategory: doc.documentCategory,
      },
    });

    const encodedFileName = encodeURIComponent(doc.originalFileName);
    return new Response(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Length": String(fileBuffer.byteLength),
        "Content-Disposition": `inline; filename*=UTF-8''${encodedFileName}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return apiError("STORAGE_READ_ERROR", "ไม่สามารถอ่านไฟล์จากระบบจัดเก็บได้", 500, {
      requestId: ctx.requestId,
    });
  }
}
