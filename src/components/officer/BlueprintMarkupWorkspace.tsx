"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileCode2,
  MapPin,
  MousePointerClick,
  Plus,
  Trash2,
} from "lucide-react";
import { DOCUMENT_CATEGORY_LABELS_TH } from "@/modules/building-permit/fee-calculator";

export interface MarkupPinItem {
  id: string;
  pageNumber: number;
  posXPercent: number;
  posYPercent: number;
  comment: string;
  isResolved: boolean;
  createdAtIso: string;
  authorNameTh: string;
  authorPosition: string | null;
}

export interface ReviewDocumentItem {
  id: string;
  documentCategory: string;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  markups: MarkupPinItem[];
}

interface BlueprintMarkupWorkspaceProps {
  documents: ReviewDocumentItem[];
  canEditMarkups: boolean;
}

const PRESET_MARKUP_COMMENTS = [
  "ระยะร่นแนวอาคารจากเขตที่ดินไม่เป็นไปตามกฎกระทรวง",
  "กรุณาระบุมาตราส่วน ทิศเหนือ และแนวเขตที่ดินบนผังบริเวณให้ชัดเจน",
  "ขาดลายมือชื่อรับรองของวิศวกรผู้คำนวณโครงสร้าง",
  "ขนาดพื้นที่อาคารในแบบแปลนไม่ตรงกับที่ระบุในคำขอ ข.1",
];

