import { AccountType, IdentityProvider, RoleCode } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { extractClientContext } from "@/lib/api-response";
import { blindIndexPii, encryptPii, getCitizenIdLast4, maskPhone } from "@/lib/crypto";
import { THAID_STATE_COOKIE, getThaIDProvider } from "@/adapters/thaid/thaid.adapter";
import {
  buildSessionCookieOptions,
  createSessionToken,
  getDefaultPortalPath,
} from "@/modules/auth/session";
import { recordAuditLog } from "@/modules/audit/audit.service";

export async function GET(request: NextRequest) {
  const ctx = extractClientContext(request);
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expectedState = request.cookies.get(THAID_STATE_COOKIE)?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    const failUrl = new URL("/login?error=thaid_state_invalid", request.url);
    return NextResponse.redirect(failUrl);
  }

  try {
    const provider = getThaIDProvider();
    const verified = await provider.exchangeAuthorizationCode(code);
    const citizenIdHash = blindIndexPii(verified.citizenId);
    const now = new Date();

    const user = await prisma.$transaction(async (tx) => {
      const upserted = await tx.user.upsert({
        where: { citizenIdHash },
        update: {
          fullNameTh: verified.fullNameTh,
          fullNameEn: verified.fullNameEn,
          thaidSubjectId: verified.thaidSubjectId,
          identityProvider: IdentityProvider.THAID,
          verifiedAt: now,
          lastLoginAt: now,
        },
        create: {
          accountType: AccountType.CITIZEN,
          role: RoleCode.CITIZEN,
          fullNameTh: verified.fullNameTh,
          fullNameEn: verified.fullNameEn,
          citizenIdEncrypted: encryptPii(verified.citizenId),
          citizenIdHash,
          citizenIdLast4: getCitizenIdLast4(verified.citizenId),
          phoneEncrypted: encryptPii(verified.phone),
          phoneMasked: maskPhone(verified.phone),
          identityProvider: IdentityProvider.THAID,
          thaidSubjectId: verified.thaidSubjectId,
          verifiedAt: now,
          pdpaConsentedAt: now,
          lastLoginAt: now,
        },
      });

      await recordAuditLog(
        {
          actorId: upserted.id,
          actorRole: upserted.role,
          action: "CITIZEN_LOGIN_THAID",
          resourceType: "User",
          resourceId: upserted.id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
          metadata: {
            providerMode: provider.mode,
            citizenIdLast4: upserted.citizenIdLast4,
          },
        },
        tx,
      );

      return upserted;
    });

    const token = await createSessionToken({
      userId: user.id,
      accountType: user.accountType,
      role: user.role,
      departmentCode: null,
      fullNameTh: user.fullNameTh,
      positionTitle: user.positionTitle,
      canSignPermit: user.canSignPermit,
    });

    const destination = new URL(getDefaultPortalPath(user.role), request.url);
    const response = NextResponse.redirect(destination);
    response.cookies.delete(THAID_STATE_COOKIE);
    response.cookies.set({
      ...buildSessionCookieOptions(),
      value: token,
    });

    return response;
  } catch {
    return NextResponse.redirect(new URL("/login?error=thaid_exchange_failed", request.url));
  }
}
