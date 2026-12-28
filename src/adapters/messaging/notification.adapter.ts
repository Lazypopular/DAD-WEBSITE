import crypto from "node:crypto";
import { NotificationChannel, NotificationStatus } from "@prisma/client";
import { prisma } from "@/lib/db";

export interface SendOtpParams {
  userId?: string;
  phoneMasked: string;
  otpCode: string;
  refCode: string;
}

export interface SendOtpResult {
  providerRef: string;
  devPreviewOtp?: string;
}

export interface MultiChannelAlertParams {
  userId?: string;
  targetMasked: string;
  channels: NotificationChannel[];
  title: string;
  body: string;
}

export async function dispatchOtpSms(params: SendOtpParams): Promise<SendOtpResult> {
  const isMock = process.env.NOTIFICATION_PROVIDER_MODE !== "production";
  const providerRef = `sms_${crypto.randomUUID().slice(0, 12)}`;

  await prisma.notificationLog.create({
    data: {
      recipientUserId: params.userId ?? null,
      recipientTargetMasked: params.phoneMasked,
      channel: NotificationChannel.SMS,
      title: `รหัสยืนยันตัวตน OTP (Ref: ${params.refCode})`,
      body: isMock
        ? `[DEV MOCK SMS] รหัส OTP ของท่านคือ ${params.otpCode} (Ref: ${params.refCode}) อายุใช้งาน 5 นาที`
        : `ส่งรหัส OTP (Ref: ${params.refCode}) ไปยังหมายเลข ${params.phoneMasked} เรียบร้อยแล้ว`,
      status: NotificationStatus.SENT,
      providerRef,
    },
  });

  return {
    providerRef,
    ...(isMock ? { devPreviewOtp: params.otpCode } : {}),
  };
}

export async function dispatchMultiChannelNotification(
  params: MultiChannelAlertParams,
): Promise<void> {
  const entries = params.channels.map((channel) => ({
    recipientUserId: params.userId ?? null,
    recipientTargetMasked: params.targetMasked,
    channel,
    title: params.title,
    body: params.body,
    status: NotificationStatus.SENT,
    providerRef: `${channel.toLowerCase()}_${crypto.randomUUID().slice(0, 10)}`,
  }));

  if (entries.length > 0) {
    await prisma.notificationLog.createMany({ data: entries });
  }
}
