import { Asset } from "expo-asset"
import * as ImagePicker from "expo-image-picker"

export type PickedVideo = { uri: string; duration: number | null; name?: string }

/**
 * Opens the system photo picker for one video. On iOS this needs no photo-library permission,
 * because the user only shares the video they pick.
 */
export async function pickReferenceVideo(): Promise<PickedVideo | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["videos"],
    allowsMultipleSelection: false,
    quality: 1,
    // Videos kept in iCloud aren't on the phone until they are downloaded. Without this the picker
    // fails with PHPhotosErrorDomain 3164 ("network access required").
    shouldDownloadFromNetwork: true,
  })
  if (result.canceled || result.assets.length === 0) return null
  const a = result.assets[0]
  return {
    uri: a.uri,
    duration: a.duration ? a.duration / 1000 : null,
    name: a.fileName ?? undefined,
  }
}

/** Turns a picker error into words a dancer can act on. */
export function pickErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e ?? "")
  if (/3164|network access|offline|internet/i.test(raw)) {
    return "This video is stored in iCloud and couldn't download. Check your connection and try again."
  }
  if (/3169|3300|3302|PHPhotosErrorDomain/i.test(raw)) {
    return "Photos couldn't hand over this video. Try again, or pick another one."
  }
  return "Try another video."
}

/** The bundled sample: a generated beat clip made for this app (see assets/samples/SOURCES.md). */
export async function loadSampleVideo(): Promise<PickedVideo> {
  const asset = Asset.fromModule(require("@assets/samples/sample-beat.mp4"))
  await asset.downloadAsync()
  return { uri: asset.localUri ?? asset.uri, duration: 32, name: "Sample beat" }
}
