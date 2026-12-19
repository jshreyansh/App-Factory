/* eslint-disable react-native/no-inline-styles -- every layer is placed by its spec */
/**
 * Draws a motion card scene on screen at a scene second: the same layers the phone renders to
 * video, so the preview matches the saved file. Videos are drawn by the caller.
 */
import { Fragment, type ReactNode } from "react"
// eslint-disable-next-line no-restricted-imports -- spans need exact sizes, not the app's text styles
import { Image, Text, View, type ImageSourcePropType, type TextStyle } from "react-native"
import { BlurView } from "expo-blur"
import {
  FRAME,
  boxAt,
  clamp,
  clockText,
  lineAt,
  valueAt,
  visibleAt,
  type Clip,
  type Layer,
  type Scene,
  type Span,
  type TextLayer,
  type VideoLayer,
  type Weight,
} from "@app-factory/motion-cards"
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg"

const WEIGHTS: Record<Weight, TextStyle["fontWeight"]> = {
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
  heavy: "800",
}

/** Room for a text to grow into either side of its anchor. */
const ROOM = 2400

export type DrawVideo = (
  layer: VideoLayer,
  clip: Clip | undefined,
  fit: "cover" | "contain",
) => ReactNode

export function MotionScene({
  scene,
  t,
  width,
  icon,
  video,
}: {
  scene: Scene
  t: number
  width: number
  icon: ImageSourcePropType
  video: DrawVideo
}) {
  const u = width / FRAME.w
  return (
    <View style={{ flex: 1, backgroundColor: scene.background ?? "#000000", overflow: "hidden" }}>
      {scene.layers.map((layer, i) => (
        <Fragment key={layerKeys(scene.layers)[i]}>
          {draw(layer, { scene, t, u, icon, video })}
        </Fragment>
      ))}
    </View>
  )
}

/**
 * Keys that stay put when a setting adds or removes layers around a video (like the shading on
 * zoomed-in panes), so the video players stay mounted instead of being torn down and rebuilt.
 */
const keyCache = new WeakMap<Layer[], string[]>()
function layerKeys(layers: Layer[]): string[] {
  const hit = keyCache.get(layers)
  if (hit) return hit
  const seen = new Map<string, number>()
  const keys = layers.map((l) => {
    const base = l.type === "video" ? `video-${l.clip}` : l.type
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return `${base}-${n}`
  })
  keyCache.set(layers, keys)
  return keys
}

type Ctx = { scene: Scene; t: number; u: number; icon: ImageSourcePropType; video: DrawVideo }

