import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Clock, MapPin, User } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES, ROLE_LABELS_TH, canOfficerActOnStep } from "@/modules/auth/rbac";
import {
  BUILDING_USAGE_LABELS_TH,
  PERMIT_WORK_TYPE_LABELS_TH,
  type BuildingUsageCategory,
} from "@/modules/building-permit/fee-calculator";
import {
  APPLICATION_STATUS_LABELS_TH,
  LAND_DEED_TYPE_LABELS_TH,
} from "@/modules/workflow/workflow.schemas";
import { computeStepSlaStatus } from "@/modules/workflow/workflow-engine";
import { BlueprintMarkupWorkspace } from "@/components/officer/BlueprintMarkupWorkspace";
import { OfficerDecisionPanel } from "@/components/officer/OfficerDecisionPanel";
import { IssuedPermitCard } from "@/components/license/IssuedPermitCard";

export default async function OfficerApplicationReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentSession();
  if (!session || !OFFICER_PORTAL_ROLES.includes(session.role)) {
    redirect("/login?tab=staff");
  }

  const activeOfficer = await prisma.user.findFirst({
    where: { id: session.userId, isActive: true },
    select: { id: true },
  });
  if (!activeOfficer) {
    redirect("/api/v1/auth/logout?tab=staff");
  }

  const { id } = await params;
  const app = await prisma.serviceApplication.findUnique({
    where: { id },
    include: {
      service: true,
      buildingDetail: true,
      applicant: {
        select: {
          id: true,
          fullNameTh: true,
          accountType: true,
          phoneMasked: true,
          email: true,
        },
      },
      workflow: {
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      },
      documents: {
        orderBy: { createdAt: "asc" },
        include: {
          markups: {
            orderBy: { createdAt: "asc" },
            include: {
              author: { select: { fullNameTh: true, positionTitle: true } },
            },
          },
        },
      },
      stepHistories: {
        orderBy: { createdAt: "asc" },
        include: {
          actor: { select: { fullNameTh: true, role: true, positionTitle: true } },
        },
      },
      issuedPermit: true,
    },
  });

  if (!app) {
    notFound();
  }

  const orderedSteps = app.workflow.steps;
  const currentStep =
    orderedSteps.find((s) => s.stepOrder === app.currentStepOrder) ?? orderedSteps[0];
  const lastStep = orderedSteps[orderedSteps.length - 1];
  const latestHistory = app.stepHistories[app.stepHistories.length - 1];
  const stepEnteredAt = latestHistory?.createdAt ?? app.submittedAt ?? app.createdAt;

  const slaEval = computeStepSlaStatus({
    stepEnteredAt,
    slaHours: currentStep?.slaHours ?? 24,
  });

  const isApplicationActionable =
    app.status === "SUBMITTED" || app.status === "IN_REVIEW" || app.status === "PENDING_SIGNATURE";

  const isAuthorizedToAct = currentStep ? canOfficerActOnStep(session, currentStep) : false;

  const unresolvedMarkupsCount = app.documents.reduce(
    (acc, d) => acc + d.markups.filter((m) => !m.isResolved).length,
    0,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/officer"
          prefetch={false}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-gov-navy"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับสู่กล่องงานเจ้าหน้าที่ อปท.
        </Link>

        <span className="rounded-full bg-gov-navy px-3.5 py-1 text-xs font-bold text-gov-gold">
          ผู้ปฏิบัติงาน: {session.fullNameTh} ({ROLE_LABELS_TH[session.role]})
        </span>
      </div>

      {/* Application Summary Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-md bg-gov-navy/10 px-2.5 py-1 font-mono text-xs font-bold text-gov-navy">
              แฟ้มคำขอเลขที่: {app.applicationNumber}
            </span>
            <h1 className="mt-2 text-2xl font-bold text-gov-navy">{app.service.nameTh}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <User className="h-3.5 w-3.5 text-gov-teal" />
              ผู้ยื่นคำขอ: <strong>{app.applicant.fullNameTh}</strong> • ติดต่อ:{" "}
              <span className="font-mono">{app.applicant.phoneMasked ?? "-"}</span> • ยื่นเมื่อ:{" "}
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
              ค่าธรรมเนียมคำนวณตามกฎกระทรวง:{" "}
              <strong className="text-sm text-gov-navy">
                {Number(app.calculatedFeeBaht).toLocaleString("th-TH", {
                  minimumFractionDigits: 2,
                })}{" "}
                บาท
              </strong>
            </p>
          </div>
        </div>

        {/* 5-Step Progress Strip */}
        <div className="mt-5 grid gap-2.5 border-t border-slate-100 pt-5 md:grid-cols-5">
          {orderedSteps.map((step) => {
            const isDone = app.status === "APPROVED" || step.stepOrder < app.currentStepOrder;
            const isCurrent =
              app.status !== "APPROVED" &&
              app.status !== "REJECTED" &&
              step.stepOrder === app.currentStepOrder;

            return (
              <div
                key={step.id}
                className={`rounded-xl border p-3 text-xs ${
                  isDone
                    ? "border-emerald-200 bg-emerald-50/70"
                    : isCurrent
                      ? "border-gov-teal bg-teal-50 ring-2 ring-gov-teal/30"
                      : "border-slate-200 bg-slate-50/60 opacity-70"
                }`}
              >
                <div className="flex items-center justify-between font-bold text-gov-navy">
                  <span>ขั้นที่ {step.stepOrder}</span>
                  <span className="text-[10px] text-slate-500">SLA {step.slaHours} ชม.</span>
                </div>
                <p className="mt-1 font-semibold text-slate-800">
                  {ROLE_LABELS_TH[step.requiredRole]}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Issued Digital Permit A.1 (PDF + QR Verification or Retroactive Issuance) */}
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

      {/* Officer Workflow Decision Panel */}
      {currentStep && (
        <OfficerDecisionPanel
          applicationId={app.id}
          currentStepOrder={currentStep.stepOrder}
          currentStepNameTh={currentStep.nameTh}
          requiredRoleLabelTh={ROLE_LABELS_TH[currentStep.requiredRole]}
          allowReturnForRevision={currentStep.allowReturnForRevision}
          requiresDigitalSignature={currentStep.requiresDigitalSignature}
          isFinalStep={lastStep?.stepOrder === currentStep.stepOrder}
          isAuthorizedToAct={isAuthorizedToAct}
          isApplicationActionable={isApplicationActionable}
          unresolvedMarkupsCount={unresolvedMarkupsCount}
          slaState={slaEval.state}
          slaLabelTh={slaEval.labelTh}
        />
      )}

      {/* Interactive Blueprint PDF & Document Markup Workspace */}
      <BlueprintMarkupWorkspace
        canEditMarkups={isApplicationActionable}
        documents={app.documents.map((doc) => ({
          id: doc.id,
          documentCategory: doc.documentCategory,
          originalFileName: doc.originalFileName,
          mimeType: doc.mimeType,
          fileSizeBytes: doc.fileSizeBytes,
          markups: doc.markups.map((m) => ({
            id: m.id,
            pageNumber: m.pageNumber,
            posXPercent: Number(m.posXPercent),
            posYPercent: Number(m.posYPercent),
            comment: m.comment,
            isResolved: m.isResolved,
            createdAtIso: m.createdAt.toISOString(),
            authorNameTh: m.author.fullNameTh,
            authorPosition: m.author.positionTitle,
          })),
        }))}
      />

      {/* Building Details & Step Audit History */}
      <div className="grid gap-6 lg:grid-cols-12">
        {app.buildingDetail && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            <h2 className="flex items-center gap-2 text-base font-bold text-gov-navy">
              <MapPin className="h-4 w-4 text-gov-teal" />
              ข้อมูลทางวิศวกรรมและเอกสารสิทธิ์ที่ดิน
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
                <dt className="text-slate-500">จำนวนชั้น / พื้นที่อาคารรวม</dt>
                <dd className="mt-0.5 font-bold text-slate-900">
                  {app.buildingDetail.floorsCount} ชั้น •{" "}
                  {Number(app.buildingDetail.totalAreaSqm).toLocaleString("th-TH")} ตร.ม.
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-slate-500">โฉนด / เอกสารสิทธิ์</dt>
                <dd className="mt-0.5 font-bold text-slate-900">
                  {LAND_DEED_TYPE_LABELS_TH[app.buildingDetail.landDeedType] ??
                    app.buildingDetail.landDeedType}{" "}
                  เลขที่ {app.buildingDetail.landDeedNumber}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-slate-500">เลขใบอนุญาตวิศวกร (กว.)</dt>
                <dd className="mt-0.5 font-bold text-slate-900">
                  {app.buildingDetail.engineerLicenseNo || "-"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-slate-500">เลขใบอนุญาตสถาปนิก (กส.)</dt>
                <dd className="mt-0.5 font-bold text-slate-900">
                  {app.buildingDetail.architectLicenseNo || "-"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 sm:col-span-2">
                <dt className="text-slate-500">สถานที่ตั้งอาคาร</dt>
                <dd className="mt-0.5 font-bold text-slate-900">
                  {app.buildingDetail.locationAddress} ต.{app.buildingDetail.locationSubdistrict} อ.
                  {app.buildingDetail.locationDistrict} จ.{app.buildingDetail.locationProvince}
                </dd>
              </div>
            </dl>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="text-base font-bold text-gov-navy">บันทึกการส่งต่อและข้อสั่งการย้อนหลัง</h2>
          <ol className="mt-4 space-y-4 border-l-2 border-gov-teal/30 pl-4">
            {app.stepHistories.map((h) => (
              <li key={h.id} className="relative text-xs">
                <span className="absolute -left-[21px] top-1 flex h-3 w-3 rounded-full bg-gov-teal ring-4 ring-white" />
                <p className="font-mono text-[11px] text-slate-400">
                  {h.createdAt.toLocaleString("th-TH")}
                </p>
                <p className="mt-0.5 font-bold text-gov-navy">
                  ขั้นที่ {h.stepOrder}: {h.stepNameTh}
                </p>
                <p className="mt-0.5 text-slate-600">
                  โดย <strong>{h.actor.fullNameTh}</strong> ({h.action})
                </p>
                {h.comment && (
                  <p className="mt-1 rounded-lg bg-slate-50 p-2 text-slate-700">“{h.comment}”</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
