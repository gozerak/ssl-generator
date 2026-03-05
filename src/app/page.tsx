import { Generator } from "@/components/Generator";

export default function Home() {
  return (
    <div className="min-h-screen bg-[radial-gradient(80rem_50rem_at_20%_10%,rgba(99,102,241,0.18),transparent),radial-gradient(70rem_40rem_at_80%_20%,rgba(16,185,129,0.16),transparent),radial-gradient(60rem_35rem_at_50%_90%,rgba(236,72,153,0.12),transparent)]">
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-12">
        <header className="flex flex-col gap-4">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-black/10 bg-white/60 px-3 py-1 text-sm text-zinc-700 backdrop-blur dark:border-white/10 dark:bg-black/40 dark:text-zinc-300">
            ACME · Let&apos;s Encrypt · DNS‑01 / HTTP‑01
          </div>
          <h1 className="text-balance text-4xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-5xl">
            Генератор SSL‑сертификатов
          </h1>
          <p className="max-w-2xl text-pretty text-lg leading-7 text-zinc-600 dark:text-zinc-300">
            Выпускает сертификаты Let&apos;s Encrypt через DNS‑01 или HTTP‑01
            challenge. Wildcard (\*.example.com) поддерживается только через DNS‑01.
          </p>
        </header>

        <section className="rounded-3xl border border-black/10 bg-white/70 p-6 shadow-[0_20px_80px_-40px_rgba(0,0,0,0.35)] backdrop-blur dark:border-white/10 dark:bg-black/40 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-[1.3fr_0.7fr]">
            <div>
              <Generator />
            </div>
            <aside className="rounded-2xl border border-black/10 bg-white/60 p-5 text-sm text-zinc-700 backdrop-blur dark:border-white/10 dark:bg-black/30 dark:text-zinc-300">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Важно
              </div>
              <ul className="space-y-2 leading-6">
                <li>
                  Сертификаты Let&apos;s Encrypt действуют ~90 дней, их нужно
                  продлевать.
                </li>
                <li>
                  Для DNS‑01 потребуется добавить TXT запись(и) в вашем DNS.
                </li>
                <li>
                  По умолчанию используется <b>staging</b> окружение (без лимитов).
                  Для production включите переключатель.
                </li>
              </ul>
            </aside>
          </div>
        </section>

        <footer className="text-sm text-zinc-500 dark:text-zinc-400">
          Сделано как самостоятельный генератор (UI и логика отличаются от
          PunchSalad).
        </footer>
      </main>
    </div>
  );
}
