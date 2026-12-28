import Link from "next/link";
import { Building2, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { getCurrentSession, getDefaultPortalPath } from "@/modules/auth/session";
import {
  EXECUTIVE_DASHBOARD_ROLES,
  OFFICER_PORTAL_ROLES,
  ROLE_LABELS_TH,
} from "@/modules/auth/rbac";

export async function TopNav() {
  const session = await getCurrentSession();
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

          {session ? (
            <>
              <Link
                href={getDefaultPortalPath(session.role)}
                className="rounded-md bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 sm:text-sm"
              >
                แดชบอร์ดของฉัน
              </Link>

              {OFFICER_PORTAL_ROLES.includes(session.role) && (
                <Link
                  href="/officer"
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white sm:text-sm"
                >
                  ระบบตรวจแบบ/อนุมัติ
                </Link>
              )}

              {EXECUTIVE_DASHBOARD_ROLES.includes(session.role) && (
                <Link
                  href="/admin"
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-white/10 sm:text-sm"
                >
                  ผู้บริหาร &amp; Audit Log
                </Link>
              )}

              <div className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs md:flex">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span className="font-semibold text-white">{session.fullNameTh}</span>
                <span className="text-slate-300">({ROLE_LABELS_TH[session.role]})</span>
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
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-md bg-gov-gold px-4 py-2 text-xs font-semibold text-gov-navy shadow-sm transition hover:bg-amber-400 sm:text-sm"
            >
              <ShieldCheck className="h-4 w-4" />
              เข้าสู่ระบบ / ยืนยันตัวตน ThaID
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
