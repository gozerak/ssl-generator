"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type PublicJobStatus =
  | "queued"
  | "waiting_dns"
  | "waiting_http"
  | "issuing"
  | "done"
  | "error";

type DnsTxtRecord = {
  domain: string;
  recordName: string;
  recordType: "TXT";
  recordValue: string;
};

type PublicJob = {
  id: string;
  createdAt: string;
  status: PublicJobStatus;
  email: string;
  domains: string[];
  method: "dns-01" | "http-01";
  directoryUrl: string;
  records: DnsTxtRecord[];
  httpChallenges: Array<{
    domain: string;
    token: string;
    urlPath: string;
    content: string;
  }>;
  error?: string;
  certificateReady: boolean;
};

function classNames(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    const message =
      payload?.error ??
      `Request failed: ${res.status} ${res.statusText ?? ""}`.trim();
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function Generator() {
  const [email, setEmail] = useState("");
  const [domainsText, setDomainsText] = useState("");
  const [environment, setEnvironment] = useState<"staging" | "production">(
    "staging",
  );
  const [method, setMethod] = useState<"dns-01" | "http-01">("dns-01");

  const [job, setJob] = useState<PublicJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pollingRef = useRef<number | null>(null);

  const domains = useMemo(() => {
    const tokens = domainsText
      .split(/[\s,]+/g)
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(tokens));
  }, [domainsText]);

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      window.clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  const refreshJob = useCallback(async (id: string) => {
    const next = await api<PublicJob>(`/api/acme/jobs/${id}`);
    setJob(next);
    if (next.status === "done" || next.status === "error") stopPolling();
  }, [stopPolling]);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  const onCreate = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const created = await api<PublicJob>("/api/acme/orders", {
        method: "POST",
        body: JSON.stringify({
          email,
          domains,
          environment,
          method,
        }),
      });
      setJob(created);
      stopPolling();
      pollingRef.current = window.setInterval(() => {
        void refreshJob(created.id);
      }, 2000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setBusy(false);
    }
  }, [domains, email, environment, method, refreshJob, stopPolling]);

  const onContinue = useCallback(async () => {
    if (!job) return;
    setError(null);
    setBusy(true);
    try {
      const next = await api<PublicJob>(`/api/acme/jobs/${job.id}/continue`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setJob(next);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setBusy(false);
    }
  }, [job]);

  const onReset = useCallback(() => {
    stopPolling();
    setJob(null);
    setError(null);
    setBusy(false);
  }, [stopPolling]);

  const downloadUrl = job ? `/api/acme/jobs/${job.id}/download` : null;

  const statusLabel = useMemo(() => {
    if (!job) return null;
    switch (job.status) {
      case "queued":
        return "Готовим запрос…";
      case "waiting_dns":
        return "Ожидаем TXT записи в DNS";
      case "waiting_http":
        return "Ожидаем HTTP доступ к challenge URL";
      case "issuing":
        return "Проверяем DNS и выпускаем сертификат…";
      case "done":
        return "Готово";
      case "error":
        return "Ошибка";
    }
  }, [job]);

  const canCreate =
    !busy && email.trim().length > 0 && domains.length > 0 && !job;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Email (для ACME аккаунта)
          </label>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-12 w-full rounded-2xl border border-black/10 bg-white/80 px-4 text-zinc-900 outline-none ring-0 transition focus:border-black/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-50 dark:focus:border-white/20"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Домены
          </label>
          <textarea
            value={domainsText}
            onChange={(e) => setDomainsText(e.target.value)}
            rows={3}
            placeholder={"example.com\n*.example.com"}
            className="w-full resize-none rounded-2xl border border-black/10 bg-white/80 px-4 py-3 text-zinc-900 outline-none transition focus:border-black/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-50 dark:focus:border-white/20"
          />
          <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            Поддерживаются разделители: новая строка, пробел, запятая.
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Окружение
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEnvironment("staging")}
              disabled={busy || Boolean(job)}
              className={classNames(
                "h-11 flex-1 rounded-2xl border px-4 text-sm font-semibold transition",
                environment === "staging"
                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                  : "border-black/10 bg-white/70 text-zinc-800 hover:bg-white dark:border-white/10 dark:bg-black/30 dark:text-zinc-200 dark:hover:bg-black/40",
              )}
            >
              Staging
            </button>
            <button
              type="button"
              onClick={() => setEnvironment("production")}
              disabled={busy || Boolean(job)}
              className={classNames(
                "h-11 flex-1 rounded-2xl border px-4 text-sm font-semibold transition",
                environment === "production"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  : "border-black/10 bg-white/70 text-zinc-800 hover:bg-white dark:border-white/10 dark:bg-black/30 dark:text-zinc-200 dark:hover:bg-black/40",
              )}
            >
              Production
            </button>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Проверка домена
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMethod("dns-01")}
              disabled={busy || Boolean(job)}
              className={classNames(
                "h-11 flex-1 rounded-2xl border px-4 text-sm font-semibold transition",
                method === "dns-01"
                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                  : "border-black/10 bg-white/70 text-zinc-800 hover:bg-white dark:border-white/10 dark:bg-black/30 dark:text-zinc-200 dark:hover:bg-black/40",
              )}
            >
              DNS‑01
            </button>
            <button
              type="button"
              onClick={() => setMethod("http-01")}
              disabled={busy || Boolean(job)}
              className={classNames(
                "h-11 flex-1 rounded-2xl border px-4 text-sm font-semibold transition",
                method === "http-01"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  : "border-black/10 bg-white/70 text-zinc-800 hover:bg-white dark:border-white/10 dark:bg-black/30 dark:text-zinc-200 dark:hover:bg-black/40",
              )}
            >
              HTTP‑01
            </button>
          </div>
          {method === "http-01" &&
            domains.some((d) => d.trim().startsWith("*.")) && (
              <div className="mt-2 text-xs text-rose-700 dark:text-rose-300">
                Wildcard домены требуют DNS‑01.
              </div>
            )}
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={onCreate}
            disabled={
              !canCreate ||
              (method === "http-01" &&
                domains.some((d) => d.trim().startsWith("*.")))
            }
            className={classNames(
              "h-11 w-full rounded-2xl px-4 text-sm font-semibold shadow-sm transition",
              canCreate &&
                !(
                  method === "http-01" &&
                  domains.some((d) => d.trim().startsWith("*."))
                )
                ? "bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                : "bg-zinc-200 text-zinc-500 dark:bg-white/10 dark:text-zinc-400",
            )}
          >
            Сгенерировать
          </button>
        </div>
      </div>

      {(error || job) && (
        <div className="rounded-2xl border border-black/10 bg-white/60 p-4 text-sm backdrop-blur dark:border-white/10 dark:bg-black/30">
          {error && (
            <div className="text-rose-700 dark:text-rose-300">
              <div className="font-semibold">Ошибка</div>
              <div className="mt-1">{error}</div>
            </div>
          )}

          {job && (
            <div className="flex flex-col gap-3 text-zinc-700 dark:text-zinc-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                    Статус
                  </div>
                  <div className="text-base font-semibold">{statusLabel}</div>
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  Job: <span className="font-mono">{job.id}</span>
                </div>
              </div>

              {job.status === "waiting_dns" && job.records.length > 0 && (
                <div className="rounded-2xl border border-black/10 bg-white/70 p-4 dark:border-white/10 dark:bg-black/20">
                  <div className="mb-3 text-sm font-semibold">
                    Добавьте TXT записи
                  </div>
                  <div className="space-y-3">
                    {job.records.map((r) => (
                      <div
                        key={`${r.recordName}:${r.recordValue}`}
                        className="rounded-xl border border-black/10 bg-white/80 p-3 dark:border-white/10 dark:bg-black/30"
                      >
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          {r.domain}
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                          <div className="min-w-0">
                            <div className="truncate font-mono text-xs">
                              {r.recordName}
                            </div>
                            <div className="mt-1 break-all font-mono text-xs">
                              {r.recordValue}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void navigator.clipboard.writeText(
                                `${r.recordName} TXT ${r.recordValue}`,
                              )
                            }
                            className="h-9 rounded-xl border border-black/10 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100 dark:hover:bg-black/40"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={onContinue}
                      disabled={busy}
                      className={classNames(
                        "h-11 flex-1 rounded-2xl px-4 text-sm font-semibold transition",
                        busy
                          ? "bg-zinc-200 text-zinc-500 dark:bg-white/10 dark:text-zinc-400"
                          : "bg-indigo-600 text-white hover:bg-indigo-500",
                      )}
                    >
                      Я добавил TXT записи
                    </button>
                    <button
                      type="button"
                      onClick={() => void refreshJob(job.id)}
                      disabled={busy}
                      className="h-11 flex-1 rounded-2xl border border-black/10 bg-white/70 px-4 text-sm font-semibold text-zinc-800 hover:bg-white dark:border-white/10 dark:bg-black/30 dark:text-zinc-200 dark:hover:bg-black/40"
                    >
                      Обновить статус
                    </button>
                  </div>

                  <div className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                    DNS может применяться 1–10 минут (иногда дольше). После
                    добавления записей нажмите кнопку выше.
                  </div>
                </div>
              )}

              {job.status === "waiting_http" &&
                job.httpChallenges.length > 0 && (
                  <div className="rounded-2xl border border-black/10 bg-white/70 p-4 dark:border-white/10 dark:bg-black/20">
                    <div className="mb-3 text-sm font-semibold">
                      Проверьте доступность HTTP challenge
                    </div>
                    <div className="space-y-3">
                      {job.httpChallenges.map((c) => (
                        <div
                          key={c.token}
                          className="rounded-xl border border-black/10 bg-white/80 p-3 dark:border-white/10 dark:bg-black/30"
                        >
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">
                            {c.domain}
                          </div>
                          <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                            <div className="min-w-0">
                              <div className="truncate font-mono text-xs">
                                {c.urlPath}
                              </div>
                              <div className="mt-1 break-all font-mono text-xs">
                                {c.content}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void navigator.clipboard.writeText(
                                  `${c.urlPath}\n${c.content}`,
                                )
                              }
                              className="h-9 rounded-xl border border-black/10 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100 dark:hover:bg-black/40"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={onContinue}
                        disabled={busy}
                        className={classNames(
                          "h-11 flex-1 rounded-2xl px-4 text-sm font-semibold transition",
                          busy
                            ? "bg-zinc-200 text-zinc-500 dark:bg-white/10 dark:text-zinc-400"
                            : "bg-emerald-600 text-white hover:bg-emerald-500",
                        )}
                      >
                        Домен доступен, продолжить
                      </button>
                      <button
                        type="button"
                        onClick={() => void refreshJob(job.id)}
                        disabled={busy}
                        className="h-11 flex-1 rounded-2xl border border-black/10 bg-white/70 px-4 text-sm font-semibold text-zinc-800 hover:bg-white dark:border-white/10 dark:bg-black/30 dark:text-zinc-200 dark:hover:bg-black/40"
                      >
                        Обновить статус
                      </button>
                    </div>

                    <div className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                      Let&apos;s Encrypt для HTTP‑01 должен видеть challenge URL
                      по <b>http://&lt;domain&gt;/.well-known/acme-challenge/…</b>{" "}
                      на <b>80 порту</b>.
                      Локальный `localhost` без проброса/туннеля обычно не
                      проходит проверку.
                    </div>
                  </div>
                )}

              {job.status === "done" && downloadUrl && (
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                  <div className="text-sm font-semibold text-emerald-950">
                    Сертификат готов
                  </div>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <a
                      href={downloadUrl}
                      className="inline-flex h-11 items-center justify-center rounded-2xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
                    >
                      Скачать ZIP (cert.pem, fullchain.pem, privkey.pem)
                    </a>
                    <button
                      type="button"
                      onClick={onReset}
                      className="h-11 rounded-2xl border border-black/10 bg-white/70 px-4 text-sm font-semibold text-zinc-800 hover:bg-white"
                    >
                      Новый выпуск
                    </button>
                  </div>
                </div>
              )}

              {job.status === "error" && (
                <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4">
                  <div className="text-sm font-semibold text-rose-950">
                    Выпуск не удался
                  </div>
                  <div className="mt-1 text-sm text-rose-900">
                    {job.error ?? "Unknown error"}
                  </div>
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={onReset}
                      className="h-11 rounded-2xl border border-black/10 bg-white/70 px-4 text-sm font-semibold text-zinc-800 hover:bg-white"
                    >
                      Попробовать снова
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

