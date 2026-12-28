"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { PermitWorkType } from "@prisma/client";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  FileCheck2,
  FileUp,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  BUILDING_USAGE_LABELS_TH,
  DOCUMENT_CATEGORY_LABELS_TH,
  PERMIT_WORK_TYPE_LABELS_TH,
  calculateBuildingPermitFees,
  type BuildingUsageCategory,
} from "@/modules/building-permit/fee-calculator";
import { LAND_DEED_TYPE_LABELS_TH } from "@/modules/workflow/workflow.schemas";
import type { DynamicFieldDefinition } from "@/modules/form-builder/form-builder.schemas";

interface UploadedReceiptItem {
  uploadReceiptToken: string;
  documentCategory: string;
  originalFileName: string;
  detectedKind: string;
  fileSizeBytes: number;
  sha256Hash: string;
}

interface PermitApplicationWizardProps {
  serviceCode: string;
  serviceNameTh: string;
  applicantNameTh: string;
  customFields: DynamicFieldDefinition[];
  isDevMode: boolean;
}

const WIZARD_STEPS = [
  { step: 1, title: "ประเภทคำขอ" },
  { step: 2, title: "ที่ตั้งและโฉนดที่ดิน" },
  { step: 3, title: "ลักษณะอาคาร & ค่าธรรมเนียม" },
  { step: 4, title: "แนบแบบแปลน & ยืนยัน" },
];

