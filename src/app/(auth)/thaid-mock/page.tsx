import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, Smartphone, UserCheck } from "lucide-react";
import { getThaIDProvider } from "@/adapters/thaid/thaid.adapter";
import { maskCitizenIdFromLast4, getCitizenIdLast4, maskPhone } from "@/lib/crypto";

export default async function ThaIDMockPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const provider = getThaIDProvider();
  if (provider.mode === "production") {
    redirect("/login");
  }

  const params = await searchParams;
  const state = params.state ?? "";
  const profiles = provider.listMockProfiles();

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-lg">
        <div className="bg-gradient-to-r from-indigo-950 via-indigo-900 to-blue-900 px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
              <Smartphone className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <span className="inline-block rounded bg-amber-400/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                DEVELOPMENT MOCK ADAPTER
              </span>
              <h1 className="text-lg font-bold">จำลองการยืนยันตัวตนดิจิทัล ThaID (กรมการปกครอง)</h1>
            </div>
          </div>
        </div>

        <div className="p-6">
          <p className="text-sm text-slate-600">
            เลือกบัญชีประชาชนจำลองด้านล่างเพื่อทดสอบกระบวนการยืนยันตัวตน OAuth 2.0 / OIDC Callback,
            การเข้ารหัสเลขประจำตัวประชาชน <code className="font-mono text-xs">AES-256-GCM</code>{" "}
            และการบันทึก <code className="font-mono text-xs">AuditLog</code> อัตโนมัติ:
          </p>

          <div className="mt-5 space-y-3">
            {profiles.map((profile) => {
              const callbackHref = `/api/v1/auth/thaid/callback?code=${encodeURIComponent(
                profile.code,
              )}&state=${encodeURIComponent(state)}`;
              return (
                <a
                  key={profile.code}
                  href={callbackHref}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-4 transition hover:border-indigo-500 hover:bg-indigo-50/50"
                >
                  <div>
                    <p className="font-bold text-gov-navy">{profile.fullNameTh}</p>
                    <p className="text-xs text-slate-500">{profile.labelTh}</p>
                    <p className="mt-1 font-mono text-xs text-slate-600">
                      เลขประจำตัวประชาชน:{" "}
                      {maskCitizenIdFromLast4(getCitizenIdLast4(profile.citizenId))} • โทร:{" "}
                      {maskPhone(profile.phone)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white">
                    <UserCheck className="h-4 w-4" />
                    ยินยอมยืนยันตัวตน
                  </span>
                </a>
              );
            })}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ตรวจป้องกัน CSRF OAuth State ทุกครั้ง
            </span>
            <Link href="/login" className="font-medium text-indigo-700 hover:underline">
              ยกเลิกและกลับหน้าเข้าสู่ระบบ
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
