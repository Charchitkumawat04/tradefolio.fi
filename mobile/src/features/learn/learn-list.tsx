import { router } from 'expo-router'
import { View } from 'react-native'

import { useLocal } from '@/features/local/local-store'
import { color, radius, space } from '@/theme/tokens'
import { Card, CARD_GAP, CardSection } from '@/ui/card'
import { Icon } from '@/ui/primitives'
import { T } from '@/ui/text'

import { LEARN_LINE, LEARN_TITLE, LESSONS, READ } from './lessons'

// T-PD-24 §2.1: the Learn section on Play, where the challenge was. Eight lessons; "Read" once a lesson was opened on
// this device. T-PD-25: each lesson is a card: its number in a round tile, the title, one muted line.
export function LearnList() {
  const { learnRead } = useLocal()
  return (
    <CardSection text={LEARN_LINE} title={LEARN_TITLE}>
      <View style={{ gap: CARD_GAP }}>
        {LESSONS.map((l) => {
          const read = learnRead.includes(l.n)
          return (
            <Card
              accessibilityLabel={`Lesson ${l.n}: ${l.title}. ${l.summary}${read ? ` ${READ}.` : ''}`}
              key={l.n}
              onPress={() => router.push({ params: { id: String(l.n) }, pathname: '/play/learn/[id]' })}
            >
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[3] }}>
                <View
                  style={{
                    alignItems: 'center',
                    backgroundColor: color.brandTint,
                    borderRadius: radius.full,
                    height: 40,
                    justifyContent: 'center',
                    width: 40,
                  }}
                >
                  <T tone={color.brand} variant="noteStrong">
                    {String(l.n)}
                  </T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyStrong">{l.title}</T>
                  <T variant="meta">{l.summary}</T>
                  {read ? (
                    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
                      <Icon name="circle-check" size={16} tone={color.brand} />
                      <T tone={color.brand} variant="label">
                        {READ}
                      </T>
                    </View>
                  ) : null}
                </View>
                <Icon name="chevron-right" size={20} tone={color.lineStrong} />
              </View>
            </Card>
          )
        })}
      </View>
    </CardSection>
  )
}
