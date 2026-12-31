import { ApplicationStatus, StepActionType, type RoleCode } from "@prisma/client";
import { canOfficerActOnStep } from "@/modules/auth/rbac";
import type { SessionUser } from "@/modules/auth/session";

export type SlaHealthState = "ON_TRACK" | "DUE_SOON" | "OVERDUE";

export interface StepSlaEvaluation {
  state: SlaHealthState;
  slaHours: number;
  elapsedHours: number;
  remainingHours: number;
  percentUsed: number;
  deadlineAt: Date;
  labelTh: string;
}

/**
 * Evaluates SLA compliance for an active workflow step.
 * - ON_TRACK: < 75% of SLA consumed
 * - DUE_SOON: >= 75% and <= 100% of SLA consumed
 * - OVERDUE: > 100% of SLA consumed
 */
export function computeStepSlaStatus(params: {
  stepEnteredAt: Date;
  slaHours: number;
  now?: Date;
}): StepSlaEvaluation {
  const now = params.now ?? new Date();
  const safeSlaHours = Math.max(1, params.slaHours);
  const elapsedMs = Math.max(0, now.getTime() - params.stepEnteredAt.getTime());
  const slaMs = safeSlaHours * 60 * 60 * 1000;

  const elapsedHours = Math.round((elapsedMs / (60 * 60 * 1000)) * 10) / 10;
  const remainingHours = Math.round(((slaMs - elapsedMs) / (60 * 60 * 1000)) * 10) / 10;
  const percentUsed = Math.round((elapsedMs / slaMs) * 100);
  const deadlineAt = new Date(params.stepEnteredAt.getTime() + slaMs);

  if (elapsedMs > slaMs) {
    return {
      state: "OVERDUE",
      slaHours: safeSlaHours,
      elapsedHours,
      remainingHours,
      percentUsed,
      deadlineAt,
      labelTh: `เกินกำหนด SLA ${Math.abs(remainingHours).toFixed(1)} ชม.`,
    };
  }

  if (percentUsed >= 75) {
    return {
      state: "DUE_SOON",
      slaHours: safeSlaHours,
      elapsedHours,
      remainingHours,
      percentUsed,
      deadlineAt,
      labelTh: `ใกล้ครบ SLA (เหลือ ${remainingHours.toFixed(1)} ชม.)`,
    };
  }

  return {
    state: "ON_TRACK",
    slaHours: safeSlaHours,
    elapsedHours,
    remainingHours,
    percentUsed,
    deadlineAt,
    labelTh: `อยู่ในเกณฑ์ SLA (เหลือ ${remainingHours.toFixed(1)} ชม.)`,
  };
}

export interface WorkflowStepNode {
  stepOrder: number;
  stepKey: string;
  nameTh: string;
  requiredRole: RoleCode;
  departmentCode: string | null;
  slaHours: number;
  allowReturnForRevision: boolean;
  requiresDigitalSignature: boolean;
}

export type OfficerDecisionType = "APPROVE_STEP" | "REQUEST_REVISION" | "REJECT";

export interface TransitionResolutionSuccess {
  ok: true;
  currentStep: WorkflowStepNode;
  nextStep: WorkflowStepNode | null;
  nextStepOrder: number;
  nextStatus: ApplicationStatus;
  historyAction: StepActionType;
  isFinalApproval: boolean;
}

export interface TransitionResolutionFailure {
  ok: false;
  errorCode: string;
  messageTh: string;
  httpStatus: number;
}

export type TransitionResolutionResult = TransitionResolutionSuccess | TransitionResolutionFailure;

const ACTIONABLE_STATUSES: readonly ApplicationStatus[] = [
  ApplicationStatus.SUBMITTED,
  ApplicationStatus.IN_REVIEW,
  ApplicationStatus.PENDING_SIGNATURE,
];

/**
 * Pure authoritative state machine enforcing municipal RBAC, signing authority,
 * and workflow step transitions.
 */
export function resolveOfficerWorkflowTransition(params: {
  session: SessionUser;
  currentStatus: ApplicationStatus;
  currentStepOrder: number;
  orderedSteps: WorkflowStepNode[];
  decision: OfficerDecisionType;
}): TransitionResolutionResult {
  if (!ACTIONABLE_STATUSES.includes(params.currentStatus)) {
    return {
      ok: false,
      errorCode: "APPLICATION_NOT_ACTIONABLE",
      messageTh: "คำขอนี้ไม่ได้อยู่ในสถานะที่รอเจ้าหน้าที่พิจารณา (อาจอนุมัติแล้ว หรืออยู่ระหว่างรอประชาชนแก้ไข)",
      httpStatus: 409,
    };
  }

  const sortedSteps = [...params.orderedSteps].sort((a, b) => a.stepOrder - b.stepOrder);
  const currentStep = sortedSteps.find((s) => s.stepOrder === params.currentStepOrder);

  if (!currentStep) {
    return {
      ok: false,
      errorCode: "WORKFLOW_STEP_NOT_FOUND",
      messageTh: "ไม่พบข้อมูลขั้นตอนการพิจารณาปัจจุบันใน Workflow",
      httpStatus: 400,
    };
  }

  if (!canOfficerActOnStep(params.session, currentStep)) {
    return {
      ok: false,
      errorCode: "FORBIDDEN_STEP_AUTHORITY",
      messageTh: "ตำแหน่ง สังกัด หรือสิทธิ์ลงนามของคุณไม่มีอำนาจพิจารณาอนุมัติในขั้นตอนนี้ตามระเบียบ RBAC",
      httpStatus: 403,
    };
  }

  if (params.decision === "REQUEST_REVISION") {
    if (!currentStep.allowReturnForRevision) {
      return {
        ok: false,
        errorCode: "REVISION_NOT_ALLOWED_AT_STEP",
        messageTh: "ขั้นตอนนี้ไม่อนุญาตให้ตีกลับแก้ไขโดยตรง",
        httpStatus: 422,
      };
    }
    return {
      ok: true,
      currentStep,
      nextStep: currentStep,
      nextStepOrder: currentStep.stepOrder,
      nextStatus: ApplicationStatus.REVISION_REQUIRED,
      historyAction: StepActionType.REQUEST_REVISION,
      isFinalApproval: false,
    };
  }

  if (params.decision === "REJECT") {
    return {
      ok: true,
      currentStep,
      nextStep: null,
      nextStepOrder: currentStep.stepOrder,
      nextStatus: ApplicationStatus.REJECTED,
      historyAction: StepActionType.REJECT,
      isFinalApproval: false,
    };
  }

  // decision === "APPROVE_STEP"
  const nextStep = sortedSteps.find((s) => s.stepOrder > currentStep.stepOrder) ?? null;

  if (!nextStep) {
    return {
      ok: true,
      currentStep,
      nextStep: null,
      nextStepOrder: currentStep.stepOrder,
      nextStatus: ApplicationStatus.APPROVED,
      historyAction: currentStep.requiresDigitalSignature
        ? StepActionType.SIGN_APPROVE
        : StepActionType.APPROVE_STEP,
      isFinalApproval: true,
    };
  }

  return {
    ok: true,
    currentStep,
    nextStep,
    nextStepOrder: nextStep.stepOrder,
    nextStatus: nextStep.requiresDigitalSignature
      ? ApplicationStatus.PENDING_SIGNATURE
      : ApplicationStatus.IN_REVIEW,
    historyAction: StepActionType.APPROVE_STEP,
    isFinalApproval: false,
  };
}
