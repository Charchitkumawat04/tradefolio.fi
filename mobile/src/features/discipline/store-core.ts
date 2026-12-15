// The plan and the diary on this phone, one scope per verified wallet and one for a signed-out reader (T-PD-08 A1).
// Pure: the key-value storage is passed in (an encrypted MMKV instance in the app, a Map in tests). store.ts wires it to
// the session. Nothing here is sent to the server.

import { type CountLedger, type DayWindow, dayWindow, EMPTY_LEDGER, recordServerOrders } from './daily-count'
import { type DiaryEntry, syncEntries } from './diary'
import { type PlanVersion, savePlanVersion, type TradingPlan } from './plan'

export interface Kv {
  getString(key: string): string | undefined
  set(key: string, value: string): void
  remove(key: string): void
  getAllKeys(): string[]
  clearAll(): void
}

export function memoryKv(): Kv {
  const m = new Map<string, string>()
  return {
    clearAll: () => m.clear(),
    getAllKeys: () => [...m.keys()],
    getString: (k) => m.get(k),
    remove: (k) => void m.delete(k),
    set: (k, v) => void m.set(k, v),
  }
}

export type Part = 'plan' | 'diary' | 'flags' | 'count'

export interface DisciplineState {
  /** The wallet whose data this is; null for the signed-out (guest) scope. */
  wallet: string | null
  /**
   * ready: both the plan and the diary were read and validated. unreadable: one of them failed (`unreadable` says
   * which); nothing is published and every write is refused until a retry reads it or the user deletes it (A2).
   */
  status: 'ready' | 'unreadable'
  unreadable: Part[]
  versions: PlanVersion[]
  diary: DiaryEntry[]
  planOffered: boolean
  /** How many 20-trade summaries the user has opened (the next one shows as a panel until opened). */
  summariesSeen: number
  /** Same as status 'unreadable' (kept for the screens written before T-PD-08). */
  readFailed: boolean
  /** Every order the server has listed for this wallet in the last days, for today's count (A4). */
  ledger: CountLedger
  /** Today's fixed window (A4); null before the first count. */
  day: DayWindow | null
}

const EMPTY = (wallet: string | null): DisciplineState => ({
  day: null,
  diary: [],
  ledger: EMPTY_LEDGER,
  planOffered: false,
  readFailed: false,
  status: 'ready',
  summariesSeen: 0,
  unreadable: [],
  versions: [],
  wallet,
})

// ---- validation (A2): anything that is not exactly what the app writes is unreadable ----------------------------------

type O = Record<string, unknown>
const isObj = (x: unknown): x is O => typeof x === 'object' && x !== null && !Array.isArray(x)
const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x)
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const numOrNull = (x: unknown) => x === null || isNum(x)
const strOrNull = (x: unknown) => x === null || typeof x === 'string'
const hour = (x: unknown) => isInt(x) && x >= 0 && x <= 23

function validCoin(c: unknown): boolean {
  return (
    isObj(c) &&
    typeof c.on === 'boolean' &&
    typeof c.anyTime === 'boolean' &&
    (c.market === 'spot' || c.market === 'perp') &&
    hour(c.fromHour) &&
    hour(c.toHour)
  )
}

export function validPlan(p: unknown): p is TradingPlan {
  if (!isObj(p)) return false
  const nums = [
    'capitalUsd',
    'availableUsd',
    'monthlyTargetPct',
    'leverage',
    'marginPerTradeUsd',
    'stopLossPct',
    'takeProfitPct',
    'maxLossPerTradeUsd',
    'maxTradesPerDay',
  ]
  return (
    nums.every((k) => numOrNull(p[k])) &&
    (p.marginMode === 'spot' || p.marginMode === 'isolated' || p.marginMode === 'cross') &&
    isObj(p.coins) &&
    ['SOL', 'BTC', 'ETH'].every((a) => validCoin((p.coins as O)[a])) &&
    Array.isArray(p.rules) &&
    p.rules.every((r) => isObj(r) && typeof r.id === 'string' && typeof r.text === 'string')
  )
}

export function validVersions(x: unknown): x is PlanVersion[] {
  return (
    Array.isArray(x) &&
    x.every((v) => isObj(v) && isInt(v.version) && v.version > 0 && isInt(v.savedAt) && validPlan(v.plan))
  )
}

const STATES = new Set(['sending', 'placed', 'unknown', 'not_placed'])

export function validEntry(e: unknown): e is DiaryEntry {
  return (
    isObj(e) &&
    typeof e.id === 'string' &&
    isInt(e.journey) &&
    typeof e.wallet === 'string' &&
    isInt(e.createdTs) &&
    typeof e.signalId === 'string' &&
    typeof e.asset === 'string' &&
    isNum(e.sizeUsd) &&
    (e.planVersion === null || isInt(e.planVersion)) &&
    Array.isArray(e.rows) &&
    Array.isArray(e.rules) &&
    typeof e.confirmedBreak === 'boolean' &&
    typeof e.reasoning === 'string' &&
    typeof e.state === 'string' &&
    STATES.has(e.state) &&
    strOrNull(e.orderId) &&
    strOrNull(e.orderStatus) &&
    strOrNull(e.key) &&
    (e.result === null || isObj(e.result))
  )
}

