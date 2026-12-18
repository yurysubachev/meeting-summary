"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { ResultView } from "@/components/ResultView";
import { EXAMPLE_TEXTS } from "@/lib/examples";
import { formatCount, formatCountWithUnit } from "@/lib/plural";
import type { SummaryResult } from "@/lib/validate";

type Status = "idle" | "loading" | "success" | "error";

const CLIENT_TIMEOUT_MS = 120_000;

const MESSAGES = {
  empty: "Введите текст встречи – поле пустое.",
  tooLong: (length: number, max: number) =>
    `Текст длиннее допустимого объема: ${formatCountWithUnit(length, ["знак", "знака", "знаков"])} при лимите ${formatCount(max)}. Сократите расшифровку.`,
  timeout: "Сервер не ответил за две минуты. Попробуйте еще раз.",
  network: "Не удалось связаться с сервером. Проверьте подключение и попробуйте еще раз.",
  fallback: "Не получилось обработать текст. Попробуйте еще раз.",
};

/** Ошибка с текстом для пользователя (ответ сервера или проверка ответа). */
class ApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null = null) {
    super(message);
    this.code = code;
  }
}

function Spinner() {
  return (
    <svg viewBox="0 0 20 20" className="size-4 animate-spin" aria-hidden>
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M17.5 10a7.5 7.5 0 0 0-7.5-7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function LoadingSkeleton({ elapsedSec }: { elapsedSec: number }) {
  return (
    <div className="mt-6 space-y-4" aria-live="polite">
      <p className="flex items-center gap-2 text-sm text-muted" role="status">
        <Spinner />
        Читаю расшифровку…{elapsedSec > 0 ? ` ${elapsedSec} с` : ""}
      </p>
      {[0, 1].map((index) => (
        <div key={index} className="rounded-2xl border border-line bg-card p-5 sm:p-6">
          <div className="h-3 w-28 animate-pulse rounded-full bg-line" />
          <div className="mt-4 space-y-2.5">
            <div className="h-3.5 w-full animate-pulse rounded-full bg-line/80" />
            <div className="h-3.5 w-11/12 animate-pulse rounded-full bg-line/80" />
            <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-line/80" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MeetingSummary({ maxChars }: { maxChars: number }) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [error, setError] = useState<{ code: string | null; message: string } | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSubmittedText = useRef("");

  const isLoading = status === "loading";
  const charCount = text.length;
  const isOverLimit = text.trim().length > maxChars;

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setInterval(() => setElapsedSec((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  async function runRequest(trimmedText: string) {
    setStatus("loading");
    setError(null);
    setResult(null);
    setInputError(null);
    setElapsedSec(0);
    lastSubmittedText.current = trimmedText;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    try {
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmedText }),
        signal: controller.signal,
      });

      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const serverError = (payload as { error?: { code?: unknown; message?: unknown } } | null)?.error;
        const message =
          typeof serverError?.message === "string" && serverError.message !== ""
            ? serverError.message
            : MESSAGES.fallback;
        const code = typeof serverError?.code === "string" ? serverError.code : null;
        throw new ApiError(message, code);
      }

      const data = payload as Partial<SummaryResult> | null;
      if (!data || typeof data.summary !== "string" || !Array.isArray(data.tasks)) {
        throw new ApiError(MESSAGES.fallback, null);
      }

      setResult({ summary: data.summary, tasks: data.tasks });
      setStatus("success");
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError({ code: caught.code, message: caught.message });
      } else if (caught instanceof DOMException && caught.name === "AbortError") {
        setError({ code: "TIMEOUT", message: MESSAGES.timeout });
      } else if (caught instanceof TypeError) {
        setError({ code: "NETWORK", message: MESSAGES.network });
      } else {
        setError({ code: null, message: MESSAGES.fallback });
      }
      setStatus("error");
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading) return;

    const trimmed = text.trim();

    if (trimmed === "") {
      setInputError(MESSAGES.empty);
      setResult(null);
      setStatus("idle");
      textareaRef.current?.focus();
      return;
    }

    if (trimmed.length > maxChars) {
      setInputError(MESSAGES.tooLong(trimmed.length, maxChars));
      textareaRef.current?.focus();
      return;
    }

    void runRequest(trimmed);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !isLoading) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function retry() {
    if (lastSubmittedText.current !== "") {
      void runRequest(lastSubmittedText.current);
    }
  }

  function insertExample(index: number) {
    setText(EXAMPLE_TEXTS[index].text);
    setInputError(null);
    textareaRef.current?.focus();
  }

  function reset() {
    setText("");
    setResult(null);
    setStatus("idle");
    setError(null);
    setInputError(null);
    textareaRef.current?.focus();
  }

  return (
    <>
      <section className="rounded-2xl border border-line bg-card p-4 shadow-[0_12px_40px_-28px_rgba(43,38,32,0.45)] sm:p-6">
        <form onSubmit={handleSubmit} noValidate>
          <label htmlFor="transcript" className="mb-2 block text-sm font-medium text-ink">
            Расшифровка встречи
          </label>
          <textarea
            id="transcript"
            ref={textareaRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (inputError) setInputError(null);
            }}
            onKeyDown={handleKeyDown}
            rows={8}
            spellCheck={false}
            placeholder="Например: Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму."
            aria-invalid={inputError ? true : undefined}
            aria-describedby="transcript-meta"
            className="min-h-[190px] w-full resize-y rounded-xl border border-[#b9a97f] bg-[#fffdf6] px-4 py-3.5 text-[15px] leading-relaxed text-ink outline-none transition placeholder:text-[#7a6c48] focus:border-accent/60 focus:ring-4 focus:ring-accent/10"
          />

          <div id="transcript-meta" className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px] text-muted">
            <span>Ctrl + Enter – запустить</span>
            <span className={isOverLimit ? "font-medium text-[#b3261e]" : undefined}>
              {formatCount(charCount)} / {formatCount(maxChars)} знаков
            </span>
          </div>

          {inputError && (
            <p role="alert" className="mt-3 rounded-lg border border-[#ecc9c0] bg-[#fcf1ed] px-3.5 py-2.5 text-sm text-[#8d2f1c]">
              {inputError}
            </p>
          )}

          <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              {EXAMPLE_TEXTS.map((example, index) => (
                <button
                  key={example.label}
                  type="button"
                  onClick={() => insertExample(index)}
                  className="w-fit rounded-sm text-accent underline decoration-accent/30 underline-offset-4 transition hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {example.label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={isLoading || isOverLimit}
              className="inline-flex min-w-[190px] items-center justify-center gap-2 rounded-xl bg-ink px-5 py-3 text-[15px] font-medium text-[#fbf7f0] transition hover:bg-[#443a26] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isLoading ? (
                <>
                  <Spinner />
                  Обрабатываю…
                </>
              ) : (
                "Сделать резюме"
              )}
            </button>
          </div>
        </form>
      </section>

      {status === "loading" && <LoadingSkeleton elapsedSec={elapsedSec} />}

      {status === "error" && error && (
        <div role="alert" className="mt-6 rounded-2xl border border-[#e8c3b8] bg-[#fcf1ed] p-5 sm:p-6">
          <p className="text-[15px] font-medium text-[#8d2f1c]">
            {error.code === "LLM_BAD_OUTPUT" ? "Мне непонятен ваш текст." : "Не получилось обработать текст"}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-[#7a4032]">{error.message}</p>
          {error.code !== "LLM_BAD_OUTPUT" && (
            <p className="mt-3 text-[13px] text-[#7a4032]/75">
              Текст в поле сохранен – ничего не потерялось.
            </p>
          )}
          <button
            type="button"
            onClick={retry}
            className="mt-4 inline-flex items-center justify-center rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-[#fbf7f0] transition hover:bg-[#443a26]"
          >
            Повторить
          </button>
        </div>
      )}

      {status === "success" && result && <ResultView result={result} onReset={reset} />}
    </>
  );
}
