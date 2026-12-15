import { View } from 'react-native'

import {
  IN_APP_NOW,
  ROADMAP_NOTE,
  ROADMAP_SECTIONS,
  roadmapItems,
  type RoadmapWhen,
} from '@/features/profile/roadmap'
import { color, space } from '@/theme/tokens'
import { CardGroup, CardSection } from '@/ui/card'
import { Icon, Screen } from '@/ui/primitives'
import { T } from '@/ui/text'

// T-PD-25 §3: three sections, each one card. "In the app now" is what works in this build; "Next" and "Later" are in
// the code or planned and do not work. A static list: nothing here is connected to anything. No dates, no promises.
export function RoadmapScreen() {
  return (
    <Screen>
      <CardSection text={ROADMAP_SECTIONS.now.text} title={ROADMAP_SECTIONS.now.title}>
        <CardGroup>
          {IN_APP_NOW.map((it) => (
            <Line detail={it.detail} key={it.id} now title={it.title} />
          ))}
        </CardGroup>
      </CardSection>
      <Planned when="next" />
      <Planned when="later" />
      <T variant="meta">{ROADMAP_NOTE}</T>
    </Screen>
  )
}

function Planned({ when }: { when: RoadmapWhen }) {
  const items = roadmapItems(when)
  if (items.length === 0) return null
  return (
    <CardSection text={ROADMAP_SECTIONS[when].text} title={ROADMAP_SECTIONS[when].title}>
      <CardGroup>
        {items.map((it) => (
          <Line detail={it.detail} key={it.id} status={it.status} title={it.title} />
        ))}
      </CardGroup>
    </CardSection>
  )
}

/** One line of a section's card: the name, what is true of it today, and for a planned one its status in words. */
function Line({ title, detail, status, now }: { title: string; detail: string; status?: string; now?: boolean }) {
  return (
    <View accessible style={{ flexDirection: 'row', gap: space[3], paddingVertical: 14 }}>
      {now ? (
        <View style={{ paddingTop: 2 }}>
          <Icon name="circle-check" size={20} tone={color.up} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 4 }}>
        <T variant="bodyStrong">{title}</T>
        <T variant="meta">{detail}</T>
        {status ? (
          <T tone={color.ink} variant="label">
            {status}
          </T>
        ) : null}
      </View>
    </View>
  )
}
