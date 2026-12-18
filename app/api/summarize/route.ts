import { readLimits } from "@/lib/config";
import { AppError, errorResponse } from "@/lib/errors";
import { summarizeMeeting } from "@/lib/llm";
import { getLimiter } from "@/lib/rate-limit";
import { validateInput } from "@/lib/validate";

export const maxDuration = 100;

/** IP клиента: за обратным прокси приходит X-Forwarded-For, в dev – заглушка. */
function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "local";
}

/**
 * POST /api/summarize
 * Тело: { "text": string }
 * Ответ 200: { "summary": string, "tasks": [{ "title", "assignee", "due" }] }
 * Ошибки: { "error": { "code", "message" } }
 */
export async function POST(request: Request): Promise<Response> {
  try {
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      throw new AppError("INVALID_JSON", 400);
    }

    const text = validateInput(body, readLimits());

    const decision = getLimiter().check(getClientIp(request));
    if (!decision.allowed) {
      throw new AppError(
        "RATE_LIMIT",
        429,
        `Слишком много запросов. Следующий запрос можно отправить через ${decision.retryAfterSec} с.`,
        decision.retryAfterSec,
      );
    }

    const result = await summarizeMeeting(text);

    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
