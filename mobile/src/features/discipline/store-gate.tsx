// T-PD-08 A2: the plan and diary screens show their content only when the store is ready. While it loads they wait;
// when it cannot be read they say so, keep the data, and offer a retry or (the user's choice) deleting the unreadable
// part. Never an empty plan or diary in place of one that could not be read.

import type { ReactNode } from 'react'
import { Alert, View } from 'react-native'

import { space } from '@/theme/tokens'
import { AppBar, Banner, Button, Screen, Skeleton } from '@/ui/primitives'

import { deleteUnreadableDiscipline, retryDiscipline, useDiscipline } from './store'

export const UNREADABLE_TITLE = 'Could not read your plan and diary on this phone'
export const UNREADABLE_BODY =
  'Nothing was deleted. Nothing new is saved, and paper trades checked against your plan are paused, until it can be read.'

/** The banner with its two actions, for a screen or the order card. */
export function UnreadableNotice() {
  return (
    <Banner
      action={
        <View style={{ alignItems: 'flex-start', gap: space[1] }}>
          <Button label="Try again" onPress={retryDiscipline} variant="text" />
          <Button
            label="Delete what cannot be read"
            onPress={() =>
              Alert.alert(
                'Delete what cannot be read?',
                'This deletes the part of your plan or diary on this phone that cannot be read. It cannot be undone.',
                [
                  { style: 'cancel', text: 'Cancel' },
                  { onPress: deleteUnreadableDiscipline, style: 'destructive', text: 'Delete' },
                ],
              )
            }
            variant="text"
          />
        </View>
      }
      body={UNREADABLE_BODY}
      kind="error"
      title={UNREADABLE_TITLE}
    />
  )
}

export function WhenStoreReady({ children, title }: { children: ReactNode; title?: string }) {
  const { status } = useDiscipline()
  if (status === 'ready') return <>{children}</>
  return (
    <Screen floating={title ? <AppBar title={title} /> : undefined}>
      {status === 'loading' ? <Skeleton height={120} /> : <UnreadableNotice />}
    </Screen>
  )
}
