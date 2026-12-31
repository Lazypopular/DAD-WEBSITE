import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, BellRing } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentSession, getDefaultPortalPath } from "@/modules/auth/session";
import { NotificationCenterClient } from "@/components/notifications/NotificationCenterClient";

export default async function NotificationsCenterPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const activeUser = await prisma.user.findFirst({
    where: { id: session.userId, isActive: true },
    select: { id: true, role: true },
  });
  if (!activeUser) {
    redirect("/api/v1/auth/logout");
  }

  const logs = await prisma.notificationLog.findMany({
    where: { recipientUserId: activeUser.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <Link
          href={getDefaultPortalPath(activeUser.role)}
          prefetch={false}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-gov-navy"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับหน้าแดชบอร์ด
        </Link>
        <div className="mt-2 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gov-navy text-gov-gold">
            <BellRing className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gov-navy">
              ศูนย์การแจ้งเตือนอัตโนมัติ (Multi-Channel Notification Center)
            </h1>
            <p className="text-xs text-slate-600">
              บันทึกประวัติการแจ้งเตือนสถานะคำร้องผ่าน Web Application, Email, SMS และ LINE Official Account
            </p>
          </div>
        </div>
      </div>

      <NotificationCenterClient
        initialItems={logs.map((item) => ({
          id: item.id,
          channel: item.channel,
          title: item.title,
          body: item.body,
          targetMasked: item.recipientTargetMasked,
          providerRef: item.providerRef,
          isRead: item.isRead,
          createdAtIso: item.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
