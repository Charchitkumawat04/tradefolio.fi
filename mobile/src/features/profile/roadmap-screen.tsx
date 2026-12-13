import { View } from 'react-native'

import { BackButton } from '@/features/discover/market-screen'
import { ROADMAP } from '@/features/profile/roadmap'
import { color } from '@/theme/tokens'
import { Card, Divider, Screen, Tag } from '@/ui/primitives'
import { T } from '@/ui/text'

// What is planned but does not work in this build. A static list: nothing here is connected to anything.
export function RoadmapScreen() {
  return (
    <Screen
      header={
        <View style={{ gap: 14 }}>
          <BackButton />
          <T accessibilityRole="header" variant="screenTitle">
            Roadmap
          </T>
          <T variant="body">
            These are planned or partly built, and none of them works in this build. They are listed so nothing is
            presented as available when it is not.
          </T>
        </View>
      }
    >
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {ROADMAP.map((it, i) => (
          <View key={it.id}>
            {i > 0 ? <Divider /> : null}
            <View accessible style={{ gap: 6, paddingVertical: 14 }}>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' }}>
                <T style={{ flex: 1 }} tone={color.ink} variant="bodyStrong">
                  {it.title}
                </T>
                <Tag label={it.status} tone="grey" />
              </View>
              <T variant="meta">{it.detail}</T>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  )
}
