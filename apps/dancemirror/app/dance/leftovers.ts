/** The share renderer's black filler clip: tiny, kept in Caches and reused. */
export const FILLER = "mirrorstep-share-filler-1.mp4"

/** A file in Caches or tmp, which the app made for the moment and can delete once copied. */
export function isLeftoverUri(uri: string): boolean {
  const name = uri.split("?")[0].split("/").pop() ?? ""
  if (name === FILLER) return false
  const inCache = uri.includes("/Library/Caches/")
  const inTmp = uri.includes("/tmp/")
  return (inCache || inTmp) && (name.startsWith("mirrorstep-") || uri.includes("/ImagePicker/"))
}
