import { createApp } from "./app.ts";
import { runIngest } from "./lib/ingest.ts";

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      runIngest(env, {
        now: () => Math.floor(Date.now() / 1000),
        fetch: (input, init) => fetch(input, init),
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      }).then(() => undefined),
    );
  },
} satisfies ExportedHandler<Cloudflare.Env>;
