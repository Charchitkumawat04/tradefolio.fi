import { createApp } from "./app.ts";
import { recordJob, runHousekeeping, runPaperCleanup } from "./lib/limits.ts";
import { runIngest } from "./lib/ingest.ts";
import { refreshQuotes } from "./lib/quote.ts";
import { runSignalJob } from "./signals/job.ts";

const app = createApp();
// Not exported: workerd treats every named export of the entry module as a handler and refuses to start.
const QUOTE_CRON = "*/2 * * * *";
const HOURLY_CRON = "5 * * * *";

const nowS = () => Math.floor(Date.now() / 1000);
const deps = (scheduledTime: number) => ({
  now: nowS,
  scheduledTs: Math.floor(scheduledTime / 1000),
  fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
});

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    if (event.cron === QUOTE_CRON) {
      // Every 2 minutes: one /simple/price call for the quote cache, then paper cleanup. Failures are recorded, not swallowed.
      ctx.waitUntil((async () => {
        await refreshQuotes(env, deps(event.scheduledTime)).then(() => recordJob(env.DB, "quote_refresh", nowS(), null), (e) => recordJob(env.DB, "quote_refresh", nowS(), e));
        await runPaperCleanup(env.DB, nowS()).then((r) => recordJob(env.DB, "paper_cleanup", nowS(), null, r), (e) => recordJob(env.DB, "paper_cleanup", nowS(), e));
      })());
      return;
    }
    if (event.cron !== HOURLY_CRON) {
      // An unexpected schedule (misconfiguration or an ad hoc trigger) does no work; the job log shows it happened.
      const msg = `unknown cron expression: ${String(event.cron).slice(0, 60)}`;
      console.error(msg);
      ctx.waitUntil(recordJob(env.DB, "cron_dispatch", nowS(), new Error(msg)));
      return;
    }
    // Hourly: auth housekeeping, ingest, then the signal job.
    ctx.waitUntil(runHousekeeping(env.DB, nowS()).then(() => recordJob(env.DB, "housekeeping", nowS(), null), (e) => recordJob(env.DB, "housekeeping", nowS(), e)));
    ctx.waitUntil(
      runIngest(env, deps(event.scheduledTime))
        // After the hourly ingest: forward-resolve open signals and publish new triggers. Event-driven, not scheduled output.
        .then(() => runSignalJob(env, nowS()))
        .then(() => recordJob(env.DB, "ingest_signals", nowS(), null), (e) => recordJob(env.DB, "ingest_signals", nowS(), e)),
    );
  },
} satisfies ExportedHandler<Cloudflare.Env>;