export function BlueprintMarkupWorkspace({
  documents: initialDocuments,
  canEditMarkups,
}: BlueprintMarkupWorkspaceProps) {
  const [docs, setDocs] = useState<ReviewDocumentItem[]>(initialDocuments);
  const [selectedDocId, setSelectedDocId] = useState<string>(initialDocuments[0]?.id ?? "");
  const [isPinMode, setIsPinMode] = useState<boolean>(canEditMarkups);
  const [activeMarkupId, setActiveMarkupId] = useState<string | null>(null);

  // Draft pin state when officer clicks on the blueprint sheet
  const [draftCoords, setDraftCoords] = useState<{ x: number; y: number } | null>(null);
  const [draftPageNumber, setDraftPageNumber] = useState<number>(1);
  const [draftComment, setDraftComment] = useState<string>("");

  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedDoc = docs.find((d) => d.id === selectedDocId) ?? docs[0];

  function handleCanvasClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!canEditMarkups || !isPinMode || !selectedDoc) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(
      2,
      Math.min(98, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10),
    );
    const relY = Math.max(
      2,
      Math.min(98, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10),
    );
    setDraftCoords({ x: relX, y: relY });
    setErrorMessage(null);
  }

  async function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDoc || !draftCoords) return;
    setErrorMessage(null);
    setIsBusy(true);

    try {
      const res = await fetch(`/api/v1/documents/${selectedDoc.id}/markups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageNumber: draftPageNumber,
          posXPercent: draftCoords.x,
          posYPercent: draftCoords.y,
          comment: draftComment,
        }),
      });

      const json = (await res.json()) as {
        success: boolean;
        data?: {
          id: string;
          pageNumber: number;
          posXPercent: number;
          posYPercent: number;
          comment: string;
          isResolved: boolean;
          createdAt: string;
          author: { fullNameTh: string; positionTitle: string | null };
        };
        error?: { message: string; details?: Array<{ issue: string }> };
      };

      if (!res.ok || !json.success || !json.data) {
        setErrorMessage(
          json.error?.details?.[0]?.issue ?? json.error?.message ?? "บันทึกหมุดความคิดเห็นไม่สำเร็จ",
        );
        return;
      }

      const newPin: MarkupPinItem = {
        id: json.data.id,
        pageNumber: json.data.pageNumber,
        posXPercent: json.data.posXPercent,
        posYPercent: json.data.posYPercent,
        comment: json.data.comment,
        isResolved: json.data.isResolved,
        createdAtIso: json.data.createdAt,
        authorNameTh: json.data.author.fullNameTh,
        authorPosition: json.data.author.positionTitle,
      };

      setDocs((prev) =>
        prev.map((d) => (d.id === selectedDoc.id ? { ...d, markups: [...d.markups, newPin] } : d)),
      );
      setActiveMarkupId(newPin.id);
      setDraftCoords(null);
      setDraftComment("");
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการบันทึกหมุดบนแบบแปลน");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleToggleResolved(markupId: string, currentResolved: boolean) {
    if (!selectedDoc) return;
    setErrorMessage(null);
    setIsBusy(true);
    try {
      const res = await fetch(`/api/v1/markups/${markupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isResolved: !currentResolved }),
      });
      if (res.ok) {
        setDocs((prev) =>
          prev.map((d) =>
            d.id === selectedDoc.id
              ? {
                  ...d,
                  markups: d.markups.map((m) =>
                    m.id === markupId ? { ...m, isResolved: !currentResolved } : m,
                  ),
                }
              : d,
          ),
        );
      }
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDeletePin(markupId: string) {
    if (!selectedDoc) return;
    setErrorMessage(null);
    setIsBusy(true);
    try {
      const res = await fetch(`/api/v1/markups/${markupId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDocs((prev) =>
          prev.map((d) =>
            d.id === selectedDoc.id
              ? { ...d, markups: d.markups.filter((m) => m.id !== markupId) }
              : d,
          ),
        );
      } else {
        const json = (await res.json()) as { error?: { message: string } };
        setErrorMessage(json.error?.message ?? "ไม่สามารถลบหมุดนี้ได้");
      }
    } finally {
      setIsBusy(false);
    }
  }

  if (!selectedDoc) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        ไม่มีไฟล์เอกสารแนบในคำขอนี้
      </div>
    );
  }

  const downloadUrl = `/api/v1/documents/${selectedDoc.id}/download`;
  const isImage = selectedDoc.mimeType.startsWith("image/");
  const isPdf = selectedDoc.mimeType === "application/pdf";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      {/* Toolbar & Document Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-bold text-gov-navy">
            กระดานตรวจพิจารณาแบบแปลนดิจิทัล (Digital Review &amp; PDF Markup)
          </h2>
          <p className="text-xs text-slate-500">
            คลิกบนพื้นที่เอกสารเพื่อปักหมุดระบุจุดที่ต้องแก้ไขให้ประชาชนเห็นพิกัดชัดเจน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditMarkups && (
            <button
              type="button"
              onClick={() => {
                setIsPinMode((prev) => !prev);
                setDraftCoords(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isPinMode
                  ? "bg-amber-500 text-slate-950 shadow-sm"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {isPinMode ? (
                <>
                  <MousePointerClick className="h-4 w-4" />
                  โหมดคลิกปักหมุด: เปิดอยู่
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" />
                  โหมดเลื่อนดูไฟล์ PDF
                </>
              )}
            </button>
          )}

          <a
            href={downloadUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gov-navy px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5 text-gov-gold" />
            เปิดไฟล์ต้นฉบับเต็มจอ
          </a>
        </div>
      </div>

      {/* Document Tabs */}
      <div className="mt-4 flex flex-wrap gap-2">
        {docs.map((d) => {
          const unresolvedCount = d.markups.filter((m) => !m.isResolved).length;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setSelectedDocId(d.id);
                setDraftCoords(null);
                setActiveMarkupId(null);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                d.id === selectedDoc.id
                  ? "border-gov-teal bg-teal-50 text-gov-navy ring-1 ring-gov-teal/30"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span className="max-w-[180px] truncate">{d.originalFileName}</span>
              {d.markups.length > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    unresolvedCount > 0
                      ? "bg-amber-200 text-amber-950"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {d.markups.length} หมุด
                </span>
              )}
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Split View: Blueprint Canvas (Left) + Markup Comments List (Right) */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              หมวดหมู่:{" "}
              <strong>
                {DOCUMENT_CATEGORY_LABELS_TH[selectedDoc.documentCategory] ??
                  selectedDoc.documentCategory}
              </strong>
            </span>
            <span>
              {isPinMode
                ? "คลิกตำแหน่งใดก็ได้บนกรอบแบบแปลนด้านล่างเพื่อปักหมุด"
                : "สลับเป็น 'โหมดคลิกปักหมุด' ด้านบนหากต้องการเพิ่มจุดสั่งแก้ไข"}
            </span>
          </div>

          <div className="relative h-[440px] w-full overflow-hidden rounded-xl border-2 border-slate-300 bg-slate-900 shadow-inner">
            {/* Underlying Document Viewer:
                When Pin Mode is active on PDF/CAD, render a cross-browser/webview-safe Engineering Blueprint Grid
                (avoids native browser chrome-extension:// PDF plugin intercepting mouse clicks). */}
            {isImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={downloadUrl}
                alt={selectedDoc.originalFileName}
                className="pointer-events-none h-full w-full select-none object-contain"
              />
            ) : isPdf && !isPinMode ? (
              <iframe
                src={`${downloadUrl}#toolbar=0&navpanes=0`}
                title={selectedDoc.originalFileName}
                className="h-full w-full bg-white"
              />
            ) : (
              <div className="pointer-events-none relative flex h-full w-full select-none flex-col justify-between bg-[#0b2239] bg-[linear-gradient(to_right,#183b5e_1px,transparent_1px),linear-gradient(to_bottom,#183b5e_1px,transparent_1px)] bg-[size:28px_28px] p-5 text-slate-200">
                <div className="flex items-center justify-between text-[11px] text-sky-200/80">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <FileCode2 className="h-4 w-4 text-amber-300" />
                    กระดานอ้างอิงพิกัดแบบแปลน: {selectedDoc.originalFileName}
                  </span>
                  <span className="rounded bg-sky-950/80 px-2 py-0.5 font-mono text-[10px]">
                    Scale Grid 0%–100% (คลิกตำแหน่งใดก็ได้เพื่อปักหมุด)
                  </span>
                </div>

                <div className="mx-auto my-auto flex h-64 w-4/5 flex-col justify-between rounded-lg border-2 border-dashed border-sky-400/40 p-4">
                  <div className="flex justify-between font-mono text-[10px] text-sky-300/70">
                    <span>NW Setback (ระยะร่นแนวเขตที่ดิน)</span>
                    <span>NE Elevation / North ↑</span>
                  </div>
                  <div className="mx-auto grid h-40 w-4/5 grid-cols-2 grid-rows-2 border-2 border-sky-300/70 bg-sky-900/20 text-[11px] font-semibold text-sky-100/80">
                    <div className="flex items-center justify-center border-b border-r border-sky-300/50">
                      โซนโครงสร้าง A1 (ผังพื้น/ฐานราก)
                    </div>
                    <div className="flex items-center justify-center border-b border-sky-300/50">
                      โซนโครงสร้าง A2 (บันได/ทางหนีไฟ)
                    </div>
                    <div className="flex items-center justify-center border-r border-sky-300/50">
                      โซนสถาปัตย์ B1 (รูปด้าน/ระยะร่น)
                    </div>
                    <div className="flex items-center justify-center">
                      โซนระบบสุขาภิบาล B2 (ระบายน้ำ)
                    </div>
                  </div>
                  <div className="flex justify-between font-mono text-[10px] text-sky-300/70">
                    <span>SW Frontage Road (แนวถนนสาธารณะ)</span>
                    <span>Title Block / วิศวกรผู้รับรอง</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-sky-300/70">
                  <span>แกน X: 0% (ซ้าย) → 100% (ขวา)</span>
                  <span>
                    กดปุ่ม &ldquo;โหมดเลื่อนดูไฟล์ PDF&rdquo; หรือ &ldquo;เปิดไฟล์ต้นฉบับเต็มจอ&rdquo;
                    ด้านบนเพื่อดูเอกสาร PDF จริง
                  </span>
                </div>
              </div>
            )}

            {/* Interactive Click & Pin Overlay */}
            <div
              onClick={handleCanvasClick}
              className={`absolute inset-0 ${
                isPinMode && canEditMarkups
                  ? "cursor-crosshair bg-amber-500/5"
                  : "pointer-events-none"
              }`}
            >
              {selectedDoc.markups.map((pin, index) => {
                const isSelected = activeMarkupId === pin.id;
                return (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setActiveMarkupId(pin.id);
                    }}
                    style={{
                      left: `${pin.posXPercent}%`,
                      top: `${pin.posYPercent}%`,
                    }}
                    title={`หมุด #${index + 1} (หน้า ${pin.pageNumber}): ${pin.comment}`}
                    className={`pointer-events-auto absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-xs font-extrabold shadow-lg transition ${
                      pin.isResolved ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"
                    } ${isSelected ? "scale-125 ring-4 ring-amber-300" : "hover:scale-110"}`}
                  >
                    {index + 1}
                  </button>
                );
              })}

              {draftCoords && (
                <div
                  style={{
                    left: `${draftCoords.x}%`,
                    top: `${draftCoords.y}%`,
                  }}
                  className="pointer-events-none absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 animate-bounce items-center justify-center rounded-full border-2 border-slate-900 bg-amber-400 text-slate-950 shadow-xl"
                >
                  <MapPin className="h-4 w-4" />
                </div>
              )}
            </div>
          </div>

          {/* New Pin Form when Draft Coordinates Selected */}
          {draftCoords && canEditMarkups && (
            <form
              onSubmit={handleSavePin}
              className="mt-4 rounded-xl border-2 border-amber-300 bg-amber-50 p-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <p className="font-bold text-amber-950">
                  เพิ่มหมุดสั่งแก้ไขใหม่ ณ พิกัด ({draftCoords.x}%, {draftCoords.y}%)
                </p>
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-amber-900">เลขหน้า PDF:</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={draftPageNumber}
                    onChange={(e) => setDraftPageNumber(Number(e.target.value))}
                    className="w-16 rounded border border-amber-300 bg-white px-2 py-1 text-center font-bold"
                  />
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {PRESET_MARKUP_COMMENTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDraftComment(preset)}
                    className="rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] text-amber-950 hover:bg-amber-100"
                  >
                    + {preset}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                required
                value={draftComment}
                onChange={(e) => setDraftComment(e.target.value)}
                placeholder="ระบุรายละเอียดข้อบกพร่องหรือสิ่งที่ต้องการให้แก้ไข..."
                className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
              />

              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDraftCoords(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex items-center gap-1 rounded-lg bg-gov-navy px-4 py-1.5 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5 text-gov-gold" />
                  บันทึกหมุดลงบนแบบแปลน
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Pins & Inspection Notes Sidebar */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-gov-navy">
              รายการจุดปักหมุดบนไฟล์นี้ ({selectedDoc.markups.length})
            </h3>
            {selectedDoc.markups.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">ยังไม่มีหมุดข้อคิดเห็นบนไฟล์นี้</p>
            ) : (
              <ul className="mt-3 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                {selectedDoc.markups.map((pin, idx) => (
                  <li
                    key={pin.id}
                    onClick={() => setActiveMarkupId(pin.id)}
                    className={`cursor-pointer rounded-xl border bg-white p-3 text-xs transition ${
                      activeMarkupId === pin.id
                        ? "border-gov-teal ring-2 ring-gov-teal/25"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-gov-navy">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] text-white ${
                            pin.isResolved ? "bg-emerald-600" : "bg-rose-600"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        หน้าที่ {pin.pageNumber} ({pin.posXPercent}%, {pin.posYPercent}%)
                      </span>

                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          pin.isResolved
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {pin.isResolved ? "ตรวจแก้ไขผ่านแล้ว" : "รอแก้ไข"}
                      </span>
                    </div>

                    <p className="mt-2 text-slate-800">{pin.comment}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      โดย {pin.authorNameTh}
                      {pin.authorPosition ? ` (${pin.authorPosition})` : ""}
                    </p>

                    {canEditMarkups && (
                      <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            void handleToggleResolved(pin.id, pin.isResolved);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-gov-teal hover:underline"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {pin.isResolved ? "เปลี่ยนกลับเป็นรอแก้ไข" : "ทำเครื่องหมายว่าแก้ไขผ่านแล้ว"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            void handleDeletePin(pin.id);
                          }}
                          className="inline-flex items-center gap-1 text-rose-600 hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบ
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
