import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/modules/auth/session";
import { dynamicFormSchemaObject } from "@/modules/form-builder/form-builder.schemas";
import { FormBuilderEditor } from "@/components/admin/FormBuilderEditor";

export default async function AdminFormBuilderPage() {
  const session = await getCurrentSession();
  if (!session || session.role !== "SYSTEM_ADMIN") {
    redirect("/admin");
  }

  const [services, workflows] = await Promise.all([
    prisma.serviceDefinition.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        formVersions: {
          where: { isPublished: true },
          orderBy: { version: "desc" },
          take: 1,
        },
      },
    }),
    prisma.workflowDefinition.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, code: true, nameTh: true },
    }),
  ]);

  const mappedServices = services.map((svc) => {
    const published = svc.formVersions[0];
    const parsed = dynamicFormSchemaObject.safeParse(published?.schemaJson);
    return {
      code: svc.code,
      nameTh: svc.nameTh,
      categoryTh: svc.categoryTh,
      descriptionTh: svc.descriptionTh,
      workflowId: svc.activeWorkflowId ?? workflows[0]?.id ?? "",
      version: published?.version ?? 1,
      customFields: parsed.success ? parsed.data.customFields : [],
    };
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-gov-navy"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับศูนย์ผู้บริหารและผู้ดูแลระบบ
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-gov-navy">
          ระบบสร้างและจัดการแบบฟอร์มออนไลน์ (Dynamic Form Builder)
        </h1>
        <p className="text-sm text-slate-600">
          เพิ่มหรือปรับปรุงฟิลด์แบบฟอร์มได้โดยไม่ต้องแก้โค้ด ระบบจะบันทึกเป็นเวอร์ชันใหม่ (Immutable Versioning)
          เพื่อไม่ให้กระทบคำขอเก่า
        </p>
      </div>

      <FormBuilderEditor existingServices={mappedServices} workflows={workflows} />
    </div>
  );
}
