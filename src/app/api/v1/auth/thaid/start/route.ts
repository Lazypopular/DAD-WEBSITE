import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { THAID_STATE_COOKIE, getThaIDProvider } from "@/adapters/thaid/thaid.adapter";

export async function GET(request: Request) {
  const state = crypto.randomBytes(16).toString("hex");
  const provider = getThaIDProvider();
  const targetUrl = provider.getAuthorizationUrl(state);

  const destination = targetUrl.startsWith("http")
    ? targetUrl
    : new URL(targetUrl, request.url).toString();

  const response = NextResponse.redirect(destination);
  response.cookies.set({
    name: THAID_STATE_COOKIE,
    value: state,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 300,
  });

  return response;
}
