import { cookies } from "next/headers";
import type { AccountType, RoleCode } from "@prisma/client";

export const SESSION_COOKIE_NAME = "gov_eservice_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours working shift
const JWT_ISSUER = "gov-digital-service-platform";

export interface SessionUser {
  userId: string;
  accountType: AccountType;
  role: RoleCode;
  departmentCode: string | null;
  fullNameTh: string;
  positionTitle: string | null;
  canSignPermit: boolean;
}

interface JwtPayload extends SessionUser {
  iss: string;
  iat: number;
  exp: number;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacCryptoKey(): Promise<CryptoKey> {
  const secret = process.env.AUTH_SECRET ?? "dev_only_session_secret_key_change_in_production_32b";
  return globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(
  user: SessionUser,
  ttlSeconds = SESSION_TTL_SECONDS,
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })),
  );
  const payloadObj: JwtPayload = {
    ...user,
    iss: JWT_ISSUER,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)));
  const signingInput = `${header}.${payload}`;

  const key = await getHmacCryptoKey();
  const signatureBuffer = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingInput),
  );

  return `${signingInput}.${toBase64Url(new Uint8Array(signatureBuffer))}`;
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const parts = token.split(".");
    const headerPart = parts[0];
    const payloadPart = parts[1];
    const signaturePart = parts[2];

    if (parts.length !== 3 || !headerPart || !payloadPart || !signaturePart) {
      return null;
    }

    const key = await getHmacCryptoKey();
    const signatureBytes = fromBase64Url(signaturePart);
    const isValid = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes as BufferSource,
      new TextEncoder().encode(`${headerPart}.${payloadPart}`),
    );

    if (!isValid) {
      return null;
    }

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadPart));
    const payload = JSON.parse(payloadJson) as Partial<JwtPayload>;
    const nowSec = Math.floor(Date.now() / 1000);

    if (
      payload.iss !== JWT_ISSUER ||
      typeof payload.exp !== "number" ||
      payload.exp <= nowSec ||
      typeof payload.userId !== "string" ||
      typeof payload.role !== "string" ||
      typeof payload.accountType !== "string" ||
      typeof payload.fullNameTh !== "string"
    ) {
      return null;
    }

    return {
      userId: payload.userId,
      accountType: payload.accountType as AccountType,
      role: payload.role as RoleCode,
      departmentCode: typeof payload.departmentCode === "string" ? payload.departmentCode : null,
      fullNameTh: payload.fullNameTh,
      positionTitle: typeof payload.positionTitle === "string" ? payload.positionTitle : null,
      canSignPermit: Boolean(payload.canSignPermit),
    };
  } catch {
    return null;
  }
}

export async function getCurrentSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}

export function buildSessionCookieOptions(maxAgeSeconds = SESSION_TTL_SECONDS) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function getDefaultPortalPath(role: RoleCode): string {
  if (role === "CITIZEN") {
    return "/citizen";
  }
  if (role === "SYSTEM_ADMIN") {
    return "/admin";
  }
  return "/officer";
}
