import { beforeEach, describe, expect, it, vi } from "vitest";

const { summarizeMeeting } = vi.hoisted(() => ({ summarizeMeeting: vi.fn() }));

vi.mock("@/lib/llm", () => ({ summarizeMeeting }));

import { POST } from "@/app/api/summarize/route";
import { AppError } from "@/lib/errors";
import { resetLimiter } from "@/lib/rate-limit";

function post(body: unknown, ip = "1.1.1.1"): Promise<Response> {
  return POST(
    new Request("http://localhost/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  summarizeMeeting.mockReset();
  process.env.RATE_LIMIT_PER_MINUTE = "2";
  process.env.RATE_LIMIT_PER_HOUR = "100";
  process.env.RATE_LIMIT_PER_DAY = "100";
  process.env.GLOBAL_REQUESTS_PER_DAY = "100";
  process.env.MAX_TEXT_CHARS = "50000";
  resetLimiter();
});

describe("POST /api/summarize", () => {
  it("успешный сценарий: возвращает резюме и задачи", async () => {
    const result = {
      summary: "Команда договорилась выпустить первую версию в пятницу.",
      tasks: [
        { title: "Подготовить макет", assignee: "Аня", due: null },
        { title: "Проверить форму", assignee: "Борис", due: null },
      ],
    };
    summarizeMeeting.mockResolvedValue(result);

    const response = await post({ text: "  Договорились выпустить первую версию в пятницу.  " });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(result);
    expect(summarizeMeeting).toHaveBeenCalledWith(
      "Договорились выпустить первую версию в пятницу.",
    );
  });

  it("пустой текст – 400 EMPTY_INPUT, модель не вызывается", async () => {
    const response = await post({ text: "   " });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("EMPTY_INPUT");
    expect(summarizeMeeting).not.toHaveBeenCalled();
  });

  it("слишком длинный текст – 400 TOO_LONG, модель не вызывается", async () => {
    process.env.MAX_TEXT_CHARS = "10";
    resetLimiter();

    const response = await post({ text: "а".repeat(11) });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("TOO_LONG");
    expect(summarizeMeeting).not.toHaveBeenCalled();
  });

  it("битый JSON – 400 INVALID_JSON", async () => {
    const response = await post("{не json");
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_JSON");
  });

  it("слишком много запросов – 429 с Retry-After, модель не вызывается сверх лимита", async () => {
    summarizeMeeting.mockResolvedValue({ summary: "Резюме.", tasks: [] });

    expect((await post({ text: "раз" })).status).toBe(200);
    expect((await post({ text: "два" })).status).toBe(200);

    const third = await post({ text: "три" });
    const body = await third.json();

    expect(third.status).toBe(429);
    expect(body.error.code).toBe("RATE_LIMIT");
    expect(Number(third.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(summarizeMeeting).toHaveBeenCalledTimes(2);
  });

  it("ошибка модели – 502 с понятным сообщением", async () => {
    summarizeMeeting.mockRejectedValue(new AppError("LLM_ERROR", 502));

    const response = await post({ text: "Текст встречи" });
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error.code).toBe("LLM_ERROR");
    expect(body.error.message.length).toBeGreaterThan(10);
  });

  it("таймаут – 504", async () => {
    summarizeMeeting.mockRejectedValue(new AppError("TIMEOUT", 504));

    const response = await post({ text: "Текст встречи" });
    expect(response.status).toBe(504);
    expect((await response.json()).error.code).toBe("TIMEOUT");
  });

  it("непредвиденная ошибка – 500, без подробностей в ответе", async () => {
    summarizeMeeting.mockRejectedValue(new Error("secret stack trace"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await post({ text: "Текст встречи" });
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error.code).toBe("INTERNAL");
    expect(JSON.stringify(body)).not.toContain("secret stack trace");
  });
});
