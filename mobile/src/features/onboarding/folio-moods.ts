import type { FolioMood } from './folio-art'

// T-PD-20: which face Folio shows on each onboarding screen (the table in docs/tasks/T-PD-20.md). Keys are the step ids
// of copy.ts. `asked` is the face while the question shows; `checked` is the face after Check.
export const MOOD_BY_STEP: Record<string, { asked: FolioMood; checked?: FolioMood }> = {
  discipline: { asked: 'curious', checked: 'proud' },
  effort: { asked: 'thinking', checked: 'wink' },
  experience: { asked: 'curious', checked: 'calm' },
  history: { asked: 'thinking', checked: 'calm' },
  knowledge: { asked: 'surprised', checked: 'wink' },
  process: { asked: 'thinking', checked: 'proud' },
  ready: { asked: 'cheer' },
  success: { asked: 'curious', checked: 'surprised' },
  welcome: { asked: 'hello' },
  wrong: { asked: 'curious', checked: 'calm' },
}

/** Folio's mood on a screen. A step the table does not know gets the plain `curious` face. */
export function stepMood(stepId: string, checked: boolean): FolioMood {
  const row = MOOD_BY_STEP[stepId]
  if (!row) return 'curious'
  return checked && row.checked ? row.checked : row.asked
}

/** While a choice is selected and not yet checked, Folio looks toward the choices. */
export function looksAtChoices(chosen: 0 | 1 | null, checked: boolean): boolean {
  return chosen !== null && !checked
}
