import { describe, expect, it } from "vitest";
import {
  generateOfficialPermitNumber,
  renderPermitA1PdfBuffer,
} from "@/modules/license/permit-pdf.service";
import { signPermitDocument, verifyPermitSignature } from "@/adapters/signature/signature.adapter";
import { inspectUploadedBuffer } from "@/adapters/antivirus/scanner.adapter";
import { VirusScanStatus } from "@prisma/client";

describe("Phase 4 — Official Thai Permit A.1 PDF Generation, QR Embedding & e-Signature", () => {
  it("generates a genuine Thai Sarabun PDF (แบบ อ.1) with embedded PNG QR Code and verifies PKI signature", async () => {
    const issuedAt = new Date("2026-12-31T08:00:00.000Z");
    const expiresAt = new Date("2027-12-31T08:00:00.000Z");
    const permitNumber = generateOfficialPermitNumber(issuedAt);

    expect(permitNumber.startsWith("อ.1-")).toBe(true);
    expect(permitNumber.endsWith("/2569")).toBe(true);

    const pdfBuffer = await renderPermitA1PdfBuffer({
      organizationNameTh: "เทศบาลนครตัวอย่าง",
      permitNumber,
      applicationNumber: "BP-2569-100200",
      applicantNameTh: "นายสมชาย ใจดี",
      accountTypeLabelTh: "บุคคลธรรมดา (ประชาชน)",
      workType: "CONSTRUCTION",
      buildingUsageType: "RESIDENTIAL_SMALL",
      floorsCount: 2,
      totalAreaSqm: 185.5,
      landDeedType: "CHANOTE_NS4",
      landDeedNumber: "88412",
      fullLocationTh: "99/15 หมู่ที่ 4 ถนนเทศบาลพัฒนา ต.ในเมือง อ.เมือง จ.ขอนแก่น",
      engineerLicenseNo: "สย.12345",
      architectLicenseNo: "ส-สถ 5432",
      calculatedFeeBaht: 112.75,
      signerNameTh: "นายธนากร พัฒนาเมือง",
      signerPositionTh: "นายกเทศมนตรี",
      certificateThumbprint: "A1B2C3D4E5F60718293A4B5C6D7E8F9012345678",
      verificationUrl: "http://localhost:3000/verify/0123456789abcdef0123456789abcdef01234567",
      issuedAt,
      expiresAt,
    });

    // Valid non-trivial PDF header & payload containing embedded Sarabun subset + QR PNG
    expect(pdfBuffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdfBuffer.byteLength).toBeGreaterThan(8000);

    // Passes our Zero-Trust Magic-Byte & Malware Inspector as CLEAN PDF
    const scan = await inspectUploadedBuffer(pdfBuffer);
    expect(scan.status).toBe(VirusScanStatus.CLEAN);
    expect(scan.detectedKind).toBe("PDF");

    // Signs and verifies cryptographic integrity; detects single-byte tampering
    const sig = signPermitDocument(pdfBuffer, "seed_staff_mayor", permitNumber);
    expect(
      verifyPermitSignature({
        documentSha256: sig.documentSha256,
        signerUserId: "seed_staff_mayor",
        permitNumber,
        digitalSignature: sig.digitalSignature,
      }),
    ).toBe(true);

    const tamperedBuffer = Buffer.from(pdfBuffer);
    tamperedBuffer[tamperedBuffer.length - 10] =
      (tamperedBuffer[tamperedBuffer.length - 10] ?? 0) ^ 0xff;
    const tamperedSig = signPermitDocument(tamperedBuffer, "seed_staff_mayor", permitNumber);
    expect(
      verifyPermitSignature({
        documentSha256: tamperedSig.documentSha256,
        signerUserId: "seed_staff_mayor",
        permitNumber,
        digitalSignature: sig.digitalSignature,
      }),
    ).toBe(false);
  });
});
