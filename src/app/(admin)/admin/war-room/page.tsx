import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  QrCode,
  TrendingUp,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/modules/auth/session";
import { EXECUTIVE_DASHBOARD_ROLES } from "@/modules/auth/rbac";
import { getExecutiveWarRoomMetrics } from "@/modules/analytics/war-room.service";

export default async function ExecutiveWarRoomPage() {
  const session = await getCurrentSession();
  if (!session || !EXECUTIVE_DASHBOARD_ROLES.includes(session.role)) {
    redirect("/login?tab=staff");
  }

  const activeExec = await prisma.user.findFirst({
    where: { id: session.userId, isActive: true },
    select: { id: true },
  });
  if (!activeExec) {
    redirect("/api/v1/auth/logout?tab=staff");
  }

  const metrics = await getExecutiveWarRoomMetrics();
  const maxStepActive = Math.max(1, ...metrics.stepBottlenecks.map((s) => s.activeCount));

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            prefetch={false}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-gov-navy"
          >
            <ArrowLeft className="h-4 w-4" />
            กลับหน้าผู้ดูแลระบบและ Audit Logs
          </Link>
          <div className="mt-2 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gov-navy text-gov-gold shadow">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gov-navy sm:text-3xl">
                ศูนย์ปฏิบัติการและรายงานสถิติผู้บริหาร (Executive Dashboard / War Room)
              </h1>
              <p className="text-xs text-slate-600">
                ติดตามผลการพิจารณาคำขออนุญาตก่อสร้าง ประสิทธิภาพ SLA รายสายงาน และสถิติการออกใบอนุญาตดิจิทัล (ใบ
                อ.1) แบบเรียลไทม์
              </p>
            </div>
          </div>
        </div>

        <Link
          href="/verify"
          prefetch={false}
          className="inline-flex items-center gap-2 rounded-xl border border-gov-teal bg-white px-4 py-2.5 text-xs font-bold text-gov-teal shadow-sm hover:bg-teal-50"
        >
          <QrCode className="h-4 w-4" />
          หน้าตรวจสอบ QR ใบอนุญาตสาธารณะ
        </Link>
      </div>

      {/* 6 Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>คำขออนุญาตสะสมทั้งหมด</span>
            <FileCheck2 className="h-4 w-4 text-gov-navy" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-gov-navy">{metrics.totalApplications}</p>
          <p className="mt-1 text-xs text-slate-500">
            กำลังพิจารณา {metrics.inProgressCount} • รอประชาชนแก้ไข {metrics.revisionRequiredCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ใบอนุญาตดิจิทัล (ใบ อ.1) ที่ออกแล้ว</span>
            <Award className="h-4 w-4 text-gov-gold" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">
            {metrics.issuedPermitsCount}
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            อัตราอนุมัติสำเร็จ {metrics.approvalRatePercent}% ของคำขอที่ตัดสินแล้ว
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>รายได้ค่าธรรมเนียมตามกฎกระทรวง</span>
            <TrendingUp className="h-4 w-4 text-gov-teal" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-gov-teal">
            {metrics.totalFeeRevenueBaht.toLocaleString("th-TH", {
              minimumFractionDigits: 2,
            })}
            <span className="ml-1.5 text-sm font-semibold">บาท</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">คำนวณอัตโนมัติตามพื้นที่อาคารและประเภทคำขอ</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>แฟ้มงานเฝ้าระวัง / เกินกำหนด SLA</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <p
            className={`mt-2 text-3xl font-extrabold ${
              metrics.slaAtRiskOrOverdueCount > 0 ? "text-rose-600" : "text-slate-800"
            }`}
          >
            {metrics.slaAtRiskOrOverdueCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">แจ้งเตือนอัตโนมัติเมื่อใช้เวลาเกิน 75% ของกรอบ SLA</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ระยะเวลาพิจารณาอนุมัติเฉลี่ย</span>
            <Clock className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-indigo-900">
            {metrics.avgCompletionHours !== null ? `${metrics.avgCompletionHours} ชม.` : "-"}
          </p>
          <p className="mt-1 text-xs text-slate-500">นับตั้งแต่ประชาชนยื่นคำขอจนผู้บริหารลงนามใบ อ.1</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>คำขอที่ไม่อนุญาต (Rejected)</span>
            <BarChart3 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-700">{metrics.rejectedCount}</p>
          <p className="mt-1 text-xs text-slate-500">บันทึกเหตุผลทางกฎหมายและวิศวกรรมครบถ้วน</p>
        </div>
      </div>

      {/* Charts Row: Status Distribution + 5-Step Workflow Bottleneck */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Status Distribution Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="text-base font-bold text-gov-navy">สัดส่วนคำขอแยกตามสถานะการดำเนินงาน</h2>
          <p className="text-xs text-slate-500">แสดงจำนวนและร้อยละของคำขอทั้งหมดในแพลตฟอร์ม</p>

          <div className="mt-5 space-y-4">
            {metrics.statusBreakdown.map((item) => {
              const barColor =
                item.status === "APPROVED"
                  ? "bg-emerald-600"
                  : item.status === "REVISION_REQUIRED"
                    ? "bg-amber-500"
                    : item.status === "REJECTED"
                      ? "bg-rose-600"
                      : item.status === "PENDING_SIGNATURE"
                        ? "bg-indigo-600"
                        : "bg-gov-teal";

              return (
                <div key={item.status} className="text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-700">
                    <span>{item.labelTh}</span>
                    <span>
                      {item.count} รายการ ({item.percentage}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.max(item.count > 0 ? 6 : 0, item.percentage)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Workflow Step Bottleneck & SLA Matrix */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="text-base font-bold text-gov-navy">
            วิเคราะห์ปริมาณงานค้างรายขั้นตอนและประสิทธิภาพ SLA (Workflow Bottleneck)
          </h2>
          <p className="text-xs text-slate-500">
            ตรวจสอบคอขวดของแฟ้มคำขอในแต่ละระดับของกองช่าง สำนักปลัด และผู้บริหารท้องถิ่น
          </p>

          <div className="mt-5 space-y-4">
            {metrics.stepBottlenecks.map((step) => {
              const widthPct = Math.round((step.activeCount / maxStepActive) * 100);
              return (
                <div
                  key={step.stepOrder}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-gov-navy">
                      ขั้นที่ {step.stepOrder}: {step.responsibleRoleLabelTh}{" "}
                      <span className="font-normal text-slate-500">
                        (กรอบ SLA {step.slaHours} ชม.)
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-gov-navy/10 px-2.5 py-0.5 font-bold text-gov-navy">
                        ค้าง {step.activeCount} แฟ้ม
                      </span>
                      {step.dueSoonCount > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-900">
                          ใกล้ครบ SLA {step.dueSoonCount}
                        </span>
                      )}
                      {step.overdueCount > 0 && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-800">
                          เกิน SLA {step.overdueCount}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${
                        step.overdueCount > 0
                          ? "bg-rose-600"
                          : step.dueSoonCount > 0
                            ? "bg-amber-500"
                            : "bg-gov-teal"
                      }`}
                      style={{
                        width: `${step.activeCount > 0 ? Math.max(8, widthPct) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Work Type Breakdown & Recent Issued Permits */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="text-base font-bold text-gov-navy">สถิติแยกตามประเภทคำขอและพื้นที่อาคารรวม</h2>
          <div className="mt-4 divide-y divide-slate-100 text-xs">
            {metrics.workTypeBreakdown.map((wt) => (
              <div key={wt.workType} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-bold text-slate-800">{wt.labelTh}</p>
                  <p className="text-[11px] text-slate-500">
                    พื้นที่รวม {wt.totalAreaSqm.toLocaleString("th-TH")} ตร.ม.
                  </p>
                </div>
                <span className="rounded-lg bg-slate-100 px-3 py-1 font-bold text-gov-navy">
                  {wt.count} คำขอ
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="text-base font-bold text-gov-navy">
            ทะเบียนใบอนุญาตดิจิทัล (ใบ อ.1) ที่ลงนามออกล่าสุด
          </h2>
          {metrics.recentIssuedPermits.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              ยังไม่มีใบอนุญาต อ.1 ที่ออกในระบบ (จะปรากฏทันทีเมื่อนายก อปท. กดอนุมัติขั้นตอนที่ 5)
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">เลขที่ใบอนุญาต อ.1</th>
                    <th className="px-3 py-2.5">ผู้ได้รับใบอนุญาต</th>
                    <th className="px-3 py-2.5">ผู้ลงนาม e-Signature</th>
                    <th className="px-3 py-2.5">เอกสาร / QR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.recentIssuedPermits.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2.5 font-bold text-gov-navy">
                        {p.permitNumber}
                        <span className="block font-mono text-[11px] font-normal text-slate-500">
                          {p.applicationNumber}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{p.applicantNameTh}</td>
                      <td className="px-3 py-2.5 text-slate-600">{p.signerNameTh}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <a
                            href={`/api/v1/permits/${p.id}/download`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded bg-gov-navy px-2.5 py-1 font-bold text-white hover:bg-slate-800"
                          >
                            <Download className="h-3 w-3 text-gov-gold" />
                            PDF
                          </a>
                          <Link
                            href={`/verify/${encodeURIComponent(p.verificationToken)}`}
                            prefetch={false}
                            className="inline-flex items-center gap-1 rounded border border-gov-teal px-2 py-1 font-bold text-gov-teal hover:bg-teal-50"
                          >
                            QR
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
