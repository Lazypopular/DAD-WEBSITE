import Link from "next/link";
import { redirect } from "next/navigation";
import type { RoleCode } from "@prisma/client";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/modules/auth/session";
import { WorkflowConfigurator } from "@/components/admin/WorkflowConfigurator";

export default async function AdminWorkflowsPage() {
  const session = await getCurrentSession();
  if (!session || session.role !== "SYSTEM_ADMIN") {
    redirect("/admin");
  }

  const [workflows, departments] = await Promise.all([
    prisma.workflowDefinition.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        steps: { orderBy: { stepOrder: "asc" } },
      },
    }),
    prisma.department.findMany({
      where: { isActive: true },
      orderBy: { nameTh: "asc" },
      select: { code: true, nameTh: true },
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-gov-navy"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับศูนย์ผู้บริหารและผู้ดูแลระบบ
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-gov-navy">
          ระบบบริหารจัดการเส้นทางเดินเอกสาร (Dynamic Workflow Engine)
        </h1>
        <p className="text-sm text-slate-600">
          กำหนดลำดับขั้นตอนการพิจารณา บทบาทผู้รับผิดชอบ สังกัดกอง/สำนัก และกรอบเวลา SLA ของแต่ละบริการ
        </p>
      </div>

      {workflows.map((wf) => (
        <WorkflowConfigurator
          key={wf.id}
          workflowId={wf.id}
          workflowCode={wf.code}
          initialNameTh={wf.nameTh}
          initialDescription={wf.description ?? ""}
          initialVersion={wf.version}
          departments={departments}
          initialSteps={wf.steps.map((s) => ({
            stepOrder: s.stepOrder,
            stepKey: s.stepKey,
            nameTh: s.nameTh,
            requiredRole: (s.requiredRole === "CITIZEN"
              ? "ENGINEER_REVIEWER"
              : s.requiredRole) as Exclude<RoleCode, "CITIZEN">,
            departmentCode: s.departmentCode ?? "",
            slaHours: s.slaHours,
            allowReturnForRevision: s.allowReturnForRevision,
            requiresDigitalSignature: s.requiresDigitalSignature,
          }))}
        />
      ))}
    </div>
  );
}
