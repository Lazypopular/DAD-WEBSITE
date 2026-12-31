import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";

const markNotificationsReadSchema = z.object({
  notificationId: z.string().min(5).optional(),
  markAll: z.boolean().optional(),
});

export async function GET(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนดูรายการแจ้งเตือน", 401, {
      requestId: ctx.requestId,
    });
  }

  const [notifications, unreadCount] = await Promise.all([
    prisma.notificationLog.findMany({
      where: { recipientUserId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.notificationLog.count({
      where: { recipientUserId: session.userId, isRead: false },
    }),
  ]);

  return apiSuccess(
    {
      unreadCount,
      notifications,
    },
    ctx.requestId,
  );
}

export async function PATCH(request: Request) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนดำเนินการ", 401, {
      requestId: ctx.requestId,
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError("INVALID_JSON", "รูปแบบข้อมูล JSON ไม่ถูกต้อง", 400, {
      requestId: ctx.requestId,
    });
  }

  const parsed = markNotificationsReadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "คำขออัปเดตสถานะการอ่านไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  if (parsed.data.markAll) {
    const updated = await prisma.notificationLog.updateMany({
      where: { recipientUserId: session.userId, isRead: false },
      data: { isRead: true },
    });
    return apiSuccess({ updatedCount: updated.count }, ctx.requestId);
  }

  if (parsed.data.notificationId) {
    const updated = await prisma.notificationLog.updateMany({
      where: {
        id: parsed.data.notificationId,
        recipientUserId: session.userId,
      },
      data: { isRead: true },
    });
    return apiSuccess({ updatedCount: updated.count }, ctx.requestId);
  }

  return apiError("MISSING_TARGET", "กรุณาระบุรายการแจ้งเตือนหรือเลือกอ่านทั้งหมด", 400, {
    requestId: ctx.requestId,
  });
}
