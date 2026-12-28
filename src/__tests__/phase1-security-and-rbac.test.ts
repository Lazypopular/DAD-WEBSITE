import { describe, expect, it } from "vitest";
import { VirusScanStatus } from "@prisma/client";
import {
  blindIndexPii,
  decryptPii,
  encryptPii,
  getCitizenIdLast4,
  isValidThaiCitizenId,
  maskCitizenIdFromLast4,
  maskPhone,
} from "@/lib/crypto";
import { hashSecret, verifySecret } from "@/lib/password";
import { sanitizeAuditMetadata } from "@/modules/audit/audit.service";
import { inspectUploadedBuffer } from "@/adapters/antivirus/scanner.adapter";
import { signPermitDocument, verifyPermitSignature } from "@/adapters/signature/signature.adapter";
import { canOfficerActOnStep } from "@/modules/auth/rbac";
import { createSessionToken, verifySessionToken, type SessionUser } from "@/modules/auth/session";

describe("Phase 1 — PDPA Cryptography & Thai National ID Validation", () => {
  it("encrypts PII with randomized IVs and decrypts accurately (AES-256-GCM)", () => {
    const citizenId = "1100700123455";
    const enc1 = encryptPii(citizenId);
    const enc2 = encryptPii(citizenId);

    expect(enc1).not.toEqual(enc2);
    expect(enc1.startsWith("v1:")).toBe(true);
    expect(decryptPii(enc1)).toBe(citizenId);
    expect(decryptPii(enc2)).toBe(citizenId);
  });

  it("rejects tampered AES-256-GCM ciphertext", () => {
    const enc = encryptPii("0812345678");
    const tampered = `${enc.slice(0, -2)}ff`;
    expect(() => decryptPii(tampered)).toThrow();
  });

  it("generates deterministic blind index regardless of formatting dashes", () => {
    expect(blindIndexPii("1-1007-00123-45-5")).toBe(blindIndexPii("1100700123455"));
  });

  it("validates 13-digit Thai Citizen ID Modulo-11 checksums and masks PII", () => {
    expect(isValidThaiCitizenId("1100700123455")).toBe(true);
    expect(isValidThaiCitizenId("1100700543217")).toBe(true);
    expect(isValidThaiCitizenId("1100700123450")).toBe(false);
    expect(maskCitizenIdFromLast4(getCitizenIdLast4("1100700123455"))).toBe("X-XXXX-XXXXX-345-5");
    expect(maskPhone("0812345678")).toBe("08X-XXX-5678");
  });
});

describe("Phase 1 — Password/OTP Hashing & Audit Log Sanitization", () => {
  it("hashes and verifies secrets using timing-safe scrypt", async () => {
    const hash = await hashSecret("GovStaff@2569");
    expect(await verifySecret("GovStaff@2569", hash)).toBe(true);
    expect(await verifySecret("WrongPassword", hash)).toBe(false);
  });

  it("redacts sensitive fields from AuditLog metadata recursively", () => {
    const sanitized = sanitizeAuditMetadata({
      actionDetail: "update",
      password: "plain-password",
      citizenId: "1100700123455",
      nested: {
        otpCode: "123456",
        safeField: "ok",
      },
    });

    expect(sanitized).toEqual({
      actionDetail: "update",
      password: "[REDACTED]",
      citizenId: "[REDACTED]",
      nested: {
        otpCode: "[REDACTED]",
        safeField: "ok",
      },
    });
  });
});

describe("Phase 1 — Zero-Trust File Magic Bytes, Malware Scan & Digital Signature", () => {
  it("accepts genuine PDF and AutoCAD DWG headers and blocks spoofed executables or EICAR", async () => {
    const pdfBuf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n", "ascii");
    const dwgBuf = Buffer.from("AC1032\x00\x00\x00\x00CAD_BLUEPRINT", "ascii");
    const exeSpoofedAsPdf = Buffer.from("MZ\x90\x00\x03\x00\x00\x00", "binary");
    const eicarBuf = Buffer.from(
      "%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
      "ascii",
    );

    const pdfRes = await inspectUploadedBuffer(pdfBuf);
    expect(pdfRes.status).toBe(VirusScanStatus.CLEAN);
    expect(pdfRes.detectedKind).toBe("PDF");

    const dwgRes = await inspectUploadedBuffer(dwgBuf);
    expect(dwgRes.status).toBe(VirusScanStatus.CLEAN);
    expect(dwgRes.detectedKind).toBe("DWG");

    const exeRes = await inspectUploadedBuffer(exeSpoofedAsPdf);
    expect(exeRes.status).toBe(VirusScanStatus.REJECTED_TYPE);

    const virusRes = await inspectUploadedBuffer(eicarBuf);
    expect(virusRes.status).toBe(VirusScanStatus.INFECTED);
  });

  it("signs permit documents (ใบ อ.1) and detects tampering", () => {
    const pdfPayload = Buffer.from("%PDF-1.7 OFFICIAL PERMIT A.1 CONTENT", "utf8");
    const sig = signPermitDocument(pdfPayload, "mayor_user_01", "อ.1-0001/2569");

    expect(
      verifyPermitSignature({
        documentSha256: sig.documentSha256,
        signerUserId: "mayor_user_01",
        permitNumber: "อ.1-0001/2569",
        digitalSignature: sig.digitalSignature,
      }),
    ).toBe(true);

    expect(
      verifyPermitSignature({
        documentSha256: sig.documentSha256,
        signerUserId: "engineer_user_02",
        permitNumber: "อ.1-0001/2569",
        digitalSignature: sig.digitalSignature,
      }),
    ).toBe(false);
  });
});

describe("Phase 1 — Municipal RBAC Workflow Step Enforcement", () => {
  const engineerSession: SessionUser = {
    userId: "u_eng",
    accountType: "OFFICER",
    role: "ENGINEER_REVIEWER",
    departmentCode: "ENGINEERING",
    fullNameTh: "นายวิศรุต ตรวจแบบ",
    positionTitle: "นายช่างโยธา",
    canSignPermit: false,
  };

  const mayorSession: SessionUser = {
    userId: "u_mayor",
    accountType: "OFFICER",
    role: "MAYOR_APPROVER",
    departmentCode: "EXECUTIVE",
    fullNameTh: "นายธนากร พัฒนาเมือง",
    positionTitle: "นายกเทศมนตรี",
    canSignPermit: true,
  };

  it("enforces role, department, and legal signing authority per workflow step", () => {
    const step1 = {
      requiredRole: "ENGINEER_REVIEWER" as const,
      departmentCode: "ENGINEERING",
      requiresDigitalSignature: false,
    };
    const step5 = {
      requiredRole: "MAYOR_APPROVER" as const,
      departmentCode: "EXECUTIVE",
      requiresDigitalSignature: true,
    };

    expect(canOfficerActOnStep(engineerSession, step1)).toBe(true);
    expect(canOfficerActOnStep(engineerSession, step5)).toBe(false);
    expect(canOfficerActOnStep(mayorSession, step5)).toBe(true);
    expect(canOfficerActOnStep({ ...mayorSession, canSignPermit: false }, step5)).toBe(false);
  });

  it("signs and verifies Web Crypto HS256 JWT sessions and rejects tampered or expired tokens", async () => {
    const token = await createSessionToken(mayorSession);
    const verified = await verifySessionToken(token);
    expect(verified).toEqual(mayorSession);

    const tampered = `${token.slice(0, -3)}abc`;
    expect(await verifySessionToken(tampered)).toBeNull();

    const expired = await createSessionToken(mayorSession, -10);
    expect(await verifySessionToken(expired)).toBeNull();
  });
});
