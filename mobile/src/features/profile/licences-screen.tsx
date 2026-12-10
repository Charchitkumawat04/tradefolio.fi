import { Linking, View } from 'react-native'

import { LWC_NOTICE, LWC_VERSION } from '@/features/charts/tv/chart-assets.generated'
import { BackButton } from '@/features/discover/market-screen'
import { color } from '@/theme/tokens'
import { Card, Divider, Screen } from '@/ui/primitives'
import { T } from '@/ui/text'

const ITEMS: { name: string; licence: string; note: string; url: string }[] = [
  {
    licence: 'Apache License 2.0',
    name: `TradingView Lightweight Charts™ ${LWC_VERSION}`,
    note: 'Market and signal charts. Bundled in the app; no TradingView data is used.',
    url: 'https://github.com/tradingview/lightweight-charts',
  },
  { licence: 'ITF Free Font Licence', name: 'General Sans (Indian Type Foundry)', note: 'Display type.', url: 'https://www.fontshare.com/fonts/general-sans' },
  { licence: 'SIL Open Font Licence 1.1', name: 'Inter, Instrument Serif, Geist Mono', note: 'Body, accent and data type.', url: 'https://openfontlicense.org' },
  { licence: 'ISC', name: 'Lucide icons', note: 'Interface icons.', url: 'https://lucide.dev/license' },
  { licence: 'CC0 1.0', name: 'cryptocurrency-icons', note: 'SOL, BTC, ETH and USDC marks.', url: 'https://github.com/spothq/cryptocurrency-icons' },
  { licence: 'Apache License 2.0', name: 'HeroUI Native', note: 'Wallet tool components.', url: 'https://github.com/heroui-inc/heroui-native' },
  { licence: 'MIT', name: 'React Native, Expo, react-native-svg, react-native-webview, Uniwind, TanStack Query, MMKV, Wallet UI', note: 'App platform.', url: 'https://github.com/expo/expo' },
]

export function LicencesScreen() {
  return (
    <Screen
      header={
        <View style={{ gap: 14 }}>
          <BackButton />
          <T accessibilityRole="header" variant="display">
            Licences
          </T>
          <T variant="body">Market data provided by CoinGecko. Third-party software and assets in this app:</T>
        </View>
      }
    >
      <Card>
        <T variant="eyebrow">Notice</T>
        <T selectable tone={color.ink} variant="bodyStrong">
          {LWC_NOTICE}
        </T>
        <T variant="small">Charts are powered by TradingView Lightweight Charts™, licensed under the Apache License 2.0.</T>
      </Card>
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {ITEMS.map((it, i) => (
          <View key={it.name}>
            {i > 0 ? <Divider /> : null}
            <View style={{ gap: 4, paddingVertical: 12 }}>
              <T tone={color.ink} variant="bodyStrong">
                {it.name}
              </T>
              <T variant="small">{`${it.licence} · ${it.note}`}</T>
              <T accessibilityRole="link" onPress={() => void Linking.openURL(it.url)} tone={color.brand} variant="small">
                {it.url.replace('https://', '')}
              </T>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  )
}
