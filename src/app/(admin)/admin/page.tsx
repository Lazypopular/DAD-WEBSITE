import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  BarChart3,
  GitBranchPlus,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { maskCitizenIdFromLast4 } from "@/lib/crypto";
import { getCurrentSession } from "@/modules/auth/session";
import { EXECUTIVE_DASHBOARD_ROLES, ROLE_LABELS_TH } from "@/modules/auth/rbac";

export default async function AdminAndAuditPage() {
  const session = await getCurrentSession();
  if (!session || !EXECUTIVE_DASHBOARD_ROLES.includes(session.role)) {
    redirect("/login?tab=staff");
  }

  const currentAdmin = await prisma.user.findFirst({
    where: { id: session.userId, isActive: true },
    select: { id: true },
  });
  if (!currentAdmin) {
    redirect("/api/v1/auth/logout?tab=staff");
  }

  const [users, recentAuditLogs, totalUsers, totalApplications, totalAuditLogs] = await Promise.all(
    [
      prisma.user.findMany({
        orderBy: { createdAt: "asc" },
        take: 20,
        include: { department: true },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          actor: {
            select: { fullNameTh: true, email: true },
          },
        },
      }),
      prisma.user.count(),
      prisma.serviceApplication.count(),
      prisma.auditLog.count(),
    ],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gov-navy">
            ศูนย์ผู้บริหาร จัดการแพลตฟอร์ม และตรวจสอบประวัติระบบ (Audit Logs)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            บริหารจัดการ Form Builder, Workflow Engine, สิทธิ์ RBAC และบันทึกเหตุการณ์ตาม พ.ร.บ. คอมพิวเตอร์ฯ
            (&gt;= 90 วัน)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/war-room"
            prefetch={false}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gov-gold px-4 py-2.5 text-xs font-extrabold text-gov-navy shadow-sm hover:bg-amber-400"
          >
            <BarChart3 className="h-4 w-4" />
            แดชบอร์ดผู้บริหาร (War Room)
          </Link>
          {session.role === "SYSTEM_ADMIN" && (
            <>
              <Link
                href="/admin/form-builder"
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gov-teal px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-800"
              >
                <SlidersHorizontal className="h-4 w-4" />
                จัดการแบบฟอร์ม (Form Builder)
              </Link>
              <Link
                href="/admin/workflows"
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gov-navy px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800"
              >
                <GitBranchPlus className="h-4 w-4 text-gov-gold" />
                ตั้งค่าเส้นทางอนุมัติ (Workflow)
              </Link>
              <a
                href="/api/v1/admin/audit-export?days=90"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50"
              >
                ส่งออก Audit 90 วัน (JSON)
              </a>
            </>
          )}
          <Link
            href="/api-docs"
            prefetch={false}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gov-teal bg-white px-3.5 py-2.5 text-xs font-bold text-gov-teal shadow-sm hover:bg-teal-50"
          >
            OpenAPI 3.1 Specs
          </Link>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">บัญชีผู้ใช้งานในระบบทั้งหมด</p>
          <p className="mt-2 text-3xl font-bold text-gov-navy">{totalUsers}</p>
          <p className="mt-1 text-xs text-emerald-700">ประชาชนและเจ้าหน้าที่ตามโครงสร้าง อปท.</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">คำขออนุญาตออนไลน์ที่ยื่นเข้ามา</p>
          <p className="mt-2 text-3xl font-bold text-gov-teal">{totalApplications}</p>
          <p className="mt-1 text-xs text-slate-500">ผ่านระบบ e-Submission &amp; Antivirus</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">รายการบันทึก Audit Logs สะสม</p>
          <p className="mt-2 text-3xl font-bold text-amber-600">{totalAuditLogs}</p>
          <p className="mt-1 text-xs text-slate-500">Append-Only ห้ามแก้ไขหรือลบย้อนหลัง</p>
        </div>
      </div>

      {/* RBAC Directory */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
          <Users className="h-5 w-5 text-gov-teal" />
          <h2 className="text-base font-bold text-gov-navy">
            ทะเบียนผู้ใช้งานและสิทธิ์การเข้าถึง (Role-Based Access Control)
          </h2>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2.5">ชื่อ-นามสกุล</th>
                <th className="px-3 py-2.5">บทบาท (Role)</th>
                <th className="px-3 py-2.5">กอง/สำนัก</th>
                <th className="px-3 py-2.5">ข้อมูลยืนยันตัวตน (PDPA Masked)</th>
                <th className="px-3 py-2.5">อำนาจลงนาม ใบ อ.1</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/80">
                  <td className="px-3 py-2.5 font-semibold text-gov-navy">
                    {u.fullNameTh}
                    {u.email && <span className="block font-normal text-slate-500">{u.email}</span>}
                  </td>
                  <td className="px-3 py-2.5">{ROLE_LABELS_TH[u.role]}</td>
                  <td className="px-3 py-2.5">{u.department?.nameTh ?? "-"}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-600">
                    {u.citizenIdLast4
                      ? maskCitizenIdFromLast4(u.citizenIdLast4)
                      : u.identityProvider}
                  </td>
                  <td className="px-3 py-2.5">
                    {u.canSignPermit ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-900">
                        มีสิทธิ์ลงนาม
                      </span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Audit Logs Table */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-gov-navy">
              ประวัติการใช้งานระบบล่าสุด (Audit Logs &amp; Traffic Logs)
            </h2>
          </div>
          <Activity className="h-4 w-4 text-emerald-600" />
        </div>

        {recentAuditLogs.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">ยังไม่มีรายการบันทึก Audit Log</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">วัน-เวลา</th>
                  <th className="px-3 py-2.5">ผู้ดำเนินการ</th>
                  <th className="px-3 py-2.5">การกระทำ (Action)</th>
                  <th className="px-3 py-2.5">IP Address</th>
                  <th className="px-3 py-2.5">รายละเอียดเพิ่มเติม (Sanitized)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-600">
                      {log.createdAt.toLocaleString("th-TH")}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-semibold text-slate-800">
                        {log.actor?.fullNameTh ?? "ผู้ใช้งานภายนอก/ยังไม่ยืนยัน"}
                      </span>
                      {log.actorRole && (
                        <span className="block text-[11px] text-slate-500">{log.actorRole}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded bg-gov-navy/10 px-2 py-0.5 font-mono font-semibold text-gov-navy">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600">{log.ipAddress}</td>
                    <td className="max-w-xs truncate px-3 py-2.5 font-mono text-[11px] text-slate-500">
                      {log.metadataJson ? JSON.stringify(log.metadataJson) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
