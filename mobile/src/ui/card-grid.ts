// T-PD-23: how the cards of a grid fall into rows. Pure arithmetic, so the rule is tested without a screen.

/** Above this system font scale two columns are too narrow for a price, so the grid becomes one column. */
export const TWO_COLUMN_MAX_FONT_SCALE = 1.3

export function gridColumns(fontScale: number): 1 | 2 {
  return fontScale > TWO_COLUMN_MAX_FONT_SCALE ? 1 : 2
}

/**
 * The size of each row for `count` cards: pairs, and an odd last card takes the full width (never a half-empty row).
 * 3 cards in two columns are [2, 1]; in one column, [1, 1, 1].
 */
export function gridRows(count: number, columns: 1 | 2 = 2): number[] {
  const rows: number[] = []
  for (let left = Math.max(0, Math.floor(count)); left > 0; ) {
    const take = Math.min(columns, left)
    rows.push(take)
    left -= take
  }
  return rows
}

/** The same rows as [first index, index after the last] of the cards in each. */
export function gridSlices(count: number, columns: 1 | 2 = 2): [number, number][] {
  const out: [number, number][] = []
  gridRows(count, columns).reduce((start, size) => {
    out.push([start, start + size])
    return start + size
  }, 0)
  return out
}
