import { NextResponse } from "next/server";
import { buildOpenApi31Document } from "@/modules/openapi/openapi-spec";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const spec = buildOpenApi31Document(origin);
  return NextResponse.json(spec, {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=60",
    },
  });
}
