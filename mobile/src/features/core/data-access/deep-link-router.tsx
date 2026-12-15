import * as Linking from 'expo-linking'
import { router, usePathname, useRootNavigationState } from 'expo-router'
import { useEffect, useRef } from 'react'

import { useLocal } from '@/features/local/local-store'
import { entryRoute } from '@/features/onboarding/gate'

import { parseSwapLink, swapHref } from './deep-link'

// The allowlist now sits at Expo Router's entry (src/app/+native-intent.ts), which routes the swap link itself with
// rebuilt parameters and sends every other external path to Discover. This component is only the backstop for the device
// finding that `tradefolio://discover/swap` opened while the Profile tab was in front landed on Profile: once navigation is
// ready and onboarding is done, if the swap link was received and the app is NOT on the swap screen shortly after, it
// navigates there. It never acts on any other URL, and it does nothing when the router already got it right (no double push).
// Not verified on a device by A5 (no device actions); A0's checklist covers cold and warm links from every tab.
export function DeepLinkRouter() {
  const navReady = !!useRootNavigationState()?.key
  // T-PD-19: onboarding is done only when the mascot onboarding is too (features/onboarding/gate.ts).
  const onboarded = entryRoute(useLocal()) === '/discover'
  const pathname = usePathname()
  const pathRef = useRef(pathname)
  const handled = useRef<string | null>(null)

  useEffect(() => {
    pathRef.current = pathname
  }, [pathname])

  useEffect(() => {
    function go(url: string) {
      const link = parseSwapLink(url)
      if (!link) return
      // Give the router's own handling of the URL time to settle, then correct only if it did not land on swap.
      setTimeout(() => {
        if (pathRef.current === '/discover/swap') return
        router.navigate(swapHref(link) as never)
      }, 250)
    }

    if (!navReady || !onboarded) return
    // A link that arrived before navigation was ready (cold start) is handled once, here.
    void Linking.getInitialURL().then((url) => {
      if (url && handled.current !== url) {
        handled.current = url
        go(url)
      }
    })
    const sub = Linking.addEventListener('url', ({ url }) => go(url))
    return () => sub.remove()
  }, [navReady, onboarded])

  return null
}
