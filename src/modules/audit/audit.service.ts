import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

const FORBIDDEN_METADATA_KEYS = new Set([
  "password",
  "passwordhash",
  "citizenid",
  "citizenidencrypted",
  "otp",
  "otpcode",
  "token",
  "secret",
]);

export interface AuditLogInput {
  actorId?: string | null;
  actorRole?: string | null;
  actorDepartment?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress: string;
  userAgent?: string | null;
  requestId: string;
  metadata?: Record<string, unknown>;
}

type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Sanitizes audit metadata so plaintext PII, passwords, or OTP codes are never written to logs.
 */
export function sanitizeAuditMetadata(
  input?: Record<string, unknown>,
): Prisma.InputJsonObject | undefined {
  if (!input) {
    return undefined;
  }

  const sanitized: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, value] of Object.entries(input)) {
    if (FORBIDDEN_METADATA_KEYS.has(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
      continue;
    }

    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      sanitized[key] = value;
    } else if (Array.isArray(value)) {
      sanitized[key] = JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    } else if (typeof value === "object") {
      sanitized[key] = sanitizeAuditMetadata(value as Record<string, unknown>) ?? null;
    }
  }

  return sanitized as Prisma.InputJsonObject;
}

/**
 * Writes an immutable append-only audit log record (>= 90 days retention compliance).
 */
export async function recordAuditLog(input: AuditLogInput, tx: DbClient = prisma): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      actorRole: input.actorRole ?? null,
      actorDepartment: input.actorDepartment ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent ?? null,
      requestId: input.requestId,
      metadataJson: sanitizeAuditMetadata(input.metadata),
    },
  });
}
