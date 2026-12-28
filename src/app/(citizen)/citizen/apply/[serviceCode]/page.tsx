import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/modules/auth/session";
import { dynamicFormSchemaObject } from "@/modules/form-builder/form-builder.schemas";
import { PermitApplicationWizard } from "@/components/citizen/PermitApplicationWizard";

export default async function CitizenApplyServicePage({
  params,
}: {
  params: Promise<{ serviceCode: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const activeUser = await prisma.user.findFirst({
    where: { id: session.userId, isActive: true },
    select: { id: true, fullNameTh: true },
  });
  if (!activeUser) {
    redirect("/api/v1/auth/logout");
  }

  const { serviceCode } = await params;
  const service = await prisma.serviceDefinition.findUnique({
    where: { code: decodeURIComponent(serviceCode) },
    include: {
      formVersions: {
        where: { isPublished: true },
        orderBy: { version: "desc" },
        take: 1,
      },
    },
  });

  const publishedVersion = service?.formVersions[0];
  if (!service || !service.isActive || !publishedVersion) {
    notFound();
  }

  const parsedSchema = dynamicFormSchemaObject.safeParse(publishedVersion.schemaJson);
  const customFields = parsedSchema.success ? parsedSchema.data.customFields : [];
  const isDevMode = process.env.NODE_ENV !== "production";

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5">
        <Link
          href="/citizen"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-gov-navy"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับสู่แดชบอร์ดประชาชน
        </Link>
      </div>

      <PermitApplicationWizard
        serviceCode={service.code}
        serviceNameTh={service.nameTh}
        applicantNameTh={session.fullNameTh}
        customFields={customFields}
        isDevMode={isDevMode}
      />
    </div>
  );
}
