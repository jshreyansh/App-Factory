import { Alert } from "react-native"
import * as ImagePicker from "expo-image-picker"
import { captureError } from "@app-factory/telemetry"

import type { PhotoSource } from "./project"

/** Shown under "Adding your photos" while the picked photos copy in. */
export const PICK_DETAIL = "Photos saved in iCloud can take a little longer."

/**
 * Opens the system photo picker. On iOS this needs no photo-library permission,
 * because the user only shares the photos they pick.
 *
 * If iOS can't hand over a picked photo (most often one kept only in iCloud while the
 * phone is offline), the picker throws for the whole pick. We tell the user and
 * return nothing, instead of the picker closing with no sign of what went wrong.
 */
export async function pickPhotos(limit: number): Promise<PhotoSource[]> {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: limit > 1,
      selectionLimit: limit,
      orderedSelection: true,
      quality: 1,
    })
    if (result.canceled) return []
    return result.assets.map((a) => ({ uri: a.uri }))
  } catch (error) {
    captureError(error, { where: "pickPhotos", limit })
    Alert.alert(
      "Couldn't open a photo",
      "One of those photos didn't load. If it's stored in iCloud, check your connection and try again, or pick other photos.",
    )
    return []
  }
}
