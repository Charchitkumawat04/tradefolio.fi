// The plan and the diary on this phone, one scope per verified wallet and one for a signed-out reader (T-PD-08 A1).
// Pure: the key-value storage is passed in (an encrypted MMKV instance in the app, a Map in tests). store.ts wires it to
// the session. Nothing here is sent to the server.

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

export interface DisciplineState {
  /** The wallet whose data this is; null for the signed-out (guest) scope. */
  wallet: string | null
  versions: PlanVersion[]
  diary: DiaryEntry[]
  planOffered: boolean
  /** How many 20-trade summaries the user has opened (the next one shows as a panel until opened). */
  summariesSeen: number
  /** The plan or the diary could not be read from storage. */
  readFailed: boolean
}

const EMPTY = (wallet: string | null): DisciplineState => ({
  diary: [],
  planOffered: false,
  readFailed: false,
  summariesSeen: 0,
  versions: [],
  wallet,
})

// The keys of the phone-wide store before T-PD-08 (unprefixed, unencrypted instance).
const LEGACY = { diary: 'diary-v1', offered: 'plan-offered-v1', plan: 'plan-versions-v1', seen: 'summaries-seen-v1' }
const MIGRATED = 'migrated-from-phone-wide-v1'

const scopeOf = (wallet: string | null) => (wallet ? `w:${wallet}:` : 'guest:')
const keys = (wallet: string | null) => {
  const p = scopeOf(wallet)
  return { diary: `${p}diary-v1`, offered: `${p}plan-offered-v1`, plan: `${p}plan-versions-v1`, seen: `${p}summaries-seen-v1` }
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

  function read(wallet: string | null): DisciplineState {
    const k = keys(wallet)
    let readFailed = false
    const json = <T>(key: string, fallback: T): T => {
      try {
        const raw = kv.getString(key)
        return raw ? (JSON.parse(raw) as T) : fallback
      } catch {
        readFailed = true
        return fallback
      }
    }
    return {
      diary: json<DiaryEntry[]>(k.diary, []),
      planOffered: kv.getString(k.offered) === 'true',
      readFailed,
      summariesSeen: json<number>(k.seen, 0),
      versions: json<PlanVersion[]>(k.plan, []),
      wallet,
    }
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
    const k = keys(state.wallet)
    if (patch.versions) kv.set(k.plan, JSON.stringify(patch.versions))
    if (patch.diary) kv.set(k.diary, JSON.stringify(patch.diary))
    if (patch.planOffered !== undefined) kv.set(k.offered, String(patch.planOffered))
    if (patch.summariesSeen !== undefined) kv.set(k.seen, JSON.stringify(patch.summariesSeen))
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
    removeEntry(id: string) {
      commit({ diary: state.diary.filter((e) => e.id !== id) })
    },
    savePlan(plan: TradingPlan, nowSec: number): PlanVersion {
      const versions = savePlanVersion(state.versions, plan, nowSec)
      commit({ versions })
      return versions.at(-1)!
    },
    state: () => state,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    syncDiary(orders: Parameters<typeof syncEntries>[1], found?: Parameters<typeof syncEntries>[2]) {
      const diary = syncEntries(state.diary, orders, found)
      if (diary !== state.diary) commit({ diary })
    },
    updateEntry(id: string, patch: Partial<DiaryEntry>) {
      commit({ diary: state.diary.map((e) => (e.id === id ? { ...e, ...patch, wallet: e.wallet } : e)) })
    },
  }
}

export type DisciplineCore = ReturnType<typeof createDisciplineCore>
