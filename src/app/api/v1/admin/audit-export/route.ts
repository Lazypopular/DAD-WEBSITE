import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, extractClientContext } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function GET(request: NextRequest) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session || session.role !== "SYSTEM_ADMIN") {
    return apiError(
      "FORBIDDEN",
      "เฉพาะผู้ดูแลระบบกลาง (System Admin) เท่านั้นที่ส่งออกบันทึก Audit Log ได้",
      403,
      { requestId: ctx.requestId },
    );
  }

  const rawDays = Number(request.nextUrl.searchParams.get("days") ?? 90);
  const retentionDays = Math.max(90, Math.min(365, Number.isFinite(rawDays) ? rawDays : 90));
  const sinceDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  const logs = await prisma.auditLog.findMany({
    where: { createdAt: { gte: sinceDate } },
    orderBy: { createdAt: "desc" },
    take: 5000,
    include: {
      actor: {
        select: { fullNameTh: true, role: true },
      },
    },
  });

  await recordAuditLog({
    actorId: session.userId,
    actorRole: session.role,
    actorDepartment: session.departmentCode,
    action: "AUDIT_LOG_EXPORTED",
    resourceType: "AuditLog",
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
    metadata: {
      retentionDays,
      exportedRows: logs.length,
    },
  });

  const payload = {
    complianceStandard: "พ.ร.บ. ว่าด้วยการกระทำความผิดเกี่ยวกับคอมพิวเตอร์ (>= 90 วัน) & สกมช.",
    exportedAt: new Date().toISOString(),
    retentionWindowDays: retentionDays,
    totalRecords: logs.length,
    records: logs,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-logs-${retentionDays}d.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
