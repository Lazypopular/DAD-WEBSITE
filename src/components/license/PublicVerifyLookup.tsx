"use client";

import { useState } from "react";
import { QrCode, Search } from "lucide-react";

export function PublicVerifyLookup() {
  const [query, setQuery] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    window.location.assign(`/verify/${encodeURIComponent(cleaned)}`);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gov-navy text-gov-gold">
          <QrCode className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-base font-bold text-gov-navy">
            ค้นหาด้วยรหัสตรวจสอบ QR Token หรือเลขที่ใบอนุญาต (เช่น อ.1-1234/2569)
          </h2>
          <p className="text-xs text-slate-500">
            ใช้กล้องสมาร์ตโฟนสแกน QR Code บนมุมซ้ายล่างของใบอนุญาต อ.1 หรือวางรหัสตรวจสอบด้านล่าง
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          required
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="กรอกรหัส Verification Token หรือเลขที่ใบอนุญาต อ.1-XXXX/2569 ..."
          className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-gov-teal focus:outline-none focus:ring-2 focus:ring-gov-teal/20"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gov-teal px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800"
        >
          <Search className="h-4 w-4" />
          ตรวจสอบความถูกต้อง
        </button>
      </div>
    </form>
  );
}
