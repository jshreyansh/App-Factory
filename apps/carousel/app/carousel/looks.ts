/**
 * Looks are photo filters made of colour layers that blend onto the photo, so they need no
 * image processing and stay sharp on export. Each layer's strength is scaled by the
 * intensity the user picks.
 */

export type BlendMode =
  | "multiply"
  | "screen"
  | "overlay"
  | "darken"
  | "lighten"
  | "soft-light"
  | "hard-light"
  | "saturation"
  | "color"

export interface LookLayer {
  color: string
  blend: BlendMode
  /** Strength at full intensity, 0 to 1 */
  opacity: number
}

export interface Look {
  id: string
  label: string
  group: LookGroup
  pro: boolean
  layers: LookLayer[]
  /** Film grain strength at full intensity */
  grain?: number
  /** Dark corners at full intensity */
  vignette?: number
  /** A warm light leak from one side, at full intensity */
  leak?: number
}

export type LookGroup = "Everyday" | "Film" | "Mono" | "Mood"

export const LOOK_GROUPS: LookGroup[] = ["Everyday", "Film", "Mono", "Mood"]

/** Takes all the colour out: a grey layer blended by saturation. */
const desaturate = (opacity: number): LookLayer => ({
  color: "#808080",
  blend: "saturation",
  opacity,
})

/** Lifts the blacks to a colour, for a faded print. */
const lift = (color: string, opacity: number): LookLayer => ({ color, blend: "lighten", opacity })

export const LOOKS: Look[] = [
  { id: "original", label: "Original", group: "Everyday", pro: false, layers: [] },
  {
    id: "warm",
    label: "Warm",
    group: "Everyday",
    pro: false,
    layers: [
      { color: "#FF9B42", blend: "soft-light", opacity: 0.45 },
      { color: "#FFE9C7", blend: "multiply", opacity: 0.12 },
    ],
  },
  {
    id: "soft",
    label: "Soft",
    group: "Everyday",
    pro: false,
    layers: [
      lift("#2E2A33", 0.8),
      { color: "#F7D6E2", blend: "screen", opacity: 0.16 },
      desaturate(0.15),
    ],
  },
  {
    id: "crisp",
    label: "Crisp",
    group: "Everyday",
    pro: false,
    layers: [
      { color: "#000000", blend: "soft-light", opacity: 0.22 },
      { color: "#7FB3FF", blend: "soft-light", opacity: 0.12 },
    ],
  },
  {
    id: "cool",
    label: "Cool",
    group: "Everyday",
    pro: true,
    layers: [
      { color: "#3F7FD9", blend: "soft-light", opacity: 0.4 },
      { color: "#E3EEFF", blend: "multiply", opacity: 0.12 },
    ],
  },
  {
    id: "film98",
    label: "Film 98",
    group: "Film",
    pro: false,
    layers: [
      lift("#28323A", 0.85),
      { color: "#F2A15A", blend: "soft-light", opacity: 0.35 },
      { color: "#E4F0D6", blend: "multiply", opacity: 0.22 },
    ],
    grain: 0.22,
  },
  {
    id: "golden",
    label: "Golden hour",
    group: "Film",
    pro: true,
    layers: [
      { color: "#FFB347", blend: "overlay", opacity: 0.3 },
      { color: "#FFE3AE", blend: "multiply", opacity: 0.2 },
    ],
    grain: 0.12,
    leak: 0.45,
  },
  {
    id: "disposable",
    label: "Disposable",
    group: "Film",
    pro: true,
    layers: [
      { color: "#FFF1D2", blend: "soft-light", opacity: 0.5 },
      { color: "#FF7A3D", blend: "soft-light", opacity: 0.22 },
      lift("#1E2A2A", 0.7),
    ],
    grain: 0.3,
    vignette: 0.45,
  },
  {
    id: "matte",
    label: "Matte",
    group: "Film",
    pro: true,
    layers: [lift("#45403C", 0.9), desaturate(0.3)],
    grain: 0.1,
  },
  {
    id: "mono",
    label: "Mono",
    group: "Mono",
    pro: false,
    layers: [desaturate(1)],
  },
  {
    id: "noir",
    label: "Noir",
    group: "Mono",
    pro: true,
    layers: [desaturate(1), { color: "#000000", blend: "soft-light", opacity: 0.45 }],
    grain: 0.18,
    vignette: 0.5,
  },
  {
    id: "sepia",
    label: "Sepia",
    group: "Mono",
    pro: true,
    layers: [
      desaturate(1),
      { color: "#A8743E", blend: "color", opacity: 0.5 },
      lift("#2A2019", 0.7),
    ],
    grain: 0.15,
  },
  {
    id: "pastel",
    label: "Pastel",
    group: "Mood",
    pro: false,
    layers: [
      lift("#5A4D62", 0.6),
      { color: "#FFD6E8", blend: "screen", opacity: 0.2 },
      desaturate(0.3),
    ],
  },
  {
    id: "dusk",
    label: "Dusk",
    group: "Mood",
    pro: true,
    layers: [
      { color: "#7A4FD6", blend: "soft-light", opacity: 0.35 },
      { color: "#FF8FB0", blend: "soft-light", opacity: 0.25 },
    ],
    vignette: 0.3,
  },
  {
    id: "leak",
    label: "Light leak",
    group: "Mood",
    pro: true,
    layers: [{ color: "#FFB066", blend: "soft-light", opacity: 0.2 }],
    leak: 0.7,
    grain: 0.12,
  },
]

export const DEFAULT_LOOK = { id: "original", intensity: 1 }

export interface LookChoice {
  id: string
  /** 0 to 1 */
  intensity: number
}

export function getLook(id: string): Look {
  return LOOKS.find((l) => l.id === id) ?? LOOKS[0]
}

/** The layers to draw for a look at an intensity, leaving out any too faint to see. */
export function lookLayers(choice: LookChoice): LookLayer[] {
  const t = Math.min(Math.max(choice.intensity, 0), 1)
  return getLook(choice.id)
    .layers.map((l) => ({ ...l, opacity: l.opacity * t }))
    .filter((l) => l.opacity > 0.01)
}

export function isProLook(id: string): boolean {
  return getLook(id).pro
}
