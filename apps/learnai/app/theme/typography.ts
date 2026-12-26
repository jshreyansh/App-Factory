// TODO: write documentation about fonts and typography along with guides on how to add custom fonts in own
// markdown file and add links from here

import { Platform } from "react-native"
import {
  Fredoka_500Medium as fredokaMedium,
  Fredoka_600SemiBold as fredokaSemiBold,
  Fredoka_700Bold as fredokaBold,
} from "@expo-google-fonts/fredoka"
import { InstrumentSerif_400Regular as instrumentSerif } from "@expo-google-fonts/instrument-serif"
import {
  Manrope_400Regular as manropeRegular,
  Manrope_500Medium as manropeMedium,
  Manrope_600SemiBold as manropeSemiBold,
  Manrope_700Bold as manropeBold,
} from "@expo-google-fonts/manrope"
import {
  Nunito_400Regular as nunitoRegular,
  Nunito_600SemiBold as nunitoSemiBold,
  Nunito_800ExtraBold as nunitoExtraBold,
} from "@expo-google-fonts/nunito"
import {
  SpaceGrotesk_300Light as spaceGroteskLight,
  SpaceGrotesk_400Regular as spaceGroteskRegular,
  SpaceGrotesk_500Medium as spaceGroteskMedium,
  SpaceGrotesk_600SemiBold as spaceGroteskSemiBold,
  SpaceGrotesk_700Bold as spaceGroteskBold,
} from "@expo-google-fonts/space-grotesk"

/** Google Fonts the app loads. Instrument Serif and Manrope are named in theme.css. */
export const customFontsToLoad = {
  fredokaMedium,
  fredokaSemiBold,
  fredokaBold,
  nunitoRegular,
  nunitoSemiBold,
  nunitoExtraBold,
  instrumentSerif,
  manropeRegular,
  manropeMedium,
  manropeSemiBold,
  manropeBold,
  spaceGroteskLight,
  spaceGroteskRegular,
  spaceGroteskMedium,
  spaceGroteskSemiBold,
  spaceGroteskBold,
}

const fonts = {
  spaceGrotesk: {
    // Cross-platform Google font.
    light: "spaceGroteskLight",
    normal: "spaceGroteskRegular",
    medium: "spaceGroteskMedium",
    semiBold: "spaceGroteskSemiBold",
    bold: "spaceGroteskBold",
  },
  helveticaNeue: {
    // iOS only font.
    thin: "HelveticaNeue-Thin",
    light: "HelveticaNeue-Light",
    normal: "Helvetica Neue",
    medium: "HelveticaNeue-Medium",
  },
  courier: {
    // iOS only font.
    normal: "Courier",
  },
  sansSerif: {
    // Android only font.
    thin: "sans-serif-thin",
    light: "sans-serif-light",
    normal: "sans-serif",
    medium: "sans-serif-medium",
  },
  monospace: {
    // Android only font.
    normal: "monospace",
  },
}

export const typography = {
  /**
   * The fonts are available to use, but prefer using the semantic name.
   */
  fonts,
  /**
   * The primary font. Used in most places.
   */
  primary: fonts.spaceGrotesk,
  /**
   * An alternate font used for perhaps titles and stuff.
   */
  secondary: Platform.select({ ios: fonts.helveticaNeue, android: fonts.sansSerif }),
  /**
   * Lets get fancy with a monospace font!
   */
  code: Platform.select({ ios: fonts.courier, android: fonts.monospace }),
}
