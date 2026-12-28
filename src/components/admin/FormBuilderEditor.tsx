"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type {
  DynamicFieldDefinition,
  DynamicFieldType,
} from "@/modules/form-builder/form-builder.schemas";

interface ExistingServiceItem {
  code: string;
  nameTh: string;
  categoryTh: string;
  descriptionTh: string;
  workflowId: string;
  version: number;
  customFields: DynamicFieldDefinition[];
}

interface WorkflowOption {
  id: string;
  code: string;
  nameTh: string;
}

interface FormBuilderEditorProps {
  existingServices: ExistingServiceItem[];
  workflows: WorkflowOption[];
}

const FIELD_TYPE_LABELS: Record<DynamicFieldType, string> = {
  text: "ข้อความสั้น (Text)",
  number: "ตัวเลข (Number)",
  textarea: "ข้อความหลายบรรทัด (Textarea)",
  select: "ตัวเลือก (Dropdown Select)",
  checkbox: "ช่องติ๊กยืนยัน (Checkbox)",
};

export function FormBuilderEditor({ existingServices, workflows }: FormBuilderEditorProps) {
  const router = useRouter();
  const first = existingServices[0];

  const [serviceCode, setServiceCode] = useState(first?.code ?? "BUILDING_PERMIT_A1");
  const [nameTh, setNameTh] = useState(first?.nameTh ?? "");
  const [categoryTh, setCategoryTh] = useState(first?.categoryTh ?? "งานควบคุมอาคารและผังเมือง");
  const [descriptionTh, setDescriptionTh] = useState(first?.descriptionTh ?? "");
  const [workflowId, setWorkflowId] = useState(first?.workflowId ?? workflows[0]?.id ?? "");
  const [fields, setFields] = useState<DynamicFieldDefinition[]>(first?.customFields ?? []);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function loadExistingService(svc: ExistingServiceItem) {
    setServiceCode(svc.code);
    setNameTh(svc.nameTh);
    setCategoryTh(svc.categoryTh);
    setDescriptionTh(svc.descriptionTh);
    setWorkflowId(svc.workflowId);
    setFields(svc.customFields);
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  function startNewServiceTemplate() {
    setServiceCode("LAND_EXCAVATION_PERMIT");
    setNameTh("คำขอแจ้งการขุดดินหรือถมดิน (ตาม พ.ร.บ. การขุดดินและถมดิน)");
    setCategoryTh("งานควบคุมอาคารและวิศวกรรมโยธา");
    setDescriptionTh("บริการยื่นแจ้งขุดดินหรือถมดินออนไลน์ พร้อมแนบแผนผังบริเวณและรายการคำนวณความมั่นคงของดิน");
    setWorkflowId(workflows[0]?.id ?? "");
    setFields([
      {
        key: "excavationDepthMeters",
        labelTh: "ความลึกในการขุดดิน / ความสูงของเนินดิน (เมตร)",
        type: "number",
        required: true,
        placeholderTh: "เช่น 3.5",
      },
      {
        key: "retainingWallType",
        labelTh: "ระบบป้องกันดินพังทลาย",
        type: "select",
        required: true,
        options: ["เข็มพืดเหล็ก (Sheet Pile)", "กำแพงกันดินคอนกรีตเสริมเหล็ก", "ปรับลาดเอียงธรรมชาติ"],
      },
    ]);
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  function addCustomField() {
    const nextIdx = fields.length + 1;
    setFields((prev) => [
      ...prev,
      {
        key: `customField_${nextIdx}`,
        labelTh: `ข้อมูลเพิ่มเติมรายการที่ ${nextIdx}`,
        type: "text",
        required: false,
        placeholderTh: "ระบุข้อมูล...",
      },
    ]);
  }

  function updateField(index: number, patch: Partial<DynamicFieldDefinition>) {
    setFields((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function removeField(index: number) {
    setFields((prev) => prev.filter((_, i) => i !== index));
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSaving(true);

    try {
      const res = await fetch("/api/v1/admin/form-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceCode,
          nameTh,
          categoryTh,
          descriptionTh,
          workflowId,
          customFields: fields,
        }),
      });

      const json = (await res.json()) as {
        success: boolean;
        data?: { serviceCode: string; version: number };
        error?: { message: string; details?: Array<{ issue: string }> };
      };

      if (!res.ok || !json.success || !json.data) {
        setErrorMessage(
          json.error?.details?.[0]?.issue ?? json.error?.message ?? "เผยแพร่แบบฟอร์มไม่สำเร็จ",
        );
        return;
      }

      setSuccessMessage(
        `เผยแพร่แบบฟอร์มบริการ "${json.data.serviceCode}" เวอร์ชันที่ ${json.data.version} สำเร็จ! (พร้อมบันทึก Audit Log แล้ว)`,
      );
      router.refresh();
    } catch {
      setErrorMessage("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Service Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500">เลือกแบบฟอร์มบริการ:</span>
          {existingServices.map((svc) => (
            <button
              key={svc.code}
              type="button"
              onClick={() => loadExistingService(svc)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                serviceCode === svc.code
                  ? "border-gov-teal bg-teal-50 text-gov-navy"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {svc.code} (v{svc.version})
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={startNewServiceTemplate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gov-navy px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4 text-gov-gold" />
          สร้างบริการ e-Service ใหม่
        </button>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Builder Form */}
        <form
          onSubmit={handlePublish}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <SlidersHorizontal className="h-5 w-5 text-gov-teal" />
            <h2 className="text-base font-bold text-gov-navy">
              ตั้งค่าบริการและฟิลด์ข้อมูลเพิ่มเติม (Dynamic JSON Schema)
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                รหัสบริการ (Service Code) *
              </label>
              <input
                type="text"
                required
                value={serviceCode}
                onChange={(e) => setServiceCode(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                เชื่อมกับเส้นทางอนุมัติ (Workflow) *
              </label>
              <select
                value={workflowId}
                onChange={(e) => setWorkflowId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {workflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.nameTh} ({wf.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">ชื่อบริการภาษาไทย *</label>
            <input
              type="text"
              required
              value={nameTh}
              onChange={(e) => setNameTh(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">หมวดหมู่หน่วยงาน *</label>
              <input
                type="text"
                required
                value={categoryTh}
                onChange={(e) => setCategoryTh(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">คำอธิบายบริการ *</label>
              <input
                type="text"
                required
                value={descriptionTh}
                onChange={(e) => setDescriptionTh(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Dynamic Fields List */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-gov-navy">
                รายการฟิลด์เพิ่มเติมในแบบฟอร์ม ({fields.length})
              </p>
              <button
                type="button"
                onClick={addCustomField}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-bold text-gov-teal hover:bg-teal-100"
              >
                <Plus className="h-3.5 w-3.5" />
                เพิ่มฟิลด์ใหม่
              </button>
            </div>

            <div className="mt-3 space-y-3">
              {fields.map((f, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
                >
                  <div className="grid gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <label className="font-semibold text-slate-600">Field Key (EN)</label>
                      <input
                        type="text"
                        value={f.key}
                        onChange={(e) => updateField(idx, { key: e.target.value })}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="font-semibold text-slate-600">ป้ายกำกับ (ภาษาไทย)</label>
                      <input
                        type="text"
                        value={f.labelTh}
                        onChange={(e) => updateField(idx, { labelTh: e.target.value })}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="font-semibold text-slate-600">ชนิดข้อมูล</label>
                      <select
                        value={f.type}
                        onChange={(e) =>
                          updateField(idx, { type: e.target.value as DynamicFieldType })
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                      >
                        {(Object.keys(FIELD_TYPE_LABELS) as DynamicFieldType[]).map((t) => (
                          <option key={t} value={t}>
                            {FIELD_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {f.type === "select" && (
                    <div className="mt-2">
                      <label className="font-semibold text-slate-600">
                        ตัวเลือก (คั่นด้วยเครื่องหมายจุลภาค ,)
                      </label>
                      <input
                        type="text"
                        value={(f.options ?? []).join(", ")}
                        onChange={(e) =>
                          updateField(idx, {
                            options: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="ตัวเลือก 1, ตัวเลือก 2"
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={f.required}
                        onChange={(e) => updateField(idx, { required: e.target.checked })}
                        className="h-3.5 w-3.5 rounded text-gov-teal"
                      />
                      บังคับกรอก (Required)
                    </label>

                    <button
                      type="button"
                      onClick={() => removeField(idx)}
                      className="inline-flex items-center gap-1 text-rose-600 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      ลบฟิลด์
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gov-teal px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {isSaving ? "กำลังเผยแพร่เวอร์ชันใหม่..." : "บันทึกและเผยแพร่แบบฟอร์มเวอร์ชันใหม่ (Publish)"}
          </button>
        </form>

        {/* Live Form Preview */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Eye className="h-5 w-5 text-gov-gold" />
            <h2 className="text-base font-bold text-gov-navy">
              ตัวอย่างการแสดงผลฝั่งประชาชน (Live Preview)
            </h2>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <span className="inline-block rounded bg-gov-navy/10 px-2 py-0.5 text-[11px] font-bold text-gov-navy">
              {categoryTh || "หมวดหมู่บริการ"}
            </span>
            <h3 className="mt-1.5 text-sm font-bold text-gov-navy">
              {nameTh || "ชื่อบริการ e-Service"}
            </h3>
            <p className="mt-1 text-xs text-slate-600">{descriptionTh}</p>

            <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
              {fields.length === 0 ? (
                <p className="text-center text-xs text-slate-400">
                  ใช้เฉพาะฟิลด์มาตรฐานตาม พ.ร.บ. ควบคุมอาคาร (กด &ldquo;เพิ่มฟิลด์ใหม่&rdquo;
                  เพื่อเพิ่มช่องกรอกพิเศษ)
                </p>
              ) : (
                fields.map((f, idx) => (
                  <div key={idx} className="text-xs">
                    {f.type === "checkbox" ? (
                      <label className="flex items-center gap-2 font-medium text-slate-800">
                        <input type="checkbox" disabled className="h-4 w-4" />
                        <span>
                          {f.labelTh} {f.required && "*"}
                        </span>
                      </label>
                    ) : (
                      <>
                        <label className="block font-semibold text-slate-700">
                          {f.labelTh} {f.required && "*"}
                        </label>
                        {f.type === "select" ? (
                          <select
                            disabled
                            className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-2"
                          >
                            {(f.options ?? ["ตัวเลือกตัวอย่าง"]).map((opt) => (
                              <option key={opt}>{opt}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            disabled
                            placeholder={f.placeholderTh ?? f.labelTh}
                            className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-2"
                          />
                        )}
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
