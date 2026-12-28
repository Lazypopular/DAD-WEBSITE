import { prisma } from "@/lib/db";
import { apiError, apiSuccess, extractClientContext } from "@/lib/api-response";
import { getCurrentSession } from "@/modules/auth/session";
import { OFFICER_PORTAL_ROLES } from "@/modules/auth/rbac";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = extractClientContext(request);
  const session = await getCurrentSession();

  if (!session) {
    return apiError("UNAUTHORIZED", "กรุณาเข้าสู่ระบบก่อนใช้งาน", 401, {
      requestId: ctx.requestId,
    });
  }

  const { id } = await context.params;
  const application = await prisma.serviceApplication.findUnique({
    where: { id },
    include: {
      service: true,
      formVersion: true,
      buildingDetail: true,
      applicant: {
        select: {
          id: true,
          fullNameTh: true,
          accountType: true,
          phoneMasked: true,
          email: true,
        },
      },
      workflow: {
        include: {
          steps: { orderBy: { stepOrder: "asc" } },
        },
      },
      documents: {
        orderBy: { createdAt: "asc" },
        include: {
          markups: {
            orderBy: { createdAt: "asc" },
            include: {
              author: { select: { fullNameTh: true, positionTitle: true } },
            },
          },
        },
      },
      stepHistories: {
        orderBy: { createdAt: "asc" },
        include: {
          actor: { select: { fullNameTh: true, role: true, positionTitle: true } },
        },
      },
      issuedPermit: true,
    },
  });

  if (!application) {
    return apiError("NOT_FOUND", "ไม่พบข้อมูลคำขออนุญาตนี้ในระบบ", 404, {
      requestId: ctx.requestId,
    });
  }

  const isOwner = application.applicantId === session.userId;
  const isOfficer = OFFICER_PORTAL_ROLES.includes(session.role);

  if (!isOwner && !isOfficer) {
    return apiError("FORBIDDEN", "คุณไม่มีสิทธิ์เข้าดูข้อมูลคำขอของผู้อื่น", 403, {
      requestId: ctx.requestId,
    });
  }

  return apiSuccess(application, ctx.requestId);
}
