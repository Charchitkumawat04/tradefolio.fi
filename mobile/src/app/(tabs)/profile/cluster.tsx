import { DevOnly } from '@/features/profile/dev-only'
import { SettingsFeatureCluster } from '@/features/settings/settings-feature-cluster'

// Network settings: changes the cluster and accepts any RPC URL, so it is development only. In a release build this
// route redirects to Profile.
export default function Cluster() {
  return (
    <DevOnly>
      <SettingsFeatureCluster />
    </DevOnly>
  )
}
