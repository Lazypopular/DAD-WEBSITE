import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import QRCode from "qrcode";
import type { PermitWorkType, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  BUILDING_USAGE_LABELS_TH,
  PERMIT_WORK_TYPE_LABELS_TH,
  type BuildingUsageCategory,
} from "@/modules/building-permit/fee-calculator";
import { LAND_DEED_TYPE_LABELS_TH } from "@/modules/workflow/workflow.schemas";
import { signPermitDocument } from "@/adapters/signature/signature.adapter";
import { getStorageProvider } from "@/adapters/storage/storage.adapter";

let cachedRegularFont: Buffer | null = null;
let cachedBoldFont: Buffer | null = null;

async function loadSarabunFonts(): Promise<{ regular: Buffer; bold: Buffer }> {
  if (!cachedRegularFont || !cachedBoldFont) {
    const fontsDir = path.resolve(process.cwd(), "src", "assets", "fonts");
    const [reg, bld] = await Promise.all([
      fs.readFile(path.join(fontsDir, "Sarabun-Regular.ttf")),
      fs.readFile(path.join(fontsDir, "Sarabun-Bold.ttf")),
    ]);
    cachedRegularFont = reg;
    cachedBoldFont = bld;
  }
  return { regular: cachedRegularFont, bold: cachedBoldFont };
}

export interface PermitA1PdfRenderInput {
  organizationNameTh: string;
  permitNumber: string;
  applicationNumber: string;
  applicantNameTh: string;
  accountTypeLabelTh: string;
  workType: PermitWorkType;
  buildingUsageType: string;
  floorsCount: number;
  totalAreaSqm: number;
  landDeedType: string;
  landDeedNumber: string;
  fullLocationTh: string;
  engineerLicenseNo: string | null;
  architectLicenseNo: string | null;
  calculatedFeeBaht: number;
  signerNameTh: string;
  signerPositionTh: string;
  certificateThumbprint: string;
  verificationUrl: string;
  issuedAt: Date;
  expiresAt: Date;
}

