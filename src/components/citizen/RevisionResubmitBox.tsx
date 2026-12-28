"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, FileUp, RefreshCw, Send } from "lucide-react";
import { DOCUMENT_CATEGORY_LABELS_TH } from "@/modules/building-permit/fee-calculator";

interface RevisionResubmitBoxProps {
  applicationId: string;
  currentAreaSqm?: number;
}

export function RevisionResubmitBox({ applicationId, currentAreaSqm }: RevisionResubmitBoxProps) {
  const router = useRouter();
  const [submissionNote, setSubmissionNote] = useState("");
  const [areaSqm, setAreaSqm] = useState<string>(currentAreaSqm ? String(currentAreaSqm) : "");
  const [docCategory, setDocCategory] = useState("BLUEPRINT_PDF");
  const [receiptTokens, setReceiptTokens] = useState<Array<{ token: string; name: string }>>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleUploadRevisedFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setIsUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("documentCategory", docCategory);
      const res = await fetch("/api/v1/documents/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { uploadReceiptToken: string; originalFileName: string };
        error?: { message: string };
      };
      if (!res.ok || !json.success || !json.data) {
        setErrorMessage(json.error?.message ?? "อัปโหลดไฟล์แก้ไขไม่สำเร็จ");
        return;
      }
      setReceiptTokens((prev) => [
        ...prev,
        {
          token: json.data!.uploadReceiptToken,
          name: json.data!.originalFileName,
        },
      ]);
    } catch {
      setErrorMessage("ไม่สามารถอัปโหลดไฟล์ได้");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  }

  async function handleResubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/v1/applications/${applicationId}/resubmit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionNote,
          totalAreaSqm: areaSqm ? Number(areaSqm) : undefined,
          uploadReceiptTokens: receiptTokens.map((r) => r.token),
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string; details?: Array<{ issue: string }> };
      };
      if (!res.ok || !json.success) {
        setErrorMessage(
          json.error?.details?.[0]?.issue ?? json.error?.message ?? "ส่งคำขอฉบับแก้ไขไม่สำเร็จ",
        );
        return;
      }
      router.refresh();
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการส่งคำขอฉบับแก้ไข");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleResubmit}
      className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-6 shadow-sm"
    >
      <div className="flex items-center gap-2 text-amber-950">
        <RefreshCw className="h-5 w-5 text-amber-700" />
        <h2 className="text-base font-bold">เจ้าหน้าที่ส่งคืนให้แก้ไขเอกสาร/แบบแปลน — ส่งแฟ้มคำขอฉบับแก้ไข</h2>
      </div>

      {errorMessage && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-rose-100 px-3 py-2 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="mt-4 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-amber-950">
            ชี้แจงรายละเอียดสิ่งที่แก้ไขตามข้อสั่งการนายช่าง *
          </label>
          <textarea
            rows={3}
            required
            value={submissionNote}
            onChange={(e) => setSubmissionNote(e.target.value)}
            placeholder="ระบุรายการแบบแปลนหรือเอกสารที่ปรับปรุงแก้ไข..."
            className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-amber-950">
              ปรับปรุงพื้นที่อาคารรวม (ตร.ม. — หากมีการแก้พื้นที่)
            </label>
            <input
              type="number"
              step="0.01"
              value={areaSqm}
              onChange={(e) => setAreaSqm(e.target.value)}
              className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-amber-950">
              แนบไฟล์แบบแปลนหรือเอกสารฉบับแก้ไขเพิ่มเติม
            </label>
            <div className="mt-1 flex gap-2">
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="w-1/2 rounded-lg border border-amber-300 bg-white px-2 py-2 text-xs"
              >
                {Object.entries(DOCUMENT_CATEGORY_LABELS_TH).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
              <label className="flex w-1/2 cursor-pointer items-center justify-center gap-1 rounded-lg bg-gov-navy px-3 py-2 text-xs font-bold text-white">
                <FileUp className="h-3.5 w-3.5" />
                <span>{isUploading ? "กำลังสแกน..." : "แนบไฟล์ใหม่"}</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf"
                  onChange={handleUploadRevisedFile}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </div>

        {receiptTokens.length > 0 && (
          <div className="rounded-lg bg-white p-3 text-xs text-emerald-800">
            ไฟล์แก้ไขที่พร้อมส่งเพิ่ม ({receiptTokens.length}):{" "}
            {receiptTokens.map((r) => r.name).join(", ")}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || isUploading}
          className="inline-flex items-center gap-2 rounded-xl bg-gov-teal px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {isSubmitting ? "กำลังส่งคำขอฉบับแก้ไข..." : "ส่งเอกสารฉบับแก้ไขกลับเข้าสู่กระบวนการพิจารณา"}
        </button>
      </div>
    </form>
  );
}
