"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileSignature,
  Lock,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import type { SlaHealthState } from "@/modules/workflow/workflow-engine";

interface OfficerDecisionPanelProps {
  applicationId: string;
  currentStepOrder: number;
  currentStepNameTh: string;
  requiredRoleLabelTh: string;
  allowReturnForRevision: boolean;
  requiresDigitalSignature: boolean;
  isFinalStep: boolean;
  isAuthorizedToAct: boolean;
  isApplicationActionable: boolean;
  unresolvedMarkupsCount: number;
  slaState: SlaHealthState;
  slaLabelTh: string;
}

export function OfficerDecisionPanel({
  applicationId,
  currentStepOrder,
  currentStepNameTh,
  requiredRoleLabelTh,
  allowReturnForRevision,
  requiresDigitalSignature,
  isFinalStep,
  isAuthorizedToAct,
  isApplicationActionable,
  unresolvedMarkupsCount,
  slaState,
  slaLabelTh,
}: OfficerDecisionPanelProps) {
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  async function submitDecision(decision: "APPROVE_STEP" | "REQUEST_REVISION" | "REJECT") {
    setErrorMessage(null);
    setSuccessBanner(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(`/api/v1/applications/${applicationId}/workflow-action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          comment,
        }),
      });

      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string; details?: Array<{ issue: string }> };
      };

      if (!res.ok || !json.success) {
        setErrorMessage(
          json.error?.details?.[0]?.issue ?? json.error?.message ?? "ไม่สามารถบันทึกผลการพิจารณาได้",
        );
        setIsSubmitting(false);
        return;
      }

      setSuccessBanner(
        "บันทึกผลการพิจารณาและส่งแจ้งเตือนอัตโนมัติ (Web / Email / SMS / LINE OA) เรียบร้อยแล้ว กำลังอัปเดตข้อมูล...",
      );
      window.location.reload();
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-gov-teal">
            บันทึกความเห็นและคำสั่งพิจารณา (Workflow Action)
          </p>
          <h2 className="mt-0.5 text-base font-bold text-gov-navy">
            ขั้นตอนปัจจุบันลำดับที่ {currentStepOrder}: {currentStepNameTh}
          </h2>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold ${
            slaState === "OVERDUE"
              ? "bg-rose-100 text-rose-800"
              : slaState === "DUE_SOON"
                ? "bg-amber-100 text-amber-900"
                : "bg-emerald-100 text-emerald-800"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          {slaLabelTh}
        </span>
      </div>

      {!isApplicationActionable ? (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          คำขอนี้อยู่ในสถานะเสร็จสิ้นหรืออยู่ระหว่างรอผู้ยื่นคำขอส่งเอกสารฉบับแก้ไข
        </div>
      ) : !isAuthorizedToAct ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
          <Lock className="h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-bold">
              ขณะนี้แฟ้มคำขออยู่ในความรับผิดชอบของตำแหน่ง &ldquo;{requiredRoleLabelTh}&rdquo;
            </p>
            <p className="mt-0.5 text-amber-800">
              คุณสามารถเปิดตรวจเอกสารและดูหมุดบนแบบแปลนได้ แต่เฉพาะผู้มีสิทธิ์ตามบทบาทขั้นตอนนี้เท่านั้นที่กดอนุมัติส่งต่อได้
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {unresolvedMarkupsCount > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950">
              พบหมุดจุดสังเกตบนแบบแปลนที่ยังไม่ได้ทำเครื่องหมายว่าแก้ไขผ่านแล้ว จำนวน{" "}
              <strong>{unresolvedMarkupsCount}</strong> จุด (แนะนำให้กด &ldquo;ส่งคืนแก้ไข&rdquo;
              หากต้องการให้ประชาชนปรับแก้แบบแปลน)
            </div>
          )}

          {errorMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successBanner}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              ความเห็นเจ้าหน้าที่ / ข้อสั่งการราชการ (จำเป็นต้องระบุเมื่อสั่งแก้ไขหรือไม่อนุญาต)
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="ระบุผลการตรวจพิจารณาแบบแปลน ข้อกฎหมายที่อ้างอิง หรือรายละเอียดที่ให้ผู้ยื่นคำขอแก้ไข..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-gov-teal focus:outline-none focus:ring-2 focus:ring-gov-teal/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void submitDecision("APPROVE_STEP")}
              className="inline-flex items-center gap-2 rounded-xl bg-gov-teal px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-50 sm:text-sm"
            >
              {requiresDigitalSignature || isFinalStep ? (
                <>
                  <FileSignature className="h-4 w-4 text-amber-200" />
                  อนุมัติขั้นสุดท้ายและยืนยันคำสั่งอนุญาต
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  เห็นชอบและส่งต่อตามสายงาน อปท.
                </>
              )}
            </button>

            {allowReturnForRevision && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void submitDecision("REQUEST_REVISION")}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100 disabled:opacity-50 sm:text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                ส่งคืนผู้ยื่นคำขอแก้ไขเอกสาร/แบบแปลน
              </button>
            )}

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void submitDecision("REJECT")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800 transition hover:bg-rose-100 disabled:opacity-50 sm:text-sm"
            >
              <XCircle className="h-4 w-4" />
              ไม่อนุญาต
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