function formatThaiDate(date: Date): string {
  return date.toLocaleDateString("th-TH", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function generateOfficialPermitNumber(now = new Date()): string {
  const buddhistYear = now.getFullYear() + 543;
  const seq = String(crypto.randomInt(1000, 9999));
  return `อ.1-${seq}/${buddhistYear}`;
}

/**
 * Generates an official A4 Thai Building Permit PDF (ใบอนุญาต แบบ อ.1)
 * with embedded Sarabun Thai fonts, scannable QR Verification Code, and Digital Signature seal.
 */
export async function renderPermitA1PdfBuffer(input: PermitA1PdfRenderInput): Promise<Buffer> {
  const { regular, bold } = await loadSarabunFonts();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const fontRegular = await pdfDoc.embedFont(regular, { subset: true });
  const fontBold = await pdfDoc.embedFont(bold, { subset: true });

  const qrPngBuffer = await QRCode.toBuffer(input.verificationUrl, {
    type: "png",
    width: 240,
    margin: 1,
    errorCorrectionLevel: "M",
  });
  const qrImage = await pdfDoc.embedPng(qrPngBuffer);

  const page = pdfDoc.addPage([595.28, 841.89]); // A4 Portrait
  const navy = rgb(0.06, 0.16, 0.26);
  const gold = rgb(0.78, 0.61, 0.24);
  const teal = rgb(0.06, 0.46, 0.43);
  const darkText = rgb(0.12, 0.16, 0.22);
  const mutedText = rgb(0.38, 0.44, 0.52);

  // Outer & Inner Official Decorative Borders
  page.drawRectangle({
    x: 24,
    y: 24,
    width: 547.28,
    height: 793.89,
    borderColor: navy,
    borderWidth: 2,
  });
  page.drawRectangle({
    x: 30,
    y: 30,
    width: 535.28,
    height: 781.89,
    borderColor: gold,
    borderWidth: 0.9,
  });

  // Top Header Banner
  page.drawRectangle({
    x: 30,
    y: 736,
    width: 535.28,
    height: 75.89,
    color: navy,
  });

  page.drawText("แบบ อ.1 (อิเล็กทรอนิกส์)", {
    x: 450,
    y: 790,
    size: 11,
    font: fontBold,
    color: gold,
  });

  page.drawText("ใบอนุญาตก่อสร้าง ดัดแปลง รื้อถอน หรือเคลื่อนย้ายอาคาร", {
    x: 48,
    y: 782,
    size: 16,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText(`ออกตามพระราชบัญญัติควบคุมอาคาร พ.ศ. 2522 • ${input.organizationNameTh}`, {
    x: 48,
    y: 756,
    size: 10.5,
    font: fontRegular,
    color: rgb(0.86, 0.9, 0.95),
  });

  // Permit Number & Dates Strip
  page.drawRectangle({
    x: 46,
    y: 684,
    width: 503,
    height: 40,
    color: rgb(0.96, 0.97, 0.99),
    borderColor: rgb(0.82, 0.86, 0.91),
    borderWidth: 0.8,
  });

  page.drawText(`เลขที่ใบอนุญาต: ${input.permitNumber}`, {
    x: 58,
    y: 706,
    size: 12,
    font: fontBold,
    color: navy,
  });
  page.drawText(`อ้างอิงคำขอเลขที่: ${input.applicationNumber}`, {
    x: 58,
    y: 691,
    size: 10,
    font: fontRegular,
    color: mutedText,
  });

  page.drawText(`วันออกใบอนุญาต: ${formatThaiDate(input.issuedAt)}`, {
    x: 325,
    y: 706,
    size: 10.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText(`ใช้ได้ถึงวันที่: ${formatThaiDate(input.expiresAt)}`, {
    x: 325,
    y: 691,
    size: 10,
    font: fontRegular,
    color: teal,
  });

  // Helper to draw labeled rows cleanly
  let cursorY = 652;
  const drawSectionHeader = (title: string) => {
    page.drawText(title, {
      x: 48,
      y: cursorY,
      size: 12.5,
      font: fontBold,
      color: navy,
    });
    page.drawLine({
      start: { x: 48, y: cursorY - 5 },
      end: { x: 547, y: cursorY - 5 },
      thickness: 0.8,
      color: gold,
    });
    cursorY -= 24;
  };

  const drawRow = (label: string, value: string) => {
    page.drawText(label, {
      x: 54,
      y: cursorY,
      size: 10.5,
      font: fontBold,
      color: mutedText,
    });
    page.drawText(value.slice(0, 88), {
      x: 195,
      y: cursorY,
      size: 11,
      font: fontRegular,
      color: darkText,
    });
    cursorY -= 21;
  };

  // Section 1: Licensee
  drawSectionHeader("ข้อ 1. ผู้ได้รับใบอนุญาต");
  drawRow("ชื่อผู้ได้รับใบอนุญาต:", input.applicantNameTh);
  drawRow("ประเภทผู้ขออนุญาต:", input.accountTypeLabelTh);

  cursorY -= 8;

  // Section 2: Permitted Building Specifications
  drawSectionHeader("ข้อ 2. รายละเอียดอาคารและสถานที่ได้รับอนุญาต");
  drawRow("ประเภทการอนุญาต:", PERMIT_WORK_TYPE_LABELS_TH[input.workType]);
  drawRow(
    "ลักษณะการใช้อาคาร:",
    BUILDING_USAGE_LABELS_TH[input.buildingUsageType as BuildingUsageCategory] ??
      input.buildingUsageType,
  );
  drawRow(
    "ขนาดและพื้นที่อาคาร:",
    `จำนวน ${input.floorsCount} ชั้น • พื้นที่อาคารรวม ${input.totalAreaSqm.toLocaleString("th-TH", { minimumFractionDigits: 2 })} ตารางเมตร`,
  );
  drawRow(
    "เอกสารสิทธิ์ที่ดิน:",
    `${LAND_DEED_TYPE_LABELS_TH[input.landDeedType] ?? input.landDeedType} เลขที่ ${input.landDeedNumber}`,
  );
  drawRow("สถานที่ตั้งอาคาร:", input.fullLocationTh);
  drawRow(
    "วิศวกร / สถาปนิกผู้รับรอง:",
    `วิศวกร: ${input.engineerLicenseNo || "-"}  |  สถาปนิก: ${input.architectLicenseNo || "-"}`,
  );
  drawRow(
    "ค่าธรรมเนียมตามกฎกระทรวง:",
    `${input.calculatedFeeBaht.toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท`,
  );

  cursorY -= 8;

  // Section 3: Legal Terms
  drawSectionHeader("ข้อ 3. เงื่อนไขตามกฎหมายควบคุมอาคาร");
  const legalLines = [
    "1) ผู้ได้รับใบอนุญาตต้องดำเนินการให้ตรงตามแผนผังบริเวณ แบบแปลน และรายการประกอบแบบแปลนที่ได้รับอนุญาต",
    "2) ต้องแสดงป้ายชื่อผู้ได้รับใบอนุญาตและผู้ควบคุมงานไว้ในบริเวณสถานที่ก่อสร้างให้เห็นได้ชัดเจน",
    "3) เอกสารฉบับนี้ออกในรูปแบบอิเล็กทรอนิกส์ตาม พ.ร.บ. การปฏิบัติราชการทางอิเล็กทรอนิกส์ พ.ศ. 2565",
  ];
  for (const line of legalLines) {
    page.drawText(line, {
      x: 54,
      y: cursorY,
      size: 9.8,
      font: fontRegular,
      color: darkText,
    });
    cursorY -= 17;
  }

  // Bottom Left: QR Verification Box
  page.drawRectangle({
    x: 48,
    y: 52,
    width: 235,
    height: 138,
    color: rgb(0.97, 0.98, 1),
    borderColor: rgb(0.8, 0.85, 0.92),
    borderWidth: 0.8,
  });

  page.drawImage(qrImage, {
    x: 58,
    y: 72,
    width: 98,
    height: 98,
  });

  page.drawText("ตรวจสอบใบอนุญาตจริง", {
    x: 164,
    y: 152,
    size: 10.5,
    font: fontBold,
    color: navy,
  });
  page.drawText("สแกน QR Code เพื่อยืนยัน", {
    x: 164,
    y: 136,
    size: 9,
    font: fontRegular,
    color: darkText,
  });
  page.drawText("ข้อมูลจากฐานข้อมูลหลัก อปท.", {
    x: 164,
    y: 122,
    size: 9,
    font: fontRegular,
    color: darkText,
  });
  page.drawText("ป้องกันการปลอมแปลงเอกสาร", {
    x: 164,
    y: 108,
    size: 8.5,
    font: fontBold,
    color: teal,
  });

  page.drawText(input.verificationUrl.slice(0, 48), {
    x: 58,
    y: 59,
    size: 7.5,
    font: fontRegular,
    color: mutedText,
  });

  // Bottom Right: Official Digital Signature Box
  page.drawRectangle({
    x: 298,
    y: 52,
    width: 250,
    height: 138,
    color: rgb(1, 0.99, 0.96),
    borderColor: gold,
    borderWidth: 1,
  });

  page.drawText("ลงลายมือชื่อดิจิทัลแล้ว (e-Signature Verified)", {
    x: 314,
    y: 168,
    size: 10,
    font: fontBold,
    color: teal,
  });

  page.drawText(`(ลงชื่อ)  ${input.signerNameTh}`, {
    x: 330,
    y: 140,
    size: 12,
    font: fontBold,
    color: navy,
  });
  page.drawText(`(${input.signerNameTh})`, {
    x: 350,
    y: 122,
    size: 10.5,
    font: fontRegular,
    color: darkText,
  });
  page.drawText(`ตำแหน่ง: ${input.signerPositionTh}`, {
    x: 314,
    y: 103,
    size: 9.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText("เจ้าพนักงานท้องถิ่นผู้มีอำนาจอนุญาต", {
    x: 314,
    y: 88,
    size: 9,
    font: fontRegular,
    color: mutedText,
  });
  page.drawText(`PKI Thumbprint: ${input.certificateThumbprint.slice(0, 22)}...`, {
    x: 314,
    y: 62,
    size: 7.5,
    font: fontRegular,
    color: mutedText,
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Generates, cryptographically signs, stores in Private Bucket, and persists an `IssuedPermit` (ใบ อ.1)
 * for an approved `ServiceApplication`. Idempotent if already issued.
 */
export async function issueSignedPermitForApplication(params: {
  applicationId: string;
  signerUserId: string;
  signerNameTh: string;
  signerPositionTh: string;
  tx?: DbClient;
}) {
  const db = params.tx ?? prisma;

  const existingPermit = await db.issuedPermit.findUnique({
    where: { applicationId: params.applicationId },
  });
  if (existingPermit) {
    return existingPermit;
  }

  const app = await db.serviceApplication.findUnique({
    where: { id: params.applicationId },
    include: {
      applicant: { select: { fullNameTh: true, accountType: true } },
      buildingDetail: true,
    },
  });

  if (!app) {
    throw new Error("APPLICATION_NOT_FOUND");
  }

  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt);
  expiresAt.setFullYear(expiresAt.getFullYear() + 1); // 1-Year statutory permit validity

  const permitNumber = generateOfficialPermitNumber(issuedAt);
  const verificationToken = crypto.randomBytes(20).toString("hex");
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const verificationUrl = `${baseUrl}/verify/${verificationToken}`;
  const orgName = process.env.NEXT_PUBLIC_ORG_NAME ?? "เทศบาลนครตัวอย่าง (องค์กรปกครองส่วนท้องถิ่น)";

  const preliminaryThumbprint = crypto
    .createHash("sha256")
    .update(`municipal-ca:${params.signerUserId}`)
    .digest("hex")
    .slice(0, 40)
    .toUpperCase();

  const b = app.buildingDetail;
  const fullLocationTh = b
    ? `${b.locationAddress} ต.${b.locationSubdistrict} อ.${b.locationDistrict} จ.${b.locationProvince}`
    : "ในเขตองค์กรปกครองส่วนท้องถิ่น";

  const pdfBuffer = await renderPermitA1PdfBuffer({
    organizationNameTh: orgName,
    permitNumber,
    applicationNumber: app.applicationNumber,
    applicantNameTh: app.applicant.fullNameTh,
    accountTypeLabelTh:
      app.applicant.accountType === "JURISTIC" ? "นิติบุคคล" : "บุคคลธรรมดา (ประชาชน)",
    workType: b?.workType ?? "CONSTRUCTION",
    buildingUsageType: b?.buildingUsageType ?? "RESIDENTIAL_SMALL",
    floorsCount: b?.floorsCount ?? 1,
    totalAreaSqm: b ? Number(b.totalAreaSqm) : 0,
    landDeedType: b?.landDeedType ?? "CHANOTE_NS4",
    landDeedNumber: b?.landDeedNumber ?? "-",
    fullLocationTh,
    engineerLicenseNo: b?.engineerLicenseNo ?? null,
    architectLicenseNo: b?.architectLicenseNo ?? null,
    calculatedFeeBaht: Number(app.calculatedFeeBaht),
    signerNameTh: params.signerNameTh,
    signerPositionTh: params.signerPositionTh,
    certificateThumbprint: preliminaryThumbprint,
    verificationUrl,
    issuedAt,
    expiresAt,
  });

  const sig = signPermitDocument(pdfBuffer, params.signerUserId, permitNumber);
  const storage = getStorageProvider();
  const stored = await storage.putPrivateObject({
    category: "issued_permit_a1",
    extension: "pdf",
    buffer: pdfBuffer,
  });

  return db.issuedPermit.create({
    data: {
      permitNumber,
      applicationId: app.id,
      signedById: params.signerUserId,
      pdfStorageKey: stored.storageKey,
      documentSha256: sig.documentSha256,
      digitalSignature: sig.digitalSignature,
      signerCertificateThumbprint: sig.signerCertificateThumbprint,
      verificationToken,
      issuedAt,
      expiresAt,
    },
  });
}
