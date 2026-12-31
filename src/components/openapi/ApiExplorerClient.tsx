"use client";

import { useState } from "react";
import { Code2, ExternalLink, Play, Shield } from "lucide-react";
import type { OpenApiEndpointSummary } from "@/modules/openapi/openapi-spec";

interface ApiExplorerClientProps {
  endpoints: OpenApiEndpointSummary[];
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
  const [liveResponsePath, setLiveResponsePath] = useState<string | null>(null);
  const [liveResponseJson, setLiveResponseJson] = useState<string>("");
  const [isCalling, setIsCalling] = useState(false);

  const tags = Array.from(new Set(endpoints.map((e) => e.tag)));
  const visibleEndpoints =
    selectedTag === "ALL" ? endpoints : endpoints.filter((e) => e.tag === selectedTag);

  async function handleTryEndpoint(path: string) {
    setIsCalling(true);
    setLiveResponsePath(path);
    setLiveResponseJson("กำลังเรียกใช้งาน API ...");
    try {
      const res = await fetch(path);
      const data = (await res.json()) as unknown;
      setLiveResponseJson(`HTTP ${res.status}\n` + JSON.stringify(data, null, 2));
    } catch {
      setLiveResponseJson("เกิดข้อผิดพลาดในการเรียก API");
    } finally {
      setIsCalling(false);
    }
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

      {/* Live Response Inspector */}
      {liveResponsePath && (
        <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-xs text-emerald-300 shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-mono font-bold text-amber-300">
              Live Response: GET {liveResponsePath}
            </span>
            <button
              type="button"
              onClick={() => setLiveResponsePath(null)}
              className="text-slate-400 hover:text-white"
            >
              ปิดหน้าต่างผลลัพธ์ ✕
            </button>
          </div>
          <pre className="mt-3 max-h-72 overflow-auto font-mono text-[11px] leading-relaxed">
            {liveResponseJson}
          </pre>
        </div>
      )}

      {/* Endpoints Catalog */}
      <div className="space-y-3">
        {visibleEndpoints.map((ep) => (
          <div
            key={`${ep.method}:${ep.path}`}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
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
                  disabled={isCalling}
                  onClick={() => void handleTryEndpoint(ep.path)}
                  className="inline-flex items-center gap-1 rounded-xl bg-gov-teal px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <Play className="h-3 w-3" />
                  ทดสอบยิง API
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
