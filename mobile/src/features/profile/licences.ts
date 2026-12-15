// What the Licences screen lists (T-DT-05 A-34): only what ships in this build, each with a named link. The fonts match
// theme/fonts.ts (a test checks it), and the coin marks are the vendored set in src/assets/icons/coins.
export interface LicenceItem {
  name: string
  licence: string
  note: string
  url: string
  /** The link's words; never the raw URL. */
  linkLabel: string
}

export function licenceItems(lightweightChartsVersion: string): LicenceItem[] {
  return [
    {
      licence: 'Apache License 2.0',
      linkLabel: 'Source and licence',
      name: `TradingView Lightweight Charts™ ${lightweightChartsVersion}`,
      note: 'Market and signal charts. Bundled in the app; no TradingView data is used.',
      url: 'https://github.com/tradingview/lightweight-charts',
    },
    {
      licence: 'SIL Open Font Licence 1.1',
      linkLabel: 'Licence text',
      name: 'Instrument Sans, Inter',
      note: 'Instrument Sans for titles, claims, figures and tab labels; Inter for everything else.',
      url: 'https://openfontlicense.org',
    },
    {
      licence: 'SIL Open Font Licence 1.1',
      linkLabel: 'Licence text',
      name: 'Geist Mono',
      note: 'Labels inside the signal chart.',
      url: 'https://openfontlicense.org',
    },
    {
      licence: 'ISC',
      linkLabel: 'Licence',
      name: 'Lucide icons',
      note: 'Interface icons.',
      url: 'https://lucide.dev/license',
    },
    {
      licence: 'CC0 1.0',
      linkLabel: 'Source',
      name: 'cryptocurrency-icons 0.18.1',
      note: 'SOL, BTC, ETH and USDC marks, unmodified.',
      url: 'https://github.com/spothq/cryptocurrency-icons',
    },
    {
      licence: 'Apache License 2.0',
      linkLabel: 'Source',
      name: 'HeroUI Native',
      note: 'Wallet tool components.',
      url: 'https://github.com/heroui-inc/heroui-native',
    },
    {
      licence: 'MIT',
      linkLabel: 'Source',
      name: 'React Native, Expo, expo-blur, react-native-svg, react-native-webview, Uniwind, TanStack Query, MMKV, Wallet UI',
      note: 'App platform.',
      url: 'https://github.com/expo/expo',
    },
  ]
}

/** The list with a placeholder chart version, for checks that do not depend on it. */
export const LICENCES: LicenceItem[] = licenceItems('')
