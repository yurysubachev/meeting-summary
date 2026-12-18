"use client";

import { useState } from "react";
import { plural } from "@/lib/plural";
import { groupTasksByAssignee, type TaskGroup } from "@/lib/tasks";
import type { SummaryResult, SummaryTask } from "@/lib/validate";

type CopyState = "idle" | "copied" | "failed";

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Текст для буфера обмена: резюме и задачи, сгруппированные по исполнителям. */
export function resultToText(result: SummaryResult): string {
  const lines: string[] = ["Резюме встречи", result.summary, "", "Задачи"];

  const groups = groupTasksByAssignee(result.tasks);

  if (groups.length === 0) {
    lines.push("На встрече задачи не обсуждались.");
  } else {
    groups.forEach((group, groupIndex) => {
      if (groupIndex > 0) lines.push("");
      lines.push(group.assignee ?? "Без ответственного");
      for (const task of group.tasks) {
        const due = task.due ? ` (срок: ${task.due})` : "";
        lines.push(`– ${capitalizeFirst(task.title)}${due}`);
      }
    });
  }

  return lines.join("\n");
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden className="size-4">
      <circle cx="8" cy="5" r="2.6" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3.2 13.4c.6-2.3 2.5-3.6 4.8-3.6s4.2 1.3 4.8 3.6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden className="size-3.5">
      <rect x="2.2" y="3.4" width="11.6" height="10.2" rx="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2.2 6.6h11.6M5.4 2.2v2.4M10.6 2.2v2.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function Chip({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line bg-paper/70 px-2 py-0.5 text-[12.5px] text-muted">
      {icon}
      {children}
    </span>
  );
}

function TaskRow({ task }: { task: SummaryTask }) {
  return (
    <li className="flex gap-2.5">
      <span
        aria-hidden
        className="mt-[7px] size-2.5 shrink-0 rounded-full border-2 border-accent"
      />
      <div className="min-w-0">
        <p className="text-[15px] leading-snug text-ink">{capitalizeFirst(task.title)}</p>
        {task.due && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Chip icon={<CalendarIcon />}>{task.due}</Chip>
          </div>
        )}
      </div>
    </li>
  );
}

function TaskGroupBlock({ group }: { group: TaskGroup }) {
  return (
    <li>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {group.assignee ? (
          <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink">
            <span className="text-accent">
              <PersonIcon />
            </span>
            {group.assignee}
          </span>
        ) : (
          <span className="text-[14px] font-medium text-muted">Без ответственного</span>
        )}
        <span className="text-[12.5px] text-muted">
          {group.tasks.length} {plural(group.tasks.length, ["задача", "задачи", "задач"])}
        </span>
      </div>

      <ul className="mt-2.5 ml-1 space-y-2.5 border-l-2 border-line pl-4">
        {group.tasks.map((task, index) => (
          <TaskRow key={`${index}-${task.title}`} task={task} />
        ))}
      </ul>
    </li>
  );
}

export function ResultView({
  result,
  onReset,
}: {
  result: SummaryResult;
  onReset: () => void;
}) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const groups = groupTasksByAssignee(result.tasks);

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(resultToText(result));
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("failed");
      setTimeout(() => setCopyState("idle"), 3000);
    }
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted" role="status">
          Готово
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={copyResult}
            className="rounded-lg border border-line bg-card px-3 py-1.5 text-[13px] text-ink transition hover:border-accent/40 hover:text-accent"
          >
            {copyState === "copied"
              ? "Скопировано"
              : copyState === "failed"
                ? "Не удалось скопировать"
                : "Скопировать"}
          </button>
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg border border-line bg-card px-3 py-1.5 text-[13px] text-ink transition hover:border-accent/40 hover:text-accent"
          >
            Очистить
          </button>
        </div>
      </div>

      <article className="rounded-2xl border border-line bg-card p-5 shadow-[0_12px_32px_-24px_rgba(43,38,32,0.35)] sm:p-6">
        <h2 className="font-serif text-[17px] font-bold leading-none text-accent">
          Резюме встречи
        </h2>
        <p className="mt-3 text-pretty text-[15px] leading-[1.7] text-ink sm:text-base">{result.summary}</p>
      </article>

      <article className="rounded-2xl border border-line bg-card p-5 shadow-[0_12px_32px_-24px_rgba(43,38,32,0.35)] sm:p-6">
        <div className="flex items-center gap-2">
          <h2 className="font-serif text-[17px] font-bold leading-none text-accent">
            Задачи
          </h2>
          {result.tasks.length > 0 && (
            <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">
              {result.tasks.length}
            </span>
          )}
        </div>

        {groups.length === 0 ? (
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            На встрече задачи не обсуждались.
          </p>
        ) : (
          <ul className="mt-5 space-y-6">
            {groups.map((group) => (
              <TaskGroupBlock key={group.assignee ?? "__unassigned"} group={group} />
            ))}
          </ul>
        )}
      </article>
    </div>
  );
}
