import { memo } from "react"
import Svg, { Circle, Ellipse, Path, Polygon } from "react-native-svg"

import { STICKERS, type StickerKind } from "./stickerInfo"

export { STICKERS, STICKER_KINDS, type StickerKind } from "./stickerInfo"

/** Points of an n-pointed star in a 100 box. */
function starPoints(points: number, inner: number): string {
  return Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 === 0 ? 50 : 50 * inner
    const a = (Math.PI * i) / points - Math.PI / 2
    return `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`
  }).join(" ")
}

const STAR = starPoints(5, 0.45)
const BURST = starPoints(12, 0.74)

/** Darker shade of a #rrggbb colour, for details drawn on top of a sticker. */
function shade(hex: string, amount = 0.35): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = (s: number) => Math.round(((n >> s) & 255) * (1 - amount))
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")
}

/** Draws one sticker, `width` points wide, in the colour given. */
export const StickerArt = memo(function StickerArt({
  kind,
  width,
  color,
}: {
  kind: StickerKind
  width: number
  color: string
}) {
  const { aspect } = STICKERS[kind]
  const height = width * aspect
  const box = `0 0 100 ${100 * aspect}`
  const line = { stroke: color, strokeLinecap: "round" as const, strokeLinejoin: "round" as const }

  return (
    <Svg width={width} height={height} viewBox={box}>
      {kind === "bow" ? (
        <>
          <Path d="M46 36 L28 76 L38 70 L45 79 L52 38Z" fill={color} />
          <Path d="M54 36 L72 76 L62 70 L55 79 L48 38Z" fill={color} />
          <Path d="M48 30 C30 2 2 8 6 28 C10 46 34 42 48 35Z" fill={color} />
          <Path d="M52 30 C70 2 98 8 94 28 C90 46 66 42 52 35Z" fill={color} />
          <Path
            d="M44 24 C34 16 20 16 18 26"
            fill="none"
            {...line}
            stroke={shade(color, 0.18)}
            strokeWidth={2.5}
          />
          <Path
            d="M56 24 C66 16 80 16 82 26"
            fill="none"
            {...line}
            stroke={shade(color, 0.18)}
            strokeWidth={2.5}
          />
          <Ellipse cx={50} cy={32} rx={8} ry={9} fill={shade(color, 0.12)} />
        </>
      ) : null}
      {kind === "heart" ? (
        <Path
          d="M50 88 C20 66 2 48 2 28 C2 13 14 2 28 2 C38 2 46 8 50 16 C54 8 62 2 72 2 C86 2 98 13 98 28 C98 48 80 66 50 88Z"
          fill={color}
        />
      ) : null}
      {kind === "star" ? <Polygon points={STAR} fill={color} /> : null}
      {kind === "burst" ? <Polygon points={BURST} fill={color} /> : null}
      {kind === "sparkle" ? (
        <Path
          d="M50 0 C54 36 64 46 100 50 C64 54 54 64 50 100 C46 64 36 54 0 50 C36 46 46 36 50 0Z"
          fill={color}
        />
      ) : null}
      {kind === "flower" ? (
        <>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (Math.PI * 2 * i) / 5 - Math.PI / 2
            return (
              <Circle
                key={i}
                cx={50 + 26 * Math.cos(a)}
                cy={50 + 26 * Math.sin(a)}
                r={22}
                fill={color}
              />
            )
          })}
          <Circle cx={50} cy={50} r={14} fill="#F2C14E" />
        </>
      ) : null}
      {kind === "smile" ? (
        <>
          <Circle cx={50} cy={50} r={48} fill={color} />
          <Ellipse cx={36} cy={40} rx={5} ry={8} fill="#3A2E24" />
          <Ellipse cx={64} cy={40} rx={5} ry={8} fill="#3A2E24" />
          <Path
            d="M30 60 C40 76 60 76 70 60"
            fill="none"
            stroke="#3A2E24"
            strokeWidth={6}
            strokeLinecap="round"
          />
        </>
      ) : null}
      {kind === "tape" ? (
        <Path
          d="M3 2 L97 0 L100 6 L96 11 L100 17 L96 23 L100 29 L97 32 L3 30 L0 25 L4 19 L0 13 L4 7 Z"
          fill={color}
          opacity={0.85}
        />
      ) : null}
      {kind === "squiggle" ? (
        <Path
          d="M4 22 C14 4 24 4 30 20 S46 36 54 20 S70 4 78 20 S92 36 96 18"
          fill="none"
          {...line}
          strokeWidth={6}
        />
      ) : null}
      {kind === "arrow" ? (
        <>
          <Path d="M6 48 C30 12 60 8 88 22" fill="none" {...line} strokeWidth={5} />
          <Path d="M72 10 L89 22 L70 32" fill="none" {...line} strokeWidth={5} />
        </>
      ) : null}
      {kind === "circle" ? (
        <Path
          d="M60 8 C26 4 4 22 6 42 C8 64 36 76 62 72 C86 68 98 50 94 32 C90 14 70 6 44 11"
          fill="none"
          {...line}
          strokeWidth={4}
        />
      ) : null}
    </Svg>
  )
})
