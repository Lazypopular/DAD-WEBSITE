import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/db";
import { LoginTabs } from "@/components/auth/LoginTabs";
import { ROLE_LABELS_TH } from "@/modules/auth/rbac";
import { getCurrentSession, getDefaultPortalPath } from "@/modules/auth/session";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; error?: string; switch?: string; next?: string }>;
}) {
  const params = await searchParams;
  const session = await getCurrentSession();

  // Verify the session user genuinely exists in PostgreSQL (prevents infinite redirect loop on stale cookies)
  const activeUser = session
    ? await prisma.user.findFirst({
        where: { id: session.userId, isActive: true },
        select: { id: true, fullNameTh: true, role: true },
      })
    : null;

  const wantsExplicitSwitch = Boolean(params.tab || params.switch);

  if (activeUser && !wantsExplicitSwitch) {
    redirect(getDefaultPortalPath(activeUser.role));
  }

  const initialTab = params.tab === "staff" ? "staff" : "citizen";
  const isDevMode = process.env.NODE_ENV !== "production";

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="mb-6 text-center">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gov-navy text-gov-gold shadow">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="mt-3 text-2xl font-bold text-gov-navy sm:text-3xl">
          ระบบยืนยันตัวตนและจัดการสิทธิ์ (Identity &amp; RBAC)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          รองรับการยืนยันตัวตนผ่าน Digital ID (ThaID), ระบบ OTP โทรศัพท์มือถือ และบัญชีเจ้าหน้าที่ตามโครงสร้าง อปท.
        </p>
      </div>

      {activeUser && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-950">
          <span>
            ขณะนี้คุณเข้าสู่ระบบเป็น <strong>{activeUser.fullNameTh}</strong> (
            {ROLE_LABELS_TH[activeUser.role]}) — สามารถเข้าสู่ระบบบัญชีอื่นด้านล่างเพื่อสลับบทบาทได้ทันที
          </span>
          <Link
            href={getDefaultPortalPath(activeUser.role)}
            prefetch={false}
            className="inline-flex items-center gap-1 rounded-lg bg-gov-teal px-3 py-1.5 font-bold text-white hover:bg-teal-800"
          >
            ไปหน้าแดชบอร์ดปัจจุบัน
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <LoginTabs initialTab={initialTab} isDevMode={isDevMode} errorCode={params.error} />
    </div>
  );
}
