import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSignature,
  Inbox,
  Lock,
  MapPin,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES, ROLE_LABELS_TH, canOfficerActOnStep } from "@/modules/auth/rbac";
import { APPLICATION_STATUS_LABELS_TH } from "@/modules/workflow/workflow.schemas";
import { computeStepSlaStatus } from "@/modules/workflow/workflow-engine";

export default async function OfficerBackOfficePage() {
  const session = await getCurrentSession();
  if (!session || !OFFICER_PORTAL_ROLES.includes(session.role)) {
    redirect("/login?tab=staff");
  }

  const [officer, workflow, incomingApplications] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      include: { department: true },
    }),
    prisma.workflowDefinition.findUnique({
      where: { code: "WF_BUILDING_PERMIT_A1" },
      include: {
        steps: { orderBy: { stepOrder: "asc" } },
      },
    }),
    prisma.serviceApplication.findMany({
      orderBy: { updatedAt: "desc" },
      take: 40,
      include: {
        service: { select: { nameTh: true } },
        applicant: { select: { fullNameTh: true } },
        buildingDetail: true,
        workflow: {
          include: { steps: { orderBy: { stepOrder: "asc" } } },
        },
        stepHistories: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        documents: {
          include: {
            markups: { select: { id: true, isResolved: true } },
          },
        },
      },
    }),
  ]);

  if (!officer) {
    redirect("/api/v1/auth/logout?tab=staff");
  }

  const now = new Date();
  const enrichedApplications = incomingApplications.map((app) => {
    const activeStep = app.workflow.steps.find((s) => s.stepOrder === app.currentStepOrder);
    const enteredAt = app.stepHistories[0]?.createdAt ?? app.submittedAt ?? app.createdAt;
    const sla = computeStepSlaStatus({
      stepEnteredAt: enteredAt,
      slaHours: activeStep?.slaHours ?? 24,
      now,
    });
    const isActionable =
      app.status === "SUBMITTED" ||
      app.status === "IN_REVIEW" ||
      app.status === "PENDING_SIGNATURE";
    const isMyTurn = isActionable && activeStep ? canOfficerActOnStep(session, activeStep) : false;
    const totalMarkups = app.documents.reduce((sum, d) => sum + d.markups.length, 0);
    const unresolvedMarkups = app.documents.reduce(
      (sum, d) => sum + d.markups.filter((m) => !m.isResolved).length,
      0,
    );

    return {
      ...app,
      activeStep,
      sla,
      isActionable,
      isMyTurn,
      totalMarkups,
      unresolvedMarkups,
    };
  });

  const myPendingQueue = enrichedApplications.filter((a) => a.isMyTurn);
  const mySlaWarningCount = myPendingQueue.filter(
    (a) => a.sla.state === "DUE_SOON" || a.sla.state === "OVERDUE",
  ).length;
  const waitingCitizenRevisionCount = enrichedApplications.filter(
    (a) => a.status === "REVISION_REQUIRED",
  ).length;
  const approvedCount = enrichedApplications.filter((a) => a.status === "APPROVED").length;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Officer RBAC Identity Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gov-navy/10 px-3 py-1 text-xs font-bold text-gov-navy">
              <BadgeCheck className="h-4 w-4 text-gov-teal" />
              ระบบปฏิบัติงานเจ้าหน้าที่ (Officer Back-Office Portal)
            </span>
            <h1 className="mt-2 text-2xl font-bold text-gov-navy">{officer.fullNameTh}</h1>
            <p className="mt-0.5 text-sm text-slate-600">
              ตำแหน่ง: <strong>{officer.positionTitle ?? ROLE_LABELS_TH[officer.role]}</strong> •
              สังกัด: <strong>{officer.department?.nameTh ?? "ส่วนกลาง"}</strong>
            </p>
          </div>

          <div
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs ${
              officer.canSignPermit
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <FileSignature className="h-5 w-5 shrink-0 text-gov-gold" />
            <div>
              <p className="font-bold">
                สิทธิ์ลงลายมือชื่อดิจิทัล (e-Signature ใบ อ.1):{" "}
                {officer.canSignPermit ? "มีอำนาจลงนามอนุมัติ" : "ผู้ตรวจพิจารณา/กลั่นกรอง"}
              </p>
              <p className="text-[11px] opacity-80">RBAC Role: {officer.role}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Officer SLA & Workload KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">งานค้างในขั้นตอนของคุณ</p>
          <p className="mt-2 text-3xl font-bold text-gov-teal">{myPendingQueue.length}</p>
          <p className="mt-1 text-xs text-slate-500">รอตรวจแบบแปลนและบันทึกความเห็น</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">งานใกล้ครบ / เกินกำหนด SLA</p>
          <p
            className={`mt-2 text-3xl font-bold ${
              mySlaWarningCount > 0 ? "text-rose-600" : "text-slate-800"
            }`}
          >
            {mySlaWarningCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">เตือนเมื่อใช้เวลาเกิน 75% ของ SLA</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">รอผู้ยื่นคำขอส่งเอกสารแก้ไข</p>
          <p className="mt-2 text-3xl font-bold text-amber-600">{waitingCitizenRevisionCount}</p>
          <p className="mt-1 text-xs text-slate-500">ส่งคืนพร้อมหมุดจุดแก้ไขแล้ว</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">คำขอที่อนุมัติเสร็จสมบูรณ์</p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">{approvedCount}</p>
          <p className="mt-1 text-xs text-slate-500">จากทั้งหมด {enrichedApplications.length} แฟ้ม</p>
        </div>
      </div>

      {/* Pending Tasks Inbox for this Officer */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Inbox className="h-5 w-5 text-gov-teal" />
            <h2 className="text-lg font-bold text-gov-navy">
              กล่องงานค้างในขั้นตอนของคุณ (Pending Tasks: {myPendingQueue.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            คลิกที่แฟ้มคำขอเพื่อเปิดกระดานปักหมุดตรวจแบบแปลน (Digital Review &amp; Markup)
          </span>
        </div>

        {myPendingQueue.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-sm text-slate-500">
            ไม่มีแฟ้มคำขอค้างในขั้นตอนความรับผิดชอบของตำแหน่งนี้ในขณะนี้
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {myPendingQueue.map((app) => (
              <Link
                key={app.id}
                href={`/officer/applications/${app.id}`}
                prefetch={false}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-200 bg-teal-50/30 p-4 transition hover:border-gov-teal hover:bg-teal-50/70"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-sm font-bold text-gov-navy">
                      {app.applicationNumber}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        app.sla.state === "OVERDUE"
                          ? "bg-rose-100 text-rose-800"
                          : app.sla.state === "DUE_SOON"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {app.sla.state === "OVERDUE" ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      {app.sla.labelTh}
                    </span>
                    {app.totalMarkups > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                        <MapPin className="h-3 w-3" />
                        หมุดสั่งแก้ {app.unresolvedMarkups}/{app.totalMarkups}
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-xs font-semibold text-slate-700">
                    ผู้ยื่นคำขอ: {app.applicant.fullNameTh} • {app.service.nameTh}
                  </p>
                  {app.buildingDetail && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      ขนาดอาคาร: {app.buildingDetail.floorsCount} ชั้น /{" "}
                      {Number(app.buildingDetail.totalAreaSqm).toLocaleString("th-TH")} ตร.ม. •
                      ค่าธรรมเนียม{" "}
                      {Number(app.calculatedFeeBaht).toLocaleString("th-TH", {
                        minimumFractionDigits: 2,
                      })}{" "}
                      บาท
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-xl bg-gov-teal px-3.5 py-2 text-xs font-bold text-white">
                    เปิดตรวจแบบแปลน &amp; พิจารณา
                  </span>
                  <ArrowRight className="h-4 w-4 text-gov-teal" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* All Municipal Applications Monitoring Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-gov-navy">
          ทะเบียนติดตามแฟ้มคำขอทั้งหมดในสายงาน อปท. ({enrichedApplications.length})
        </h2>
        {enrichedApplications.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">ยังไม่มีคำขอในระบบ</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">เลขที่คำขอ</th>
                  <th className="px-3 py-2.5">ผู้ยื่นคำขอ</th>
                  <th className="px-3 py-2.5">ขั้นตอนปัจจุบัน</th>
                  <th className="px-3 py-2.5">สถานะ</th>
                  <th className="px-3 py-2.5">การดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrichedApplications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/80">
                    <td className="px-3 py-2.5 font-mono font-bold text-gov-navy">
                      {app.applicationNumber}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{app.applicant.fullNameTh}</td>
                    <td className="px-3 py-2.5 text-slate-600">
                      ขั้นที่ {app.currentStepOrder}:{" "}
                      {app.activeStep ? ROLE_LABELS_TH[app.activeStep.requiredRole] : "-"}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                        {APPLICATION_STATUS_LABELS_TH[app.status]}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <Link
                        href={`/officer/applications/${app.id}`}
                        prefetch={false}
                        className="font-bold text-gov-teal hover:underline"
                      >
                        เปิดดูแฟ้มคำขอ →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live RBAC Workflow Authorization Matrix */}
      {workflow && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-gov-navy">{workflow.nameTh}</h2>
              <p className="text-xs text-slate-500">
                ระบบตรวจสอบสิทธิ์ RBAC ตามบทบาท สังกัดกอง/สำนัก และอำนาจลงนามโดยอัตโนมัติ
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              <ClipboardCheck className="h-4 w-4" />
              Version {workflow.version}
            </span>
          </div>

          <div className="mt-5 space-y-3">
            {workflow.steps.map((step) => {
              const isAuthorized = canOfficerActOnStep(session, step);
              return (
                <div
                  key={step.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 transition ${
                    isAuthorized
                      ? "border-gov-teal bg-teal-50/40 ring-1 ring-gov-teal/30"
                      : "border-slate-200 bg-slate-50/50 opacity-75"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        isAuthorized ? "bg-gov-teal text-white" : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {step.stepOrder}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-gov-navy">{step.nameTh}</p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        บทบาทที่กำหนด: <strong>{ROLE_LABELS_TH[step.requiredRole]}</strong> • สังกัด:{" "}
                        <code className="font-mono">{step.departmentCode ?? "ANY"}</code> • กรอบเวลา
                        SLA: {step.slaHours} ชั่วโมง
                      </p>
                    </div>
                  </div>

                  <div>
                    {isAuthorized ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-gov-teal px-3.5 py-1.5 text-xs font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        ขั้นตอนในความรับผิดชอบของคุณ
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-500">
                        <Lock className="h-3.5 w-3.5" />
                        จำกัดสิทธิ์เฉพาะตำแหน่งที่กำหนด
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
