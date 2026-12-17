import { Linking, Platform } from "react-native"
import * as MediaLibrary from "expo-media-library"
import * as Sharing from "expo-sharing"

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

/**
 * Opens the share sheet with one image. Instagram shows up there, and offers Stories,
 * Feed or a message, so this works without any Instagram developer account.
 */
export async function shareImage(uri: string, title: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false
  await Sharing.shareAsync(uri, { mimeType: "image/jpeg", UTI: "public.jpeg", dialogTitle: title })
  return true
}
