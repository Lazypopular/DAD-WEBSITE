import { describe, expect, it } from "vitest";
import { calculateBuildingPermitFees } from "@/modules/building-permit/fee-calculator";
import { signUploadReceipt, verifyUploadReceipt } from "@/modules/building-permit/permit.schemas";
import { assertSafeStorageKey } from "@/adapters/storage/storage.adapter";
import { validateDynamicCustomFields } from "@/modules/form-builder/form-builder.schemas";

describe("Phase 2 — Ministerial Building Permit Fee Calculator", () => {
  it("calculates residential construction fee accurately (20 THB permit + 0.50 THB/sqm)", () => {
    const res = calculateBuildingPermitFees({
      workType: "CONSTRUCTION",
      buildingUsageType: "RESIDENTIAL_SMALL",
      floorsCount: 2,
      totalAreaSqm: 180,
    });

    expect(res.permitFeeBaht).toBe(20);
    expect(res.inspectionRatePerSqmBaht).toBe(0.5);
    expect(res.inspectionFeeBaht).toBe(90);
    expect(res.totalFeeBaht).toBe(110);
    expect(res.autoUpgradedToLargeBuilding).toBe(false);
  });

  it("auto-upgrades buildings > 2,000 sqm or > 5 floors to Large/Special rate (4.00 THB/sqm)", () => {
    const res = calculateBuildingPermitFees({
      workType: "CONSTRUCTION",
      buildingUsageType: "RESIDENTIAL_SMALL",
      floorsCount: 2,
      totalAreaSqm: 2500,
    });

    expect(res.autoUpgradedToLargeBuilding).toBe(true);
    expect(res.effectiveCategory).toBe("LARGE_OR_SPECIAL");
    expect(res.inspectionRatePerSqmBaht).toBe(4.0);
    expect(res.totalFeeBaht).toBe(10020);
    expect(res.requiresLicensedEngineer).toBe(true);
  });

  it("charges only permit issuance fee (10 THB) for building demolition", () => {
    const res = calculateBuildingPermitFees({
      workType: "DEMOLITION",
      buildingUsageType: "COMMERCIAL_GENERAL",
      floorsCount: 3,
      totalAreaSqm: 600,
    });

    expect(res.permitFeeBaht).toBe(10);
    expect(res.inspectionFeeBaht).toBe(0);
    expect(res.totalFeeBaht).toBe(10);
  });
});

describe("Phase 2 — Zero-Trust Upload Receipt & Private Storage Security", () => {
  it("binds upload receipts to the uploader userId and blocks IDOR or forged tokens", () => {
    const token = signUploadReceipt({
      uploaderUserId: "citizen_01",
      documentCategory: "BLUEPRINT_PDF",
      originalFileName: "plan.pdf",
      storageKey: "blueprint_pdf/2026-12-28/abc.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 12345,
      sha256Hash: "a".repeat(64),
      issuedAtMs: Date.now(),
    });

    expect(verifyUploadReceipt(token, "citizen_01")?.storageKey).toBe(
      "blueprint_pdf/2026-12-28/abc.pdf",
    );
    // Another user cannot steal or attach citizen_01's uploaded file receipt
    expect(verifyUploadReceipt(token, "citizen_02")).toBeNull();
    // Tampered signature is rejected
    expect(verifyUploadReceipt(`${token}x`, "citizen_01")).toBeNull();
  });

  it("blocks directory/path traversal keys in Private Storage", () => {
    expect(assertSafeStorageKey("blueprint_pdf/2026-12-28/test-file_01.pdf")).toBe(
      "blueprint_pdf/2026-12-28/test-file_01.pdf",
    );
    expect(() => assertSafeStorageKey("../../.env")).toThrow();
    expect(() => assertSafeStorageKey("/etc/passwd")).toThrow();
    expect(() => assertSafeStorageKey("folder\\..\\secret.pdf")).toThrow();
  });
});

describe("Phase 2 — Dynamic Form Builder Validation & Mass-Assignment Protection", () => {
  const sampleSchema = {
    customFields: [
      {
        key: "roofType",
        labelTh: "โครงสร้างหลังคา",
        type: "select",
        required: true,
        options: ["โครงเหล็ก", "คอนกรีตเสริมเหล็ก"],
      },
      {
        key: "parkingSpaces",
        labelTh: "จำนวนที่จอดรถ",
        type: "number",
        required: true,
      },
      {
        key: "fireSafetyConfirm",
        labelTh: "ยืนยันติดตั้งถังดับเพลิง",
        type: "checkbox",
        required: true,
      },
    ],
  };

  it("accepts valid custom fields and strips undeclared mass-assignment fields", () => {
    const result = validateDynamicCustomFields(sampleSchema, {
      roofType: "โครงเหล็ก",
      parkingSpaces: "4",
      fireSafetyConfirm: true,
      injectedAdminFlag: true,
    });

    expect(result.valid).toBe(true);
    expect(result.sanitizedData).toEqual({
      roofType: "โครงเหล็ก",
      parkingSpaces: 4,
      fireSafetyConfirm: true,
    });
    expect("injectedAdminFlag" in result.sanitizedData).toBe(false);
  });

  it("rejects missing required fields or invalid dropdown options", () => {
    const result = validateDynamicCustomFields(sampleSchema, {
      roofType: "วัสดุไม่อนุญาต",
      fireSafetyConfirm: false,
    });

    expect(result.valid).toBe(false);
    expect(result.issues.length).toBe(3);
  });
});
