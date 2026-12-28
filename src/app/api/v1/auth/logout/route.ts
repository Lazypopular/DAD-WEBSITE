import { NextResponse } from "next/server";
import { extractClientContext } from "@/lib/api-response";
import {
  SESSION_COOKIE_NAME,
  buildSessionCookieOptions,
  getCurrentSession,
} from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function POST(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (session) {
    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      actorDepartment: session.departmentCode,
      action: "USER_LOGOUT",
      resourceType: "Session",
      resourceId: session.userId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });
  }

  const acceptHeader = request.headers.get("accept") ?? "";
  const response = acceptHeader.includes("application/json")
    ? NextResponse.json({
        success: true,
        data: { redirectTo: "/login" },
        meta: { requestId: ctx.requestId, timestamp: new Date().toISOString() },
      })
    : NextResponse.redirect(new URL("/login", request.url), { status: 303 });

  response.cookies.set({
    ...buildSessionCookieOptions(0),
    name: SESSION_COOKIE_NAME,
    value: "",
  });

  return response;
}
