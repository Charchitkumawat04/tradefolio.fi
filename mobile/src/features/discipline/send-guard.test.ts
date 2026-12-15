import { describe, expect, it } from 'vitest'

import { type CheckOutcome, preTradeCheck } from './check'
import { formKey, guardedSend, type Recheck, type SeenAtTap, createSendLock, whatChanged } from './send-guard'
import { samplePlan } from './store-fixtures'

const IST = 330
// 15 Jan 2027, 14:00 in India: inside SOL's 13–16 window in the fixture plan.
const NOW = 1_800_000_000 - (1_800_000_000 % 86_400) - IST * 60 + 14 * 3600 + 86_400

const outcomeFor = (o: { loss: number; trades?: number; count?: number; size?: number; now?: number }): CheckOutcome =>
  preTradeCheck({
    asset: 'SOL',
    limits: { maxLossPerTradeUsd: o.loss, maxTradesPerDay: o.trades ?? 3, pendingLoss: null, pendingTrades: null },
    nowSec: o.now ?? NOW,
    plan: samplePlan({ maxLossPerTradeUsd: o.loss }),
    sizeUsd: o.size ?? 500,
    stopPct: 0.015,
    tickedRuleIds: ['r1', 'r2'],
    tradesToday: o.count ?? 0,
    tz: IST,
  })

const seen = (over: Partial<SeenAtTap> = {}): SeenAtTap => ({
  access: 'checked',
  journey: 1,
  limits: { loss: 20, trades: 3 },
  outcome: 'follows',
  breakList: '',
  planVersion: 4,
  signalId: 's-1',
  sizeUsd: 500,
  stopPct: 0.015,
  wallet: 'A',
  ...over,
})

const fresh = (over: Partial<SeenAtTap> = {}, outcome: CheckOutcome | null = outcomeFor({ loss: 20 })): Recheck => ({
  outcome,
  seen: seen({ outcome: outcome?.outcome ?? null, breakList: outcome?.breakList ?? '', ...over }),
})

describe('A3: one lock from the tap to the end of the send', () => {
  it('a second tap while the first is running does nothing', async () => {
    const lock = createSendLock()
    let sends = 0
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    expect(lock.acquire()).toBe(true)
    const first = guardedSend({
      confirmedBreak: false,
      lock,
      reasoning: 'why',
      recheck: async () => fresh(),
      seen: seen(),
      send: async () => {
        sends += 1
        await gate
        return 'placed'
      },
    })
    expect(lock.acquire()).toBe(false) // the second tap
    release()
    expect(await first).toEqual({ kind: 'sent', result: 'placed' })
    expect(sends).toBe(1)
    expect(lock.busy()).toBe(false)
  })

  it('the lock is released when the user goes back from the break confirmation or the check throws', async () => {
    const lock = createSendLock()
    lock.acquire()
    lock.release()
    expect(lock.acquire()).toBe(true)
    const r = await guardedSend({
      confirmedBreak: false,
      lock,
      reasoning: 'why',
      recheck: async () => {
        throw new Error('offline')
      },
      seen: seen(),
      send: async () => 'x',
    }).catch((e: Error) => e.message)
    expect(r).toBe('offline')
    expect(lock.busy()).toBe(false)
  })
})

describe('A3: inside the lock the check runs again on fresh values', () => {
  const run = async (r: Recheck, s = seen(), confirmedBreak = false) => {
    const lock = createSendLock()
    lock.acquire()
    let sent = false
    const out = await guardedSend({
      confirmedBreak,
      lock,
      reasoning: 'why',
      recheck: async () => r,
      seen: s,
      send: async () => {
        sent = true
        return 'placed'
      },
    })
    return { out, sent }
  }

  it('QAS case: a limit tightened from $20 to $1 after the screen was drawn blocks the $500 order', async () => {
    const { out, sent } = await run(fresh({ limits: { loss: 1, trades: 3 }, planVersion: 5 }, outcomeFor({ loss: 1 })))
    expect(sent).toBe(false)
    expect(out.kind).toBe('changed')
    if (out.kind === 'changed') {
      expect(out.changes).toContain('Your plan changed (version 4 to 5).')
      expect(out.changes.join(' ')).toMatch(/hard limit/i)
    }
  })

  it('the daily limit reached since the screen was drawn blocks it', async () => {
    const { out, sent } = await run(fresh({}, outcomeFor({ count: 3, loss: 20 })))
    expect(sent).toBe(false)
    expect(out.kind).toBe('changed')
  })

  it('another wallet, journey or access stops it, each named', async () => {
    for (const [over, words] of [
      [{ wallet: 'B' }, 'You are signed in with another wallet.'],
      [{ journey: 2 }, 'Your paper journey changed to journey 2.'],
      [{ access: 'paused' as const }, 'Your access to the plan could not be confirmed.'],
      [{ sizeUsd: 1000 }, 'The order size changed to $1,000.'],
      [{ stopPct: 0.02 }, "The signal's stop changed."],
    ] as const) {
      const { out, sent } = await run(fresh(over))
      expect(sent).toBe(false)
      expect(out).toMatchObject({ kind: 'changed' })
      if (out.kind === 'changed') expect(out.changes).toContain(words)
    }
  })

  it('a confirmed break whose list of breaks changed must be confirmed again', async () => {
    const s = seen({ breakList: 'size', outcome: 'breaks' })
    const now = outcomeFor({ loss: 20, size: 2500 })
    const { out, sent } = await run({ outcome: now, seen: seen({ breakList: 'size, rule 2', outcome: 'breaks' }) }, s, true)
    expect(sent).toBe(false)
    expect(out.kind).toBe('changed')
  })

  it('nothing changed: sent once', async () => {
    const { out, sent } = await run(fresh())
    expect(sent).toBe(true)
    expect(out).toEqual({ kind: 'sent', result: 'placed' })
  })

  it('a reason the fresh check cannot accept (blocked) is shown and nothing is sent', async () => {
    const { out, sent } = await run({ blocked: "Could not check today's trades", outcome: null, seen: seen() })
    expect(sent).toBe(false)
    expect(out).toEqual({ kind: 'blocked', reason: "Could not check today's trades" })
  })
})

describe('A3: ticks and the reason belong to one signal, plan version and account', () => {
  it('the form key changes with each of them', () => {
    const k = formKey({ journey: 1, planVersion: 4, signalId: 's-1', wallet: 'A' })
    expect(formKey({ journey: 1, planVersion: 5, signalId: 's-1', wallet: 'A' })).not.toBe(k)
    expect(formKey({ journey: 1, planVersion: 4, signalId: 's-2', wallet: 'A' })).not.toBe(k)
    expect(formKey({ journey: 1, planVersion: 4, signalId: 's-1', wallet: 'B' })).not.toBe(k)
    expect(formKey({ journey: 2, planVersion: 4, signalId: 's-1', wallet: 'A' })).not.toBe(k)
  })
  it('whatChanged is empty when nothing did', () => {
    expect(whatChanged(seen(), seen())).toEqual([])
  })
})
