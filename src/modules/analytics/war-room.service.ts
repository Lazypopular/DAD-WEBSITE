import type { ApplicationStatus, PermitWorkType, RoleCode } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ROLE_LABELS_TH } from "@/modules/auth/rbac";
import { PERMIT_WORK_TYPE_LABELS_TH } from "@/modules/building-permit/fee-calculator";
import { APPLICATION_STATUS_LABELS_TH } from "@/modules/workflow/workflow.schemas";
import { computeStepSlaStatus } from "@/modules/workflow/workflow-engine";

export interface WarRoomStatusStat {
  status: ApplicationStatus;
  labelTh: string;
  count: number;
  percentage: number;
}

export interface WarRoomWorkTypeStat {
  workType: PermitWorkType;
  labelTh: string;
  count: number;
  totalAreaSqm: number;
}

export interface WarRoomStepBottleneck {
  stepOrder: number;
  stepNameTh: string;
  responsibleRole: RoleCode;
  responsibleRoleLabelTh: string;
  slaHours: number;
  activeCount: number;
  dueSoonCount: number;
  overdueCount: number;
}

export interface ExecutiveWarRoomMetrics {
  totalApplications: number;
  approvedCount: number;
  inProgressCount: number;
  revisionRequiredCount: number;
  rejectedCount: number;
  issuedPermitsCount: number;
  approvalRatePercent: number;
  totalFeeRevenueBaht: number;
  slaAtRiskOrOverdueCount: number;
  avgCompletionHours: number | null;
  statusBreakdown: WarRoomStatusStat[];
  workTypeBreakdown: WarRoomWorkTypeStat[];
  stepBottlenecks: WarRoomStepBottleneck[];
  recentIssuedPermits: Array<{
    id: string;
    permitNumber: string;
    applicationNumber: string;
    applicantNameTh: string;
    signerNameTh: string;
    verificationToken: string;
    issuedAt: Date;
    isRevoked: boolean;
  }>;
}

/**
 * Computes aggregated executive KPIs, SLA health, workflow bottlenecks, and permit issuance metrics.
 */
