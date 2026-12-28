import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSignature,
  Inbox,
  Lock,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES, ROLE_LABELS_TH, canOfficerActOnStep } from "@/modules/auth/rbac";
import { APPLICATION_STATUS_LABELS_TH } from "@/modules/workflow/workflow.schemas";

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
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        service: { select: { nameTh: true } },
        applicant: { select: { fullNameTh: true } },
        buildingDetail: true,
        workflow: {
          include: { steps: { orderBy: { stepOrder: "asc" } } },
        },
      },
    }),
  ]);

  if (!officer) {
    redirect("/api/v1/auth/logout?tab=staff");
  }

  const myPendingQueue = incomingApplications.filter((app) => {
    if (
      app.status !== "IN_REVIEW" &&
      app.status !== "SUBMITTED" &&
      app.status !== "PENDING_SIGNATURE"
    ) {
      return false;
    }
    const step = app.workflow.steps.find((s) => s.stepOrder === app.currentStepOrder);
    return step ? canOfficerActOnStep(session, step) : false;
  });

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

      {/* Pending Tasks Inbox for this Officer */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Inbox className="h-5 w-5 text-gov-teal" />
            <h2 className="text-lg font-bold text-gov-navy">
              กล่องงานค้างในขั้นตอนของคุณ (Pending Tasks: {myPendingQueue.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            คำขอทั้งหมดในระบบ: {incomingApplications.length} รายการ
          </span>
        </div>

        {myPendingQueue.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-sm text-slate-500">
            ยังไม่มีแฟ้มคำขอค้างในขั้นตอนความรับผิดชอบของตำแหน่งนี้
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {myPendingQueue.map((app) => (
              <Link
                key={app.id}
                href={`/citizen/applications/${app.id}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-200 bg-teal-50/30 p-4 transition hover:border-gov-teal hover:bg-teal-50/70"
              >
                <div>
                  <p className="font-mono text-sm font-bold text-gov-navy">
                    {app.applicationNumber}
                  </p>
                  <p className="text-xs font-semibold text-slate-700">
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
                  <span className="rounded-full bg-gov-teal px-3 py-1 text-xs font-bold text-white">
                    {APPLICATION_STATUS_LABELS_TH[app.status]}
                  </span>
                  <ArrowRight className="h-4 w-4 text-gov-teal" />
                </div>
              </Link>
            ))}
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

          <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <Clock className="h-4 w-4 text-gov-gold" />
            ใน Phase 3 เจ้าหน้าที่จะมีเครื่องมือปักหมุดตรวจแบบแปลน PDF (Digital Markup)
            และกดอนุมัติส่งต่อหรือส่งคืนแก้ไขจากหน้าจอนี้โดยตรง
          </div>
        </div>
      )}
    </div>
  );
}
