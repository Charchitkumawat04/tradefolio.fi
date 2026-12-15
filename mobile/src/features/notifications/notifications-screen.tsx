// T-PD-26: /notifications. Cards, newest first: title, one line, UTC time; a tap opens the related screen and marks the
// card read. "Mark all read". Empty: "Nothing yet."

import { type Href, router } from 'expo-router'
import { View } from 'react-native'

import { color, radius, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Button, Icon, type IconName, Screen } from '@/ui/primitives'
import { T } from '@/ui/text'

import { noticeTime, type NoticeKind } from './events'
import { noticeStore, useNotices } from './store'

const ICON: Record<NoticeKind, IconName> = {
  'access-expired': 'circle-alert',
  'access-expiring': 'clock',
  cancelled: 'circle-x',
  filled: 'circle-check',
  liquidated: 'triangle-alert',
  'loss-limit': 'shield-alert',
  'restart-held': 'receipt',
  stop: 'octagon-x',
  target: 'target',
  'time-limit': 'timer',
  'trade-limit': 'shield-alert',
}

export const NOTHING_YET = 'Nothing yet.'

export function NotificationsScreen() {
  const list = useNotices()
  const unread = list.some((n) => !n.read)
  return (
    <Screen gap={space[3]} surface="sunk">
      {unread ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Button label="Mark all read" onPress={() => noticeStore.markAllRead()} variant="text" />
        </View>
      ) : null}
      {list.length === 0 ? (
        <Card>
          <T variant="body">{NOTHING_YET}</T>
          <T variant="meta">Paper fills, closes, plan limits and plan access show here when the app fetches them.</T>
        </Card>
      ) : (
        list.map((n) => (
          <Card
            accessibilityHint="Opens the related screen"
            accessibilityLabel={`${n.read ? '' : 'Unread. '}${n.title}. ${n.line} ${noticeTime(n.ts)}`}
            key={n.id}
            onPress={() => {
              noticeStore.markRead(n.id)
              router.push(n.route as Href)
            }}
          >
            <View style={{ alignItems: 'flex-start', flexDirection: 'row', gap: space[3] }}>
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: color.paperSunk,
                  borderRadius: radius.full,
                  height: 36,
                  justifyContent: 'center',
                  width: 36,
                }}
              >
                <Icon name={ICON[n.kind]} size={18} tone={color.ink} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ alignItems: 'center', flexDirection: 'row', gap: space[2] }}>
                  {n.read ? null : (
                    <View style={{ backgroundColor: color.brand, borderRadius: radius.full, height: 8, width: 8 }} />
                  )}
                  <T style={{ flex: 1 }} variant="bodyStrong">
                    {n.title}
                  </T>
                </View>
                <T numberOfLines={2} variant="body">
                  {n.line}
                </T>
                <T variant="meta">{noticeTime(n.ts)}</T>
              </View>
            </View>
          </Card>
        ))
      )}
    </Screen>
  )
}
