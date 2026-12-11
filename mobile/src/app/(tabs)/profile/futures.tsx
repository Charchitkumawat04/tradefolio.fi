import { Redirect } from 'expo-router'

import { FuturesScreen } from '@/features/profile/futures-screen'
import { profileRedirect } from '@/features/profile/profile-routes'

// The Futures view is not in this build (PROFILE_FEATURES.futuresRow is off), so the route itself sends the user to the
// Roadmap, whatever linked here. The screen is kept and renders again when the flag is switched on.
export default function Futures() {
  const target = profileRedirect('futures')
  return target ? <Redirect href={target} /> : <FuturesScreen />
}