export const validDiary = (x: unknown): x is DiaryEntry[] => Array.isArray(x) && x.every(validEntry)

interface CountStore {
  ledger: CountLedger
  day: DayWindow | null
}

export function validCount(x: unknown): x is CountStore {
  if (!isObj(x) || !isObj(x.ledger)) return false
  const l = x.ledger
  const day = x.day
  return (
    (l.serverOkTs === null || isInt(l.serverOkTs)) &&
    Array.isArray(l.rows) &&
    l.rows.every(
      (r) => isObj(r) && typeof r.id === 'string' && isInt(r.ts) && typeof r.status === 'string' && typeof r.filled === 'boolean',
    ) &&
    (day === null || (isObj(day) && isInt(day.start) && isInt(day.end) && day.end > day.start))
  )
}

// The keys of the phone-wide store before T-PD-08 (unprefixed, unencrypted instance).
const LEGACY = { diary: 'diary-v1', offered: 'plan-offered-v1', plan: 'plan-versions-v1', seen: 'summaries-seen-v1' }
const MIGRATED = 'migrated-from-phone-wide-v1'

const scopeOf = (wallet: string | null) => (wallet ? `w:${wallet}:` : 'guest:')
const keys = (wallet: string | null) => {
  const p = scopeOf(wallet)
  return {
    count: `${p}count-v1`,
    diary: `${p}diary-v1`,
    offered: `${p}plan-offered-v1`,
    plan: `${p}plan-versions-v1`,
    seen: `${p}summaries-seen-v1`,
  }
}

export class StoreRefused extends Error {
  constructor(why: string) {
    super(why)
    this.name = 'StoreRefused'
  }
}

