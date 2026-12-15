import { router } from 'expo-router'
import { View } from 'react-native'

import { useLocal } from '@/features/local/local-store'
import { color, space } from '@/theme/tokens'
import { Icon, PressableRow } from '@/ui/primitives'
import { T } from '@/ui/text'

import { LEARN_LINE, LEARN_TITLE, LESSONS, READ } from './lessons'

// T-PD-24 §2.1: the Learn section on Play, where the challenge was. Eight lessons; "Read" once a lesson was opened on
// this device.
export function LearnList() {
  const { learnRead } = useLocal()
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ gap: 2 }}>
        <T accessibilityRole="header" variant="claim">
          {LEARN_TITLE}
        </T>
        <T variant="note">{LEARN_LINE}</T>
      </View>
      <View>
        {LESSONS.map((l) => {
          const read = learnRead.includes(l.n)
          return (
            <PressableRow
              accessibilityLabel={`Lesson ${l.n}: ${l.title}. ${l.summary}${read ? ` ${READ}.` : ''}`}
              key={l.n}
              onPress={() => router.push({ params: { id: String(l.n) }, pathname: '/play/learn/[id]' })}
            >
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
                <T style={{ minWidth: 20 }} tone={color.muted} variant="mono">
                  {String(l.n)}
                </T>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyStrong">{l.title}</T>
                  <T variant="meta">{l.summary}</T>
                </View>
                {read ? (
                  <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
                    <Icon name="circle-check" size={16} tone={color.brand} />
                    <T tone={color.brand} variant="label">
                      {READ}
                    </T>
                  </View>
                ) : null}
                <Icon name="chevron-right" size={20} tone={color.lineStrong} />
              </View>
            </PressableRow>
          )
        })}
      </View>
    </View>
  )
}
