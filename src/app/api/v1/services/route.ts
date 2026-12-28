import { prisma } from "@/lib/db";
import { apiSuccess, extractClientContext } from "@/lib/api-response";

export async function GET(request: Request) {
  const ctx = extractClientContext(request);
  const services = await prisma.serviceDefinition.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    include: {
      formVersions: {
        where: { isPublished: true },
        orderBy: { version: "desc" },
        take: 1,
      },
      activeWorkflow: {
        include: {
          steps: { orderBy: { stepOrder: "asc" } },
        },
      },
    },
  });

  return apiSuccess(
    services.map((svc) => ({
      id: svc.id,
      code: svc.code,
      nameTh: svc.nameTh,
      categoryTh: svc.categoryTh,
      descriptionTh: svc.descriptionTh,
      publishedForm: svc.formVersions[0] ?? null,
      workflow: svc.activeWorkflow,
    })),
    ctx.requestId,
  );
}
