import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext } from "@/lib/api-response";

export async function GET(request: Request) {
  const ctx = extractClientContext(request);
  const startedAt = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return apiSuccess(
      {
        status: "healthy",
        database: "connected",
        latencyMs: Date.now() - startedAt,
        providers: {
          thaid: process.env.THAID_PROVIDER_MODE ?? "mock",
          notification: process.env.NOTIFICATION_PROVIDER_MODE ?? "mock",
          antivirus: process.env.ANTIVIRUS_PROVIDER_MODE ?? "mock",
          esignature: process.env.ESIGNATURE_PROVIDER_MODE ?? "mock",
        },
      },
      ctx.requestId,
    );
  } catch {
    return apiError("SERVICE_UNAVAILABLE", "ไม่สามารถเชื่อมต่อฐานข้อมูลหลักได้ในขณะนี้", 503, {
      requestId: ctx.requestId,
    });
  }
}
