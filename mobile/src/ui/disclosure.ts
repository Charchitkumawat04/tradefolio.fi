// The open/closed rule of the Disclosure primitive (T-A5-18). Pure, so it is tested without a screen.

/** Every disclosure starts closed: the details are one tap away, not on the first screen. */
export const DISCLOSURE_OPEN_BY_DEFAULT = false

export function nextExpanded(expanded: boolean): boolean {
  return !expanded
}

export function disclosureA11yState(expanded: boolean): { expanded: boolean } {
  return { expanded }
}
