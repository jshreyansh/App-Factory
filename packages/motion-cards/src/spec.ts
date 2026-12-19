/**
 * A motion card spec: scenes played one after another, each a list of layers drawn back to
 * front on a 360 × 640 design frame (top-left origin). The native renderer draws it at
 * 1080 × 1920, 30 fps; the preview draws the same spec on screen.
 *
 * The renderer only knows the pieces below. Where things go and how they move is all here,
 * so a template can be added, changed or removed without a new build.
 */

/** How a value eases into a keyframe from the one before it. */
export type Ease = "linear" | "out" | "inOut" | "back"

/** Scene seconds `t`, value `v`. */
export type Key = { t: number; v: number; ease?: Ease }

/** A number, or keyframes: held before the first and after the last. */
export type Anim = number | Key[]

/** "#RRGGBB" or "#RRGGBBAA". */
export type Color = string

export type Box = { x: Anim; y: Anim; w: Anim; h: Anim }

export type Weight = "regular" | "medium" | "semibold" | "bold" | "heavy"

export type Span = {
  text?: string
  /** Shows this value, rounded, in place of `text`. */
  number?: Anim
  /** Shows the scene clock as "0:04" in place of `text`. */
  clock?: boolean
  size: number
  weight: Weight
  color: Color
  kern?: number
  /** Numbers that don't jump about as they count. */
  digits?: boolean
}

/** A rounded label sitting after a line of text, like "Best". */
export type Tag = Omit<Span, "number" | "clock"> & {
  text: string
  fill: Color
  padX: number
  padY: number
  radius: number
  gap: number
}

/** A rounded background behind a text, sized to it. */
export type Pill = {
  fill: Color
  padLeft: number
  padRight: number
  padY: number
  radius: number
  /** Fixed height, text centred. */
  height?: number
  /** The app icon before the text. */
  icon?: { size: number; radius: number; gap: number }
}

type Common = {
  /** Shown from this scene second. */
  from?: number
  /** Shown until this scene second. */
  until?: number
  opacity?: Anim
}

/**
 * One of the scene's clips. `box` is where the picture is laid out, `clip` the part that shows.
 * "fill" covers the box, "whole" shows all of the picture, "dancer" fills the box unless that
 * would cut the dancer off.
 */
export type VideoLayer = Common & {
  type: "video"
  clip: number
  box: Box
  clipBox?: Box
  fit: "fill" | "whole" | "dancer"
  zoom?: Anim
  /** A soft, dark copy of the picture where it doesn't reach the box's edges. */
  backdrop?: boolean
  /** Draw the clip's skeleton when the spec has one on. Defaults to true. */
  skeleton?: boolean
}

/** Frosted glass: blurs the pictures under it. Top level only, drawn above all videos. */
export type GlassLayer = Common & { type: "glass"; box: Box; radius?: number; blur?: number }

export type RectLayer = Common & {
  type: "rect"
  box: Box
  radius?: number
  fill?: Color
  stroke?: Color
  strokeWidth?: number
}

export type OvalLayer = Common & {
  type: "oval"
  box: Box
  fill?: Color
  stroke?: Color
  strokeWidth?: number
}

/** A tick mark drawn inside its box. */
export type CheckLayer = Common & { type: "check"; box: Box; color: Color; width: number }

/** `start` and `end` are fractions of the box. */
export type GradientLayer = Common & {
  type: "gradient"
  box: Box
  colors: Color[]
  start: [number, number]
  end: [number, number]
}

/** A soft round glow, fading out from its centre. */
export type GlowLayer = Common & { type: "glow"; x: number; y: number; radius: number; color: Color }

/**
 * A line of text at (x, y). `anchor` says which point of the text sits there: [0, 0] is its
 * top-left, [0.5, 0.5] its middle, [1, 0] its top-right. With `width` the text wraps; with
 * `fitWidth` it shrinks to fit, never below `minSize`.
 */
export type TextLayer = Common & {
  type: "text"
  x: Anim
  y: Anim
  anchor?: [number, number]
  spans: Span[]
  tags?: Tag[]
  pill?: Pill
  width?: number
  lineSpacing?: number
  /** Line height as a multiple of the biggest span's size. */
  lineHeight?: number
  fitWidth?: number
  minSize?: number
}

/** The app icon, or a picture file. */
export type ImageLayer = Common & { type: "image"; box: Box; source: "icon" | string; radius?: number }

/**
 * A line through points that draws in: `draw` 0..1 runs along the points, and each dot shows as
 * the line reaches it. One dot can turn into a bigger, coloured one from `highlight.at`.
 */
export type LineLayer = Common & {
  type: "line"
  points: [number, number][]
  draw: Anim
  color: Color
  width: number
  dot?: { radius: number; fill: Color; ring: Color; ringWidth: number }
  highlight?: { index: number; at: number; radius: number; fill: Color; scale: Anim }
}

/** Moves, scales (about `pivot`) and fades the layers inside it together. */
export type GroupLayer = Common & {
  type: "group"
  dx?: Anim
  dy?: Anim
  scale?: Anim
  pivot?: [number, number]
  layers: Layer[]
}

export type Layer =
  | VideoLayer
  | GlassLayer
  | RectLayer
  | OvalLayer
  | CheckLayer
  | GradientLayer
  | GlowLayer
  | TextLayer
  | ImageLayer
  | LineLayer
  | GroupLayer

export type Track = { times: number[]; frames: number[][] }
export type Bands = { times: number[]; bands: string[] }

export type Clip = {
  uri: string
  /** Source second the clip starts at. */
  start: number
  /** Source seconds per output second. */
  rate: number
  mirrored?: boolean
  poses?: Track
  bands?: Bands
  /** A still in place of video, like a song's cover. */
  posterUri?: string
  /** A song with no cover: a dark card with its title. */
  posterTitle?: string
}

export type Scene = {
  duration: number
  /** Shown when the template sits still in a list. */
  cover?: boolean
  background?: Color
  clips?: Clip[]
  /** Music from this second of `audioUri`, or silence. */
  audioStart?: number
  audioRate?: number
  layers: Layer[]
}

export type MotionSpec = {
  version: 3
  iconUri?: string
  audioUri?: string
  /** "off", "plain" or "colors". */
  skeleton: "off" | "plain" | "colors"
  scenes: Scene[]
}

/** The design frame every spec is laid out on. */
export const FRAME = { w: 360, h: 640 } as const
