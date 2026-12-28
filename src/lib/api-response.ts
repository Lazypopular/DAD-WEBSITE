import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { ZodError } from "zod";

export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ClientRequestContext {
  requestId: string;
  ipAddress: string;
  userAgent: string;
}

export function extractClientContext(request: Request): ClientRequestContext {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const firstIp = forwardedFor ? forwardedFor.split(",")[0]?.trim() : undefined;
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ipAddress = firstIp || realIp || "127.0.0.1";
  const userAgent = (request.headers.get("user-agent") ?? "unknown").slice(0, 500);
  const requestId = request.headers.get("x-request-id") ?? `req_${crypto.randomUUID()}`;

  return {
    requestId,
    ipAddress,
    userAgent,
  };
}

export function apiSuccess<T>(data: T, requestId?: string, status = 200): NextResponse {
  return NextResponse.json(
    {
      success: true,
      data,
      meta: {
        requestId: requestId ?? `req_${crypto.randomUUID()}`,
        timestamp: new Date().toISOString(),
      },
    },
    { status },
  );
}

export function apiError(
  code: string,
  message: string,
  status: number,
  options?: {
    requestId?: string;
    details?: Array<{ field: string; issue: string }>;
  },
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: {
        code,
        message,
        ...(options?.details ? { details: options.details } : {}),
      },
      meta: {
        requestId: options?.requestId ?? `req_${crypto.randomUUID()}`,
        timestamp: new Date().toISOString(),
      },
    },
    { status },
  );
}

export function formatZodIssues(error: ZodError): Array<{ field: string; issue: string }> {
  return error.issues.map((issue) => ({
    field: issue.path.join(".") || "root",
    issue: issue.message,
  }));
}