function draw(layer: Layer, c: Ctx): ReactNode {
  const { t, u } = c
  const hidden = !visibleAt(layer, t) || clamp(valueAt(layer.opacity, t, 1)) <= 0.001
  // A video stays mounted while it's hidden, so its player isn't detached and re-attached.
  if (hidden && layer.type !== "video") return null
  const opacity = hidden ? 0 : clamp(valueAt(layer.opacity, t, 1))
  switch (layer.type) {
    case "group": {
      const dx = valueAt(layer.dx, t) * u
      const dy = valueAt(layer.dy, t) * u
      const k = valueAt(layer.scale, t, 1)
      if (k <= 0.001) return null
      const [px, py] = layer.pivot ?? [FRAME.w / 2, FRAME.h / 2]
      const ox = (px - FRAME.w / 2) * u
      const oy = (py - FRAME.h / 2) * u
      return (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: FRAME.w * u,
            height: FRAME.h * u,
            opacity,
            transform: [
              { translateX: dx + ox },
              { translateY: dy + oy },
              { scale: k },
              { translateX: -ox },
              { translateY: -oy },
            ],
          }}
        >
          {layer.layers.map((l, i) => (
            <Fragment key={i}>{draw(l, c)}</Fragment>
          ))}
        </View>
      )
    }
    case "video": {
      const b = boxAt(layer.box, t)
      const v = layer.clipBox ? boxAt(layer.clipBox, t) : b
      const shown = !hidden && v.w >= 0.5 && v.h >= 0.5
      const zoom = valueAt(layer.zoom, t, 1)
      const fit = layer.fit === "whole" ? "contain" : "cover"
      return (
        <View
          style={{
            position: "absolute",
            left: v.x * u,
            top: v.y * u,
            width: Math.max(0, v.w * u),
            height: Math.max(0, v.h * u),
            overflow: "hidden",
            opacity: shown ? opacity : 0,
          }}
        >
          <View
            style={{
              position: "absolute",
              left: (b.x - v.x) * u,
              top: (b.y - v.y) * u,
              width: b.w * u,
              height: b.h * u,
              transform: [{ scale: zoom }],
            }}
          >
            {c.video(layer, c.scene.clips?.[layer.clip], fit)}
          </View>
        </View>
      )
    }
    case "glass": {
      const b = boxAt(layer.box, t)
      return (
        <BlurView
          intensity={40}
          tint="dark"
          style={{
            position: "absolute",
            left: b.x * u,
            top: b.y * u,
            width: b.w * u,
            height: b.h * u,
            borderRadius: (layer.radius ?? 0) * u,
            overflow: "hidden",
            opacity,
          }}
        />
      )
    }
    case "rect":
    case "oval": {
      const b = boxAt(layer.box, t)
      if (b.w <= 0 || b.h <= 0) return null
      const radius = layer.type === "oval" ? Math.min(b.w, b.h) / 2 : (layer.radius ?? 0)
      return (
        <View
          style={{
            position: "absolute",
            left: b.x * u,
            top: b.y * u,
            width: b.w * u,
            height: b.h * u,
            borderRadius: radius * u,
            backgroundColor: layer.fill,
            borderColor: layer.stroke,
            borderWidth: layer.stroke ? (layer.strokeWidth ?? 1) * u : 0,
            opacity,
          }}
        />
      )
    }
    case "check": {
      const b = boxAt(layer.box, t)
      const k = b.w / 42
      const mx = b.w / 2
      const my = b.h / 2
      const d = `M ${mx - 9 * k} ${my + k} L ${mx - 2.5 * k} ${my + 7 * k} L ${mx + 10 * k} ${my - 7 * k}`
      return (
        <Svg
          style={{ position: "absolute", left: b.x * u, top: b.y * u, opacity }}
          width={b.w * u}
          height={b.h * u}
          viewBox={`0 0 ${b.w} ${b.h}`}
        >
          <Path
            d={d}
            stroke={layer.color}
            strokeWidth={layer.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      )
    }
    case "gradient": {
      const b = boxAt(layer.box, t)
      const n = Math.max(1, layer.colors.length - 1)
      return (
        <Svg
          style={{ position: "absolute", left: b.x * u, top: b.y * u, opacity }}
          width={b.w * u}
          height={b.h * u}
        >
          <Defs>
            <LinearGradient
              id="g"
              x1={layer.start[0]}
              y1={layer.start[1]}
              x2={layer.end[0]}
              y2={layer.end[1]}
            >
              {layer.colors.map((col, i) => (
                <Stop
                  key={i}
                  offset={i / n}
                  stopColor={col.slice(0, 7)}
                  stopOpacity={hexAlpha(col)}
                />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width="100%" height="100%" fill="url(#g)" />
        </Svg>
      )
    }
    case "glow":
      return (
        <Svg
          style={{
            position: "absolute",
            left: (layer.x - layer.radius) * u,
            top: (layer.y - layer.radius) * u,
            opacity,
          }}
          width={layer.radius * 2 * u}
          height={layer.radius * 2 * u}
        >
          <Defs>
            <RadialGradient id="r" cx="50%" cy="50%" r="50%">
              <Stop
                offset={0}
                stopColor={layer.color.slice(0, 7)}
                stopOpacity={hexAlpha(layer.color)}
              />
              <Stop offset={1} stopColor={layer.color.slice(0, 7)} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="50%" cy="50%" r="50%" fill="url(#r)" />
        </Svg>
      )
    case "image": {
      const b = boxAt(layer.box, t)
      return (
        <Image
          source={layer.source === "icon" ? c.icon : { uri: layer.source }}
          style={{
            position: "absolute",
            left: b.x * u,
            top: b.y * u,
            width: b.w * u,
            height: b.h * u,
            borderRadius: (layer.radius ?? 0) * u,
            opacity,
          }}
        />
      )
    }
    case "line": {
      const { path, dots } = lineAt(layer, t)
      return (
        <Svg
          style={{ position: "absolute", left: 0, top: 0, opacity }}
          width={FRAME.w * u}
          height={FRAME.h * u}
          viewBox={`0 0 ${FRAME.w} ${FRAME.h}`}
        >
          {path.length > 1 ? (
            <Path
              d={path.map(([x, y], i) => `${i ? "L" : "M"} ${x} ${y}`).join(" ")}
              stroke={layer.color}
              strokeWidth={layer.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : null}
          {dots.map((d, i) => (
            <Circle
              key={i}
              cx={d.x}
              cy={d.y}
              r={d.r}
              fill={d.fill}
              stroke={d.ring}
              strokeWidth={d.ring ? (layer.dot?.ringWidth ?? 2) : 0}
            />
          ))}
        </Svg>
      )
    }
    case "text":
      return <TextView layer={layer} c={c} opacity={opacity} />
  }
}

function hexAlpha(hex: string): number {
  return hex.length >= 9 ? parseInt(hex.slice(7, 9), 16) / 255 : 1
}

function spanText(s: Span, t: number): string {
  if (s.clock) return clockText(t)
  if (s.number !== undefined) return String(Math.round(valueAt(s.number, t)))
  return s.text ?? ""
}

function spanStyle(
  s: { size: number; weight: Weight; color: string; kern?: number; digits?: boolean },
  u: number,
): TextStyle {
  return {
    fontSize: s.size * u,
    fontWeight: WEIGHTS[s.weight],
    color: s.color,
    letterSpacing: (s.kern ?? 0) * u,
    // Never leave fontVariant out: React Native crashes ("split of null") when a redraw drops it.
    fontVariant: s.digits ? ["tabular-nums"] : [],
  }
}

function TextView({ layer, c, opacity }: { layer: TextLayer; c: Ctx; opacity: number }) {
  const { t, u } = c
  const x = valueAt(layer.x, t)
  const y = valueAt(layer.y, t)
  const [ax, ay] = layer.anchor ?? [0, 0]
  const biggest = Math.max(...layer.spans.map((s) => s.size))
  const lineHeight =
    (layer.lineHeight ? biggest * layer.lineHeight : Math.round(biggest * 1.22)) * u +
    (layer.lineSpacing ?? 0) * u
  const lines = layer.spans.filter((s) => s.text === "\n").length + 1
  const p = layer.pill
  const text = (
    <Text
      numberOfLines={layer.fitWidth ? lines : undefined}
      adjustsFontSizeToFit={!!layer.fitWidth}
      minimumFontScale={layer.fitWidth && layer.minSize ? layer.minSize / biggest : undefined}
      style={{
        lineHeight,
        width: layer.width ? layer.width * u : layer.fitWidth ? layer.fitWidth * u : undefined,
      }}
    >
      {layer.spans.map((s, i) => (
        <Text key={i} style={spanStyle(s, u)}>
          {spanText(s, t)}
        </Text>
      ))}
    </Text>
  )
  const body = p ? (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: p.fill,
        borderRadius: p.radius * u,
        paddingLeft: p.padLeft * u,
        paddingRight: p.padRight * u,
        paddingVertical: p.height ? 0 : p.padY * u,
        height: p.height ? p.height * u : undefined,
        gap: p.icon ? p.icon.gap * u : 0,
      }}
    >
      {p.icon ? (
        <Image
          source={c.icon}
          style={{
            width: p.icon.size * u,
            height: p.icon.size * u,
            borderRadius: p.icon.radius * u,
          }}
        />
      ) : null}
      {text}
    </View>
  ) : (
    text
  )
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: x * u - ax * ROOM,
        top: y * u - ay * ROOM,
        width: ROOM,
        height: ROOM,
        alignItems: ax === 0 ? "flex-start" : ax === 1 ? "flex-end" : "center",
        justifyContent: ay === 0 ? "flex-start" : ay === 1 ? "flex-end" : "center",
        opacity,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {body}
        {(layer.tags ?? []).map((tag, i) => (
          <View
            key={i}
            style={{
              marginLeft: tag.gap * u,
              backgroundColor: tag.fill,
              borderRadius: tag.radius * u,
              paddingHorizontal: tag.padX * u,
              paddingVertical: tag.padY * u,
            }}
          >
            <Text style={[spanStyle(tag, u), { lineHeight: Math.round(tag.size * 1.22) * u }]}>
              {tag.text}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}
