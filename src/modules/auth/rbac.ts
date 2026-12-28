import type { RoleCode } from "@prisma/client";
import type { SessionUser } from "./session";

export const ROLE_LABELS_TH: Record<RoleCode, string> = {
  CITIZEN: "ประชาชน / ผู้ยื่นคำขออนุญาต",
  ENGINEER_REVIEWER: "นายช่างผู้ตรวจแบบ",
  SECTION_HEAD: "หัวหน้าฝ่ายควบคุมอาคาร",
  DIVISION_DIRECTOR: "ผู้อำนวยการกองช่าง",
  MUNICIPAL_CLERK: "ปลัดองค์กรปกครองส่วนท้องถิ่น",
  MAYOR_APPROVER: "นายก อปท. (ผู้มีอำนาจอนุมัติและลงนาม)",
  SYSTEM_ADMIN: "ผู้ดูแลระบบกลาง (System Admin)",
};

export const OFFICER_PORTAL_ROLES: readonly RoleCode[] = [
  "ENGINEER_REVIEWER",
  "SECTION_HEAD",
  "DIVISION_DIRECTOR",
  "MUNICIPAL_CLERK",
  "MAYOR_APPROVER",
  "SYSTEM_ADMIN",
];

export const EXECUTIVE_DASHBOARD_ROLES: readonly RoleCode[] = [
  "DIVISION_DIRECTOR",
  "MUNICIPAL_CLERK",
  "MAYOR_APPROVER",
  "SYSTEM_ADMIN",
];

export function hasAnyRole(
  session: SessionUser | null,
  allowedRoles: readonly RoleCode[],
): session is SessionUser {
  if (!session) {
    return false;
  }
  return allowedRoles.includes(session.role);
}

/**
 * Enforces strict municipal workflow step authority:
 * Checks Role, Department (ฝ่าย/กอง), and Legal Signing Authority (อำนาจลงนามใบ อ.1).
 */
export function canOfficerActOnStep(
  session: SessionUser | null,
  step: {
    requiredRole: RoleCode;
    departmentCode?: string | null;
    requiresDigitalSignature: boolean;
  },
): boolean {
  if (!session) {
    return false;
  }

  if (session.role !== step.requiredRole) {
    return false;
  }

  if (step.departmentCode && session.departmentCode !== step.departmentCode) {
    return false;
  }

  if (step.requiresDigitalSignature && !session.canSignPermit) {
    return false;
  }

  return true;
}