export function PermitApplicationWizard({
  serviceCode,
  serviceNameTh,
  applicantNameTh,
  customFields,
  isDevMode,
}: PermitApplicationWizardProps) {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(1);

  // Step 1
  const [workType, setWorkType] = useState<PermitWorkType>("CONSTRUCTION");

  // Step 2
  const [landDeedType, setLandDeedType] = useState<
    "CHANOTE_NS4" | "NS3K" | "STATE_LAND_LEASE" | "OTHER"
  >("CHANOTE_NS4");
  const [landDeedNumber, setLandDeedNumber] = useState("");
  const [locationAddress, setLocationAddress] = useState("");
  const [locationSubdistrict, setLocationSubdistrict] = useState("");
  const [locationDistrict, setLocationDistrict] = useState("");
  const [locationProvince, setLocationProvince] = useState("");

  // Step 3
  const [buildingUsageType, setBuildingUsageType] =
    useState<BuildingUsageCategory>("RESIDENTIAL_SMALL");
  const [floorsCount, setFloorsCount] = useState<number>(2);
  const [totalAreaSqm, setTotalAreaSqm] = useState<number>(180);
  const [engineerLicenseNo, setEngineerLicenseNo] = useState("");
  const [architectLicenseNo, setArchitectLicenseNo] = useState("");
  const [customFormData, setCustomFormData] = useState<Record<string, unknown>>({});

  // Step 4
  const [selectedDocCategory, setSelectedDocCategory] = useState("BLUEPRINT_PDF");
  const [uploadedDocs, setUploadedDocs] = useState<UploadedReceiptItem[]>([]);
  const [submissionNote, setSubmissionNote] = useState("");

  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const feeBreakdown = useMemo(
    () =>
      calculateBuildingPermitFees({
        workType,
        buildingUsageType,
        floorsCount,
        totalAreaSqm,
      }),
    [workType, buildingUsageType, floorsCount, totalAreaSqm],
  );

  function goNextStep() {
    setErrorMessage(null);
    if (currentStep === 2) {
      if (
        !landDeedNumber.trim() ||
        !locationAddress.trim() ||
        !locationSubdistrict.trim() ||
        !locationDistrict.trim() ||
        !locationProvince.trim()
      ) {
        setErrorMessage("กรุณากรอกข้อมูลเอกสารสิทธิ์และสถานที่ตั้งอาคารให้ครบทุกช่อง");
        return;
      }
    }
    if (currentStep === 3) {
      if (floorsCount < 1 || totalAreaSqm <= 0) {
        setErrorMessage("จำนวนชั้นและพื้นที่อาคารรวมต้องมากกว่า 0");
        return;
      }
      for (const field of customFields) {
        const val = customFormData[field.key];
        if (field.required && (val === undefined || val === null || val === "" || val === false)) {
          setErrorMessage(`กรุณากรอกข้อมูลบังคับ: "${field.labelTh}"`);
          return;
        }
      }
    }
    setCurrentStep((prev) => Math.min(4, prev + 1));
  }

  async function uploadFileObject(file: File, category: string) {
    setErrorMessage(null);
    setIsUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("documentCategory", category);

      const res = await fetch("/api/v1/documents/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: UploadedReceiptItem;
        error?: { message: string };
      };

      if (!res.ok || !json.success || !json.data) {
        setErrorMessage(json.error?.message ?? "อัปโหลดไฟล์ไม่สำเร็จ");
        return;
      }

      setUploadedDocs((prev) => [...prev, json.data!]);
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการอัปโหลดและสแกนไวรัสไฟล์");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFileObject(file, selectedDocCategory);
    e.target.value = "";
  }

  async function handleDevSamplePdfUpload() {
    const samplePdfContent = `%PDF-1.7
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >> endobj
% Sample Architectural Blueprint for ${applicantNameTh} (${totalAreaSqm} sqm)
%%EOF`;
    const blob = new Blob([samplePdfContent], { type: "application/pdf" });
    const sampleFile = new File([blob], `แบบแปลนก่อสร้าง_${Date.now()}.pdf`, {
      type: "application/pdf",
    });
    await uploadFileObject(sampleFile, "BLUEPRINT_PDF");
  }

  function handleDevFillLocation() {
    setLandDeedType("CHANOTE_NS4");
    setLandDeedNumber("88412");
    setLocationAddress("99/15 หมู่ที่ 4 ถนนเทศบาลพัฒนา");
    setLocationSubdistrict("ในเมือง");
    setLocationDistrict("เมือง");
    setLocationProvince("ขอนแก่น");
  }

  async function handleSubmitApplication() {
    setErrorMessage(null);
    if (uploadedDocs.length === 0) {
      setErrorMessage("กรุณาแนบไฟล์เอกสารสิทธิ์หรือแบบแปลนอย่างน้อย 1 ไฟล์ก่อนยื่นคำขอ");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/v1/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceCode,
          workType,
          buildingUsageType,
          floorsCount,
          totalAreaSqm,
          landDeedType,
          landDeedNumber,
          locationAddress,
          locationSubdistrict,
          locationDistrict,
          locationProvince,
          engineerLicenseNo,
          architectLicenseNo,
          submissionNote,
          customFormData,
          uploadReceiptTokens: uploadedDocs.map((d) => d.uploadReceiptToken),
        }),
      });

      const json = (await res.json()) as {
        success: boolean;
        data?: { id: string; applicationNumber: string };
        error?: { message: string; details?: Array<{ field: string; issue: string }> };
      };

      if (!res.ok || !json.success || !json.data) {
        const detail = json.error?.details?.[0]?.issue;
        setErrorMessage(detail ?? json.error?.message ?? "ไม่สามารถส่งคำขออนุญาตได้");
        return;
      }

      router.push(`/citizen/applications/${json.data.id}`);
      router.refresh();
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header & Progress Bar */}
      <div className="border-b border-slate-200 bg-slate-50 px-6 py-5">
        <p className="text-xs font-bold uppercase tracking-wider text-gov-teal">
          Multi-Step e-Filing Wizard
        </p>
        <h1 className="mt-1 text-xl font-bold text-gov-navy">{serviceNameTh}</h1>

        <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WIZARD_STEPS.map((s) => {
            const isActive = s.step === currentStep;
            const isDone = s.step < currentStep;
            return (
              <li
                key={s.step}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                  isActive
                    ? "border-gov-teal bg-teal-50 text-gov-navy ring-1 ring-gov-teal/30"
                    : isDone
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-400"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    isActive
                      ? "bg-gov-teal text-white"
                      : isDone
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {isDone ? "✓" : s.step}
                </span>
                <span className="truncate">{s.title}</span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="p-6 sm:p-8">
        {errorMessage && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* STEP 1 */}
        {currentStep === 1 && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <p className="text-xs font-semibold text-slate-500">ผู้ยื่นคำขออนุญาต (ยืนยันตัวตนแล้ว)</p>
              <p className="mt-0.5 font-bold text-gov-navy">{applicantNameTh}</p>
            </div>

            <div>
              <label className="block text-sm font-bold text-gov-navy">
                เลือกประเภทคำขอตาม พ.ร.บ. ควบคุมอาคาร พ.ศ. 2522
              </label>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {(Object.keys(PERMIT_WORK_TYPE_LABELS_TH) as PermitWorkType[]).map((key) => (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                      workType === key
                        ? "border-gov-teal bg-teal-50/50 ring-1 ring-gov-teal"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="workType"
                      value={key}
                      checked={workType === key}
                      onChange={() => setWorkType(key)}
                      className="mt-1 h-4 w-4 text-gov-teal"
                    />
                    <div>
                      <p className="text-sm font-bold text-gov-navy">
                        {PERMIT_WORK_TYPE_LABELS_TH[key]}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">รหัสประเภท: {key}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {currentStep === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-gov-navy">ข้อมูลเอกสารสิทธิ์ที่ดินและสถานที่ตั้งอาคาร</h2>
              {isDevMode && (
                <button
                  type="button"
                  onClick={handleDevFillLocation}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  [Dev] กรอกที่ตั้งตัวอย่างอัตโนมัติ
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ประเภทเอกสารสิทธิ์ที่ดิน
                </label>
                <select
                  value={landDeedType}
                  onChange={(e) =>
                    setLandDeedType(
                      e.target.value as "CHANOTE_NS4" | "NS3K" | "STATE_LAND_LEASE" | "OTHER",
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                >
                  {Object.entries(LAND_DEED_TYPE_LABELS_TH).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  เลขที่โฉนดที่ดิน / เลขที่เอกสารสิทธิ์ *
                </label>
                <input
                  type="text"
                  required
                  value={landDeedNumber}
                  onChange={(e) => setLandDeedNumber(e.target.value)}
                  placeholder="เช่น 88412"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                สถานที่ตั้งอาคาร (บ้านเลขที่ / หมู่ที่ / ซอย / ถนน) *
              </label>
              <input
                type="text"
                required
                value={locationAddress}
                onChange={(e) => setLocationAddress(e.target.value)}
                placeholder="เช่น 99/15 หมู่ที่ 4 ถนนเทศบาลพัฒนา"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">ตำบล / แขวง *</label>
                <input
                  type="text"
                  required
                  value={locationSubdistrict}
                  onChange={(e) => setLocationSubdistrict(e.target.value)}
                  placeholder="ในเมือง"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">อำเภอ / เขต *</label>
                <input
                  type="text"
                  required
                  value={locationDistrict}
                  onChange={(e) => setLocationDistrict(e.target.value)}
                  placeholder="เมือง"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">จังหวัด *</label>
                <input
                  type="text"
                  required
                  value={locationProvince}
                  onChange={(e) => setLocationProvince(e.target.value)}
                  placeholder="ขอนแก่น"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                ประเภทและลักษณะการใช้อาคาร
              </label>
              <select
                value={buildingUsageType}
                onChange={(e) => setBuildingUsageType(e.target.value as BuildingUsageCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              >
                {(Object.keys(BUILDING_USAGE_LABELS_TH) as BuildingUsageCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {BUILDING_USAGE_LABELS_TH[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  จำนวนชั้นของอาคาร (ชั้น) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={floorsCount}
                  onChange={(e) => setFloorsCount(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  พื้นที่อาคารรวมทุกชั้น (ตารางเมตร) *
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={totalAreaSqm}
                  onChange={(e) => setTotalAreaSqm(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  เลขทะเบียนใบอนุญาตวิศวกรผู้ออกแบบโครงสร้าง (กว.)
                </label>
                <input
                  type="text"
                  value={engineerLicenseNo}
                  onChange={(e) => setEngineerLicenseNo(e.target.value)}
                  placeholder="เช่น สย.12345 (แนะนำหากอาคาร >= 3 ชั้น หรือ > 150 ตร.ม.)"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  เลขทะเบียนใบอนุญาตสถาปนิกผู้ออกแบบ (กส.)
                </label>
                <input
                  type="text"
                  value={architectLicenseNo}
                  onChange={(e) => setArchitectLicenseNo(e.target.value)}
                  placeholder="เช่น ส-สถ 5432"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            {/* Dynamic Form Builder Custom Fields */}
            {customFields.length > 0 && (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  ข้อมูลเพิ่มเติมตามที่หน่วยงานกำหนด (Dynamic Form Builder)
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  {customFields.map((field) => (
                    <div
                      key={field.key}
                      className={field.type === "textarea" ? "sm:col-span-2" : ""}
                    >
                      {field.type === "checkbox" ? (
                        <label className="flex items-center gap-2.5 pt-2 text-sm font-medium text-slate-800">
                          <input
                            type="checkbox"
                            checked={Boolean(customFormData[field.key])}
                            onChange={(e) =>
                              setCustomFormData((prev) => ({
                                ...prev,
                                [field.key]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-gov-teal"
                          />
                          <span>
                            {field.labelTh} {field.required && "*"}
                          </span>
                        </label>
                      ) : (
                        <>
                          <label className="block text-xs font-semibold text-slate-700">
                            {field.labelTh} {field.required && "*"}
                          </label>
                          {field.type === "textarea" ? (
                            <textarea
                              rows={2}
                              value={String(customFormData[field.key] ?? "")}
                              onChange={(e) =>
                                setCustomFormData((prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value,
                                }))
                              }
                              placeholder={field.placeholderTh}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                          ) : field.type === "select" ? (
                            <select
                              value={String(customFormData[field.key] ?? "")}
                              onChange={(e) =>
                                setCustomFormData((prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value,
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                            >
                              <option value="">-- กรุณาเลือก --</option>
                              {(field.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={field.type === "number" ? "number" : "text"}
                              value={String(customFormData[field.key] ?? "")}
                              onChange={(e) =>
                                setCustomFormData((prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value,
                                }))
                              }
                              placeholder={field.placeholderTh}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                            />
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Ministerial Fee Live Calculator Card */}
            <div className="rounded-2xl border border-gov-teal/30 bg-gradient-to-r from-teal-50 to-emerald-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gov-teal text-white">
                    <Calculator className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-gov-teal">
                      ระบบคำนวณค่าธรรมเนียมเบื้องต้นอัตโนมัติตามกฎกระทรวง
                    </p>
                    <p className="mt-0.5 text-xs text-slate-700">{feeBreakdown.explanationTh}</p>
                    {feeBreakdown.autoUpgradedToLargeBuilding && (
                      <p className="mt-1 text-xs font-semibold text-amber-800">
                        * ระบบปรับอัตราเป็นอาคารขนาดใหญ่/อาคารสูงอัตโนมัติ เนื่องจากพื้นที่เกิน 2,000 ตร.ม. หรือเกิน
                        5 ชั้น
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-600">รวมค่าธรรมเนียมประเมินเบื้องต้น</p>
                  <p className="text-2xl font-bold text-gov-navy">
                    {feeBreakdown.totalFeeBaht.toLocaleString("th-TH", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    <span className="text-sm font-semibold">บาท</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4 */}
        {currentStep === 4 && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-gov-navy">
                    ระบบแนบเอกสารสิทธิ์และไฟล์แบบแปลน (Zero-Trust Upload &amp; Antivirus)
                  </h2>
                  <p className="text-xs text-slate-600">
                    รองรับไฟล์ PDF, PNG, JPG และไฟล์แบบแปลน CAD (DWG / DXF) ขนาดไม่เกิน 25 MB ต่อไฟล์
                  </p>
                </div>
                {isDevMode && (
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={handleDevSamplePdfUpload}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    [Dev] แนบไฟล์แบบแปลน PDF จำลองอัตโนมัติ
                  </button>
                )}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700">
                    หมวดหมู่เอกสารที่แนบ
                  </label>
                  <select
                    value={selectedDocCategory}
                    onChange={(e) => setSelectedDocCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium"
                  >
                    {Object.entries(DOCUMENT_CATEGORY_LABELS_TH).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end sm:col-span-6">
                  <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-gov-navy px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800">
                    <FileUp className="h-4 w-4 text-gov-gold" />
                    <span>{isUploading ? "กำลังตรวจสแกนไวรัส..." : "เลือกไฟล์เพื่ออัปโหลด"}</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf"
                      disabled={isUploading}
                      onChange={handleFileInputChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {/* Uploaded Files List */}
              {uploadedDocs.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {uploadedDocs.map((doc) => (
                    <li
                      key={doc.uploadReceiptToken}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white p-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5">
                        <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                          <p className="font-bold text-gov-navy">{doc.originalFileName}</p>
                          <p className="text-[11px] text-slate-500">
                            {DOCUMENT_CATEGORY_LABELS_TH[doc.documentCategory] ??
                              doc.documentCategory}{" "}
                            • ชนิดจริง: <strong>{doc.detectedKind}</strong> •{" "}
                            {(doc.fileSizeBytes / 1024).toFixed(1)} KB
                          </p>
                          <p className="font-mono text-[10px] text-slate-400">
                            SHA-256: {doc.sha256Hash.slice(0, 24)}...
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" />
                          Virus Scan: CLEAN
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setUploadedDocs((prev) =>
                              prev.filter(
                                (item) => item.uploadReceiptToken !== doc.uploadReceiptToken,
                              ),
                            )
                          }
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                          title="ลบไฟล์นี้"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                หมายเหตุเพิ่มเติมถึงนายช่างผู้ตรวจแบบ (ถ้ามี)
              </label>
              <textarea
                rows={2}
                value={submissionNote}
                onChange={(e) => setSubmissionNote(e.target.value)}
                placeholder="ระบุรายละเอียดเพิ่มเติม เช่น ช่วงเวลาที่สะดวกให้ติดต่อ..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            {/* Final Review Summary */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-700">
              <p className="font-bold text-gov-navy">สรุปข้อมูลก่อนส่งคำขอเข้าสู่ระบบสารบรรณกองช่าง</p>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                <p>
                  • ประเภทคำขอ: <strong>{PERMIT_WORK_TYPE_LABELS_TH[workType]}</strong>
                </p>
                <p>
                  • โฉนด/เอกสารสิทธิ์เลขที่: <strong>{landDeedNumber || "-"}</strong>
                </p>
                <p>
                  • ที่ตั้ง:{" "}
                  <strong>
                    ต.{locationSubdistrict} อ.{locationDistrict} จ.{locationProvince}
                  </strong>
                </p>
                <p>
                  • ขนาดอาคาร:{" "}
                  <strong>
                    {floorsCount} ชั้น / พื้นที่รวม {totalAreaSqm.toLocaleString("th-TH")} ตร.ม.
                  </strong>
                </p>
                <p>
                  • ค่าธรรมเนียมเบื้องต้น:{" "}
                  <strong className="text-gov-teal">
                    {feeBreakdown.totalFeeBaht.toLocaleString("th-TH", {
                      minimumFractionDigits: 2,
                    })}{" "}
                    บาท
                  </strong>
                </p>
                <p>
                  • ไฟล์แนบผ่านการสแกนไวรัสแล้ว: <strong>{uploadedDocs.length} รายการ</strong>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-5">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setCurrentStep((prev) => Math.max(1, prev - 1));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              ย้อนกลับ
            </button>
          ) : (
            <div />
          )}

          {currentStep < 4 ? (
            <button
              type="button"
              onClick={goNextStep}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gov-teal px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800"
            >
              ถัดไป
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting || isUploading}
              onClick={handleSubmitApplication}
              className="inline-flex items-center gap-2 rounded-xl bg-gov-gold px-6 py-3 text-sm font-bold text-gov-navy shadow-md transition hover:bg-amber-400 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {isSubmitting ? "กำลังบันทึกและส่งคำขอ..." : "ยืนยันการยื่นคำขอออนไลน์"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
