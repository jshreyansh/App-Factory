import * as ImagePicker from "expo-image-picker"

import type { PhotoSource } from "./project"

/**
 * Opens the system photo picker. On iOS this needs no photo-library permission,
 * because the user only shares the photos they pick.
 */
export async function pickPhotos(limit: number): Promise<PhotoSource[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    orderedSelection: true,
    quality: 1,
  })
  if (result.canceled) return []
  return result.assets.map((a) => ({ uri: a.uri }))
}