export async function getExecutiveWarRoomMetrics(
  now = new Date(),
): Promise<ExecutiveWarRoomMetrics> {
  const [applications, primaryWorkflow, recentPermits] = await Promise.all([
    prisma.serviceApplication.findMany({
      include: {
        buildingDetail: true,
        workflow: {
          include: { steps: { orderBy: { stepOrder: "asc" } } },
        },
        stepHistories: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    }),
    prisma.workflowDefinition.findUnique({
      where: { code: "WF_BUILDING_PERMIT_A1" },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    }),
    prisma.issuedPermit.findMany({
      orderBy: { issuedAt: "desc" },
      take: 10,
      include: {
        application: {
          select: {
            applicationNumber: true,
            applicant: { select: { fullNameTh: true } },
          },
        },
        signedBy: { select: { fullNameTh: true } },
      },
    }),
  ]);

  const totalApplications = applications.length;
  let approvedCount = 0;
  let inProgressCount = 0;
  let revisionRequiredCount = 0;
  let rejectedCount = 0;
  let totalFeeRevenueBaht = 0;
  let slaAtRiskOrOverdueCount = 0;

  let completedDurationSumHours = 0;
  let completedDurationCount = 0;

  const statusCounter = new Map<ApplicationStatus, number>();
  const workTypeMap = new Map<PermitWorkType, { count: number; totalAreaSqm: number }>();
  const stepLoadMap = new Map<
    number,
    { activeCount: number; dueSoonCount: number; overdueCount: number }
  >();

  for (const app of applications) {
    statusCounter.set(app.status, (statusCounter.get(app.status) ?? 0) + 1);
    totalFeeRevenueBaht += Number(app.calculatedFeeBaht);

    if (app.status === "APPROVED") {
      approvedCount += 1;
      if (app.submittedAt && app.completedAt) {
        const hrs = (app.completedAt.getTime() - app.submittedAt.getTime()) / (60 * 60 * 1000);
        if (hrs >= 0) {
          completedDurationSumHours += hrs;
          completedDurationCount += 1;
        }
      }
    } else if (app.status === "REVISION_REQUIRED") {
      revisionRequiredCount += 1;
    } else if (app.status === "REJECTED") {
      rejectedCount += 1;
    } else if (
      app.status === "SUBMITTED" ||
      app.status === "IN_REVIEW" ||
      app.status === "PENDING_SIGNATURE"
    ) {
      inProgressCount += 1;

      const step = app.workflow.steps.find((s) => s.stepOrder === app.currentStepOrder);
      const enteredAt = app.stepHistories[0]?.createdAt ?? app.submittedAt ?? app.createdAt;
      const sla = computeStepSlaStatus({
        stepEnteredAt: enteredAt,
        slaHours: step?.slaHours ?? 24,
        now,
      });

      const currentLoad = stepLoadMap.get(app.currentStepOrder) ?? {
        activeCount: 0,
        dueSoonCount: 0,
        overdueCount: 0,
      };
      currentLoad.activeCount += 1;
      if (sla.state === "DUE_SOON") {
        currentLoad.dueSoonCount += 1;
        slaAtRiskOrOverdueCount += 1;
      } else if (sla.state === "OVERDUE") {
        currentLoad.overdueCount += 1;
        slaAtRiskOrOverdueCount += 1;
      }
      stepLoadMap.set(app.currentStepOrder, currentLoad);
    }

    if (app.buildingDetail) {
      const wt = app.buildingDetail.workType;
      const prev = workTypeMap.get(wt) ?? { count: 0, totalAreaSqm: 0 };
      prev.count += 1;
      prev.totalAreaSqm += Number(app.buildingDetail.totalAreaSqm);
      workTypeMap.set(wt, prev);
    }
  }

  const decidedTotal = approvedCount + rejectedCount;
  const approvalRatePercent =
    decidedTotal > 0 ? Math.round((approvedCount / decidedTotal) * 1000) / 10 : 100;

  const avgCompletionHours =
    completedDurationCount > 0
      ? Math.round((completedDurationSumHours / completedDurationCount) * 10) / 10
      : null;

  const orderedStatuses: ApplicationStatus[] = [
    "IN_REVIEW",
    "PENDING_SIGNATURE",
    "REVISION_REQUIRED",
    "APPROVED",
    "REJECTED",
  ];

  const statusBreakdown: WarRoomStatusStat[] = orderedStatuses.map((status) => {
    const count = statusCounter.get(status) ?? 0;
    return {
      status,
      labelTh: APPLICATION_STATUS_LABELS_TH[status],
      count,
      percentage: totalApplications > 0 ? Math.round((count / totalApplications) * 100) : 0,
    };
  });

  const allWorkTypes: PermitWorkType[] = [
    "CONSTRUCTION",
    "MODIFICATION",
    "DEMOLITION",
    "RELOCATION",
    "CHANGE_OF_USE",
  ];
  const workTypeBreakdown: WarRoomWorkTypeStat[] = allWorkTypes.map((wt) => {
    const entry = workTypeMap.get(wt) ?? { count: 0, totalAreaSqm: 0 };
    return {
      workType: wt,
      labelTh: PERMIT_WORK_TYPE_LABELS_TH[wt],
      count: entry.count,
      totalAreaSqm: Math.round(entry.totalAreaSqm * 100) / 100,
    };
  });

  const stepBottlenecks: WarRoomStepBottleneck[] = (primaryWorkflow?.steps ?? []).map((step) => {
    const load = stepLoadMap.get(step.stepOrder) ?? {
      activeCount: 0,
      dueSoonCount: 0,
      overdueCount: 0,
    };
    return {
      stepOrder: step.stepOrder,
      stepNameTh: step.nameTh,
      responsibleRole: step.requiredRole,
      responsibleRoleLabelTh: ROLE_LABELS_TH[step.requiredRole],
      slaHours: step.slaHours,
      activeCount: load.activeCount,
      dueSoonCount: load.dueSoonCount,
      overdueCount: load.overdueCount,
    };
  });

  const issuedPermitsCount = await prisma.issuedPermit.count();

  return {
    totalApplications,
    approvedCount,
    inProgressCount,
    revisionRequiredCount,
    rejectedCount,
    issuedPermitsCount,
    approvalRatePercent,
    totalFeeRevenueBaht: Math.round(totalFeeRevenueBaht * 100) / 100,
    slaAtRiskOrOverdueCount,
    avgCompletionHours,
    statusBreakdown,
    workTypeBreakdown,
    stepBottlenecks,
    recentIssuedPermits: recentPermits.map((p) => ({
      id: p.id,
      permitNumber: p.permitNumber,
      applicationNumber: p.application.applicationNumber,
      applicantNameTh: p.application.applicant.fullNameTh,
      signerNameTh: p.signedBy.fullNameTh,
      verificationToken: p.verificationToken,
      issuedAt: p.issuedAt,
      isRevoked: p.isRevoked,
    })),
  };
}
