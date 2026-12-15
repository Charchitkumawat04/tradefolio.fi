import { describe, expect, it } from 'vitest'

import { buildEntry, keysToReconcile } from './diary'
import { createDisciplineCore, memoryKv } from './store-core'
import { sampleEntry } from './store-fixtures'

const W = 'WalletAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1'

describe('T-PD-08 A6: the receipt key is with the entry before the POST, and reconciles it after a restart', () => {
  it('the entry written at the tap carries the exact idempotency key the order will be sent with', () => {
    const e = buildEntry({
      claim: 'c',
      confirmedBreak: false,
      id: 'd1',
      journey: 1,
      key: 'ord_abcdefghijklmnopqrstuvwx',
      nowSec: 1,
      planVersion: null,
      reasoning: 'r',
      rows: [],
      rules: [],
      signal: { id: 's', market_id: 'SOL-USD-1H' },
      sizeUsd: 100,
      wallet: W,
    })
    expect(e).toMatchObject({ key: 'ord_abcdefghijklmnopqrstuvwx', state: 'sending' })
  })

  it('after a restart, sends still waiting (sending or unknown) are looked up by their key, once each', () => {
    const list = [
      sampleEntry({ id: 'a', key: 'k-sending', orderId: null, state: 'sending', wallet: W }),
      sampleEntry({ id: 'b', key: 'k-unknown', orderId: null, state: 'unknown', wallet: W }),
      sampleEntry({ id: 'c', key: 'k-done', orderId: 'o1', state: 'placed', wallet: W }),
      sampleEntry({ id: 'd', key: null, orderId: null, state: 'unknown', wallet: W }),
      sampleEntry({ id: 'e', key: 'k-other', orderId: null, state: 'unknown', wallet: 'Other' }),
    ]
    expect(keysToReconcile(list, W)).toEqual(['k-sending', 'k-unknown'])
  })

  it('a receipt found by key settles that entry, in that wallet only, and keeps the key', () => {
    const kv = memoryKv()
    const c = createDisciplineCore(kv, null)
    c.open(W)
    c.addEntry(sampleEntry({ id: 'a', key: 'k1', orderId: null, state: 'sending', wallet: W }))
    c.syncDiary([], { key: 'k1', order: { id: 'srv', status: 'OPEN' } })
    expect(c.findEntry('a')).toMatchObject({ key: 'k1', orderId: 'srv', state: 'placed' })
    c.open('Other')
    c.addEntry(sampleEntry({ id: 'x', key: 'k1', orderId: null, state: 'unknown', wallet: 'Other' }))
    c.open(W)
    c.syncDiary([], { key: 'k1', order: { id: 'srv', status: 'OPEN' } })
    c.open('Other')
    expect(c.findEntry('x')).toMatchObject({ orderId: null, state: 'unknown' })
  })
})
