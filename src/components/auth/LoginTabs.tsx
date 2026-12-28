"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from "lucide-react";

interface LoginTabsProps {
  initialTab: "citizen" | "staff";
  isDevMode: boolean;
  errorCode?: string;
}

const DEV_STAFF_ACCOUNTS = [
  {
    roleLabel: "1. นายช่างผู้ตรวจแบบ (กองช่าง)",
    email: "engineer@municipality.go.th",
  },
  {
    roleLabel: "2. หัวหน้าฝ่ายควบคุมอาคาร (กองช่าง)",
    email: "head.building@municipality.go.th",
  },
  {
    roleLabel: "3. ผู้อำนวยการกองช่าง",
    email: "director.eng@municipality.go.th",
  },
  {
    roleLabel: "4. ปลัดเทศบาล (สำนักปลัด)",
    email: "clerk@municipality.go.th",
  },
  {
    roleLabel: "5. นายกเทศมนตรี (ผู้มีอำนาจลงนามใบ อ.1)",
    email: "mayor@municipality.go.th",
  },
  {
    roleLabel: "ผู้ดูแลระบบกลาง (System Admin)",
    email: "admin@municipality.go.th",
  },
];

export function LoginTabs({ initialTab, isDevMode, errorCode }: LoginTabsProps) {
  const [activeTab, setActiveTab] = useState<"citizen" | "staff">(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [citizenMode, setCitizenMode] = useState<"LOGIN" | "REGISTER">("LOGIN");
  const [accountType, setAccountType] = useState<"CITIZEN" | "JURISTIC">("CITIZEN");

  // Citizen form states
  const [citizenOrTaxId, setCitizenOrTaxId] = useState("");
  const [phone, setPhone] = useState("");
  const [fullNameTh, setFullNameTh] = useState("");
  const [citizenEmail, setCitizenEmail] = useState("");
  const [pdpaAccepted, setPdpaAccepted] = useState(false);

  // OTP Challenge states
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [refCode, setRefCode] = useState<string | null>(null);
  const [devPreviewOtp, setDevPreviewOtp] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");

  // Staff login states
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    errorCode ? "การยืนยันตัวตนผ่าน ThaID ไม่สำเร็จหรือหมดเวลา กรุณาลองใหม่อีกครั้ง" : null,
  );

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: citizenMode,
          accountType,
          citizenOrTaxId,
          phone,
          fullNameTh: citizenMode === "REGISTER" ? fullNameTh : undefined,
          email: citizenMode === "REGISTER" ? citizenEmail : undefined,
          pdpaAccepted: citizenMode === "REGISTER" ? pdpaAccepted : undefined,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: {
          challengeId: string;
          refCode: string;
          devPreviewOtp?: string;
        };
        error?: {
          message: string;
          details?: Array<{ field: string; issue: string }>;
        };
      };

      if (!res.ok || !json.success || !json.data) {
        const firstDetail = json.error?.details?.[0]?.issue;
        setErrorMessage(firstDetail ?? json.error?.message ?? "ไม่สามารถส่งรหัส OTP ได้");
        return;
      }

      setChallengeId(json.data.challengeId);
      setRefCode(json.data.refCode);
      setDevPreviewOtp(json.data.devPreviewOtp ?? null);
      setOtpCode("");
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeId) return;
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/v1/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          otpCode,
          mode: citizenMode,
          accountType,
          citizenOrTaxId,
          phone,
          fullNameTh: citizenMode === "REGISTER" ? fullNameTh : undefined,
          email: citizenMode === "REGISTER" ? citizenEmail : undefined,
        }),
      });

      const json = (await res.json()) as {
        success: boolean;
        data?: { redirectTo: string };
        error?: { message: string; details?: Array<{ field: string; issue: string }> };
      };

      if (!res.ok || !json.success || !json.data) {
        const firstDetail = json.error?.details?.[0]?.issue;
        setErrorMessage(firstDetail ?? json.error?.message ?? "ยืนยันรหัส OTP ไม่สำเร็จ");
        setIsLoading(false);
        return;
      }

      window.location.assign(json.data.redirectTo);
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการตรวจสอบรหัส OTP");
      setIsLoading(false);
    }
  }

  async function handleStaffLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/v1/auth/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: staffEmail,
          password: staffPassword,
        }),
      });

      const json = (await res.json()) as {
        success: boolean;
        data?: { redirectTo: string };
        error?: { message: string };
      };

      if (!res.ok || !json.success || !json.data) {
        setErrorMessage(json.error?.message ?? "เข้าสู่ระบบเจ้าหน้าที่ไม่สำเร็จ");
        setIsLoading(false);
        return;
      }

      window.location.assign(json.data.redirectTo);
    } catch {
      setErrorMessage("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      setIsLoading(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
      {/* Main Role Tabs */}
      <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
        <button
          type="button"
          onClick={() => {
            setActiveTab("citizen");
            setErrorMessage(null);
          }}
          className={`flex items-center justify-center gap-2 px-4 py-4 text-sm font-bold transition ${
            activeTab === "citizen"
              ? "border-b-2 border-gov-teal bg-white text-gov-navy"
              : "text-slate-500 hover:text-gov-navy"
          }`}
        >
          <Smartphone className="h-4 w-4 text-gov-teal" />
          ประชาชน / นิติบุคคล
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("staff");
            setErrorMessage(null);
          }}
          className={`flex items-center justify-center gap-2 px-4 py-4 text-sm font-bold transition ${
            activeTab === "staff"
              ? "border-b-2 border-gov-navy bg-white text-gov-navy"
              : "text-slate-500 hover:text-gov-navy"
          }`}
        >
          <Building2 className="h-4 w-4 text-gov-navy" />
          เจ้าหน้าที่และผู้บริหาร อปท.
        </button>
      </div>

      <div className="p-6 sm:p-8">
        {errorMessage && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {activeTab === "citizen" ? (
          <div>
            {/* ThaID Digital ID Primary Login */}
            <a
              href="/api/v1/auth/thaid/start"
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-indigo-900 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-800"
            >
              <ShieldCheck className="h-5 w-5 text-amber-300" />
              ยืนยันตัวตนและเข้าสู่ระบบด้วยแอปพลิเคชัน ThaID (กรมการปกครอง)
            </a>

            <div className="relative my-6 flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <span className="relative bg-white px-3 text-xs font-medium text-slate-500">
                หรือใช้งานด้วยเลขประจำตัว 13 หลัก + รหัส OTP ทางโทรศัพท์มือถือ
              </span>
            </div>

            {/* Sub-toggle Login vs Register */}
            <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setCitizenMode("LOGIN");
                  setChallengeId(null);
                  setErrorMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  citizenMode === "LOGIN"
                    ? "bg-white text-gov-navy shadow-sm"
                    : "text-slate-600 hover:text-gov-navy"
                }`}
              >
                เข้าสู่ระบบด้วย OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setCitizenMode("REGISTER");
                  setChallengeId(null);
                  setErrorMessage(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  citizenMode === "REGISTER"
                    ? "bg-white text-gov-navy shadow-sm"
                    : "text-slate-600 hover:text-gov-navy"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                ลงทะเบียนผู้ใช้งานใหม่
              </button>
            </div>

            {!challengeId ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={`flex cursor-pointer items-center justify-center rounded-lg border p-2.5 text-xs font-semibold ${
                      accountType === "CITIZEN"
                        ? "border-gov-teal bg-teal-50/50 text-gov-teal"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    <input
                      type="radio"
                      name="accountType"
                      value="CITIZEN"
                      checked={accountType === "CITIZEN"}
                      onChange={() => setAccountType("CITIZEN")}
                      className="sr-only"
                    />
                    บุคคลธรรมดา (บัตรประชาชน)
                  </label>
                  <label
                    className={`flex cursor-pointer items-center justify-center rounded-lg border p-2.5 text-xs font-semibold ${
                      accountType === "JURISTIC"
                        ? "border-gov-teal bg-teal-50/50 text-gov-teal"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    <input
                      type="radio"
                      name="accountType"
                      value="JURISTIC"
                      checked={accountType === "JURISTIC"}
                      onChange={() => setAccountType("JURISTIC")}
                      className="sr-only"
                    />
                    นิติบุคคล (เลขทะเบียน 13 หลัก)
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {accountType === "CITIZEN"
                      ? "เลขประจำตัวประชาชน (13 หลัก)"
                      : "เลขทะเบียนนิติบุคคล (13 หลัก)"}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={20}
                    required
                    value={citizenOrTaxId}
                    onChange={(e) => setCitizenOrTaxId(e.target.value)}
                    placeholder="กรอกตัวเลข 13 หลัก (เข้ารหัส AES-256-GCM)"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-gov-teal focus:outline-none focus:ring-2 focus:ring-gov-teal/20"
                  />
                  {isDevMode && citizenMode === "LOGIN" && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountType("CITIZEN");
                        setCitizenOrTaxId("1100700123455");
                        setPhone("0812345678");
                      }}
                      className="mt-1 text-[11px] font-medium text-gov-teal hover:underline"
                    >
                      [Dev] คลิกเพื่อกรอกบัญชีทดสอบ นายสมชาย ใจดี (1100700123455)
                    </button>
                  )}
                </div>

                {citizenMode === "REGISTER" && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        {accountType === "CITIZEN"
                          ? "คำนำหน้าและชื่อ-นามสกุล (ภาษาไทย)"
                          : "ชื่อบริษัท / ห้างหุ้นส่วนนิติบุคคล"}
                      </label>
                      <input
                        type="text"
                        required
                        value={fullNameTh}
                        onChange={(e) => setFullNameTh(e.target.value)}
                        placeholder="เช่น นายกิตติพงศ์ พัฒนาการ"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-gov-teal focus:outline-none focus:ring-2 focus:ring-gov-teal/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        อีเมลสำหรับรับหนังสือแจ้งเตือน (ถ้ามี)
                      </label>
                      <input
                        type="email"
                        value={citizenEmail}
                        onChange={(e) => setCitizenEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-gov-teal focus:outline-none focus:ring-2 focus:ring-gov-teal/20"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    เบอร์โทรศัพท์มือถือสำหรับรับรหัส OTP (10 หลัก)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812345678"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-gov-teal focus:outline-none focus:ring-2 focus:ring-gov-teal/20"
                  />
                </div>

                {citizenMode === "REGISTER" && (
                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={pdpaAccepted}
                      onChange={(e) => setPdpaAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-gov-teal"
                    />
                    <span>
                      ข้าพเจ้ายินยอมให้จัดเก็บและประมวลผลข้อมูลส่วนบุคคลเพื่อการพิจารณาคำขออนุญาตทางอิเล็กทรอนิกส์ตาม{" "}
                      <strong className="text-slate-800">
                        พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)
                      </strong>
                    </span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full rounded-xl bg-gov-teal px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-50"
                >
                  {isLoading ? "กำลังส่งรหัส OTP..." : "ขอรับรหัสยืนยันตัวตน OTP"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-xs text-teal-900">
                  <p className="font-bold">ระบบได้ส่งรหัส OTP 6 หลักแล้ว (รหัสอ้างอิง Ref: {refCode})</p>
                  {devPreviewOtp && (
                    <div className="mt-2 flex items-center justify-between rounded-lg bg-amber-100 px-3 py-2 text-amber-950">
                      <span>
                        <strong>[DEV MOCK SMS]</strong> รหัส OTP ทดสอบคือ:{" "}
                        <code className="font-mono text-sm font-bold">{devPreviewOtp}</code>
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtpCode(devPreviewOtp)}
                        className="rounded bg-amber-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-900"
                      >
                        กรอกอัตโนมัติ
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    รหัสยืนยัน OTP (ตัวเลข 6 หลัก)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="XXXXXX"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-4 py-3 text-center font-mono text-xl tracking-widest focus:border-gov-teal focus:outline-none focus:ring-2 focus:ring-gov-teal/20"
                  />
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setChallengeId(null);
                      setDevPreviewOtp(null);
                    }}
                    className="w-1/3 rounded-xl border border-slate-300 px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    ย้อนกลับ
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-2/3 rounded-xl bg-gov-teal px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
                  >
                    {isLoading ? "กำลังตรวจสอบ..." : "ยืนยันรหัส OTP และเข้าสู่ระบบ"}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          /* Staff Login Form */
          <div>
            <form onSubmit={handleStaffLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  อีเมลราชการเจ้าหน้าที่ (Official Email)
                </label>
                <input
                  type="email"
                  required
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="officer@municipality.go.th"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-gov-navy focus:outline-none focus:ring-2 focus:ring-gov-navy/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  รหัสผ่าน (Password)
                </label>
                <input
                  type="password"
                  required
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-gov-navy focus:outline-none focus:ring-2 focus:ring-gov-navy/20"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gov-navy px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
              >
                <Lock className="h-4 w-4 text-gov-gold" />
                {isLoading ? "กำลังตรวจสอบสิทธิ์ RBAC..." : "เข้าสู่ระบบเจ้าหน้าที่ อปท."}
              </button>
            </form>

            {isDevMode && (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <KeyRound className="h-4 w-4 text-amber-700" />
                  บัญชีทดสอบสายงานอนุมัติ อปท. (คลิกเพื่อกรอกอัตโนมัติ — เฉพาะโหมดพัฒนา)
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {DEV_STAFF_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setStaffEmail(acc.email);
                        setStaffPassword("GovStaff@2569");
                      }}
                      className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-left text-xs transition hover:border-gov-navy hover:bg-slate-50"
                    >
                      <span className="font-semibold text-slate-800">{acc.roleLabel}</span>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-gov-teal" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
