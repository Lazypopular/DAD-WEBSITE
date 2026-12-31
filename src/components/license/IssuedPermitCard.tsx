"use client";

import { useState } from "react";
import Link from "next/link";
import { Award, Download, ExternalLink, FileSignature, QrCode } from "lucide-react";

interface IssuedPermitCardProps {
  applicationId: string;
  applicationStatus: string;
  canGeneratePermit: boolean;
  permit: {
    id: string;
    permitNumber: string;
    documentSha256: string;
    signerCertificateThumbprint: string;
    verificationToken: string;
    issuedAtIso: string;
    expiresAtIso: string;
  } | null;
}

export function IssuedPermitCard({
  applicationId,
  applicationStatus,
  canGeneratePermit,
  permit,
}: IssuedPermitCardProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleRetroactiveIssue() {
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/applications/${applicationId}/issue-permit`, {
        method: "POST",
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.success) {
        setErrorMsg(json.error?.message ?? "ไม่สามารถออกเอกสารใบอนุญาตได้");
        setIsGenerating(false);
        return;
      }
      window.location.reload();
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการสร้างไฟล์ PDF ใบอนุญาต อ.1");
      setIsGenerating(false);
    }
  }

  if (permit) {
    return (
      <div className="rounded-2xl border-2 border-gov-gold bg-gradient-to-r from-amber-50 via-white to-teal-50 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gov-navy text-gov-gold shadow">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                e-Signature &amp; QR Verified License
              </span>
              <h2 className="mt-1 text-lg font-extrabold text-gov-navy">
                ใบอนุญาตอิเล็กทรอนิกส์ (แบบ อ.1): {permit.permitNumber}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                ออกเมื่อ: {new Date(permit.issuedAtIso).toLocaleDateString("th-TH")} • ใช้ได้ถึง:{" "}
                {new Date(permit.expiresAtIso).toLocaleDateString("th-TH")}
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-400">
                SHA-256: {permit.documentSha256.slice(0, 32)}...
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={`/api/v1/permits/${permit.id}/download`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-gov-navy px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <Download className="h-4 w-4 text-gov-gold" />
              ดาวน์โหลดใบอนุญาต อ.1 (PDF)
            </a>

            <Link
              href={`/verify/${encodeURIComponent(permit.verificationToken)}`}
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gov-teal bg-white px-4 py-2.5 text-xs font-bold text-gov-teal transition hover:bg-teal-50"
            >
              <QrCode className="h-4 w-4" />
              หน้าตรวจสอบ QR Code
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (applicationStatus === "APPROVED" && canGeneratePermit) {
    return (
      <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-amber-950">
              คำขอนี้อนุมัติแล้ว แต่ยังไม่ได้ผลิตไฟล์ PDF ใบอนุญาต อ.1 (อนุมัติก่อนเปิดใช้ระบบ PDF)
            </p>
            <p className="mt-0.5 text-amber-800">
              กดปุ่มด้านขวาเพื่อลงลายมือชื่อดิจิทัลและสร้างไฟล์ใบอนุญาต อ.1 พร้อม QR Code ทันที
            </p>
            {errorMsg && <p className="mt-1 font-bold text-rose-700">{errorMsg}</p>}
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleRetroactiveIssue()}
            className="inline-flex items-center gap-2 rounded-xl bg-gov-navy px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
          >
            <FileSignature className="h-4 w-4 text-gov-gold" />
            {isGenerating ? "กำลังสร้าง PDF & ลงนาม..." : "ออกใบอนุญาต อ.1 ดิจิทัล (PDF + QR)"}
          </button>
        </div>
      </div>
    );
  }

  return null;
}
