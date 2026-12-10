import { describe, expect, it, vi } from 'vitest'

import type { Evidence, PastTrigger } from './api'
import { loadEvidence, TRIGGER_PAGE } from './evidence-load'

const trig = (i: number): PastTrigger => ({ outcome: 'TP', trigger_close_ts: 1_000_000 + i * 3600 })

function pager(total: number) {
  return vi.fn(async ({ limit, offset }: { limit: number; offset: number }) => {
    const list = Array.from({ length: Math.min(limit, Math.max(0, total - offset)) }, (_, i) => trig(offset + i))
    return {
      label: 'PRESET_EVALUATED',
      past_triggers: list,
      past_triggers_next_offset: offset + list.length < total ? offset + list.length : null,
      past_triggers_total: total,
    } as unknown as Evidence
  })
}

describe('loadEvidence', () => {
  it('makes one request when everything fits in one page', async () => {
    const f = pager(300)
    const e = await loadEvidence(f)
    expect(f).toHaveBeenCalledTimes(1)
    expect(e.past_triggers).toHaveLength(300)
    expect(e.triggers_partial).toBe(false)
  })

  it('loads the first page and the most recent tail when there are many', async () => {
    const f = pager(5000)
    const e = await loadEvidence(f)
    expect(f).toHaveBeenCalledTimes(2)
    expect(f).toHaveBeenNthCalledWith(1, { limit: TRIGGER_PAGE, offset: 0 })
    expect(f).toHaveBeenNthCalledWith(2, { limit: TRIGGER_PAGE, offset: 4000 })
    expect(e.past_triggers).toHaveLength(2000)
    expect(e.past_triggers!.at(-1)!.trigger_close_ts).toBe(trig(4999).trigger_close_ts)
    expect(e.triggers_partial).toBe(true)
    expect(e.past_triggers_total).toBe(5000)
  })

  it('continues straight on (no gap) when the total is just over one page', async () => {
    const f = pager(1500)
    const e = await loadEvidence(f)
    expect(f).toHaveBeenNthCalledWith(2, { limit: TRIGGER_PAGE, offset: 1000 })
    expect(e.past_triggers).toHaveLength(1500)
    expect(e.triggers_partial).toBe(false)
  })

  it('survives a record with no past triggers', async () => {
    const f = vi.fn(async () => ({ label: 'EXPLORATORY' }) as unknown as Evidence)
    const e = await loadEvidence(f)
    expect(e.past_triggers).toEqual([])
  })
})
