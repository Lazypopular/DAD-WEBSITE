import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, extractClientContext } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES } from "@/modules/auth/rbac";
import { getStorageProvider } from "@/adapters/storage/storage.adapter";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ permitId: string }> },
) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();
  const queryToken = request.nextUrl.searchParams.get("token");

  const { permitId } = await context.params;
  const permit = await prisma.issuedPermit.findUnique({
    where: { id: permitId },
    include: {
      application: {
        select: { applicantId: true, applicationNumber: true },
      },
    },
  });

  if (!permit) {
    return apiError("NOT_FOUND", "ไม่พบเอกสารใบอนุญาตที่ระบุ", 404, {
      requestId: ctx.requestId,
    });
  }

  const isOwner = Boolean(session && permit.application.applicantId === session.userId);
  const isOfficer = Boolean(session && OFFICER_PORTAL_ROLES.includes(session.role));
  const hasValidPublicQrToken = Boolean(queryToken && queryToken === permit.verificationToken);

  if (!isOwner && !isOfficer && !hasValidPublicQrToken) {
    return apiError("FORBIDDEN", "คุณไม่มีสิทธิ์ดาวน์โหลดใบอนุญาตฉบับนี้", 403, {
      requestId: ctx.requestId,
    });
  }

  try {
    const storage = getStorageProvider();
    const pdfBuffer = await storage.readPrivateObject(permit.pdfStorageKey);

    // Verify SHA-256 cryptographic file integrity before serving
    const actualSha256 = crypto.createHash("sha256").update(pdfBuffer).digest("hex");
    if (actualSha256 !== permit.documentSha256) {
      return apiError(
        "INTEGRITY_CHECK_FAILED",
        "ตรวจพบค่า Hash ของไฟล์ใบอนุญาตไม่ตรงกับต้นฉบับที่ลงนามดิจิทัล ระบบระงับการดาวน์โหลดเพื่อความปลอดภัย",
        500,
        { requestId: ctx.requestId },
      );
    }

    await recordAuditLog({
      actorId: session?.userId ?? null,
      actorRole: session?.role ?? "PUBLIC_QR_VERIFIER",
      actorDepartment: session?.departmentCode ?? null,
      action: "PERMIT_PDF_DOWNLOADED",
      resourceType: "IssuedPermit",
      resourceId: permit.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: {
        permitNumber: permit.permitNumber,
        viaQrToken: hasValidPublicQrToken,
      },
    });

    const safeName = encodeURIComponent(`ใบอนุญาต_${permit.permitNumber}.pdf`);
    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(pdfBuffer.byteLength),
        "Content-Disposition": `inline; filename*=UTF-8''${safeName}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return apiError("STORAGE_READ_ERROR", "ไม่สามารถเปิดไฟล์ใบอนุญาต PDF ได้", 500, {
      requestId: ctx.requestId,
    });
  }
}
