// Loads an evidence record with its `past_triggers` paged (contract v0.5.0: limit 1..1000, offset, and
// `past_triggers_next_offset`). Triggers are oldest-first. A rule can have thousands, so the app loads the first page
// (which also carries every other field) and, when there are more, one tail page with the most recent triggers: the
// chart can only mark triggers that fall inside the candles it holds, and those are the latest ones. The total is kept
// so the screen can always state how many past triggers the statistics rest on.

import type { Evidence } from './api'

export const TRIGGER_PAGE = 1000

export interface LoadedEvidence extends Evidence {
  /** True when triggers between the first and the tail page were not loaded (counts still come from the totals). */
  triggers_partial: boolean
}

export async function loadEvidence(
  fetchPage: (page: { limit: number; offset: number }) => Promise<Evidence>,
): Promise<LoadedEvidence> {
  const first = await fetchPage({ limit: TRIGGER_PAGE, offset: 0 })
  let triggers = first.past_triggers ?? []
  const total = first.past_triggers_total ?? triggers.length
  const next = first.past_triggers_next_offset ?? null
  let partial = false
  if (next !== null && next < total) {
    const tailOffset = Math.max(next, total - TRIGGER_PAGE)
    partial = tailOffset > next
    const tail = await fetchPage({ limit: TRIGGER_PAGE, offset: tailOffset })
    triggers = [...triggers, ...(tail.past_triggers ?? [])]
  }
  return { ...first, past_triggers: triggers, triggers_partial: partial }
}
