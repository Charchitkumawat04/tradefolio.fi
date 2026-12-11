/** A Fact value longer than this does not fit on the label's row, so it goes under the label (T-A5-13 item 3). */
export const FACT_STACK_OVER = 32

export function factStacked(value: string): boolean {
  return value.length > FACT_STACK_OVER
}
