import { apiError, apiSuccess, extractClientContext } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { EXECUTIVE_DASHBOARD_ROLES } from "@/modules/auth/rbac";
import { getExecutiveWarRoomMetrics } from "@/modules/analytics/war-room.service";

export async function GET(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session || !EXECUTIVE_DASHBOARD_ROLES.includes(session.role)) {
    return apiError("FORBIDDEN", "เฉพาะผู้บริหารและผู้ดูแลระบบเท่านั้นที่เข้าถึงข้อมูลสถิติ War Room ได้", 403, {
      requestId: ctx.requestId,
    });
  }

  const metrics = await getExecutiveWarRoomMetrics();
  return apiSuccess(metrics, ctx.requestId);
}
