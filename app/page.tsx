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
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-[12.5px] text-muted">
          <span aria-hidden className="size-1.5 rounded-full bg-accent" />
          Резюме встречи
        </div>
        <h1 className="text-[30px] font-semibold leading-[1.12] tracking-[-0.02em] text-ink sm:text-[40px]">
          Вставьте расшифровку –{" "}
          <br className="hidden sm:block" />
          получите резюме и задачи
        </h1>
        <p className="mt-4 max-w-[570px] text-pretty text-[15px] leading-relaxed text-muted sm:text-base">
          Приложение прочитает текст встречи, выделит главное и выпишет задачи. Ответственных
          и сроки укажет, только если их назвали в разговоре.
        </p>
      </header>

      <MeetingSummary maxChars={maxChars} />

      <footer className="mt-12 text-pretty text-[13px] leading-relaxed text-muted">
        Текст обрабатывает языковая модель DeepSeek. Не отправляйте сюда персональные данные
        и коммерческие тайны.
      </footer>
    </main>
  );
}
