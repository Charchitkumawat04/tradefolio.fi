// T-PD-30 (finding 1, app): a restart's note is asked for again immediately before the wallet opens. The cached note
// on screen is never signed on its own word: the server must return the same note, with the same terms, now.
//  - 409 RESTART_FEE_UNMATCHED (a fee from this wallet is held): the error is rethrown, so the screen shows the held
//    receipt and the wallet is not opened.
//  - Any other difference (nonce, note, amount, journey, expiry, fee or payee): ShowAgain, so the user reviews the new
//    note first.
//  - Any other failure: rethrown; nothing is signed.
// Pure apart from the injected fetch.

import type { Challenge } from './capital-api'
import { ShowAgain } from './wallet-flow'

/** True when two checked notes are the same quote: same nonce, words, amount, journeys, expiry, fee and payee. */
export function sameQuote(reviewed: Challenge, fresh: Challenge): boolean {
  if (
    reviewed.nonce !== fresh.nonce ||
    reviewed.memo !== fresh.memo ||
    reviewed.amountMicroUsd !== fresh.amountMicroUsd ||
    reviewed.journey !== fresh.journey ||
    reviewed.endsJourney !== fresh.endsJourney ||
    reviewed.expiresTs !== fresh.expiresTs
  )
    return false
  const a = reviewed.restartFee ?? null
  const b = fresh.restartFee ?? null
  if (a === null || b === null) return a === b
  return (
    a.amount === b.amount &&
    a.decimals === b.decimals &&
    a.mint === b.mint &&
    a.recipient === b.recipient &&
    a.recipientTokenAccount === b.recipientTokenAccount &&
    a.source === b.source
  )
}

/**
 * Asks the server for the restart's note again and returns only when it is the reviewed quote. A first journey
 * (endsJourney null) carries no fee and is not asked again.
 */
export async function recheckRestart(reviewed: Challenge, fetchFresh: () => Promise<Challenge>): Promise<void> {
  if (reviewed.endsJourney === null) return
  const fresh = await fetchFresh() // a hold (409 RESTART_FEE_UNMATCHED) or any failure propagates: nothing is signed
  if (!sameQuote(reviewed, fresh)) throw new ShowAgain()
}
