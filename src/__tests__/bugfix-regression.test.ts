import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/modules/auth/session";

describe("Regression — Middleware RBAC & Portal Routing", () => {
  it("redirects unauthenticated officer/admin visits directly to /login?tab=staff", async () => {
    const req = new NextRequest("http://localhost:3000/officer");
    const res = await middleware(req);

    expect(res.status).toBe(307);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/login?tab=staff");
  });

  it("allows municipal officers to open application detail pages (/citizen/applications/[id])", async () => {
    const engineerToken = await createSessionToken({
      userId: "seed_staff_engineer",
      accountType: "OFFICER",
      role: "ENGINEER_REVIEWER",
      departmentCode: "ENGINEERING",
      fullNameTh: "นายวิศรุต ตรวจแบบ",
      positionTitle: "นายช่างโยธา",
      canSignPermit: false,
    });

    const req = new NextRequest("http://localhost:3000/citizen/applications/app_123", {
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${engineerToken}`,
      },
    });
    const res = await middleware(req);

    // NextResponse.next() returns status 200 without redirect header
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("prevents citizens from accessing /officer or /admin portals", async () => {
    const citizenToken = await createSessionToken({
      userId: "seed_citizen_somchai",
      accountType: "CITIZEN",
      role: "CITIZEN",
      departmentCode: null,
      fullNameTh: "นายสมชาย ใจดี",
      positionTitle: null,
      canSignPermit: false,
    });

    const officerReq = new NextRequest("http://localhost:3000/officer", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${citizenToken}` },
    });
    const officerRes = await middleware(officerReq);
    expect(officerRes.status).toBe(307);
    expect(officerRes.headers.get("location")).toBe("http://localhost:3000/citizen");

    const adminReq = new NextRequest("http://localhost:3000/admin", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${citizenToken}` },
    });
    const adminRes = await middleware(adminReq);
    expect(adminRes.status).toBe(307);
    expect(adminRes.headers.get("location")).toBe("http://localhost:3000/citizen");
  });
});
