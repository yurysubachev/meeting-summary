import { connection } from "next/server";
import { MeetingSummary } from "@/components/MeetingSummary";
import { readLimits } from "@/lib/config";

// Страница читает лимит длины из окружения на каждый запрос (см. connection() ниже),
// поэтому она динамическая: prerender блокируется сознательно.
export const instant = false;

export default async function Home() {
  // Лимит длины читаем на каждый запрос из окружения, а не один раз при сборке.
  await connection();
  const { maxChars } = readLimits();

  return (
    <main className="mx-auto flex w-full max-w-[780px] flex-1 flex-col px-4 pb-20 pt-8 sm:px-6 sm:pt-14">
      <header className="mb-8 sm:mb-10">
        <p className="font-serif text-[18px] font-bold leading-none text-accent sm:text-[20px]">
          Сервис «Кратко и точка»
        </p>
        <h1 className="mt-3 font-serif text-[31px] font-bold leading-[1.12] tracking-[-0.01em] text-ink sm:text-[42px]">
          Вставьте расшифровку –{" "}
          <br className="hidden sm:block" />
          получите резюме и задачи
        </h1>
        <p className="mt-4 max-w-[600px] text-pretty text-[15px] leading-relaxed text-muted sm:text-base">
          Я за секунды проанализирую текст встречи, выделю главное, выпишу задачи и отмечу
          ответственных исполнителей. Если в разговоре будут упомянуты сроки, то их тоже покажу.
        </p>
      </header>

      <MeetingSummary maxChars={maxChars} />

      <footer className="mt-12 text-pretty text-[13px] leading-relaxed text-muted">
        «Кратко и точка» · Текст обрабатывает языковая модель DeepSeek. Не отправляйте сюда
        персональные данные и коммерческие тайны.
      </footer>
    </main>
  );
}
