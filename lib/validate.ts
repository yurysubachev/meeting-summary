import { z } from "zod";
import type { Limits } from "./config";
import { AppError } from "./errors";
import { formatCount, formatCountWithUnit } from "./plural";

export type SummaryTask = {
  title: string;
  assignee: string | null;
  due: string | null;
};

export type SummaryResult = {
  summary: string;
  tasks: SummaryTask[];
};

/** Больше задач, чем это, в резюме не показываем. */
export const MAX_TASKS = 20;

/** Схема тела запроса POST /api/summarize. */
const requestSchema = z.object({
  text: z.unknown().optional(),
});

/** Схема JSON, который обязана вернуть модель. */
const llmOutputSchema = z.object({
  summary: z.string(),
  tasks: z
    .array(
      z.object({
        title: z.string(),
        assignee: z.string().nullable().optional(),
        due: z.string().nullable().optional(),
      }),
    )
    .nullable()
    .optional(),
});

/** Проверка введенного текста. Возвращает обрезанный текст или бросает AppError. */
export function validateInput(body: unknown, limits: Limits): string {
  let text: unknown;

  try {
    text = requestSchema.parse(body ?? {}).text;
  } catch {
    throw new AppError("INVALID_JSON", 400);
  }

  if (text === undefined || text === null) {
    throw new AppError("EMPTY_INPUT", 400);
  }

  if (typeof text !== "string") {
    throw new AppError("INVALID_JSON", 400);
  }

  const trimmed = text.trim();

  if (trimmed === "") {
    throw new AppError("EMPTY_INPUT", 400);
  }

  if (trimmed.length > limits.maxChars) {
    throw new AppError(
      "TOO_LONG",
      400,
      `Текст длиннее допустимого объема: ${formatCountWithUnit(trimmed.length, ["знак", "знака", "знаков"])} при лимите ${formatCount(limits.maxChars)}. Сократите расшифровку.`,
    );
  }

  return trimmed;
}

function normalizeOptional(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

type RawSummaryTask = {
  title: string;
  assignee?: string | null;
  due?: string | null;
};

/** Приведение ответа модели к чистому виду: trim, без пустых задач, не больше MAX_TASKS. */
export function normalizeResult(result: {
  summary: string;
  tasks: RawSummaryTask[];
}): SummaryResult {
  const summary = result.summary.trim();
  const tasks = result.tasks
    .map((task) => ({
      title: task.title.trim(),
      assignee: normalizeOptional(task.assignee),
      due: normalizeOptional(task.due),
    }))
    .filter((task) => task.title !== "")
    .slice(0, MAX_TASKS);

  return { summary, tasks };
}

/**
 * Разбор строки, которую вернула модель (content из JSON mode).
 * Бросает AppError("LLM_BAD_OUTPUT"), если это не JSON или не та схема.
 */
export function parseLlmOutput(content: string): SummaryResult {
  let raw: unknown;

  try {
    raw = JSON.parse(content);
  } catch {
    throw new AppError("LLM_BAD_OUTPUT", 502);
  }

  const parsed = llmOutputSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("LLM_BAD_OUTPUT", 502);
  }

  const result = normalizeResult({
    summary: parsed.data.summary,
    tasks: parsed.data.tasks ?? [],
  });

  if (result.summary === "") {
    throw new AppError("LLM_BAD_OUTPUT", 502);
  }

  return result;
}
