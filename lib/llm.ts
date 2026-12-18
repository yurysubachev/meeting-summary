import { readLlmConfig, type LlmConfig } from "./config";
import { AppError } from "./errors";
import { buildCorrectionMessages, buildMessages, type ChatMessage } from "./prompt";
import { parseLlmOutput, type SummaryResult } from "./validate";

type FetchLike = typeof fetch;

type SummarizeDeps = {
  fetchImpl?: FetchLike;
  config?: LlmConfig;
};

const MAX_OUTPUT_TOKENS = 2000;

function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

/** Один запрос к chat/completions. Возвращает content ответа модели. */
async function requestCompletion(
  fetchImpl: FetchLike,
  config: LlmConfig,
  messages: ChatMessage[],
): Promise<string> {
  if (!config.apiKey) {
    console.error("[llm] DEEPSEEK_API_KEY is not set");
    throw new AppError("CONFIG", 500);
  }

  let response: Response;

  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.1,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Рассуждения не нужны: качество то же, ответ 2–4 с вместо 10–60 с.
        reasoning_effort: "none",
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error) {
    if (isTimeoutError(error)) {
      console.error("[llm] timeout after", config.timeoutMs, "ms");
      throw new AppError("TIMEOUT", 504);
    }
    console.error("[llm] network error:", error);
    throw new AppError("LLM_ERROR", 502);
  }

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    console.error(`[llm] HTTP ${response.status}: ${details.slice(0, 500)}`);
    throw new AppError("LLM_ERROR", 502);
  }

  let data: unknown;

  try {
    data = await response.json();
  } catch {
    throw new AppError("LLM_ERROR", 502);
  }

  const content = (data as { choices?: { message?: { content?: unknown } }[] })
    ?.choices?.[0]?.message?.content;

  if (typeof content !== "string" || content.trim() === "") {
    console.error("[llm] empty content in response");
    throw new AppError("LLM_BAD_OUTPUT", 502);
  }

  return content;
}

function tryParse(content: string): SummaryResult | null {
  try {
    return parseLlmOutput(content);
  } catch {
    return null;
  }
}

/**
 * Главная функция: текст встречи → резюме + задачи.
 * Если модель вернула не JSON или не по схеме, делаем один повтор с указанием на ошибку.
 */
export async function summarizeMeeting(
  text: string,
  deps: SummarizeDeps = {},
): Promise<SummaryResult> {
  const config = deps.config ?? readLlmConfig();
  const fetchImpl = deps.fetchImpl ?? fetch;

  const firstContent = await requestCompletion(fetchImpl, config, buildMessages(text));
  const firstResult = tryParse(firstContent);
  if (firstResult) return firstResult;

  console.warn("[llm] invalid output, retrying once");

  const secondContent = await requestCompletion(
    fetchImpl,
    config,
    buildCorrectionMessages(text, firstContent),
  );
  const secondResult = tryParse(secondContent);
  if (secondResult) return secondResult;

  throw new AppError("LLM_BAD_OUTPUT", 502);
}
