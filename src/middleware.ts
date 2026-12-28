import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getDefaultPortalPath,
  verifySessionToken,
} from "@/modules/auth/session";
import { EXECUTIVE_DASHBOARD_ROLES, OFFICER_PORTAL_ROLES } from "@/modules/auth/rbac";

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  const isCitizenPath = pathname.startsWith("/citizen");
  const isOfficerPath = pathname.startsWith("/officer");
  const isAdminPath = pathname.startsWith("/admin");

  if (!isCitizenPath && !isOfficerPath && !isAdminPath) {
    return NextResponse.next();
  }

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    if (isOfficerPath || isAdminPath) {
      loginUrl.searchParams.set("tab", "staff");
    }
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isApplicationDetailPath = pathname.startsWith("/citizen/applications/");

  if (
    isCitizenPath &&
    session.role !== "CITIZEN" &&
    session.role !== "SYSTEM_ADMIN" &&
    !(isApplicationDetailPath && OFFICER_PORTAL_ROLES.includes(session.role))
  ) {
    return NextResponse.redirect(new URL(getDefaultPortalPath(session.role), request.url));
  }

  if (isOfficerPath && !OFFICER_PORTAL_ROLES.includes(session.role)) {
    return NextResponse.redirect(new URL(getDefaultPortalPath(session.role), request.url));
  }

  if (isAdminPath && !EXECUTIVE_DASHBOARD_ROLES.includes(session.role)) {
    return NextResponse.redirect(new URL(getDefaultPortalPath(session.role), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/citizen/:path*", "/officer/:path*", "/admin/:path*"],
};
