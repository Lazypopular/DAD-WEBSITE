"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { RoleCode } from "@prisma/client";
import { AlertCircle, CheckCircle2, GitBranchPlus, Plus, Save, Trash2 } from "lucide-react";
import { ROLE_LABELS_TH } from "@/modules/auth/rbac";

interface EditableStep {
  stepOrder: number;
  stepKey: string;
  nameTh: string;
  requiredRole: Exclude<RoleCode, "CITIZEN">;
  departmentCode: string;
  slaHours: number;
  allowReturnForRevision: boolean;
  requiresDigitalSignature: boolean;
}

interface WorkflowConfiguratorProps {
  workflowId: string;
  workflowCode: string;
  initialNameTh: string;
  initialDescription: string;
  initialVersion: number;
  initialSteps: EditableStep[];
  departments: Array<{ code: string; nameTh: string }>;
}

const ASSIGNABLE_ROLES: Array<Exclude<RoleCode, "CITIZEN">> = [
  "ENGINEER_REVIEWER",
  "SECTION_HEAD",
  "DIVISION_DIRECTOR",
  "MUNICIPAL_CLERK",
  "MAYOR_APPROVER",
  "SYSTEM_ADMIN",
];

export function WorkflowConfigurator({
  workflowId,
  workflowCode,
  initialNameTh,
  initialDescription,
  initialVersion,
  initialSteps,
  departments,
}: WorkflowConfiguratorProps) {
  const router = useRouter();
  const [nameTh, setNameTh] = useState(initialNameTh);
  const [description, setDescription] = useState(initialDescription);
  const [steps, setSteps] = useState<EditableStep[]>(initialSteps);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function addStep() {
    const nextNum = steps.length + 1;
    setSteps((prev) => [
      ...prev,
      {
        stepOrder: nextNum,
        stepKey: `CUSTOM_STEP_${nextNum}`,
        nameTh: `ขั้นตอนพิจารณาเพิ่มเติมลำดับที่ ${nextNum}`,
        requiredRole: "SECTION_HEAD",
        departmentCode: "ENGINEERING",
        slaHours: 24,
        allowReturnForRevision: true,
        requiresDigitalSignature: false,
      },
    ]);
  }

  function updateStep(index: number, patch: Partial<EditableStep>) {
    setSteps((prev) => prev.map((s, idx) => (idx === index ? { ...s, ...patch } : s)));
  }

  function removeStep(index: number) {
    if (steps.length <= 1) return;
    setSteps((prev) =>
      prev.filter((_, idx) => idx !== index).map((s, idx) => ({ ...s, stepOrder: idx + 1 })),
    );
  }

  async function handleSaveWorkflow(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSaving(true);

    try {
      const res = await fetch(`/api/v1/admin/workflows/${workflowId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameTh,
          description,
          steps: steps.map((s, idx) => ({
            ...s,
            stepOrder: idx + 1,
            departmentCode: s.departmentCode || null,
          })),
        }),
      });

      const json = (await res.json()) as {
        success: boolean;
        data?: { version: number };
        error?: { message: string; details?: Array<{ issue: string }> };
      };

      if (!res.ok || !json.success) {
        setErrorMessage(
          json.error?.details?.[0]?.issue ?? json.error?.message ?? "บันทึก Workflow ไม่สำเร็จ",
        );
        return;
      }

      setSuccessMessage(
        `บันทึกเส้นทางอนุมัติ ${workflowCode} (เวอร์ชัน ${json.data?.version ?? initialVersion + 1}) สำเร็จ!`,
      );
      router.refresh();
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSaveWorkflow}
      className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <GitBranchPlus className="h-5 w-5 text-gov-teal" />
          <div>
            <p className="font-mono text-xs font-bold text-gov-teal">
              {workflowCode} • Version {initialVersion}
            </p>
            <h2 className="text-base font-bold text-gov-navy">
              กำหนดลำดับขั้นตอนการตรวจสอบและอนุมัติตามโครงสร้าง อปท.
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={addStep}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 px-3.5 py-2 text-xs font-bold text-gov-teal hover:bg-teal-100"
        >
          <Plus className="h-4 w-4" />
          เพิ่มลำดับขั้นตอน
        </button>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            ชื่อกระบวนการพิจารณา (Workflow Name)
          </label>
          <input
            type="text"
            required
            value={nameTh}
            onChange={(e) => setNameTh(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">คำอธิบาย</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="space-y-3">
        {steps.map((step, idx) => (
          <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-bold text-gov-navy">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gov-navy text-white">
                  {idx + 1}
                </span>
                ขั้นตอนลำดับที่ {idx + 1}
              </span>
              {steps.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeStep(idx)}
                  className="inline-flex items-center gap-1 text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบขั้นตอนนี้
                </button>
              )}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="font-semibold text-slate-600">ชื่อขั้นตอนการทำงาน</label>
                <input
                  type="text"
                  required
                  value={step.nameTh}
                  onChange={(e) => updateStep(idx, { nameTh: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="font-semibold text-slate-600">ตำแหน่งผู้รับผิดชอบ (RBAC)</label>
                <select
                  value={step.requiredRole}
                  onChange={(e) =>
                    updateStep(idx, {
                      requiredRole: e.target.value as Exclude<RoleCode, "CITIZEN">,
                    })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS_TH[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-600">กอง/สำนัก</label>
                <select
                  value={step.departmentCode}
                  onChange={(e) => updateStep(idx, { departmentCode: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="">ทุกสังกัด</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.nameTh}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-600">กรอบ SLA (ชม.)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={step.slaHours}
                  onChange={(e) => updateStep(idx, { slaHours: Number(e.target.value) })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-6">
              <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={step.allowReturnForRevision}
                  onChange={(e) => updateStep(idx, { allowReturnForRevision: e.target.checked })}
                  className="h-3.5 w-3.5 rounded text-gov-teal"
                />
                อนุญาตให้ตีกลับผู้ยื่นคำขอแก้ไขเอกสาร
              </label>
              <label className="inline-flex items-center gap-2 font-medium text-amber-900">
                <input
                  type="checkbox"
                  checked={step.requiresDigitalSignature}
                  onChange={(e) => updateStep(idx, { requiresDigitalSignature: e.target.checked })}
                  className="h-3.5 w-3.5 rounded text-amber-600"
                />
                ต้องใช้สิทธิ์ลงลายมือชื่อดิจิทัล (e-Signature ออกใบอนุญาต อ.1)
              </label>
            </div>
          </div>
        ))}
      </div>

      <button
        type="submit"
        disabled={isSaving}
        className="inline-flex items-center gap-2 rounded-xl bg-gov-navy px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
      >
        <Save className="h-4 w-4 text-gov-gold" />
        {isSaving ? "กำลังบันทึก Workflow..." : "บันทึกการตั้งค่าเส้นทางอนุมัติ (Workflow Engine)"}
      </button>
    </form>
  );
}
