import { describe, expect, it } from "vitest";
import { ApplicationStatus, StepActionType } from "@prisma/client";
import {
  computeStepSlaStatus,
  resolveOfficerWorkflowTransition,
  type WorkflowStepNode,
} from "@/modules/workflow/workflow-engine";
import {
  createDocumentMarkupSchema,
  officerWorkflowActionSchema,
} from "@/modules/workflow/workflow-action.schemas";
import type { SessionUser } from "@/modules/auth/session";

const MUNICIPAL_STEPS: WorkflowStepNode[] = [
  {
    stepOrder: 1,
    stepKey: "ENGINEER_INSPECTION",
    nameTh: "นายช่างผู้ตรวจแบบ",
    requiredRole: "ENGINEER_REVIEWER",
    departmentCode: "ENGINEERING",
    slaHours: 72,
    allowReturnForRevision: true,
    requiresDigitalSignature: false,
  },
  {
    stepOrder: 2,
    stepKey: "SECTION_HEAD_REVIEW",
    nameTh: "หัวหน้าฝ่ายควบคุมอาคาร",
    requiredRole: "SECTION_HEAD",
    departmentCode: "ENGINEERING",
    slaHours: 48,
    allowReturnForRevision: true,
    requiresDigitalSignature: false,
  },
  {
    stepOrder: 3,
    stepKey: "MAYOR_SIGN",
    nameTh: "นายก อปท. ลงนามใบ อ.1",
    requiredRole: "MAYOR_APPROVER",
    departmentCode: "EXECUTIVE",
    slaHours: 24,
    allowReturnForRevision: false,
    requiresDigitalSignature: true,
  },
];

const engineerSession: SessionUser = {
  userId: "seed_staff_engineer",
  accountType: "OFFICER",
  role: "ENGINEER_REVIEWER",
  departmentCode: "ENGINEERING",
  fullNameTh: "นายวิศรุต ตรวจแบบ",
  positionTitle: "นายช่างโยธา",
  canSignPermit: false,
};

const headSession: SessionUser = {
  userId: "seed_staff_head",
  accountType: "OFFICER",
  role: "SECTION_HEAD",
  departmentCode: "ENGINEERING",
  fullNameTh: "นางสาวศิริพร ควบคุมอาคาร",
  positionTitle: "หัวหน้าฝ่ายควบคุมอาคาร",
  canSignPermit: false,
};

const mayorSession: SessionUser = {
  userId: "seed_staff_mayor",
  accountType: "OFFICER",
  role: "MAYOR_APPROVER",
  departmentCode: "EXECUTIVE",
  fullNameTh: "นายธนากร พัฒนาเมือง",
  positionTitle: "นายกเทศมนตรี",
  canSignPermit: true,
};

describe("Phase 3 — SLA Health & Deadline Calculator", () => {
  it("classifies ON_TRACK (<75%), DUE_SOON (75%-100%), and OVERDUE (>100%) accurately", () => {
    const start = new Date("2026-12-30T00:00:00.000Z");

    const onTrack = computeStepSlaStatus({
      stepEnteredAt: start,
      slaHours: 48,
      now: new Date("2026-12-30T12:00:00.000Z"), // 12h / 48h = 25%
    });
    expect(onTrack.state).toBe("ON_TRACK");
    expect(onTrack.remainingHours).toBe(36);

    const dueSoon = computeStepSlaStatus({
      stepEnteredAt: start,
      slaHours: 48,
      now: new Date("2026-12-31T16:00:00.000Z"), // 40h / 48h = 83%
    });
    expect(dueSoon.state).toBe("DUE_SOON");
    expect(dueSoon.remainingHours).toBe(8);

    const overdue = computeStepSlaStatus({
      stepEnteredAt: start,
      slaHours: 48,
      now: new Date("2027-01-01T06:00:00.000Z"), // 54h / 48h = 113%
    });
    expect(overdue.state).toBe("OVERDUE");
    expect(overdue.remainingHours).toBe(-6);
  });
});

