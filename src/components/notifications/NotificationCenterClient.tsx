"use client";

import { useState } from "react";
import type { NotificationChannel } from "@prisma/client";
import { Bell, CheckCheck, Mail, MessageCircle, Smartphone } from "lucide-react";

export interface NotificationViewItem {
  id: string;
  channel: NotificationChannel;
  title: string;
  body: string;
  targetMasked: string;
  providerRef: string | null;
  isRead: boolean;
  createdAtIso: string;
}

interface NotificationCenterClientProps {
  initialItems: NotificationViewItem[];
}

const CHANNEL_BADGES: Record<NotificationChannel, { label: string; colorClass: string }> = {
  IN_APP: { label: "Web In-App", colorClass: "bg-blue-100 text-blue-800" },
  EMAIL: { label: "Email", colorClass: "bg-indigo-100 text-indigo-800" },
  SMS: { label: "SMS Gateway", colorClass: "bg-amber-100 text-amber-900" },
  LINE_OA: { label: "LINE Official Account", colorClass: "bg-emerald-100 text-emerald-800" },
};

export function NotificationCenterClient({ initialItems }: NotificationCenterClientProps) {
  const [items, setItems] = useState<NotificationViewItem[]>(initialItems);
  const [filter, setFilter] = useState<"ALL" | "UNREAD" | "EXTERNAL">("ALL");
  const [isUpdating, setIsUpdating] = useState(false);

  const unreadCount = items.filter((n) => !n.isRead).length;

  const filteredItems = items.filter((n) => {
    if (filter === "UNREAD") return !n.isRead;
    if (filter === "EXTERNAL") return n.channel !== "IN_APP";
    return true;
  });

  async function handleMarkAllRead() {
    setIsUpdating(true);
    try {
      const res = await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
        window.location.reload();
      }
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleMarkOneRead(id: string) {
    const res = await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id }),
    });
    if (res.ok) {
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, isRead: true } : item)));
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              filter === "ALL"
                ? "bg-gov-navy text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            ทั้งหมด ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("UNREAD")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              filter === "UNREAD"
                ? "bg-gov-teal text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            ยังไม่อ่าน ({unreadCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("EXTERNAL")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              filter === "EXTERNAL"
                ? "bg-emerald-700 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            ประวัติส่ง LINE OA / SMS / Email
          </button>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gov-teal bg-teal-50 px-3.5 py-2 text-xs font-bold text-gov-teal hover:bg-teal-100 disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            ทำเครื่องหมายว่าอ่านแล้วทั้งหมด
          </button>
        )}
      </div>

      {filteredItems.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500">ไม่มีรายการแจ้งเตือนในหมวดนี้</div>
      ) : (
        <ul className="mt-4 space-y-3">
          {filteredItems.map((n) => {
            const badge = CHANNEL_BADGES[n.channel];
            return (
              <li
                key={n.id}
                onClick={() => {
                  if (!n.isRead) void handleMarkOneRead(n.id);
                }}
                className={`cursor-pointer rounded-xl border p-4 transition ${
                  n.isRead
                    ? "border-slate-200 bg-slate-50/50"
                    : "border-gov-teal/40 bg-teal-50/40 ring-1 ring-gov-teal/20"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 font-bold ${badge.colorClass}`}>
                      {n.channel === "LINE_OA" && <MessageCircle className="mr-1 inline h-3 w-3" />}
                      {n.channel === "EMAIL" && <Mail className="mr-1 inline h-3 w-3" />}
                      {n.channel === "SMS" && <Smartphone className="mr-1 inline h-3 w-3" />}
                      {n.channel === "IN_APP" && <Bell className="mr-1 inline h-3 w-3" />}
                      {badge.label}
                    </span>
                    {!n.isRead && (
                      <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        ใหม่
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {new Date(n.createdAtIso).toLocaleString("th-TH")}
                  </span>
                </div>

                <h3 className="mt-2 text-sm font-bold text-gov-navy">{n.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">{n.body}</p>
                <p className="mt-2 font-mono text-[11px] text-slate-400">
                  ปลายทาง: {n.targetMasked}
                  {n.providerRef ? ` • Ref: ${n.providerRef}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
