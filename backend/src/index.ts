import { createApp } from "./app.ts";
import { runHousekeeping } from "./lib/limits.ts";
import { runIngest } from "./lib/ingest.ts";
import { runSignalJob } from "./signals/job.ts";

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    ctx.waitUntil(runHousekeeping(env.DB, Math.floor(Date.now() / 1000)).catch(() => undefined));
    ctx.waitUntil(
      runIngest(env, {
        now: () => Math.floor(Date.now() / 1000),
        scheduledTs: Math.floor(event.scheduledTime / 1000),
        fetch: (input, init) => fetch(input, init),
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      })
        // After the hourly ingest: forward-resolve open signals and publish new triggers. Event-driven, not scheduled output.
        .then(() => runSignalJob(env, Math.floor(Date.now() / 1000)))
        .then(() => undefined),
    );
  },
} satisfies ExportedHandler<Cloudflare.Env>;
