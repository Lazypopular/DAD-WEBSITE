import crypto from "node:crypto";

export interface DigitalSignatureResult {
  documentSha256: string;
  digitalSignature: string;
  signerCertificateThumbprint: string;
  verificationToken: string;
}

function getSigningSecret(): string {
  return (
    process.env.ESIGNATURE_SECRET ??
    process.env.AUTH_SECRET ??
    "dev_only_session_secret_key_change_in_production_32b"
  );
}

/**
 * Signs an official permit PDF payload (e.g., ใบ อ.1) and produces a verifiable signature
 * and unique QR verification token.
 */
export function signPermitDocument(
  documentBuffer: Buffer,
  signerUserId: string,
  permitNumber: string,
): DigitalSignatureResult {
  const documentSha256 = crypto.createHash("sha256").update(documentBuffer).digest("hex");
  const canonicalPayload = `${permitNumber}:${signerUserId}:${documentSha256}`;
  const digitalSignature = crypto
    .createHmac("sha256", getSigningSecret())
    .update(canonicalPayload)
    .digest("hex");

  const signerCertificateThumbprint = crypto
    .createHash("sha256")
    .update(`municipal-ca:${signerUserId}`)
    .digest("hex")
    .slice(0, 40)
    .toUpperCase();

  const verificationToken = crypto.randomBytes(20).toString("hex");

  return {
    documentSha256,
    digitalSignature,
    signerCertificateThumbprint,
    verificationToken,
  };
}

export function verifyPermitSignature(params: {
  documentSha256: string;
  signerUserId: string;
  permitNumber: string;
  digitalSignature: string;
}): boolean {
  const canonicalPayload = `${params.permitNumber}:${params.signerUserId}:${params.documentSha256}`;
  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(canonicalPayload)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "hex");
  const actualBuf = Buffer.from(params.digitalSignature, "hex");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
