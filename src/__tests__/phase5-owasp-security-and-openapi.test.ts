import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { verifySameOriginMutation } from "@/lib/security";
import { checkRateLimit, resetRateLimitsForTesting } from "@/lib/rate-limit";
import { buildOpenApi31Document } from "@/modules/openapi/openapi-spec";

describe("Phase 5 — OWASP CSRF Protection & Rate Limiting", () => {
  it("blocks cross-origin POST/PUT/PATCH/DELETE mutations with HTTP 403 CSRF_ORIGIN_MISMATCH", async () => {
    const evilPost = new NextRequest("http://localhost:3000/api/v1/applications", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil-attacker.example.com",
      },
    });

    const res = await middleware(evilPost);
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error?: { code: string } };
    expect(body.error?.code).toBe("CSRF_ORIGIN_MISMATCH");

    const evilRefererPut = new Request("http://localhost:3000/api/v1/admin/workflows/1", {
      method: "PUT",
      headers: {
        host: "localhost:3000",
        referer: "https://phishing.example.org/form",
      },
    });
    expect(verifySameOriginMutation(evilRefererPut).ok).toBe(false);
  });

  it("allows same-origin mutations and cross-origin public GET requests (e.g. QR verification)", async () => {
    const sameOriginPost = new NextRequest("http://localhost:3000/api/v1/applications", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
    });
    const postRes = await middleware(sameOriginPost);
    expect(postRes.status).toBe(200);

    const externalGet = new NextRequest("http://localhost:3000/api/v1/verify/sample_token", {
      method: "GET",
      headers: {
        host: "localhost:3000",
        origin: "https://line.me",
      },
    });
    const getRes = await middleware(externalGet);
    expect(getRes.status).toBe(200);
  });

  it("throttles brute-force attempts once rate limit quota is exceeded", () => {
    resetRateLimitsForTesting();
    const key = "pentest_login:203.0.113.50";

    expect(checkRateLimit(key, 3, 60).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60).allowed).toBe(true);

    const fourth = checkRateLimit(key, 3, 60);
    expect(fourth.allowed).toBe(false);
    expect(fourth.remaining).toBe(0);
    expect(fourth.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe("Phase 5 — OpenAPI 3.1.0 Government Interoperability Specification", () => {
  it("builds a valid OpenAPI 3.1.0 document covering all core TOR modules", () => {
    const doc = buildOpenApi31Document("https://eservice.municipality.go.th");

    expect(doc.openapi).toBe("3.1.0");
    expect(doc.servers[0]?.url).toBe("https://eservice.municipality.go.th");
    expect(doc.components.securitySchemes.SessionCookieAuth.name).toBe("gov_eservice_session");

    expect(doc.paths["/api/v1/health"]?.get).toBeDefined();
    expect(doc.paths["/api/v1/applications"]?.post).toBeDefined();
    expect(doc.paths["/api/v1/applications/{id}/workflow-action"]?.post).toBeDefined();
    expect(doc.paths["/api/v1/verify/{token}"]?.get).toBeDefined();
    expect(doc.paths["/api/v1/analytics/war-room"]?.get).toBeDefined();
    expect(doc.paths["/api/v1/admin/audit-export"]?.get).toBeDefined();
  });
});
