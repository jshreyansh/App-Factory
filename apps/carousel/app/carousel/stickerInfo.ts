/**
 * Stickers are small drawings that sit on the canvas. Each is drawn in a 100 wide box,
 * `aspect` tall for every 1 wide, so it stays sharp at any size and on export.
 */
export type StickerKind =
  | "bow"
  | "heart"
  | "star"
  | "sparkle"
  | "flower"
  | "burst"
  | "smile"
  | "tape"
  | "squiggle"
  | "arrow"
  | "circle"

interface StickerInfo {
  label: string
  /** Height for every 1 of width */
  aspect: number
  /** Width when first added, in slide widths */
  size: number
  /** Default colour: "ink" follows the slide's text colour */
  color: string
}

export const STICKERS: Record<StickerKind, StickerInfo> = {
  bow: { label: "Bow", aspect: 0.8, size: 0.2, color: "#F2A7B8" },
  heart: { label: "Heart", aspect: 0.9, size: 0.16, color: "#E5536B" },
  star: { label: "Star", aspect: 1, size: 0.16, color: "#F2C14E" },
  sparkle: { label: "Sparkle", aspect: 1, size: 0.12, color: "ink" },
  flower: { label: "Flower", aspect: 1, size: 0.16, color: "#F4B6C2" },
  burst: { label: "Burst", aspect: 1, size: 0.2, color: "#F7D9A8" },
  smile: { label: "Smile", aspect: 1, size: 0.15, color: "#F2C14E" },
  tape: { label: "Tape", aspect: 0.32, size: 0.28, color: "#F5E6B8" },
  squiggle: { label: "Squiggle", aspect: 0.4, size: 0.3, color: "ink" },
  arrow: { label: "Arrow", aspect: 0.6, size: 0.26, color: "ink" },
  circle: { label: "Circle", aspect: 0.8, size: 0.3, color: "#E5536B" },
}

export const STICKER_KINDS = Object.keys(STICKERS) as StickerKind[]
