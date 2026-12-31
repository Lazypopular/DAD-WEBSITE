import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSignature,
  ShieldCheck,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { verifyPermitSignature } from "@/adapters/signature/signature.adapter";
import { PERMIT_WORK_TYPE_LABELS_TH } from "@/modules/building-permit/fee-calculator";

export const dynamic = "force-dynamic";

export default async function PublicPermitQrVerifyDetailPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const decodedQuery = decodeURIComponent(token).trim();

  const permit = await prisma.issuedPermit.findFirst({
    where: {
      OR: [{ verificationToken: decodedQuery }, { permitNumber: decodedQuery }],
    },
    include: {
      signedBy: {
        select: { id: true, fullNameTh: true, positionTitle: true },
      },
      application: {
        select: {
          applicationNumber: true,
          calculatedFeeBaht: true,
          applicant: { select: { fullNameTh: true, accountType: true } },
          buildingDetail: true,
        },
      },
    },
  });

  if (!permit) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-center">
        <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-8 shadow-sm">
          <AlertOctagon className="mx-auto h-14 w-14 text-rose-600" />
          <h1 className="mt-4 text-2xl font-bold text-rose-950">ไม่พบข้อมูลใบอนุญาตในฐานข้อมูลหลัก!</h1>
          <p className="mt-2 text-sm text-rose-800">
            รหัสตรวจสอบ <code className="font-mono font-bold">{decodedQuery}</code>{" "}
            ไม่มีอยู่ในสารบบอิเล็กทรอนิกส์ของหน่วยงาน โปรดระมัดระวังเอกสารปลอมแปลง
          </p>
          <Link
            href="/verify"
            className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-gov-navy px-5 py-2.5 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            กลับไปค้นหาใหม่อีกครั้ง
          </Link>
        </div>
      </div>
    );
  }

  const isSignatureValid = verifyPermitSignature({
    documentSha256: permit.documentSha256,
    signerUserId: permit.signedBy.id,
    permitNumber: permit.permitNumber,
    digitalSignature: permit.digitalSignature,
  });

  const isAuthentic = isSignatureValid && !permit.isRevoked;
  const isExpired = permit.expiresAt.getTime() < Date.now();
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const verificationUrl = `${baseUrl}/verify/${permit.verificationToken}`;
  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    width: 200,
    margin: 1,
  });

  const b = permit.application.buildingDetail;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <Link
        href="/verify"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-gov-navy"
      >
        <ArrowLeft className="h-4 w-4" />
        ค้นหาใบอนุญาตฉบับอื่น
      </Link>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
        {/* Authentic / Revoked Top Banner */}
        <div
          className={`px-6 py-6 text-white ${
            isAuthentic
              ? "bg-gradient-to-r from-emerald-800 via-teal-800 to-gov-navy"
              : "bg-gradient-to-r from-rose-800 to-rose-950"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {isAuthentic ? (
                <CheckCircle2 className="h-11 w-11 shrink-0 text-emerald-300" />
              ) : (
                <AlertOctagon className="h-11 w-11 shrink-0 text-rose-300" />
              )}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Official Municipal Permit Verification
                </p>
                <h1 className="text-xl font-bold sm:text-2xl">
                  {isAuthentic
                    ? "ยืนยันใบอนุญาตฉบับจริง (Authentic Digital Permit)"
                    : "ใบอนุญาตถูกเพิกถอนหรือลายมือชื่อดิจิทัลไม่สมบูรณ์"}
                </h1>
                <p className="mt-0.5 text-xs text-slate-200">
                  ตรวจสอบจากฐานข้อมูลหลักองค์กรปกครองส่วนท้องถิ่นแบบเรียลไทม์
                </p>
              </div>
            </div>

            <span
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                isExpired
                  ? "bg-amber-300 text-amber-950"
                  : "bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-300/50"
              }`}
            >
              {isExpired ? "หมดอายุการใช้งาน" : "สถานะใบอนุญาต: มีผลบังคับใช้"}
            </span>
          </div>
        </div>

        {/* Certificate Details Body */}
        <div className="p-6 sm:p-8">
          <div className="grid gap-6 md:grid-cols-12">
            <div className="space-y-4 md:col-span-8">
              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-slate-500">เลขที่ใบอนุญาตตามกฎหมาย (แบบ อ.1)</p>
                  <p className="mt-1 text-base font-extrabold text-gov-navy">
                    {permit.permitNumber}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-slate-500">อ้างอิงเลขที่คำขอในระบบ</p>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-800">
                    {permit.application.applicationNumber}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
                  <p className="text-slate-500">ผู้ได้รับใบอนุญาต</p>
                  <p className="mt-1 text-sm font-bold text-gov-navy">
                    {permit.application.applicant.fullNameTh}
                  </p>
                </div>
                {b && (
                  <>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <p className="text-slate-500">ประเภทการอนุญาต</p>
                      <p className="mt-1 font-bold text-slate-800">
                        {PERMIT_WORK_TYPE_LABELS_TH[b.workType]}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <p className="text-slate-500">ขนาดอาคารที่ได้รับอนุญาต</p>
                      <p className="mt-1 font-bold text-slate-800">
                        {b.floorsCount} ชั้น • พื้นที่รวม {Number(b.totalAreaSqm).toLocaleString("th-TH")}{" "}
                        ตร.ม.
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
                      <p className="text-slate-500">เขตพื้นที่ตั้งอาคาร (คุ้มครองข้อมูลตาม PDPA)</p>
                      <p className="mt-1 font-bold text-slate-800">
                        ต.{b.locationSubdistrict} อ.{b.locationDistrict} จ.{b.locationProvince}
                      </p>
                    </div>
                  </>
                )}
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-slate-500">วันออกใบอนุญาต</p>
                  <p className="mt-1 font-bold text-slate-800">
                    {permit.issuedAt.toLocaleDateString("th-TH", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-slate-500">วันสิ้นอายุใบอนุญาต</p>
                  <p className="mt-1 font-bold text-gov-teal">
                    {permit.expiresAt.toLocaleDateString("th-TH", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </p>
                </div>
              </div>

              {/* Cryptographic Digital Signature Seal */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs">
                <div className="flex items-center gap-2 font-bold text-gov-navy">
                  <FileSignature className="h-4 w-4 text-gov-gold" />
                  ข้อมูลลายมือชื่อดิจิทัล (Digital Signature &amp; Cryptographic Hash)
                </div>
                <p className="mt-1.5 text-slate-700">
                  ผู้ลงนามอนุมัติ: <strong>{permit.signedBy.fullNameTh}</strong> (
                  {permit.signedBy.positionTitle ?? "ผู้บริหารท้องถิ่น"})
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-slate-500">
                  Document SHA-256: {permit.documentSha256}
                </p>
                <p className="mt-0.5 break-all font-mono text-[11px] text-slate-500">
                  PKI Cert Thumbprint: {permit.signerCertificateThumbprint}
                </p>
              </div>
            </div>

            {/* Right QR Card & PDF Download */}
            <div className="flex flex-col items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center md:col-span-4">
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR Verification for ${permit.permitNumber}`}
                  className="mx-auto h-40 w-40 rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
                />
                <p className="mt-3 text-xs font-bold text-gov-navy">QR Code ประจำใบอนุญาต</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  ตรงกับเอกสาร PDF ต้นฉบับที่ลงนามอิเล็กทรอนิกส์ทุกประการ
                </p>
              </div>

              <div className="mt-5 w-full space-y-2.5">
                <a
                  href={`/api/v1/permits/${permit.id}/download?token=${encodeURIComponent(
                    permit.verificationToken,
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gov-navy px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
                >
                  <Download className="h-4 w-4 text-gov-gold" />
                  เปิดดูไฟล์ใบอนุญาต อ.1 (PDF)
                </a>

                <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  ตรวจ SHA-256 ก่อนดาวน์โหลดทุกครั้ง
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
