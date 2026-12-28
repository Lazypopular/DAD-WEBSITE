import type { PermitWorkType } from "@prisma/client";

export type BuildingUsageCategory = "RESIDENTIAL_SMALL" | "COMMERCIAL_GENERAL" | "LARGE_OR_SPECIAL";

export const PERMIT_WORK_TYPE_LABELS_TH: Record<PermitWorkType, string> = {
  CONSTRUCTION: "ขออนุญาตก่อสร้างอาคารใหม่ (แบบ ข.1)",
  MODIFICATION: "ขออนุญาตดัดแปลงอาคาร (แบบ ข.1)",
  DEMOLITION: "ขออนุญาตรื้อถอนอาคาร (แบบ ข.1)",
  RELOCATION: "ขออนุญาตเคลื่อนย้ายอาคาร (แบบ ข.1)",
  CHANGE_OF_USE: "ขออนุญาตเปลี่ยนการใช้อาคาร (แบบ ข.3)",
};

export const BUILDING_USAGE_LABELS_TH: Record<BuildingUsageCategory, string> = {
  RESIDENTIAL_SMALL: "อาคารพักอาศัย ไม่เกิน 3 ชั้น และความสูงไม่เกิน 15 เมตร (0.50 บาท/ตร.ม.)",
  COMMERCIAL_GENERAL: "อาคารพาณิชย์ / สำนักงาน / คลังสินค้า ความสูงไม่เกิน 15 เมตร (2.00 บาท/ตร.ม.)",
  LARGE_OR_SPECIAL: "อาคารขนาดใหญ่ (พื้นที่เกิน 2,000 ตร.ม.) / อาคารสูง / อาคารพิเศษ (4.00 บาท/ตร.ม.)",
};

export const DOCUMENT_CATEGORY_LABELS_TH: Record<string, string> = {
  LAND_DEED: "สำเนาโฉนดที่ดิน / เอกสารสิทธิ์ที่ดิน (น.ส.4 / น.ส.3 ก)",
  APPLICANT_ID: "สำเนาเอกสารยืนยันตัวตน / หนังสือรับรองนิติบุคคล",
  ENGINEER_ARCHITECT_CERT: "หนังสือรับรองผู้ประกอบวิชาชีพวิศวกรรมควบคุม/สถาปัตยกรรมควบคุม (กว./กส.)",
  BLUEPRINT_PDF: "ชุดแผนผังบริเวณ แบบแปลน และรายการคำนวณโครงสร้าง (PDF)",
  BLUEPRINT_CAD: "ไฟล์ต้นฉบับแบบแปลนวิศวกรรม (DWG / DXF — ถ้ามี)",
};

export interface FeeCalculationInput {
  workType: PermitWorkType;
  buildingUsageType: BuildingUsageCategory;
  floorsCount: number;
  totalAreaSqm: number;
}

export interface FeeCalculationBreakdown {
  permitFeeBaht: number;
  inspectionRatePerSqmBaht: number;
  inspectionFeeBaht: number;
  totalFeeBaht: number;
  effectiveCategory: BuildingUsageCategory;
  autoUpgradedToLargeBuilding: boolean;
  requiresLicensedEngineer: boolean;
  explanationTh: string;
}

const PERMIT_ISSUE_FEE_BAHT: Record<PermitWorkType, number> = {
  CONSTRUCTION: 20,
  MODIFICATION: 10,
  DEMOLITION: 10,
  RELOCATION: 10,
  CHANGE_OF_USE: 20,
};

const BASE_INSPECTION_RATES: Record<BuildingUsageCategory, number> = {
  RESIDENTIAL_SMALL: 0.5,
  COMMERCIAL_GENERAL: 2.0,
  LARGE_OR_SPECIAL: 4.0,
};

/**
 * Authoritative Server-Side Building Permit Fee Calculator
 * Based on Ministerial Regulations under the Building Control Act B.E. 2522.
 */
export function calculateBuildingPermitFees(input: FeeCalculationInput): FeeCalculationBreakdown {
  const safeArea = Math.max(0, Number(input.totalAreaSqm) || 0);
  const safeFloors = Math.max(1, Math.floor(Number(input.floorsCount) || 1));

  // Ministerial rule: Buildings > 2,000 sq.m. or > 5 floors are classified as Large/High-Rise
  const autoUpgradedToLargeBuilding =
    input.buildingUsageType !== "LARGE_OR_SPECIAL" && (safeArea > 2000 || safeFloors > 5);

  const effectiveCategory: BuildingUsageCategory = autoUpgradedToLargeBuilding
    ? "LARGE_OR_SPECIAL"
    : input.buildingUsageType === "RESIDENTIAL_SMALL" && safeFloors > 3
      ? "COMMERCIAL_GENERAL"
      : input.buildingUsageType;

  const permitFeeBaht = PERMIT_ISSUE_FEE_BAHT[input.workType];

  const chargesInspectionFee =
    input.workType === "CONSTRUCTION" ||
    input.workType === "MODIFICATION" ||
    input.workType === "RELOCATION";

  const inspectionRatePerSqmBaht = chargesInspectionFee
    ? BASE_INSPECTION_RATES[effectiveCategory]
    : 0;

  const inspectionFeeBaht = chargesInspectionFee
    ? Math.round(safeArea * inspectionRatePerSqmBaht * 100) / 100
    : 0;

  const totalFeeBaht = Math.round((permitFeeBaht + inspectionFeeBaht) * 100) / 100;
  const requiresLicensedEngineer =
    safeFloors >= 3 || safeArea > 150 || effectiveCategory !== "RESIDENTIAL_SMALL";

  const explanationTh = chargesInspectionFee
    ? `ค่าใบอนุญาต ${permitFeeBaht.toFixed(2)} บาท + ค่าตรวจแบบแปลน (${safeArea.toLocaleString("th-TH")} ตร.ม. × ${inspectionRatePerSqmBaht.toFixed(2)} บาท)`
    : `ค่าธรรมเนียมออกใบอนุญาต ${permitFeeBaht.toFixed(2)} บาท (ไม่คิดค่าตรวจแบบแปลนตามประเภทคำขอ)`;

  return {
    permitFeeBaht,
    inspectionRatePerSqmBaht,
    inspectionFeeBaht,
    totalFeeBaht,
    effectiveCategory,
    autoUpgradedToLargeBuilding,
    requiresLicensedEngineer,
    explanationTh,
  };
}
