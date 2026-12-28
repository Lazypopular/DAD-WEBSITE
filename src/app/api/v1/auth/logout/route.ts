import { NextResponse, type NextRequest } from "next/server";
import { extractClientContext } from "@/lib/api-response";
import {
  SESSION_COOKIE_NAME,
  buildSessionCookieOptions,
  getCurrentSession,
} from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";

function clearSessionOnResponse(response: NextResponse): NextResponse {
  response.cookies.set({
    ...buildSessionCookieOptions(0),
    name: SESSION_COOKIE_NAME,
    value: "",
  });
  return response;
}

/**
 * GET /api/v1/auth/logout
 * Safely clears stale/orphaned session cookies (e.g. after a local DB reset) and redirects to /login
 * without ever causing a /login <-> /citizen redirect loop.
 */
export async function GET(request: NextRequest) {
  const tab = request.nextUrl.searchParams.get("tab");
  const target = new URL("/login", request.url);
  if (tab) {
    target.searchParams.set("tab", tab);
  }
  return clearSessionOnResponse(NextResponse.redirect(target, { status: 303 }));
}

export async function POST(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (session) {
    try {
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
    } catch {
      // Ignore audit FK failure if session belonged to a deleted dev user
    }
  }

  const fetchMode = request.headers.get("sec-fetch-mode");
  const contentType = request.headers.get("content-type") ?? "";
  const isFormNavigation =
    fetchMode === "navigate" || contentType.includes("application/x-www-form-urlencoded");

  const response = isFormNavigation
    ? NextResponse.redirect(new URL("/login", request.url), { status: 303 })
    : NextResponse.json({
        success: true,
        data: { redirectTo: "/login" },
        meta: { requestId: ctx.requestId, timestamp: new Date().toISOString() },
      });

  return clearSessionOnResponse(response);
}
