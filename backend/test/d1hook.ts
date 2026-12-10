import { env } from "cloudflare:test";

/**
 * A D1 wrapper that runs code before or after a statement (single or inside a batch) whose SQL matches, so a test can move a clock or
 * race a writer at an exact point. `once` fires the hook only for the first match.
 */
export function hooked(match: RegExp, opts: { before?: () => Promise<void> | void; after?: () => Promise<void> | void; once?: boolean }) {
  const real = new WeakMap<object, any>();
  const sqlOf = new WeakMap<object, string>();
  let fired = false;
  const wrapStmt = (st: any, sql: string, bound: boolean) => {
    const w = new Proxy(st, {
      get(t, p) {
        if (p === "bind") return (...a: unknown[]) => wrapStmt(t.bind(...a), sql, true);
        if (bound && (p === "first" || p === "all" || p === "run")) {
          return async (...a: unknown[]) => {
            const hit = match.test(sql) && !(opts.once && fired);
            if (hit) { fired = true; await opts.before?.(); }
            const r = await t[p](...a);
            if (hit) await opts.after?.();
            return r;
          };
        }
        const v = t[p];
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
    real.set(w, st);
    sqlOf.set(w, sql);
    return w;
  };
  return new Proxy(env.DB, {
    get(t: any, p) {
      if (p === "prepare") return (sql: string) => wrapStmt(t.prepare(sql), sql, false);
      if (p === "batch") return async (stmts: any[]) => {
        const hit = stmts.some((x) => match.test(sqlOf.get(x) ?? "")) && !(opts.once && fired);
        if (hit) { fired = true; await opts.before?.(); }
        const r = await t.batch(stmts.map((x) => real.get(x) ?? x));
        if (hit) await opts.after?.();
        return r;
      };
      const v = t[p];
      return typeof v === "function" ? v.bind(t) : v;
    },
  }) as D1Database;
}
