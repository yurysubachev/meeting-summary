import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS } from "@/lib/config";
import { AppError } from "@/lib/errors";
import {
  MAX_TASKS,
  normalizeResult,
  parseLlmOutput,
  validateInput,
} from "@/lib/validate";

const limits = { ...DEFAULT_LIMITS, maxChars: 50 };

function expectAppError(fn: () => unknown, code: string): AppError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    return error as AppError;
  }
  throw new Error(`Ожидалась ошибка ${code}`);
}

describe("validateInput", () => {
  it("пустая строка – EMPTY_INPUT", () => {
    expectAppError(() => validateInput({ text: "" }, limits), "EMPTY_INPUT");
  });

  it("только пробелы и переводы строк – EMPTY_INPUT", () => {
    expectAppError(() => validateInput({ text: "  \n\t  " }, limits), "EMPTY_INPUT");
  });

  it("нет поля text – EMPTY_INPUT", () => {
    expectAppError(() => validateInput({}, limits), "EMPTY_INPUT");
  });

  it("text не строка – INVALID_JSON", () => {
    expectAppError(() => validateInput({ text: 123 }, limits), "INVALID_JSON");
  });

  it("длиннее лимита – TOO_LONG с понятным текстом", () => {
    const error = expectAppError(
      () => validateInput({ text: "а".repeat(51) }, limits),
      "TOO_LONG",
    );
    expect(error.status).toBe(400);
    expect(error.message).toContain("50");
  });

  it("ровно лимит – проходит, пробелы по краям обрезаются", () => {
    const text = "а".repeat(50);
    expect(validateInput({ text: `  ${text}\n` }, limits)).toBe(text);
  });
});

describe("parseLlmOutput", () => {
  it("валидный ответ", () => {
    const result = parseLlmOutput(
      JSON.stringify({
        summary: "Команда договорилась выпустить версию в пятницу.",
        tasks: [
          { title: "Подготовить макет", assignee: "Аня", due: null },
          { title: "Проверить форму", assignee: "Борис", due: null },
        ],
      }),
    );

    expect(result.summary).toBe("Команда договорилась выпустить версию в пятницу.");
    expect(result.tasks).toHaveLength(2);
    expect(result.tasks[0]).toEqual({ title: "Подготовить макет", assignee: "Аня", due: null });
  });

  it("нет задач – пустой массив", () => {
    const result = parseLlmOutput(JSON.stringify({ summary: "Обсудили квартал.", tasks: [] }));
    expect(result.tasks).toEqual([]);
  });

  it("tasks отсутствует – пустой массив", () => {
    const result = parseLlmOutput(JSON.stringify({ summary: "Обсудили квартал." }));
    expect(result.tasks).toEqual([]);
  });

  it("пустые строки в assignee и due превращаются в null", () => {
    const result = parseLlmOutput(
      JSON.stringify({
        summary: "Резюме.",
        tasks: [{ title: "Сделать отчет", assignee: "", due: "  " }],
      }),
    );
    expect(result.tasks[0]).toEqual({ title: "Сделать отчет", assignee: null, due: null });
  });

  it("пустые задачи выкидываются, пробелы обрезаются", () => {
    const result = parseLlmOutput(
      JSON.stringify({
        summary: "  Резюме.  ",
        tasks: [
          { title: "   ", assignee: "Аня", due: null },
          { title: "  Написать письмо  ", assignee: "  Ира ", due: " к пятнице " },
        ],
      }),
    );
    expect(result.summary).toBe("Резюме.");
    expect(result.tasks).toEqual([
      { title: "Написать письмо", assignee: "Ира", due: "к пятнице" },
    ]);
  });

  it("список обрезается до MAX_TASKS", () => {
    const tasks = Array.from({ length: MAX_TASKS + 5 }, (_, i) => ({
      title: `Задача ${i}`,
      assignee: null,
      due: null,
    }));
    const result = parseLlmOutput(JSON.stringify({ summary: "Резюме.", tasks }));
    expect(result.tasks).toHaveLength(MAX_TASKS);
  });

  it("не JSON – LLM_BAD_OUTPUT", () => {
    expectAppError(() => parseLlmOutput("вот резюме: ..."), "LLM_BAD_OUTPUT");
  });

  it("JSON не той схемы – LLM_BAD_OUTPUT", () => {
    expectAppError(
      () => parseLlmOutput(JSON.stringify({ summary: 42, tasks: "нет" })),
      "LLM_BAD_OUTPUT",
    );
  });

  it("пустое резюме – LLM_BAD_OUTPUT", () => {
    expectAppError(
      () => parseLlmOutput(JSON.stringify({ summary: "   ", tasks: [] })),
      "LLM_BAD_OUTPUT",
    );
  });
});

describe("normalizeResult", () => {
  it("обрезает пробелы и приводит пустые поля к null", () => {
    const result = normalizeResult({
      summary: " Резюме. ",
      tasks: [{ title: " Сделать ", assignee: " ", due: "" }],
    });
    expect(result).toEqual({
      summary: "Резюме.",
      tasks: [{ title: "Сделать", assignee: null, due: null }],
    });
  });
});
