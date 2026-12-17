// TODO: write documentation about fonts and typography along with guides on how to add custom fonts in own
// markdown file and add links from here

import { Platform } from "react-native"
// Text fonts for slides. Each import names one weight, so only that file is bundled.
import { AbrilFatface_400Regular as abrilFatface } from "@expo-google-fonts/abril-fatface/400Regular"
import { ArchivoBlack_400Regular as archivoBlack } from "@expo-google-fonts/archivo-black/400Regular"
import { BebasNeue_400Regular as bebasNeue } from "@expo-google-fonts/bebas-neue/400Regular"
import { Caveat_600SemiBold as caveatSemiBold } from "@expo-google-fonts/caveat/600SemiBold"
import { DancingScript_600SemiBold as dancingScriptSemiBold } from "@expo-google-fonts/dancing-script/600SemiBold"
import { DMSerifDisplay_400Regular as dmSerifDisplay } from "@expo-google-fonts/dm-serif-display"
import { Fraunces_600SemiBold as frauncesSemiBold } from "@expo-google-fonts/fraunces/600SemiBold"
import { HomemadeApple_400Regular as homemadeApple } from "@expo-google-fonts/homemade-apple/400Regular"
import { IBMPlexMono_500Medium as plexMonoMedium } from "@expo-google-fonts/ibm-plex-mono/500Medium"
import { InstrumentSerif_400Regular as instrumentSerif } from "@expo-google-fonts/instrument-serif"
import { Inter_500Medium as interMedium } from "@expo-google-fonts/inter/500Medium"
import { Inter_800ExtraBold as interExtraBold } from "@expo-google-fonts/inter/800ExtraBold"
import {
  Manrope_400Regular as manropeRegular,
  Manrope_500Medium as manropeMedium,
  Manrope_600SemiBold as manropeSemiBold,
  Manrope_700Bold as manropeBold,
} from "@expo-google-fonts/manrope"
import { Pacifico_400Regular as pacifico } from "@expo-google-fonts/pacifico/400Regular"
import { PlayfairDisplay_400Regular_Italic as playfairItalic } from "@expo-google-fonts/playfair-display/400Regular_Italic"
import {
  SpaceGrotesk_300Light as spaceGroteskLight,
  SpaceGrotesk_400Regular as spaceGroteskRegular,
  SpaceGrotesk_500Medium as spaceGroteskMedium,
  SpaceGrotesk_600SemiBold as spaceGroteskSemiBold,
  SpaceGrotesk_700Bold as spaceGroteskBold,
} from "@expo-google-fonts/space-grotesk"
import { SpaceMono_400Regular as spaceMono } from "@expo-google-fonts/space-mono/400Regular"

/**
 * Google Fonts the app loads. Instrument Serif and Manrope are the interface fonts
 * (named in theme.css); DM Serif Display and Space Grotesk are drawn inside the templates.
 */
export const customFontsToLoad = {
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
  dmSerifDisplay,
  abrilFatface,
  archivoBlack,
  bebasNeue,
  caveatSemiBold,
  dancingScriptSemiBold,
  frauncesSemiBold,
  homemadeApple,
  plexMonoMedium,
  interMedium,
  interExtraBold,
  pacifico,
  playfairItalic,
  spaceMono,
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
