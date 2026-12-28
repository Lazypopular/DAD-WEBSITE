import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  FilePlus2,
  FileText,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { maskCitizenIdFromLast4 } from "@/lib/crypto";
import { getCurrentSession } from "@/modules/auth/session";
import { APPLICATION_STATUS_LABELS_TH } from "@/modules/workflow/workflow.schemas";

export default async function CitizenDashboardPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const [user, services, applications, notifications] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        fullNameTh: true,
        accountType: true,
        citizenIdLast4: true,
        phoneMasked: true,
        email: true,
        identityProvider: true,
        verifiedAt: true,
      },
    }),
    prisma.serviceDefinition.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      include: {
        activeWorkflow: {
          include: {
            steps: { orderBy: { stepOrder: "asc" } },
          },
        },
      },
    }),
    prisma.serviceApplication.findMany({
      where: { applicantId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 15,
      include: { service: true },
    }),
    prisma.notificationLog.findMany({
      where: { recipientUserId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ]);

  if (!user) {
    redirect("/api/v1/auth/logout");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Citizen Verified Identity Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
              <CheckCircle2 className="h-3.5 w-3.5" />
              ยืนยันตัวตนแล้ว ({user.identityProvider === "THAID" ? "Digital ID ThaID" : "SMS OTP"})
            </div>
            <h1 className="mt-2 text-2xl font-bold text-gov-navy">สวัสดี, {user.fullNameTh}</h1>
            <p className="mt-1 text-xs text-slate-500">
              เลขประจำตัว (PDPA Masked):{" "}
              <span className="font-mono font-semibold text-slate-700">
                {maskCitizenIdFromLast4(user.citizenIdLast4)}
              </span>{" "}
              • โทรศัพท์:{" "}
              <span className="font-mono font-semibold text-slate-700">
                {user.phoneMasked ?? "-"}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
            <ShieldCheck className="h-5 w-5 shrink-0 text-gov-teal" />
            <div>
              <p className="font-bold">มาตรฐานคุ้มครองข้อมูลส่วนบุคคล PDPA</p>
              <p className="text-[11px] text-teal-700">
                ข้อมูลเลขบัตรประชาชนเข้ารหัส AES-256-GCM ในฐานข้อมูล
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Available Digital Services */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div>
            <h2 className="text-lg font-bold text-gov-navy">
              บริการยื่นคำขอออนไลน์ (e-Services ของ อปท.)
            </h2>
            <p className="text-xs text-slate-500">
              เลือกบริการด้านล่างเพื่อเข้าสู่ระบบยื่นคำขอแบบ Multi-Step Wizard และแนบไฟล์แบบแปลน
            </p>

            <div className="mt-4 space-y-4">
              {services.map((svc) => (
                <div
                  key={svc.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-gov-teal"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-xl">
                      <span className="inline-block rounded-md bg-gov-navy/5 px-2.5 py-1 text-xs font-semibold text-gov-navy">
                        {svc.categoryTh}
                      </span>
                      <h3 className="mt-2 text-base font-bold text-gov-navy">{svc.nameTh}</h3>
                      <p className="mt-1 text-sm text-slate-600">{svc.descriptionTh}</p>
                      {svc.activeWorkflow && (
                        <p className="mt-2 text-xs text-slate-500">
                          เส้นทางพิจารณาอนุมัติ {svc.activeWorkflow.steps.length} ขั้นตอนตามโครงสร้างกองช่าง
                          อปท.
                        </p>
                      )}
                    </div>
                    <Link
                      href={`/citizen/apply/${encodeURIComponent(svc.code)}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gov-teal px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-teal-800"
                    >
                      <FilePlus2 className="h-4 w-4" />
                      ยื่นคำขอออนไลน์
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Applications Tracking Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gov-navy">
                ติดตามสถานะคำขออนุญาตของฉัน ({applications.length})
              </h2>
              <FileText className="h-5 w-5 text-slate-400" />
            </div>

            {applications.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-sm text-slate-500">
                ยังไม่มีรายการยื่นคำขอในบัญชีนี้ สามารถกดปุ่ม &ldquo;ยื่นคำขอออนไลน์&rdquo; ด้านบนได้เลย
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {applications.map((app) => (
                  <Link
                    key={app.id}
                    href={`/citizen/applications/${app.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 text-sm transition hover:border-gov-teal hover:bg-teal-50/30"
                  >
                    <div>
                      <p className="font-mono text-sm font-bold text-gov-navy">
                        {app.applicationNumber}
                      </p>
                      <p className="text-xs text-slate-600">{app.service.nameTh}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        ขั้นตอนปัจจุบัน: ลำดับที่ {app.currentStepOrder} • ค่าธรรมเนียม{" "}
                        {Number(app.calculatedFeeBaht).toLocaleString("th-TH", {
                          minimumFractionDigits: 2,
                        })}{" "}
                        บาท
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          app.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : app.status === "REVISION_REQUIRED"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {APPLICATION_STATUS_LABELS_TH[app.status]}
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent Notifications Sidebar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-gov-navy">
              <Bell className="h-4 w-4 text-gov-gold" />
              ประวัติการแจ้งเตือนล่าสุด
            </h2>
            <Smartphone className="h-4 w-4 text-slate-400" />
          </div>

          {notifications.length === 0 ? (
            <p className="mt-6 text-center text-xs text-slate-500">ยังไม่มีข้อความแจ้งเตือนใหม่</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-semibold text-gov-teal">{n.channel}</span>
                    <span>{n.createdAt.toLocaleString("th-TH")}</span>
                  </div>
                  <p className="mt-1 font-bold text-slate-800">{n.title}</p>
                  <p className="mt-0.5 text-slate-600">{n.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
