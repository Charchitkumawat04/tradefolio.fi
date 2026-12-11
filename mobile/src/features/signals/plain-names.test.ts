import { describe, expect, it } from 'vitest'

import { orderOrigin, planNumberOf, plainRuleName, ruleSubtitle, shortRuleName } from './plain-names'

describe('plainRuleName (T-A5-12 item 10)', () => {
  it('says a mean reclaim as price moving back above its average', () => {
    expect(plainRuleName({ rule_family: 'R72', rule_id: 'M72-1' })).toBe('Price moved back above its 72h average')
    expect(plainRuleName({ rule_family: 'R168', rule_id: 'M168-2' })).toBe('Price moved back above its 168h average')
  })

  it('says a breakout as price breaking above its high', () => {
    expect(plainRuleName({ rule_family: 'B24', rule_id: 'B24-1' })).toBe('Price broke above its 24h high')
    expect(plainRuleName({ rule_family: 'B72', rule_id: 'B72-2' })).toBe('Price broke above its 72h high')
  })

  it('works from the rule id alone when the family is missing, and for an unlisted window', () => {
    expect(plainRuleName({ rule_id: 'M72-1' })).toBe('Price moved back above its 72h average')
    expect(plainRuleName({ rule_id: 'R24-1' })).toBe('Price moved back above its 24h average')
  })

  it('falls back to the server name rather than inventing one', () => {
    expect(plainRuleName({ rule_id: 'X9-1', rule_name: 'Odd rule' })).toBe('Odd rule')
    expect(plainRuleName({})).toBe('Rule triggered')
  })

  it('has a short noun form for lists and origins', () => {
    expect(shortRuleName({ rule_family: 'R72', rule_id: 'M72-1' })).toBe('72h average reclaim')
    expect(shortRuleName({ rule_family: 'B24' })).toBe('24h high breakout')
  })
})

describe("ruleSubtitle (T-A5-13 item 2): the rule, never a plan's levels", () => {
  it('keeps only the part before the first comma, with the rule family code', () => {
    expect(
      ruleSubtitle({ rule_family: 'R72', rule_id: 'M72-2', rule_name: '72h mean reclaim, stop 1.0% / target 1.5%' }),
    ).toEqual({ code: 'R72', title: '72h mean reclaim' })
  })

  it('leaves a name without a comma alone, and takes the code from the rule id when the family is missing', () => {
    expect(ruleSubtitle({ rule_id: 'B24-1', rule_name: '24h-high breakout' })).toEqual({
      code: 'B24',
      title: '24h-high breakout',
    })
  })

  it('falls back to the short noun name when the server sent no name, and to nothing when it knows nothing', () => {
    expect(ruleSubtitle({ rule_family: 'B72' })).toEqual({ code: 'B72', title: '72h high breakout' })
    expect(ruleSubtitle({})).toEqual({ code: null, title: null })
  })
})

describe('planNumberOf', () => {
  it('reads the plan from the -1 / -2 suffix', () => {
    expect(planNumberOf('R72-1')).toBe(1)
    expect(planNumberOf('B24-2')).toBe(2)
    expect(planNumberOf('B24')).toBeNull()
    expect(planNumberOf(undefined)).toBeNull()
  })
})

describe('orderOrigin (T-A5-12 item 22)', () => {
  it('names the asset, the rule and the plan from the order record', () => {
    expect(orderOrigin({ market_id: 'ETH-USD-1H', setup_id: 'ETH-USD-1H:R72-1' })).toBe(
      'ETH · 72h average reclaim · plan 1',
    )
    expect(orderOrigin({ market_id: 'SOL-USD-1H', setup_id: 'SOL-USD-1H:B24-2' })).toBe(
      'SOL · 24h high breakout · plan 2',
    )
  })

  it('shows nothing when the record does not say, and never guesses', () => {
    expect(orderOrigin({ market_id: 'ETH-USD-1H', setup_id: null })).toBeNull()
    expect(orderOrigin({ market_id: 'ETH-USD-1H' })).toBeNull()
    expect(orderOrigin({ market_id: 'ETH-USD-1H', setup_id: 'weird' })).toBeNull()
  })
})
