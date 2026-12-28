import crypto from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

export async function hashSecret(plainSecret: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = (await scryptAsync(plainSecret, salt, KEY_LENGTH)) as Buffer;
  return `scrypt:${salt}:${derivedKey.toString("hex")}`;
}

export async function verifySecret(plainSecret: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(":");
  const scheme = parts[0];
  const salt = parts[1];
  const keyHex = parts[2];

  if (scheme !== "scrypt" || !salt || !keyHex) {
    return false;
  }

  const expectedBuffer = Buffer.from(keyHex, "hex");
  const derivedBuffer = (await scryptAsync(plainSecret, salt, expectedBuffer.length)) as Buffer;

  if (expectedBuffer.length !== derivedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, derivedBuffer);
}