describe("Phase 3 — Municipal Workflow State Machine & RBAC Transitions", () => {
  it("advances across intermediate steps into PENDING_SIGNATURE and final SIGN_APPROVE", () => {
    // Step 1 -> Step 2 (IN_REVIEW)
    const r1 = resolveOfficerWorkflowTransition({
      session: engineerSession,
      currentStatus: ApplicationStatus.IN_REVIEW,
      currentStepOrder: 1,
      orderedSteps: MUNICIPAL_STEPS,
      decision: "APPROVE_STEP",
    });
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.nextStepOrder).toBe(2);
      expect(r1.nextStatus).toBe(ApplicationStatus.IN_REVIEW);
      expect(r1.isFinalApproval).toBe(false);
    }

    // Step 2 -> Step 3 (PENDING_SIGNATURE because Step 3 requiresDigitalSignature)
    const r2 = resolveOfficerWorkflowTransition({
      session: headSession,
      currentStatus: ApplicationStatus.IN_REVIEW,
      currentStepOrder: 2,
      orderedSteps: MUNICIPAL_STEPS,
      decision: "APPROVE_STEP",
    });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.nextStepOrder).toBe(3);
      expect(r2.nextStatus).toBe(ApplicationStatus.PENDING_SIGNATURE);
    }

    // Step 3 -> Final APPROVED with SIGN_APPROVE
    const r3 = resolveOfficerWorkflowTransition({
      session: mayorSession,
      currentStatus: ApplicationStatus.PENDING_SIGNATURE,
      currentStepOrder: 3,
      orderedSteps: MUNICIPAL_STEPS,
      decision: "APPROVE_STEP",
    });
    expect(r3.ok).toBe(true);
    if (r3.ok) {
      expect(r3.nextStatus).toBe(ApplicationStatus.APPROVED);
      expect(r3.historyAction).toBe(StepActionType.SIGN_APPROVE);
      expect(r3.isFinalApproval).toBe(true);
    }
  });

  it("enforces RBAC step ownership and allowReturnForRevision rules", () => {
    // Engineer cannot approve Step 2 (Section Head)
    const unauthorized = resolveOfficerWorkflowTransition({
      session: engineerSession,
      currentStatus: ApplicationStatus.IN_REVIEW,
      currentStepOrder: 2,
      orderedSteps: MUNICIPAL_STEPS,
      decision: "APPROVE_STEP",
    });
    expect(unauthorized.ok).toBe(false);
    if (!unauthorized.ok) {
      expect(unauthorized.httpStatus).toBe(403);
    }

    // Step 1 allows returning for revision
    const revOk = resolveOfficerWorkflowTransition({
      session: engineerSession,
      currentStatus: ApplicationStatus.IN_REVIEW,
      currentStepOrder: 1,
      orderedSteps: MUNICIPAL_STEPS,
      decision: "REQUEST_REVISION",
    });
    expect(revOk.ok).toBe(true);
    if (revOk.ok) {
      expect(revOk.nextStatus).toBe(ApplicationStatus.REVISION_REQUIRED);
      expect(revOk.nextStepOrder).toBe(1);
    }

    // Step 3 disallows returning for revision directly
    const revBlocked = resolveOfficerWorkflowTransition({
      session: mayorSession,
      currentStatus: ApplicationStatus.PENDING_SIGNATURE,
      currentStepOrder: 3,
      orderedSteps: MUNICIPAL_STEPS,
      decision: "REQUEST_REVISION",
    });
    expect(revBlocked.ok).toBe(false);
    if (!revBlocked.ok) {
      expect(revBlocked.errorCode).toBe("REVISION_NOT_ALLOWED_AT_STEP");
    }
  });

  it("validates officer comments and PDF pin coordinate bounds via Zod", () => {
    expect(
      officerWorkflowActionSchema.safeParse({
        decision: "REQUEST_REVISION",
        comment: "สั้น",
      }).success,
    ).toBe(false);

    expect(
      officerWorkflowActionSchema.safeParse({
        decision: "REQUEST_REVISION",
        comment: "กรุณาแก้ไขระยะร่นด้านข้างในผังบริเวณหน้าที่ 2",
      }).success,
    ).toBe(true);

    expect(
      createDocumentMarkupSchema.safeParse({
        pageNumber: 1,
        posXPercent: 120,
        posYPercent: 50,
        comment: "เกินขอบกระดาษ",
      }).success,
    ).toBe(false);

    expect(
      createDocumentMarkupSchema.safeParse({
        pageNumber: 2,
        posXPercent: 42.5,
        posYPercent: 68.2,
        comment: "ระบุขนาดเสา ค.ส.ล. ให้ชัดเจน",
      }).success,
    ).toBe(true);
  });
});
