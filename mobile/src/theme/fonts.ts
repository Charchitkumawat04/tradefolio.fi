import { useFonts } from 'expo-font'

// SIMPLE_CHANGES.md §1.3. Instrument Sans (display) and Inter (body), SIL OFL 1.1, bundled from @expo-google-fonts at
// pinned versions. Nothing is downloaded at install or run time. Only the four faces the type roles use are loaded.
// No monospace font is bundled: hashes and addresses use the system `monospace`.
export function useAppFonts() {
  return useFonts({
    // Instrument Sans and Inter are the landing page's faces (web/src/main.css --f-display, --f-body); both SIL OFL 1.1.
    'InstrumentSans-Medium': require('@expo-google-fonts/instrument-sans/500Medium/InstrumentSans_500Medium.ttf'),
    'InstrumentSans-SemiBold': require('@expo-google-fonts/instrument-sans/600SemiBold/InstrumentSans_600SemiBold.ttf'),
    'Inter-Medium': require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
    'Inter-Regular': require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    'Inter-SemiBold': require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  })
}
