import { ScrollView, View } from 'react-native'
import type { PropsWithChildren } from 'react'
import { cn } from 'heroui-native/utils'

import { PageWash } from '@/ui/gradient'
import { PAGE_TOP } from '@/ui/stack-header'
import { useTabBarSpace } from '@/ui/tab-bar'

type ShellUiPageProps = PropsWithChildren<{
  centered?: boolean
  contentClassName?: string
  contentContainerClassName?: string
}>

// The page of the wallet screens that came with the starter template (wallet actions, activity, network). T-PD-25: the
// same soft gradient page as every other screen, the same 20 dp gutter, and room under the content for the floating
// tab bar. Their cards are the template's own, given the app's card radius where they are declared.
export function ShellUiPage({ centered, contentClassName, contentContainerClassName, children }: ShellUiPageProps) {
  const bar = useTabBarSpace()
  return (
    <View style={{ backgroundColor: PAGE_TOP, flex: 1 }}>
      <PageWash />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 + bar }}
        contentContainerClassName={cn(
          'gap-6 px-5 pt-2',
          {
            'flex-grow justify-center ': centered,
          },
          contentContainerClassName,
        )}
        contentInsetAdjustmentBehavior="automatic"
      >
        <View className={cn('gap-6', contentClassName)}>{children}</View>
      </ScrollView>
    </View>
  )
}
