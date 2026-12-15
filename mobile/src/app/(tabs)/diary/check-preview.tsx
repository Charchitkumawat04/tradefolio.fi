import { CheckPreview } from '@/features/discipline/check-preview'
import { DevOnly } from '@/features/profile/dev-only'

export default function CheckPreviewRoute() {
  return (
    <DevOnly>
      <CheckPreview />
    </DevOnly>
  )
}
