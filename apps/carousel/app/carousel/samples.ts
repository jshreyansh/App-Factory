import type { PhotoSource } from "./project"

/**
 * Bundled photos for "Try with sample photos" and for template previews. Where each one came
 * from is in assets/samples/SOURCES.md.
 */
export const samplePhotos: PhotoSource[] = [
  require("../../assets/samples/sample-1.jpg"),
  require("../../assets/samples/sample-2.jpg"),
  require("../../assets/samples/sample-3.jpg"),
  require("../../assets/samples/sample-4.jpg"),
  require("../../assets/samples/sample-5.jpg"),
  require("../../assets/samples/sample-6.jpg"),
  require("../../assets/samples/sample-7.jpg"),
]
