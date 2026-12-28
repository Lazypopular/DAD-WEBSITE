import { apiError, apiSuccess, extractClientContext, formatZodIssues } from "@/lib/api-response";
import { calculateBuildingPermitFees } from "@/modules/building-permit/fee-calculator";
import { feeCalculationInputSchema } from "@/modules/building-permit/permit.schemas";

export async function POST(request: Request) {
  const ctx = extractClientContext(request);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError("INVALID_JSON", "รูปแบบข้อมูล JSON ไม่ถูกต้อง", 400, {
      requestId: ctx.requestId,
    });
  }

  const parsed = feeCalculationInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "ข้อมูลสำหรับคำนวณค่าธรรมเนียมไม่ถูกต้อง", 422, {
      requestId: ctx.requestId,
      details: formatZodIssues(parsed.error),
    });
  }

  const breakdown = calculateBuildingPermitFees(parsed.data);
  return apiSuccess(breakdown, ctx.requestId);
}