export function createDisciplineCore(kv: Kv, legacy: Kv | null) {
  let state: DisciplineState = EMPTY(null)
  let opened = false
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  /** Both keys are read and validated before anything is published (A2). */
  function read(wallet: string | null): DisciplineState {
    const k = keys(wallet)
    const bad: Part[] = []
    const json = <T>(part: Part, key: string, fallback: T, valid: (x: unknown) => boolean): T => {
      let raw: string | undefined
      try {
        raw = kv.getString(key)
      } catch {
        bad.push(part)
        return fallback
      }
      if (raw === undefined) return fallback
      try {
        const v: unknown = JSON.parse(raw)
        if (valid(v)) return v as T
      } catch {
        // falls through
      }
      bad.push(part)
      return fallback
    }
    const versions = json<PlanVersion[]>('plan', k.plan, [], validVersions)
    const diary = json<DiaryEntry[]>('diary', k.diary, [], validDiary)
    const summariesSeen = json<number>('flags', k.seen, 0, (x) => isInt(x) && x >= 0)
    let planOffered = false
    try {
      planOffered = kv.getString(k.offered) === 'true'
    } catch {
      bad.push('flags')
    }
    const count = json<CountStore>('count', k.count, { day: null, ledger: EMPTY_LEDGER }, validCount)
    if (bad.length) return { ...EMPTY(wallet), readFailed: true, status: 'unreadable', unreadable: bad }
    return { ...EMPTY(wallet), day: count.day, diary, ledger: count.ledger, planOffered, summariesSeen, versions }
  }

  /** The phone-wide data of before, moved once into the wallet signed in at the first start that has one. */
  function migrate(wallet: string) {
    if (!legacy || kv.getString(MIGRATED)) return
    const raw = {
      diary: legacy.getString(LEGACY.diary),
      offered: legacy.getString(LEGACY.offered),
      plan: legacy.getString(LEGACY.plan),
      seen: legacy.getString(LEGACY.seen),
    }
    const k = keys(wallet)
    const put = (key: string, value: string | undefined) => {
      if (value !== undefined && kv.getString(key) === undefined) kv.set(key, value)
    }
    let entries: DiaryEntry[] | null = null
    try {
      entries = raw.diary ? (JSON.parse(raw.diary) as DiaryEntry[]) : []
      if (!Array.isArray(entries)) entries = null
    } catch {
      entries = null
    }
    if (entries) {
      // Each entry goes to the wallet it names; an entry with no wallet goes with the plan.
      const byWallet = new Map<string, DiaryEntry[]>()
      for (const e of entries) {
        const w = typeof e?.wallet === 'string' && e.wallet ? e.wallet : wallet
        byWallet.set(w, [...(byWallet.get(w) ?? []), { ...e, wallet: w }])
      }
      for (const [w, list] of byWallet) {
        const key = keys(w).diary
        const had = kv.getString(key)
        const existing = had ? (JSON.parse(had) as DiaryEntry[]) : []
        kv.set(key, JSON.stringify([...existing, ...list]))
      }
    } else {
      put(k.diary, raw.diary) // unreadable: kept as it is, in this wallet's scope (A2 shows it as unreadable)
    }
    put(k.plan, raw.plan)
    put(k.offered, raw.offered)
    put(k.seen, raw.seen)
    kv.set(MIGRATED, String(Math.floor(Date.now() / 1000)))
    legacy.clearAll()
  }

  function open(wallet: string | null) {
    if (wallet) migrate(wallet)
    state = read(wallet)
    opened = true
    emit()
  }

  /** Writes to storage first, then to memory: a write that fails leaves both as they were. */
  function commit(patch: Partial<DisciplineState>) {
    if (!opened) throw new StoreRefused('The plan and diary are not loaded yet.')
    if (state.status !== 'ready') throw new StoreRefused('The plan or diary on this phone could not be read.')
    const k = keys(state.wallet)
    if (patch.versions) kv.set(k.plan, JSON.stringify(patch.versions))
    if (patch.diary) kv.set(k.diary, JSON.stringify(patch.diary))
    if (patch.planOffered !== undefined) kv.set(k.offered, String(patch.planOffered))
    if (patch.summariesSeen !== undefined) kv.set(k.seen, JSON.stringify(patch.summariesSeen))
    if (patch.ledger || patch.day !== undefined)
      kv.set(k.count, JSON.stringify({ day: patch.day ?? state.day, ledger: patch.ledger ?? state.ledger }))
    state = { ...state, ...patch }
    emit()
  }

  const owns = (e: DiaryEntry) => (state.wallet ?? '') === (e.wallet ?? '')

  return {
    addEntry(e: DiaryEntry) {
      if (!owns(e)) throw new StoreRefused('This entry belongs to another wallet.')
      commit({ diary: [...state.diary, e] })
    },
    clearAll() {
      kv.clearAll()
      legacy?.clearAll()
      kv.set(MIGRATED, 'cleared')
      state = EMPTY(state.wallet)
      emit()
    },
    /** The user's choice on the recovery screen: deletes only the parts that cannot be read, then reads again. */
    deleteUnreadable() {
      const k = keys(state.wallet)
      for (const part of state.unreadable) {
        if (part === 'plan') kv.remove(k.plan)
        if (part === 'diary') kv.remove(k.diary)
        if (part === 'count') kv.remove(k.count)
        if (part === 'flags') {
          kv.remove(k.seen)
          kv.remove(k.offered)
        }
      }
      open(state.wallet)
    },
    /** The entry with this id, only if it is the current wallet's. */
    findEntry(id: string): DiaryEntry | null {
      return state.diary.find((e) => e.id === id && owns(e)) ?? null
    },
    markPlanOffered() {
      if (!state.planOffered) commit({ planOffered: true })
    },
    markSummarySeen(count: number) {
      if (count > state.summariesSeen) commit({ summariesSeen: count })
    },
    open,
    /** A server list of this wallet's orders, read at `fetchedSec` (A4). */
    recordOrders(orders: Parameters<typeof recordServerOrders>[1], fetchedSec: number) {
      if (state.ledger.serverOkTs !== null && fetchedSec < state.ledger.serverOkTs) return // an older answer
      commit({ ledger: recordServerOrders(state.ledger, orders, fetchedSec) })
    },
    removeEntry(id: string) {
      commit({ diary: state.diary.filter((e) => e.id !== id) })
    },
    savePlan(plan: TradingPlan, nowSec: number): PlanVersion {
      const versions = savePlanVersion(state.versions, plan, nowSec)
      commit({ versions })
      return versions.at(-1)!
    },
    /** Today's window, kept once started (A4). Returns it; writes only when a new day begins. */
    rollDay(nowSec: number, tz: number): DayWindow {
      const day = dayWindow(state.day, nowSec, tz)
      if (day !== state.day && state.status === 'ready') commit({ day })
      return day
    },
    state: () => state,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    syncDiary(orders: Parameters<typeof syncEntries>[1], found?: Parameters<typeof syncEntries>[2]) {
      if (state.status !== 'ready') throw new StoreRefused('The diary on this phone could not be read.')
      const diary = syncEntries(state.diary, orders, found)
      if (diary !== state.diary) commit({ diary })
    },
    updateEntry(id: string, patch: Partial<DiaryEntry>) {
      commit({ diary: state.diary.map((e) => (e.id === id ? { ...e, ...patch, wallet: e.wallet } : e)) })
    },
  }
}

export type DisciplineCore = ReturnType<typeof createDisciplineCore>
