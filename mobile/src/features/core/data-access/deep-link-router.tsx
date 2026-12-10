import * as Linking from 'expo-linking'
import { router, useRootNavigationState } from 'expo-router'
import { useEffect, useRef } from 'react'

import { useLocal } from '@/features/local/local-store'

import { parseSwapLink } from './deep-link'

// Device finding (10:20): `tradefolio://discover/swap` opened while the Profile tab was in front landed on Profile.
// The swap link is therefore also handled explicitly: once navigation is ready and onboarding is done, an explicit
// navigate to the swap screen switches to the Discover tab whatever tab was focused. Expo Router's own handling of the
// same URL is harmless (it targets the same route); this only corrects the case where it did not land on the screen.
// Not verified on a device by A5 (no device actions); A0's checklist covers it.
export function DeepLinkRouter() {
  const navReady = !!useRootNavigationState()?.key
  const { onboarded } = useLocal()
  const pending = useRef<string | null>(null)

  useEffect(() => {
    function go(url: string) {
      const link = parseSwapLink(url)
      if (!link) return
      // Defer one tick so the router's own handling of the URL has settled first.
      setTimeout(() => {
        router.navigate({ params: { ...link }, pathname: '/discover/swap' })
      }, 60)
    }

    if (!navReady || !onboarded) return
    // A link that arrived before navigation was ready (cold start) is handled once, here.
    void Linking.getInitialURL().then((url) => {
      if (url && pending.current !== url) {
        pending.current = url
        go(url)
      }
    })
    const sub = Linking.addEventListener('url', ({ url }) => go(url))
    return () => sub.remove()
  }, [navReady, onboarded])

  return null
}
