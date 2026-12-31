import Link from "next/link";
import {
  BarChart3,
  Bell,
  Building2,
  LogOut,
  QrCode,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession, getDefaultPortalPath } from "@/modules/auth/session";
import {
  EXECUTIVE_DASHBOARD_ROLES,
  OFFICER_PORTAL_ROLES,
  ROLE_LABELS_TH,
} from "@/modules/auth/rbac";

export async function TopNav() {
  const rawSession = await getCurrentSession();
  const verifiedUser = rawSession
    ? await prisma.user.findFirst({
        where: { id: rawSession.userId, isActive: true },
        select: { id: true, fullNameTh: true, role: true },
      })
    : null;

  const unreadCount = verifiedUser
    ? await prisma.notificationLog.count({
        where: { recipientUserId: verifiedUser.id, isRead: false },
      })
    : 0;

  const orgName = process.env.NEXT_PUBLIC_ORG_NAME ?? "เทศบาลนครตัวอย่าง (แพลตฟอร์มบริการดิจิทัล อปท.)";

  return (
    <header className="sticky top-0 z-40 border-b border-gov-gold/30 bg-gov-navy text-white shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gov-gold/20 ring-1 ring-gov-gold/60">
            <Building2 className="h-6 w-6 text-gov-gold" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight tracking-wide text-white sm:text-base">
              {orgName}
            </p>
            <p className="text-xs text-slate-300">
              Government Digital Service Platform &amp; e-Filing Building Permit
            </p>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white sm:text-sm"
          >
            หน้าหลัก
          </Link>

          <Link
            href="/verify"
            prefetch={false}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-white/10 hover:text-emerald-200 sm:text-sm"
          >
            <QrCode className="h-3.5 w-3.5" />
            ตรวจใบอนุญาต (QR)
          </Link>

          {verifiedUser ? (
            <>
              <Link
                href={getDefaultPortalPath(verifiedUser.role)}
                prefetch={false}
                className="rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25 sm:text-sm"
              >
                แดชบอร์ดของฉัน
              </Link>

              {OFFICER_PORTAL_ROLES.includes(verifiedUser.role) && (
                <Link
                  href="/officer"
                  prefetch={false}
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white sm:text-sm"
                >
                  ระบบตรวจแบบ/อนุมัติ
                </Link>
              )}

              {EXECUTIVE_DASHBOARD_ROLES.includes(verifiedUser.role) && (
                <>
                  <Link
                    href="/admin/war-room"
                    prefetch={false}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-400/15 px-2.5 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-amber-400/25 sm:text-sm"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    War Room
                  </Link>
                  <Link
                    href="/admin"
                    prefetch={false}
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 sm:text-sm"
                  >
                    Admin &amp; Audit
                  </Link>
                </>
              )}

              <Link
                href="/notifications"
                prefetch={false}
                title="ศูนย์การแจ้งเตือน"
                className="relative inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/15"
              >
                <Bell className="h-3.5 w-3.5 text-gov-gold" />
                <span className="hidden sm:inline">แจ้งเตือน</span>
                {unreadCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>

              <Link
                href={verifiedUser.role === "CITIZEN" ? "/login?tab=staff" : "/login?switch=1"}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
              >
                <Users className="h-3.5 w-3.5 text-gov-gold" />
                สลับบัญชี
              </Link>

              <div className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs xl:flex">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span className="font-semibold text-white">{verifiedUser.fullNameTh}</span>
                <span className="text-slate-300">({ROLE_LABELS_TH[verifiedUser.role]})</span>
              </div>

              <form action="/api/v1/auth/logout" method="POST">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-100 transition hover:bg-rose-500/30"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  ออกจากระบบ
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                href="/login?tab=staff"
                prefetch={false}
                className="rounded-md border border-white/25 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-white/15 sm:text-sm"
              >
                สำหรับเจ้าหน้าที่ อปท.
              </Link>
              <Link
                href="/login"
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-md bg-gov-gold px-4 py-2 text-xs font-semibold text-gov-navy shadow-sm transition hover:bg-amber-400 sm:text-sm"
              >
                <ShieldCheck className="h-4 w-4" />
                เข้าสู่ระบบประชาชน / ThaID
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
