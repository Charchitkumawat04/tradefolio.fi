import { Linking, Pressable, View } from 'react-native'

import { LWC_NOTICE, LWC_VERSION } from '@/features/charts/tv/chart-assets.generated'
import { BackButton } from '@/features/discover/market-screen'
import { licenceItems } from '@/features/profile/licences'
import { color } from '@/theme/tokens'
import { Card, Divider, Icon, Screen } from '@/ui/primitives'
import { MIN_TOUCH } from '@/ui/shared-sizes'
import { T } from '@/ui/text'

// Only what ships, with named links instead of raw URLs (T-DT-05 A-34). The list lives in licences.ts (tested).
const LICENCES = licenceItems(LWC_VERSION)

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
        <T selectable tone={color.ink} variant="bodyStrong">
          {LWC_NOTICE}
        </T>
        <T variant="small">
          Charts are powered by TradingView Lightweight Charts™, licensed under the Apache License 2.0.
        </T>
      </Card>
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {LICENCES.map((it, i) => (
          <View key={it.name}>
            {i > 0 ? <Divider /> : null}
            <View style={{ gap: 4, paddingTop: 12 }}>
              <T tone={color.ink} variant="bodyStrong">
                {it.name}
              </T>
              <T variant="small">{`${it.licence} · ${it.note}`}</T>
              <Pressable
                accessibilityHint="Opens in the browser"
                accessibilityLabel={`${it.linkLabel}: ${it.name}`}
                accessibilityRole="link"
                onPress={() => void Linking.openURL(it.url)}
                style={{
                  alignItems: 'center',
                  alignSelf: 'flex-start',
                  flexDirection: 'row',
                  gap: 6,
                  minHeight: MIN_TOUCH,
                }}
              >
                <T style={{ textDecorationLine: 'underline' }} tone={color.brand} variant="small">
                  {it.linkLabel}
                </T>
                <Icon name="external-link" size={12} tone={color.brand} />
              </Pressable>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  )
}
