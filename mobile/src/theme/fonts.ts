import { useFonts } from 'expo-font'

// DESIGN.md §3.1. Literata (the rule's voice) and Libre Franklin (interface and our voice), SIL OFL 1.1, bundled
// from @expo-google-fonts at pinned versions. Nothing is downloaded at install or run time. Only the weights the
// type scale uses are loaded. No monospace font is bundled: hashes and addresses use the system `monospace`.
export function useAppFonts() {
  return useFonts({
    'Literata-Italic': require('@expo-google-fonts/literata/400Regular_Italic/Literata_400Regular_Italic.ttf'),
    'Literata-Medium': require('@expo-google-fonts/literata/500Medium/Literata_500Medium.ttf'),
    'LibreFranklin-Bold': require('@expo-google-fonts/libre-franklin/700Bold/LibreFranklin_700Bold.ttf'),
    'LibreFranklin-Medium': require('@expo-google-fonts/libre-franklin/500Medium/LibreFranklin_500Medium.ttf'),
    'LibreFranklin-Regular': require('@expo-google-fonts/libre-franklin/400Regular/LibreFranklin_400Regular.ttf'),
    'LibreFranklin-SemiBold': require('@expo-google-fonts/libre-franklin/600SemiBold/LibreFranklin_600SemiBold.ttf'),
  })
}
