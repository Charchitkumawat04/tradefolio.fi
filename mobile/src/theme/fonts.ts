import { useFonts } from 'expo-font'

// General Sans: ITF Free Font License v2.0 §01 permits embedding in our own mobile app; §02 forbids
// committing the files, so scripts/fetch-general-sans.sh downloads the official OTFs at install time.
// Instrument Serif, Inter and Geist Mono: SIL OFL 1.1 via @expo-google-fonts (pinned versions).
// Only the weights the landing uses are bundled.
export function useAppFonts() {
  return useFonts({
    'GeistMono-Medium': require('@expo-google-fonts/geist-mono/500Medium/GeistMono_500Medium.ttf'),
    'GeneralSans-Medium': require('../../assets/fonts/licensed/GeneralSans-Medium.otf'),
    'GeneralSans-Semibold': require('../../assets/fonts/licensed/GeneralSans-Semibold.otf'),
    'Inter-Medium': require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
    'Inter-Regular': require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    'Inter-SemiBold': require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
    'InstrumentSerif-Italic': require('@expo-google-fonts/instrument-serif/400Regular_Italic/InstrumentSerif_400Regular_Italic.ttf'),
  })
}
