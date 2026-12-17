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
  | "cherry"
  | "daisy"
  | "butterfly"
  | "strawberry"
  | "disco"
  | "moon"
  | "xoxo"
  | "goodTimes"
  | "lately"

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
  cherry: { label: "Cherries", aspect: 1, size: 0.16, color: "#D7263D" },
  daisy: { label: "Daisy", aspect: 1, size: 0.16, color: "#FFFFFF" },
  butterfly: { label: "Butterfly", aspect: 0.8, size: 0.18, color: "#9FB8E8" },
  strawberry: { label: "Strawberry", aspect: 1.1, size: 0.14, color: "#E5484D" },
  disco: { label: "Disco ball", aspect: 1.1, size: 0.18, color: "#C9CDD4" },
  moon: { label: "Moon", aspect: 1, size: 0.14, color: "#F2D98B" },
  xoxo: { label: "xoxo", aspect: 0.42, size: 0.26, color: "#E5536B" },
  goodTimes: { label: "good times", aspect: 0.3, size: 0.36, color: "#2B2622" },
  lately: { label: "lately", aspect: 0.36, size: 0.28, color: "#F2A7B8" },
}

export const STICKER_KINDS = Object.keys(STICKERS) as StickerKind[]
