import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/db";
import { PublicVerifyLookup } from "@/components/license/PublicVerifyLookup";

export const dynamic = "force-dynamic";

export default async function PublicVerificationIndexPage() {
  const recentPermits = await prisma.issuedPermit.findMany({
    where: { isRevoked: false },
    orderBy: { issuedAt: "desc" },
    take: 5,
    include: {
      application: {
        select: {
          applicationNumber: true,
          applicant: { select: { fullNameTh: true } },
        },
      },
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6 lg:py-14">
      <div className="text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald-600/20">
          <ShieldCheck className="h-4 w-4" />
          Public Digital License Verification Portal
        </div>
        <h1 className="mt-3 text-2xl font-bold text-gov-navy sm:text-3xl">
          ระบบตรวจสอบความถูกต้องของใบอนุญาตก่อสร้างอิเล็กทรอนิกส์ (ใบ อ.1)
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
          บริการสาธารณะสำหรับประชาชน สถาบันการเงิน และเจ้าหน้าที่สายตรวจ
          ในการยืนยันความถูกต้องของใบอนุญาตและลายมือชื่อดิจิทัลจากฐานข้อมูลหลักขององค์กรปกครองส่วนท้องถิ่นโดยตรง
        </p>
      </div>

      <PublicVerifyLookup />

      {recentPermits.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-bold text-gov-navy">
            รายการใบอนุญาตดิจิทัลที่ออกล่าสุดในระบบ (คลิกเพื่อทดสอบหน้าสแกน QR Code)
          </h2>
          <div className="mt-4 space-y-2.5">
            {recentPermits.map((p) => (
              <Link
                key={p.id}
                href={`/verify/${encodeURIComponent(p.verificationToken)}`}
                prefetch={false}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs transition hover:border-gov-teal hover:bg-teal-50/30"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-bold text-gov-navy">
                      {p.permitNumber}{" "}
                      <span className="font-normal text-slate-500">
                        (คำขอ {p.application.applicationNumber})
                      </span>
                    </p>
                    <p className="text-slate-600">
                      ผู้ได้รับใบอนุญาต: {p.application.applicant.fullNameTh}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-bold text-gov-teal">
                  ดูผลตรวจสอบ QR
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
