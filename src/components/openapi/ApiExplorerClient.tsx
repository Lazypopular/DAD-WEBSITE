"use client";

import { useState } from "react";
import { Check, Code2, Copy, ExternalLink, Loader2, Play, Shield, X } from "lucide-react";
import type { OpenApiEndpointSummary } from "@/modules/openapi/openapi-spec";

interface ApiExplorerClientProps {
  endpoints: OpenApiEndpointSummary[];
}

interface EndpointTestResult {
  status: number;
  ok: boolean;
  durationMs: number;
  formattedBody: string;
}

const METHOD_COLORS: Record<OpenApiEndpointSummary["method"], string> = {
  GET: "bg-emerald-100 text-emerald-800 border-emerald-300",
  POST: "bg-blue-100 text-blue-800 border-blue-300",
  PUT: "bg-indigo-100 text-indigo-800 border-indigo-300",
  PATCH: "bg-amber-100 text-amber-900 border-amber-300",
  DELETE: "bg-rose-100 text-rose-800 border-rose-300",
};

export function ApiExplorerClient({ endpoints }: ApiExplorerClientProps) {
  const [selectedTag, setSelectedTag] = useState<string>("ALL");
  const [callingKey, setCallingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [resultsByKey, setResultsByKey] = useState<Record<string, EndpointTestResult>>({});

  const tags = Array.from(new Set(endpoints.map((e) => e.tag)));
  const visibleEndpoints =
    selectedTag === "ALL" ? endpoints : endpoints.filter((e) => e.tag === selectedTag);

  async function handleTryEndpoint(ep: OpenApiEndpointSummary) {
    const key = `${ep.method}:${ep.path}`;
    setCallingKey(key);
    const startedAt = performance.now();

    try {
      const res = await fetch(ep.path, {
        method: ep.method,
        credentials: "same-origin",
        headers: ep.sampleBody
          ? { "Content-Type": "application/json", Accept: "application/json" }
          : { Accept: "application/json" },
        ...(ep.sampleBody ? { body: JSON.stringify(ep.sampleBody) } : {}),
      });

      const durationMs = Math.round(performance.now() - startedAt);
      const rawText = await res.text();
      let formattedBody = rawText;
      try {
        formattedBody = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        // Keep raw text if non-JSON
      }

      setResultsByKey((prev) => ({
        ...prev,
        [key]: {
          status: res.status,
          ok: res.ok,
          durationMs,
          formattedBody,
        },
      }));
    } catch (err) {
      const durationMs = Math.round(performance.now() - startedAt);
      setResultsByKey((prev) => ({
        ...prev,
        [key]: {
          status: 0,
          ok: false,
          durationMs,
          formattedBody:
            err instanceof Error
              ? `เกิดข้อผิดพลาดในการเชื่อมต่อ: ${err.message}`
              : "เกิดข้อผิดพลาดในการเรียก API",
        },
      }));
    } finally {
      setCallingKey(null);
    }
  }

  async function handleCopyJson(key: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard permission denial
    }
  }

  function closeResult(key: string) {
    setResultsByKey((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  return (
    <div className="space-y-6">
      {/* Tag Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedTag("ALL")}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              selectedTag === "ALL"
                ? "bg-gov-navy text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            ทั้งหมด ({endpoints.length})
          </button>
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                selectedTag === tag
                  ? "bg-gov-teal text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>

        <a
          href="/api/v1/openapi.json"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gov-navy px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          <Code2 className="h-4 w-4 text-gov-gold" />
          เปิดไฟล์ OpenAPI 3.1 JSON
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Endpoints Catalog with Inline Live Response Drawer */}
      <div className="space-y-3">
        {visibleEndpoints.map((ep) => {
          const key = `${ep.method}:${ep.path}`;
          const isThisCalling = callingKey === key;
          const result = resultsByKey[key];

          return (
            <div
              key={key}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-block w-16 rounded-lg border py-1 text-center font-mono text-xs font-extrabold ${METHOD_COLORS[ep.method]}`}
                    >
                      {ep.method}
                    </span>
                    <code className="font-mono text-sm font-bold text-gov-navy">{ep.path}</code>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {ep.tag}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{ep.summaryTh}</p>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                    <Shield className="h-3 w-3 text-gov-teal" />
                    {ep.authRequired}
                  </span>

                  {ep.tryableInBrowser && (
                    <button
                      type="button"
                      disabled={isThisCalling}
                      onClick={() => void handleTryEndpoint(ep)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gov-teal px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-95 disabled:opacity-60"
                    >
                      {isThisCalling ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          กำลังยิง API...
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          {result ? "ยิงซ้ำอีกครั้ง" : "ทดสอบยิง API"}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Expanded Result Console right below the clicked endpoint */}
              {result && (
                <div className="border-t border-slate-800 bg-slate-950 p-4 text-xs text-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-extrabold ${
                          result.ok
                            ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40"
                            : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40"
                        }`}
                      >
                        HTTP {result.status}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {ep.method} {ep.path} • ตอบกลับใน {result.durationMs} ms
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyJson(key, result.formattedBody)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-800"
                      >
                        {copiedKey === key ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            คัดลอกแล้ว
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            คัดลอก JSON
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => closeResult(key)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                        ซ่อน
                      </button>
                    </div>
                  </div>

                  {ep.sampleBody && (
                    <div className="mt-2.5 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
                      <p className="font-mono text-[10px] font-bold uppercase text-amber-300">
                        Request Payload (JSON):
                      </p>
                      <pre className="mt-1 overflow-auto font-mono text-[11px] text-slate-300">
                        {JSON.stringify(ep.sampleBody, null, 2)}
                      </pre>
                    </div>
                  )}

                  <pre className="mt-2.5 max-h-80 overflow-auto rounded-lg bg-slate-900/50 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                    {result.formattedBody}
                  </pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
