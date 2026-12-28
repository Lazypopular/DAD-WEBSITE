import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const KEY_HEX_FALLBACK = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
const PEPPER_FALLBACK = "dev_only_blind_index_hmac_pepper_change_in_prod_32b";

function getEncryptionKey(): Buffer {
  const hex = process.env.PII_ENCRYPTION_KEY_HEX ?? KEY_HEX_FALLBACK;
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error("PII_ENCRYPTION_KEY_HEX must be a 64-character hex string (32 bytes).");
  }
  return Buffer.from(hex, "hex");
}

function getBlindIndexPepper(): string {
  const pepper = process.env.PII_BLIND_INDEX_PEPPER ?? PEPPER_FALLBACK;
  if (pepper.length < 16) {
    throw new Error("PII_BLIND_INDEX_PEPPER must be at least 16 characters.");
  }
  return pepper;
}

/**
 * Encrypts sensitive PII (Citizen ID, Juristic ID, Phone Number) using AES-256-GCM.
 * Format: v1:<ivHex>:<authTagHex>:<cipherHex>
 */
export function encryptPii(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts AES-256-GCM PII ciphertext and verifies authenticity tag.
 */
export function decryptPii(payload: string): string {
  const parts = payload.split(":");
  const version = parts[0];
  const ivHex = parts[1];
  const authTagHex = parts[2];
  const cipherHex = parts[3];

  if (version !== "v1" || !ivHex || !authTagHex || cipherHex === undefined) {
    throw new Error("Invalid encrypted PII payload format.");
  }

  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Computes a deterministic HMAC-SHA256 blind index for exact-match DB lookups
 * without storing plaintext PII.
 */
export function blindIndexPii(value: string): string {
  const normalized = value.replace(/\D/g, "").trim();
  return crypto.createHmac("sha256", getBlindIndexPepper()).update(normalized).digest("hex");
}

export function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function getCitizenIdLast4(citizenId: string): string {
  const digits = normalizeDigits(citizenId);
  return digits.slice(-4);
}

export function maskCitizenIdFromLast4(last4: string | null | undefined): string {
  if (!last4 || last4.length < 4) {
    return "X-XXXX-XXXXX-XX-X";
  }
  return `X-XXXX-XXXXX-${last4.slice(0, 3)}-${last4.slice(3, 4)}`;
}

export function maskPhone(phone: string): string {
  const digits = normalizeDigits(phone);
  if (digits.length < 9) {
    return "XXX-XXX-XXXX";
  }
  return `${digits.slice(0, 2)}X-XXX-${digits.slice(-4)}`;
}

/**
 * Validates the official 13-digit Thai National ID Modulo-11 checksum.
 */
export function isValidThaiCitizenId(input: string): boolean {
  const digits = normalizeDigits(input);
  if (!/^\d{13}$/.test(digits)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const char = digits[i];
    if (!char) return false;
    sum += Number(char) * (13 - i);
  }

  const checkDigit = (11 - (sum % 11)) % 10;
  return checkDigit === Number(digits[12]);
}
