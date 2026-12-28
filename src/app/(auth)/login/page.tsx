import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { LoginTabs } from "@/components/auth/LoginTabs";
import { getCurrentSession, getDefaultPortalPath } from "@/modules/auth/session";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; error?: string }>;
}) {
  const session = await getCurrentSession();
  if (session) {
    redirect(getDefaultPortalPath(session.role));
  }

  const params = await searchParams;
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

      <LoginTabs initialTab={initialTab} isDevMode={isDevMode} errorCode={params.error} />
    </div>
  );
}
