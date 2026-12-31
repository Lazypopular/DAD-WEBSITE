import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES, ROLE_LABELS_TH } from "@/modules/auth/rbac";
import {
  BUILDING_USAGE_LABELS_TH,
  DOCUMENT_CATEGORY_LABELS_TH,
  PERMIT_WORK_TYPE_LABELS_TH,
  type BuildingUsageCategory,
} from "@/modules/building-permit/fee-calculator";
import {
  APPLICATION_STATUS_LABELS_TH,
  LAND_DEED_TYPE_LABELS_TH,
} from "@/modules/workflow/workflow.schemas";
import { RevisionResubmitBox } from "@/components/citizen/RevisionResubmitBox";
import { IssuedPermitCard } from "@/components/license/IssuedPermitCard";

export default async function ApplicationTrackingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const { id } = await params;
  const app = await prisma.serviceApplication.findUnique({
    where: { id },
    include: {
      service: true,
      buildingDetail: true,
      applicant: { select: { id: true, fullNameTh: true } },
      workflow: {
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      },
      documents: {
        orderBy: { createdAt: "asc" },
        include: {
          markups: {
            orderBy: { createdAt: "asc" },
            include: { author: { select: { fullNameTh: true, positionTitle: true } } },
          },
        },
      },
      stepHistories: {
        orderBy: { createdAt: "asc" },
        include: { actor: { select: { fullNameTh: true, role: true, positionTitle: true } } },
      },
      issuedPermit: true,
    },
  });

  if (!app) {
    notFound();
  }

  const isOwner = app.applicantId === session.userId;
  const isOfficer = OFFICER_PORTAL_ROLES.includes(session.role);
  if (!isOwner && !isOfficer) {
    redirect("/citizen");
  }

  const customFieldsObj =
    app.formDataJson && typeof app.formDataJson === "object" && "customFields" in app.formDataJson
      ? ((app.formDataJson as { customFields?: Record<string, unknown> }).customFields ?? {})
      : {};

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <Link
          href={isOfficer && !isOwner ? "/officer" : "/citizen"}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-gov-navy"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับหน้าแดชบอร์ด
        </Link>
      </div>

      {/* Header Status Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-md bg-gov-navy/10 px-2.5 py-1 font-mono text-xs font-bold text-gov-navy">
              เลขที่คำขอ: {app.applicationNumber}
            </span>
            <h1 className="mt-2 text-2xl font-bold text-gov-navy">{app.service.nameTh}</h1>
            <p className="mt-1 text-xs text-slate-500">
              ผู้ยื่นคำขอ: <strong>{app.applicant.fullNameTh}</strong> • ยื่นเมื่อ:{" "}
              {app.submittedAt ? app.submittedAt.toLocaleString("th-TH") : "-"}
            </p>
          </div>

          <div className="text-right">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                app.status === "APPROVED"
                  ? "bg-emerald-100 text-emerald-800"
                  : app.status === "REVISION_REQUIRED"
                    ? "bg-amber-100 text-amber-900"
                    : app.status === "REJECTED"
                      ? "bg-rose-100 text-rose-800"
                      : "bg-blue-100 text-blue-800"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {APPLICATION_STATUS_LABELS_TH[app.status]}
            </span>
            <p className="mt-2 text-xs text-slate-500">
              ค่าธรรมเนียมประเมินเบื้องต้น:{" "}
              <strong className="text-sm text-gov-navy">
                {Number(app.calculatedFeeBaht).toLocaleString("th-TH", {
                  minimumFractionDigits: 2,
                })}{" "}
                บาท
              </strong>
            </p>
          </div>
        </div>
      </div>

      {/* Issued Digital Permit A.1 (PDF + QR Verification) */}
      <IssuedPermitCard
        applicationId={app.id}
        applicationStatus={app.status}
        canGeneratePermit={session.canSignPermit || session.role === "SYSTEM_ADMIN"}
        permit={
          app.issuedPermit
            ? {
                id: app.issuedPermit.id,
                permitNumber: app.issuedPermit.permitNumber,
                documentSha256: app.issuedPermit.documentSha256,
                signerCertificateThumbprint: app.issuedPermit.signerCertificateThumbprint,
                verificationToken: app.issuedPermit.verificationToken,
                issuedAtIso: app.issuedPermit.issuedAt.toISOString(),
                expiresAtIso: app.issuedPermit.expiresAt.toISOString(),
              }
            : null
        }
      />

      {/* Revision Resubmit Box if sent back */}
      {isOwner && app.status === "REVISION_REQUIRED" && (
        <RevisionResubmitBox
          applicationId={app.id}
          currentAreaSqm={app.buildingDetail ? Number(app.buildingDetail.totalAreaSqm) : undefined}
        />
      )}

      {/* Real-time 5-Step Municipal Workflow Progress */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-gov-navy">
          สถานะการพิจารณาตามสายงาน อปท. (Real-Time Workflow Tracking)
        </h2>
        <div className="mt-5 grid gap-3 md:grid-cols-5">
          {app.workflow.steps.map((step) => {
            const isCompleted = app.status === "APPROVED" || step.stepOrder < app.currentStepOrder;
            const isCurrent =
              app.status !== "APPROVED" &&
              app.status !== "REJECTED" &&
              step.stepOrder === app.currentStepOrder;

            return (
              <div
                key={step.id}
                className={`rounded-xl border p-3.5 text-xs ${
                  isCompleted
                    ? "border-emerald-200 bg-emerald-50/70"
                    : isCurrent
                      ? "border-gov-teal bg-teal-50 ring-2 ring-gov-teal/30"
                      : "border-slate-200 bg-slate-50/60 opacity-70"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                      isCompleted
                        ? "bg-emerald-600 text-white"
                        : isCurrent
                          ? "bg-gov-teal text-white"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {isCompleted ? "✓" : step.stepOrder}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    SLA {step.slaHours} ชม.
                  </span>
                </div>
                <p className="mt-2 font-bold text-gov-navy">{ROLE_LABELS_TH[step.requiredRole]}</p>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{step.nameTh}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Building Details & Uploaded Documents */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {app.buildingDetail && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-gov-navy">
                <MapPin className="h-4 w-4 text-gov-teal" />
                รายละเอียดอาคารและสถานที่ก่อสร้าง
              </h2>
              <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-slate-500">ประเภทคำขอ</dt>
                  <dd className="mt-0.5 font-bold text-slate-900">
                    {PERMIT_WORK_TYPE_LABELS_TH[app.buildingDetail.workType]}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-slate-500">ลักษณะอาคาร</dt>
                  <dd className="mt-0.5 font-bold text-slate-900">
                    {BUILDING_USAGE_LABELS_TH[
                      app.buildingDetail.buildingUsageType as BuildingUsageCategory
                    ] ?? app.buildingDetail.buildingUsageType}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-slate-500">ขนาดและพื้นที่อาคารรวม</dt>
                  <dd className="mt-0.5 font-bold text-slate-900">
                    {app.buildingDetail.floorsCount} ชั้น •{" "}
                    {Number(app.buildingDetail.totalAreaSqm).toLocaleString("th-TH")} ตร.ม.
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-slate-500">เอกสารสิทธิ์ที่ดิน</dt>
                  <dd className="mt-0.5 font-bold text-slate-900">
                    {LAND_DEED_TYPE_LABELS_TH[app.buildingDetail.landDeedType] ??
                      app.buildingDetail.landDeedType}{" "}
                    เลขที่ {app.buildingDetail.landDeedNumber}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 sm:col-span-2">
                  <dt className="text-slate-500">สถานที่ตั้งอาคาร</dt>
                  <dd className="mt-0.5 font-bold text-slate-900">
                    {app.buildingDetail.locationAddress} ต.{app.buildingDetail.locationSubdistrict}{" "}
                    อ.{app.buildingDetail.locationDistrict} จ.{app.buildingDetail.locationProvince}
                  </dd>
                </div>
              </dl>

              {Object.keys(customFieldsObj).length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <p className="text-xs font-bold text-indigo-800">
                    ข้อมูลเพิ่มเติม (Form Builder Fields)
                  </p>
                  <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    {Object.entries(customFieldsObj).map(([k, v]) => (
                      <div key={k} className="rounded bg-indigo-50/50 px-3 py-2">
                        <span className="text-slate-500">{k}:</span>{" "}
                        <strong className="text-slate-800">{String(v)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Documents & Officer Markups */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-gov-navy">
              <FileCheck2 className="h-4 w-4 text-gov-teal" />
              ไฟล์เอกสารสิทธิ์และแบบแปลนแนบ ({app.documents.length})
            </h2>
            <ul className="mt-4 space-y-3">
              {app.documents.map((doc) => (
                <li
                  key={doc.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-gov-navy">{doc.originalFileName}</p>
                      <p className="text-[11px] text-slate-500">
                        {DOCUMENT_CATEGORY_LABELS_TH[doc.documentCategory] ?? doc.documentCategory}{" "}
                        • {(doc.fileSizeBytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <ShieldCheck className="h-3 w-3" />
                        {doc.virusScanStatus}
                      </span>
                      <a
                        href={`/api/v1/documents/${doc.id}/download`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-gov-navy px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        เปิดดูไฟล์
                      </a>
                    </div>
                  </div>

                  {doc.markups.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-amber-200 pt-2.5">
                      {doc.markups.map((m, pinIdx) => (
                        <div
                          key={m.id}
                          className={`flex items-start justify-between gap-2 rounded-lg p-2.5 ${
                            m.isResolved
                              ? "bg-emerald-50 text-emerald-950"
                              : "bg-amber-50 text-amber-950"
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <MessageSquareWarning className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                            <div>
                              <p className="font-semibold">
                                หมุด #{pinIdx + 1} (หน้า {m.pageNumber} • พิกัด {Number(m.posXPercent)}
                                %, {Number(m.posYPercent)}%): {m.comment}
                              </p>
                              <p className="text-[10px] opacity-80">
                                โดย {m.author.fullNameTh} ({m.author.positionTitle ?? "เจ้าหน้าที่"})
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              m.isResolved
                                ? "bg-emerald-200 text-emerald-900"
                                : "bg-rose-200 text-rose-900"
                            }`}
                          >
                            {m.isResolved ? "แก้ไขผ่านแล้ว" : "รอแก้ไข"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Step Action History Timeline */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-gov-navy">
              ประวัติการดำเนินการทุกขั้นตอน (Timeline)
            </h2>
            <ol className="mt-4 space-y-4 border-l-2 border-gov-teal/30 pl-4">
              {app.stepHistories.map((h) => (
                <li key={h.id} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1 flex h-3 w-3 rounded-full bg-gov-teal ring-4 ring-white" />
                  <p className="font-mono text-[11px] text-slate-400">
                    {h.createdAt.toLocaleString("th-TH")}
                  </p>
                  <p className="mt-0.5 font-bold text-gov-navy">
                    ขั้นตอนที่ {h.stepOrder}: {h.stepNameTh}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    ผู้ดำเนินการ: <strong>{h.actor.fullNameTh}</strong> ({h.action})
                  </p>
                  {h.comment && (
                    <p className="mt-1 rounded-lg bg-slate-50 p-2 text-slate-700">“{h.comment}”</p>
                  )}
                </li>
              ))}
            </ol>

            <div className="mt-6 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-[11px] text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ข้อมูลประวัติทุกขั้นตอนถูกบันทึกควบคู่กับตาราง AuditLog ตามมาตรฐาน พ.ร.บ. คอมพิวเตอร์ฯ
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
