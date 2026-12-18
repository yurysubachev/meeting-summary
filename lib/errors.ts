/**
 * Единый формат ошибок API: { "error": { "code", "message" } }.
 * message – текст для пользователя, без технических подробностей.
 */

export type ErrorCode =
  | "EMPTY_INPUT"
  | "INVALID_JSON"
  | "TOO_LONG"
  | "RATE_LIMIT"
  | "LLM_BAD_OUTPUT"
  | "LLM_ERROR"
  | "TIMEOUT"
  | "CONFIG"
  | "INTERNAL";

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  EMPTY_INPUT: "Введите текст встречи – поле пустое.",
  INVALID_JSON: "Не удалось прочитать запрос. Попробуйте еще раз.",
  TOO_LONG: "Текст длиннее допустимого объема. Сократите расшифровку.",
  RATE_LIMIT: "Слишком много запросов. Попробуйте чуть позже.",
  LLM_BAD_OUTPUT: "Пожалуйста, проверьте, что это действительно реальный текст и попробуйте еще раз.",
  LLM_ERROR: "Сервис обработки текста сейчас недоступен. Попробуйте еще раз.",
  TIMEOUT: "Обработка заняла слишком много времени. Попробуйте еще раз.",
  CONFIG: "Сервис обработки не настроен. Сообщите об этом администратору.",
  INTERNAL: "Что-то пошло не так. Попробуйте еще раз.",
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  /** Через сколько секунд можно повторить (для 429). */
  readonly retryAfterSec?: number;

  constructor(code: ErrorCode, status: number, message?: string, retryAfterSec?: number) {
    super(message ?? ERROR_MESSAGES[code]);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

export function errorResponse(error: unknown): Response {
  const appError =
    error instanceof AppError
      ? error
      : new AppError("INTERNAL", 500, ERROR_MESSAGES.INTERNAL);

  if (!(error instanceof AppError)) {
    // Технические подробности – только в лог сервера, не в ответ.
    console.error("[api] unexpected error:", error);
  }

  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (appError.retryAfterSec) headers["Retry-After"] = String(appError.retryAfterSec);

  return Response.json(
    { error: { code: appError.code, message: appError.message } },
    { status: appError.status, headers },
  );
}
