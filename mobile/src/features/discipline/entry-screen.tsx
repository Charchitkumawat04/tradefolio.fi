import { Screen } from '@/ui/primitives'
import { T } from '@/ui/text'

export function EntryScreen({ id }: { id: string }) {
  return (
    <Screen>
      <T variant="body">{id}</T>
    </Screen>
  )
}
