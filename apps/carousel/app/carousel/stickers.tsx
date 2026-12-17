import { memo } from "react"
import Svg, { Circle, Ellipse, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg"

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
const INK = "#2B2622"
const CREAM = "#FFF8EC"

/** Word stickers: a soft label with hand-written words on it. */
const WORDS: Partial<Record<StickerKind, { text: string; family: string; size: number }>> = {
  xoxo: { text: "xoxo", family: "caveatSemiBold", size: 30 },
  goodTimes: { text: "good times", family: "dmSerifDisplay", size: 17 },
  lately: { text: "lately", family: "pacifico", size: 18 },
}

/** Whether a #rrggbb colour is light, so words on it should be dark. */
function isLight(hex: string): boolean {
  if (!hex.startsWith("#") || hex.length !== 7) return true
  const n = parseInt(hex.slice(1), 16)
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 150
}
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
  // Previews can measure at zero or below before layout settles; draw nothing until then.
  if (!(width > 0)) return null
  const height = width * aspect
  const box = `0 0 100 ${100 * aspect}`
  const words = WORDS[kind]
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
      {kind === "cherry" ? (
        <>
          <Path
            d="M30 66 C34 40 44 22 62 8"
            fill="none"
            {...line}
            stroke="#4E7D3A"
            strokeWidth={4}
          />
          <Path
            d="M70 62 C68 40 64 22 62 8"
            fill="none"
            {...line}
            stroke="#4E7D3A"
            strokeWidth={4}
          />
          <Path d="M62 8 C72 2 86 6 90 14 C80 18 70 16 62 8Z" fill="#6FA34F" />
          <Circle cx={28} cy={74} r={20} fill={color} />
          <Circle cx={72} cy={72} r={20} fill={color} />
          <Ellipse cx={21} cy={68} rx={4} ry={6} fill={CREAM} opacity={0.6} />
          <Ellipse cx={65} cy={66} rx={4} ry={6} fill={CREAM} opacity={0.6} />
        </>
      ) : null}
      {kind === "daisy" ? (
        <>
          {Array.from({ length: 10 }, (_, i) => (
            <Ellipse
              key={i}
              cx={50}
              cy={24}
              rx={9}
              ry={22}
              fill={color}
              stroke={shade(isLight(color) ? "#D8D2C6" : color, 0.1)}
              strokeWidth={1.5}
              transform={`rotate(${i * 36} 50 50)`}
            />
          ))}
          <Circle cx={50} cy={50} r={14} fill="#F2B53C" />
        </>
      ) : null}
      {kind === "butterfly" ? (
        <>
          <Path d="M48 38 C36 6 6 2 4 18 C2 34 22 42 48 44Z" fill={color} />
          <Path d="M52 38 C64 6 94 2 96 18 C98 34 78 42 52 44Z" fill={color} />
          <Path d="M48 46 C30 46 14 56 18 68 C22 78 40 70 48 52Z" fill={shade(color, 0.15)} />
          <Path d="M52 46 C70 46 86 56 82 68 C78 78 60 70 52 52Z" fill={shade(color, 0.15)} />
          <Circle cx={22} cy={20} r={5} fill={CREAM} opacity={0.7} />
          <Circle cx={78} cy={20} r={5} fill={CREAM} opacity={0.7} />
          <Ellipse cx={50} cy={46} rx={4} ry={18} fill={INK} />
          <Path
            d="M48 30 C44 20 40 14 34 10"
            fill="none"
            stroke={INK}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Path
            d="M52 30 C56 20 60 14 66 10"
            fill="none"
            stroke={INK}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </>
      ) : null}
      {kind === "strawberry" ? (
        <>
          <Path
            d="M50 106 C24 92 6 66 10 44 C14 26 34 22 50 28 C66 22 86 26 90 44 C94 66 76 92 50 106Z"
            fill={color}
          />
          {[
            [32, 48],
            [50, 44],
            [68, 48],
            [40, 64],
            [60, 64],
            [50, 82],
            [30, 70],
            [70, 70],
          ].map(([x, y]) => (
            <Ellipse key={`${x}-${y}`} cx={x} cy={y} rx={2.2} ry={3.4} fill="#F7E3A1" />
          ))}
          <Path d="M50 30 L36 18 L46 22 L42 8 L52 20 L60 8 L58 22 L68 16 L56 30Z" fill="#4E9A43" />
        </>
      ) : null}
      {kind === "disco" ? (
        <>
          <Line x1={50} y1={0} x2={50} y2={14} stroke={INK} strokeWidth={2} />
          <Circle cx={50} cy={60} r={46} fill={color} />
          {Array.from({ length: 9 }, (_, row) =>
            Array.from({ length: 9 }, (_, col) => {
              const x = 14 + col * 9
              const y = 24 + row * 9
              if ((x + 4 - 50) ** 2 + (y + 4 - 60) ** 2 > 40 * 40) return null
              const lit = (row * 3 + col * 7) % 5
              return (
                <Rect
                  key={`${row}-${col}`}
                  x={x}
                  y={y}
                  width={8}
                  height={8}
                  rx={1}
                  fill={lit === 0 ? CREAM : shade(color, lit * 0.08)}
                />
              )
            }),
          )}
          <Path d="M84 24 L87 31 L94 34 L87 37 L84 44 L81 37 L74 34 L81 31Z" fill={CREAM} />
        </>
      ) : null}
      {kind === "moon" ? (
        <Path
          d="M66 6 C34 8 10 30 10 58 C10 82 30 98 56 96 C76 94 90 82 96 66 C84 76 66 78 52 70 C36 60 32 40 40 24 C46 14 56 8 66 6Z"
          fill={color}
        />
      ) : null}
      {words ? (
        <>
          <Rect
            x={2}
            y={2}
            width={96}
            height={100 * aspect - 4}
            rx={(100 * aspect - 4) / 2}
            fill={color}
          />
          <SvgText
            x={50}
            y={(100 * aspect) / 2 + words.size * 0.34}
            fontSize={words.size}
            fontFamily={words.family}
            fill={isLight(color) ? INK : CREAM}
            textAnchor="middle"
          >
            {words.text}
          </SvgText>
        </>
      ) : null}
    </Svg>
  )
})
