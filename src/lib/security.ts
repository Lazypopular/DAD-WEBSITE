const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface CsrfCheckResult {
  ok: boolean;
  reason?: string;
}

/**
 * Protects cookie-authenticated state-changing endpoints against Cross-Site Request Forgery (CSRF)
 * by verifying that the browser Origin/Referer host matches the target Host header.
 */
export function verifySameOriginMutation(request: Request): CsrfCheckResult {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) {
    return { ok: true };
  }

  const expectedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim() ||
    new URL(request.url).host;

  const originHeader = request.headers.get("origin");
  if (originHeader) {
    try {
      const originHost = new URL(originHeader).host;
      if (originHost.toLowerCase() !== expectedHost.toLowerCase()) {
        return {
          ok: false,
          reason: `Cross-origin mutation blocked (origin ${originHost} !== host ${expectedHost})`,
        };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: "Malformed Origin header rejected" };
    }
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader) {
    try {
      const refererHost = new URL(refererHeader).host;
      if (refererHost.toLowerCase() !== expectedHost.toLowerCase()) {
        return {
          ok: false,
          reason: `Cross-site Referer mutation blocked (${refererHost} !== ${expectedHost})`,
        };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: "Malformed Referer header rejected" };
    }
  }

  return { ok: true };
}
