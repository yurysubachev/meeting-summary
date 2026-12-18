/**
 * Настройки приложения из переменных окружения.
 * Значения по умолчанию заданы здесь, чтобы приложение запускалось
 * без .env (кроме DEEPSEEK_API_KEY – без ключа запрос к модели не уйдет).
 */

export type Limits = {
  /** Максимальная длина расшифровки в знаках. */
  maxChars: number;
  /** Запросов с одного IP за минуту. */
  perMinute: number;
  /** Запросов с одного IP за час. */
  perHour: number;
  /** Запросов с одного IP за сутки. */
  perDay: number;
  /** Запросов всего приложения за сутки (общий предохранитель от расходов). */
  globalPerDay: number;
};

export type LlmConfig = {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
};

export const DEFAULT_LIMITS: Limits = {
  maxChars: 50_000,
  perMinute: 5,
  perHour: 30,
  perDay: 200,
  globalPerDay: 300,
};

function readPositiveInt(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function readLimits(): Limits {
  return {
    maxChars: readPositiveInt("MAX_TEXT_CHARS", DEFAULT_LIMITS.maxChars),
    perMinute: readPositiveInt("RATE_LIMIT_PER_MINUTE", DEFAULT_LIMITS.perMinute),
    perHour: readPositiveInt("RATE_LIMIT_PER_HOUR", DEFAULT_LIMITS.perHour),
    perDay: readPositiveInt("RATE_LIMIT_PER_DAY", DEFAULT_LIMITS.perDay),
    globalPerDay: readPositiveInt("GLOBAL_REQUESTS_PER_DAY", DEFAULT_LIMITS.globalPerDay),
  };
}

export function readLlmConfig(): LlmConfig {
  return {
    apiKey: (process.env.DEEPSEEK_API_KEY ?? "").trim(),
    model: (process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro").trim() || "deepseek-v4-pro",
    baseUrl: (process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com").replace(/\/+$/, ""),
    timeoutMs: readPositiveInt("LLM_TIMEOUT_MS", 90_000),
  };
}
