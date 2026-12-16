import { Linking, Platform } from "react-native"
import * as MediaLibrary from "expo-media-library"

export type SaveResult = "saved" | "denied" | "unsupported"

/**
 * Saves the rendered slides to Photos, slide 1 first, so they sit in order when the user
 * picks them in Instagram. Asks only for add-only access.
 */
export async function saveSlides(uris: string[]): Promise<SaveResult> {
  if (Platform.OS === "web") return "unsupported"
  const permission = await MediaLibrary.requestPermissionsAsync(true)
  if (!permission.granted) return "denied"
  for (const uri of uris) {
    await MediaLibrary.saveToLibraryAsync(uri)
  }
  return "saved"
}

/** Opens Instagram if it's installed, otherwise its website. */
export async function openInstagram(): Promise<void> {
  try {
    await Linking.openURL("instagram://app")
  } catch {
    await Linking.openURL("https://www.instagram.com/")
  }
}
