import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AppIdentity } from '@wallet-ui/react-native-kit'
import { MobileWalletProvider } from '@wallet-ui/react-native-kit'
import { HeroUINativeProvider } from 'heroui-native/provider'
import { View } from 'react-native'
import { Uniwind } from 'uniwind'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import type { PropsWithChildren, ReactNode } from 'react'

import { ClusterProvider, useAppCluster } from '@/features/cluster/data-access/cluster-provider'
// Side effect on purpose: registers the session-token supplier for the API client and loads any saved session.
import '@/features/auth/session-store'
import { SessionBoundary } from '@/features/auth/session-boundary'
import { createClusterProps } from '@/features/cluster/data-access/create-cluster-props'
import { APP_IDENTITY } from '@/features/core/data-access/app-identity'
import { DeepLinkRouter } from '@/features/core/data-access/deep-link-router'
import { ShellUiThemeStatusBar } from '@/features/shell/ui/shell-ui-theme-status-bar'

// Wallet-facing identity is tradefolio.fi (name, https URI, icon), not the template's "mobile".
const identity: AppIdentity = { ...APP_IDENTITY }
// The app follows the landing page's light system (V4 §9); a dark mapping is not designed yet.
Uniwind.setTheme('light')
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } })
const clusterConfig = createClusterProps()

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider config={{ devInfo: { stylingPrinciples: false } }}>
        <QueryClientProvider client={queryClient}>
          <ClusterProvider store={clusterConfig.store}>
            <AppWalletProviders>{children}</AppWalletProviders>
          </ClusterProvider>
        </QueryClientProvider>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  )
}

function AppWalletProviders({ children }: PropsWithChildren) {
  const { cluster } = useAppCluster()

  return (
    <MobileWalletProvider cluster={cluster} identity={identity}>
      <View className="flex-1 bg-white">
        {children}
        <SessionBoundary />
        <DeepLinkRouter />
        <ShellUiThemeStatusBar />
      </View>
    </MobileWalletProvider>
  )
}
