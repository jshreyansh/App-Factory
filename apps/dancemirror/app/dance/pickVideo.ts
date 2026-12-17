import { Asset } from "expo-asset"
import * as DocumentPicker from "expo-document-picker"
import * as ImagePicker from "expo-image-picker"

import MirrorStudio from "../../modules/mirror-studio"

export type PickedVideo = {
  uri: string
  duration: number | null
  name?: string
  /** Music file: a poster shows in place of the video. */
  kind?: "video" | "audio"
  artist?: string
  /** Cover art read from the music file (a temporary file until the session copies it). */
  posterUri?: string
}

/** True on builds that can open music files (build 3 and later). */
export const canPickMusic = MirrorStudio !== null

/**
 * Opens Files for one song (MP3, M4A, WAV, AAC). Reads its title, artist, length and cover art on
 * the phone.
 */
export async function pickReferenceAudio(): Promise<PickedVideo | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["audio/*", "public.audio"],
    copyToCacheDirectory: true,
    multiple: false,
  })
  if (result.canceled || result.assets.length === 0) return null
  const a = result.assets[0]
  const fileName = a.name?.replace(/\.[a-z0-9]+$/i, "")
  const picked: PickedVideo = { uri: a.uri, duration: null, name: fileName, kind: "audio" }
  if (!MirrorStudio) return picked
  try {
    const info = await MirrorStudio.readMediaInfoAsync(a.uri)
    if (!info.hasAudio) throw new Error("no_audio")
    return {
      ...picked,
      duration: info.duration > 0 ? info.duration : null,
      name: info.title || fileName,
      artist: info.artist,
      posterUri: info.artworkUri,
    }
  } catch (e) {
    if (e instanceof Error && e.message === "no_audio") throw e
    return picked
  }
}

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
  if (/no_audio/.test(raw)) {
    return "This file has no sound we can play. Try an MP3, M4A or WAV."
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
