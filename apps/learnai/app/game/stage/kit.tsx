/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * The parts of a talking level: the speech bubble that fills word by word while the character's
 * mouth moves, the pinned main button, the answer sheet, confetti, and the small toys the steps
 * are built from (texts, tokens, count bars, chat bubbles, name card, cards).
 */
import {
  forwardRef,
  ReactNode,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type RefObject,
} from "react"
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Easing,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native"
import { SvgXml } from "react-native-svg"

import { CAST, visemesFor, type Mood, type Who } from "../cast/cast"
import { Rig, type RigHandle } from "../cast/Rig"
import { haptic } from "../haptics"
import { sfx } from "../sound"
import { C, F } from "../ui"

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

let reduce = false
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => {
    reduce = !!v
  })
  .catch(() => {})
export const reduceMotion = () => reduce

// ---------- icons ----------

export const IC = {
  star: '<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.9L22 12l-7.4 3.1L12 22l-2.6-6.9L2 12l7.4-3.1z" fill="#FFD23F"/></svg>',
  flame:
    '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" fill="#FF7A45"/><path d="M12 12c1 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z" fill="#FFD23F"/></svg>',
  ok: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#C8F560"/><path d="M9 16.5l4.5 4.5L23 11" stroke="#15122E" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  no: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#FF5CA8"/><path d="M11 11l10 10M21 11L11 21" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7" stroke="#15122E" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  snow: '<svg viewBox="0 0 24 24" fill="none" stroke="#4FD8FF" stroke-width="2.4" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/></svg>',
  fire: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" fill="#FF5CA8"/></svg>',
  spin: '<svg viewBox="0 0 24 24" fill="none" stroke="#15122E" stroke-width="2.6" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>',
  spinDim:
    '<svg viewBox="0 0 24 24" fill="none" stroke="#A49DD4" stroke-width="2.6" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>',
  phone:
    '<svg viewBox="0 0 40 40"><rect x="11" y="3" width="18" height="34" rx="4" fill="#15122E" stroke="#4FD8FF" stroke-width="2.4"/><rect x="14" y="8" width="12" height="20" rx="1.5" fill="#4FD8FF" opacity=".5"/><circle cx="20" cy="32" r="1.8" fill="#4FD8FF"/></svg>',
  pill: '<svg viewBox="0 0 48 48"><rect x="6" y="17" width="36" height="14" rx="7" transform="rotate(-35 24 24)" fill="#4FD8FF"/><path d="M14 31l10-14" stroke="#15122E" stroke-width="2"/><rect x="6" y="17" width="18" height="14" rx="7" transform="rotate(-35 24 24)" fill="#fff" opacity=".6"/></svg>',
  bank: '<svg viewBox="0 0 48 48"><path d="M6 18L24 8l18 10z" fill="#4FD8FF"/><rect x="9" y="20" width="5" height="16" fill="#4FD8FF"/><rect x="21.5" y="20" width="5" height="16" fill="#4FD8FF"/><rect x="34" y="20" width="5" height="16" fill="#4FD8FF"/><rect x="6" y="38" width="36" height="4" rx="1" fill="#4FD8FF"/></svg>',
  cup: '<svg viewBox="0 0 48 48"><path d="M10 18h24v10a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10z" fill="#FF5CA8"/><path d="M34 21h3a5 5 0 0 1 0 10h-3" stroke="#FF5CA8" stroke-width="3" fill="none"/><path d="M17 6q3 4 0 8M24 6q3 4 0 8" stroke="#C99A00" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>',
  calc: '<svg viewBox="0 0 48 48"><rect x="10" y="5" width="28" height="38" rx="5" fill="#4FD8FF"/><rect x="15" y="10" width="18" height="8" rx="2" fill="#15122E"/><g fill="#15122E"><circle cx="18" cy="25" r="2"/><circle cx="24" cy="25" r="2"/><circle cx="30" cy="25" r="2"/><circle cx="18" cy="32" r="2"/><circle cx="24" cy="32" r="2"/><circle cx="30" cy="32" r="2"/></g></svg>',
  book: '<svg viewBox="0 0 48 48"><path d="M6 10q9-4 18 2v28q-9-6-18-2z" fill="#FF5CA8"/><path d="M42 10q-9-4-18 2v28q9-6 18-2z" fill="#FF7A45"/><path d="M30 18l2 4 4 .5-3 3 .8 4-3.8-2-3.8 2 .8-4-3-3 4-.5z" fill="#FFD23F"/></svg>',
  moon: '<svg viewBox="0 0 48 48"><path d="M30 6a18 18 0 1 0 12 30A15 15 0 0 1 30 6z" fill="#FFD23F"/><circle cx="34" cy="14" r="2" fill="#FF5CA8"/><circle cx="40" cy="24" r="1.5" fill="#4FD8FF"/></svg>',
  heart:
    '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.6 1.2 5.3 3.1 1.7-1.9 3.1-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill="#FF4B6E"/></svg>',
  heartOff:
    '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.6 1.2 5.3 3.1 1.7-1.9 3.1-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill="#2E2758"/></svg>',
  target:
    '<svg viewBox="0 0 24 24" fill="none" stroke="#C8F560" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="#C8F560"/></svg>',
  cake: '<svg viewBox="0 0 48 48"><rect x="8" y="22" width="32" height="18" rx="4" fill="#FF5CA8"/><path d="M8 28q4 4 8 0t8 0 8 0 8 0" stroke="#FFF7D6" stroke-width="3" fill="none"/><rect x="22" y="12" width="4" height="10" fill="#4FD8FF"/><path d="M24 4q3 4 0 7-3-3 0-7z" fill="#FFD23F"/></svg>',
}

export function Icon({ xml, size = 20 }: { xml: string; size?: number }) {
  return <SvgXml xml={xml} width={size} height={size} />
}

// ---------- talking ----------

type Word = { w: string; color: string | null }
const MARK: Record<string, string> = { "*": C.lime, "_": C.cyan, "~": C.pink, "^": C.sun }

/** Splits a line into words. *x* lime, _x_ cyan, ~x~ pink, ^x^ sun, across several words too. */
export function parseLine(text: string): Word[] {
  const out: Word[] = []
  let open: string | null = null
  for (const raw of text.split(" ")) {
    let s = raw
    if (!open && MARK[s[0]]) {
      open = s[0]
      s = s.slice(1)
    }
    const color = open ? MARK[open] : null
    const m = s.match(/([*_~^])([.,!?'"]*)$/)
    if (open && m && m[1] === open) {
      s = s.slice(0, m.index) + m[2]
      open = null
    }
    out.push({ w: s, color })
  }
  return out
}

export type SayOpts = {
  mood?: Mood
  sub?: string
  after?: Mood
  enter?: "pop" | "zoom"
  /** Skip the wait for the line before to be read (idle nudges). */
  now?: boolean
}

type LineState = { words: Word[]; shown: number; sub?: string; subOn: boolean; key: number }

/** Plays one line on a rig: words appear one at a time while the mouth makes their shapes. */
async function speak(
  rig: RigHandle,
  text: string,
  opts: SayOpts,
  setLine: (fn: (l: LineState) => LineState) => void,
  stale: () => boolean,
  skip: RefObject<boolean>,
) {
  const words = parseLine(text)
  skip.current = false
  setLine((l) => ({ words, shown: 0, sub: opts.sub, subOn: false, key: l.key + 1 }))
  if (opts.mood === "think" || opts.mood === "wow") rig.react(opts.mood)
  else if (opts.mood) rig.mood(opts.mood)
  rig.startTalk()
  for (let i = 0; i < words.length; i++) {
    if (stale()) return
    setLine((l) => ({ ...l, shown: i + 1 }))
    if (skip.current || reduce) {
      setLine((l) => ({ ...l, shown: words.length }))
      break
    }
    const vs = visemesFor(words[i].w)
    const hl = !!words[i].color
    let vi = 0
    for (const v of vs) {
      if (stale() || skip.current) break
      rig.viseme(v)
      const vowel = "AEO".includes(v)
      const d = 50 + (v === "A" || v === "O" ? 16 : vowel ? 8 : -6)
      if (vowel && (vi === 0 || hl)) rig.accent(hl)
      vi++
      await sleep(d)
    }
    rig.viseme(/[.!?]$/.test(words[i].w) ? "M" : "rest")
    await sleep(/[.!?,]$/.test(words[i].w) ? 170 : 55)
  }
  if (stale()) return
  rig.stopTalk()
  if (opts.after) rig.mood(opts.after)
  setLine((l) => ({ ...l, shown: l.words.length, subOn: true }))
}

function BubbleText({ line, size = 18 }: { line: LineState; size?: number }) {
  return (
    <View>
      <Text
        style={{
          fontFamily: F.displaySemi,
          fontSize: size,
          lineHeight: size * 1.3,
          color: C.white,
        }}
        accessibilityLiveRegion="polite"
      >
        {line.words.map((w, i) => (
          <Text key={i} style={{ color: i < line.shown ? (w.color ?? C.white) : "transparent" }}>
            {w.w}
            {i < line.words.length - 1 ? " " : ""}
          </Text>
        ))}
      </Text>
      {line.sub ? (
        <Text style={[k.bubbleSub, { opacity: line.subOn ? 1 : 0 }]}>{line.sub}</Text>
      ) : null}
    </View>
  )
}

export type TalkHandle = {
  say: (who: Who, text: string, opts?: SayOpts) => Promise<void>
  hide: () => void
  rig: () => RigHandle | null
  /** Stops a line part way, for a new step. */
  cancel: () => void
  /** The player acted (play area, main button): the line on screen counts as read. */
  ack: () => void
  /** The NEXT button: lets the waiting line come. */
  next: () => void
}

const EMPTY_LINE: LineState = { words: [], shown: 0, subOn: false, key: 0 }

/** Never settles: the code after a line from a step that has gone stops there. */
const stale = () => new Promise<void>(() => {})

const BACK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="#A49DD4" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>'

/**
 * The character and their speech bubble at the top of a step. One speaker, one line at a time,
 * and no timers: a line that follows another waits until the player has read the first (they tap
 * the bubble or NEXT, or act in the play area). While it waits, `onGate(true)` lets the stage dim
 * the play area and swap the main button for NEXT, so nothing changes while they look elsewhere.
 * The arrow on the speaker shows earlier lines. A new step drops anything still queued.
 */
export const TalkHeader = forwardRef<TalkHandle, { onGate?: (waiting: boolean) => void }>(
  function TalkHeader({ onGate }, ref) {
    const [who, setWho] = useState<Who | null>(null)
    const [rigKey, setRigKey] = useState(0)
    const [hidden, setHidden] = useState(true)
    const [more, setMore] = useState(false)
    const [line, setLine] = useState<LineState>(EMPTY_LINE)
    const [pastI, setPastI] = useState(-1)
    const [histN, setHistN] = useState(0)
    const rigRef = useRef<RigHandle | null>(null)
    const whoRef = useRef<Who | null>(null)
    const token = useRef(0)
    const epoch = useRef(0)
    const queue = useRef<Promise<void>>(Promise.resolve())
    const acked = useRef(true)
    const gateFin = useRef<(() => void) | null>(null)
    const hist = useRef<{ who: Who; text: string }[]>([])
    const skip = useRef(false)
    const waiting = useRef<((r: RigHandle) => void) | null>(null)
    const gateCb = useRef(onGate)
    gateCb.current = onGate
    const bounce = useRef(new Animated.Value(1)).current

    const gate = () =>
      new Promise<void>((res) => {
        let done = false
        const fin = () => {
          if (done) return
          done = true
          gateFin.current = null
          acked.current = true
          setMore(false)
          gateCb.current?.(false)
          res()
        }
        gateFin.current = fin
        setPastI(-1)
        setMore(true)
        gateCb.current?.(true)
      })

    const reset = () => {
      epoch.current++
      token.current++
      queue.current = Promise.resolve()
      acked.current = true
      gateFin.current?.()
      hist.current = []
      setHistN(0)
      setPastI(-1)
      setMore(false)
      rigRef.current?.stopTalk()
    }

    const sayNow = async (next: Who, text: string, opts: SayOpts) => {
      const my = ++token.current
      setHidden(false)
      let r = rigRef.current
      if (whoRef.current !== next || !r) {
        whoRef.current = next
        r = await new Promise<RigHandle>((res) => {
          waiting.current = res
          rigRef.current = null
          setWho(next)
          setRigKey((n) => n + 1)
        })
        if (my !== token.current) return false
        r.move(opts.enter ?? "pop")
        if (opts.enter === "zoom") {
          r.glitch()
          sfx("glitch")
        } else sfx("pop")
      }
      bounce.setValue(0.92)
      Animated.spring(bounce, {
        toValue: 1,
        friction: 5,
        tension: 160,
        useNativeDriver: true,
      }).start()
      await speak(r, text, opts, setLine, () => my !== token.current, skip)
      return my === token.current
    }

    useImperativeHandle(ref, () => ({
      rig: () => rigRef.current,
      cancel: reset,
      ack: () => {
        if (!gateFin.current) acked.current = true
      },
      next: () => gateFin.current?.(),
      hide: () => {
        reset()
        whoRef.current = null
        setHidden(true)
      },
      say: (next: Who, text: string, opts: SayOpts = {}) => {
        const ep = epoch.current
        const p = queue.current.then(async () => {
          if (ep !== epoch.current) return stale()
          if (!acked.current && !opts.now) await gate()
          if (ep !== epoch.current) return stale()
          hist.current.push({ who: next, text })
          if (hist.current.length > 8) hist.current.shift()
          setHistN(hist.current.length)
          setPastI(-1)
          // Set before the words start, so a tap while they type counts as read.
          acked.current = false
          const ok = await sayNow(next, text, opts)
          if (!ok || ep !== epoch.current) return stale()
        })
        queue.current = p.catch(() => {})
        return p
      },
    }))

    if (hidden || !who) return null
    const past = pastI >= 0 ? hist.current[hist.current.length - 2 - pastI] : undefined
    const pastLine: LineState | null = past
      ? { words: parseLine(past.text), shown: 999, subOn: false, key: -1 - pastI }
      : null
    return (
      <View style={k.talk}>
        <View style={k.who}>
          <Rig
            key={rigKey}
            who={who}
            size={88}
            onReady={(h) => {
              rigRef.current = h
              waiting.current?.(h)
              waiting.current = null
            }}
          />
          {histN >= 2 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show the line before"
              hitSlop={8}
              style={k.back}
              onPress={() => {
                sfx("tap")
                setPastI((i) => Math.min(hist.current.length - 2, i + 1))
              }}
            >
              <Icon xml={BACK} size={16} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          style={{ flex: 1 }}
          accessibilityRole="text"
          accessibilityHint={more ? "Tap for the next line" : undefined}
          onPress={() => {
            if (gateFin.current) gateFin.current()
            else if (pastI >= 0) setPastI(-1)
            else {
              skip.current = true
              acked.current = true
            }
          }}
        >
          <Animated.View
            style={[
              k.bubble,
              more && k.bubbleMore,
              pastLine && k.bubblePast,
              { transform: [{ scale: bounce }] },
            ]}
          >
            <View style={[k.tail, more && k.tailMore]} />
            {pastLine && past ? (
              <>
                <Text style={k.pastLabel}>EARLIER · {CAST[past.who].name.toUpperCase()}</Text>
                <BubbleText key={pastLine.key} line={pastLine} />
              </>
            ) : (
              <BubbleText key={line.key} line={line} />
            )}
            {more ? (
              <View style={k.more}>
                <Dots />
              </View>
            ) : null}
          </Animated.View>
        </Pressable>
      </View>
    )
  },
)

// ---------- main button ----------

export type FootKind = "lime" | "pink" | "spin" | "next"
export type FootState = {
  label: string
  disabled?: boolean
  /** What to do on this step, shown on the button while it waits for the player. */
  task?: string
  kind?: FootKind
  hide?: boolean
  on?: () => void
}

const HAND =
  '<svg viewBox="0 0 24 24" fill="none" stroke="#A49DD4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5a2 2 0 0 1 4 0v6"/><path d="M13 10a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v3a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3l-3-5a2 2 0 0 1 3-2l2 2V9a2 2 0 0 1 4 0"/></svg>'

export function Cta({
  label,
  disabled,
  kind = "lime",
  task,
  onPress,
  style,
}: {
  label: string
  disabled?: boolean
  kind?: FootKind
  task?: string
  onPress?: () => void
  style?: StyleProp<ViewStyle>
}) {
  if (disabled && task && kind !== "spin") {
    return (
      <View
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={task}
        accessibilityState={{ disabled: true }}
        style={[k.cta, k.ctaTask, style]}
      >
        <Icon xml={HAND} size={18} />
        <Text style={k.ctaTaskText}>{task}</Text>
      </View>
    )
  }
  const [face, edge, ink] = disabled
    ? [C.s2, "#1A1636", C.dim]
    : kind === "pink"
      ? [C.pink, C.pinkB, C.white]
      : kind === "spin"
        ? [C.sun, C.sunB, C.night]
        : kind === "next"
          ? [C.cyan, C.cyanB, C.night]
          : [C.lime, C.limeB, C.night]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPressIn={() => !disabled && haptic.light()}
      onPress={onPress}
      style={style}
    >
      {({ pressed }) => (
        <View
          style={[
            k.cta,
            {
              backgroundColor: face,
              borderBottomColor: edge,
              borderBottomWidth: pressed ? 1 : 5,
              marginTop: pressed ? 4 : 0,
            },
          ]}
        >
          {kind === "spin" ? <Icon xml={disabled ? IC.spinDim : IC.spin} size={22} /> : null}
          <Text style={[k.ctaText, { color: ink }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  )
}

// ---------- answer sheet ----------

export type SheetState = {
  ok: boolean
  title: string
  text: string
  label?: string
  onGo?: () => void
}

export function AnswerSheet({
  sheet,
  bottom,
  onGo,
}: {
  sheet: SheetState
  bottom: number
  onGo: () => void
}) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.spring(v, { toValue: 1, friction: 8, tension: 90, useNativeDriver: true }).start()
  }, [v])
  return (
    <Animated.View
      style={[
        k.sheet,
        { backgroundColor: sheet.ok ? "#22401F" : "#4A1F33", paddingBottom: bottom + 18 },
        {
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [320, 0] }) }],
        },
      ]}
    >
      <View style={k.sheetHead}>
        <Icon xml={sheet.ok ? IC.ok : IC.no} size={30} />
        <Text style={[k.sheetTitle, { color: sheet.ok ? C.lime : "#FF9EC6" }]}>{sheet.title}</Text>
      </View>
      {sheet.text ? <Text style={k.sheetText}>{sheet.text}</Text> : null}
      <Cta
        label={sheet.label ?? (sheet.ok ? "CONTINUE" : "GOT IT")}
        kind={sheet.ok ? "lime" : "pink"}
        onPress={onGo}
      />
    </Animated.View>
  )
}

// ---------- combo, flash, confetti ----------

export type ComboHandle = { show: (n: number) => void }
export const ComboToast = forwardRef<ComboHandle, { top: number }>(function ComboToast(
  { top },
  ref,
) {
  const v = useRef(new Animated.Value(0)).current
  const [n, setN] = useState(0)
  useImperativeHandle(ref, () => ({
    show: (count: number) => {
      setN(count)
      v.setValue(0)
      Animated.sequence([
        Animated.timing(v, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.back(2)),
          useNativeDriver: true,
        }),
        Animated.delay(900),
        Animated.timing(v, { toValue: 2, duration: 420, useNativeDriver: true }),
      ]).start()
    },
  }))
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        k.combo,
        {
          top,
          opacity: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1, 2], outputRange: [8, 0, -10] }) },
            { scale: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 1, 0.95] }) },
          ],
        },
      ]}
    >
      <Icon xml={IC.flame} size={16} />
      <Text style={k.comboText}>{n} IN A ROW</Text>
    </Animated.View>
  )
})

export type FlashHandle = { ok: () => void }
export const Flash = forwardRef<FlashHandle, object>(function Flash(_p, ref) {
  const v = useRef(new Animated.Value(0)).current
  useImperativeHandle(ref, () => ({
    ok: () => {
      v.setValue(0.9)
      Animated.timing(v, { toValue: 0, duration: 500, useNativeDriver: true }).start()
    },
  }))
  return <Animated.View pointerEvents="none" style={[k.flash, { opacity: v }]} />
})

type Piece = {
  id: number
  color: string
  dx: number
  dy: number
  rot: number
  dur: number
  v: Animated.Value
}
const CONF = [C.lime, C.cyan, C.pink, C.sun, C.orange]

export type ConfettiHandle = { burst: (n?: number) => void }
export const Confetti = forwardRef<ConfettiHandle, object>(function Confetti(_p, ref) {
  const [pieces, setPieces] = useState<Piece[]>([])
  const id = useRef(0)
  useImperativeHandle(ref, () => ({
    burst: (n = 40) => {
      if (reduce) return
      const W = Dimensions.get("window").width
      const made: Piece[] = Array.from({ length: n }, (_, i) => ({
        id: ++id.current,
        color: CONF[i % 5],
        dx: (Math.random() - 0.5) * W * 1.1,
        dy: -120 - Math.random() * 220,
        rot: Math.random() * 720,
        dur: 1400 + Math.random() * 600,
        v: new Animated.Value(0),
      }))
      setPieces((p) => [...p, ...made])
      made.forEach((p) =>
        Animated.timing(p.v, {
          toValue: 1,
          duration: p.dur,
          easing: Easing.bezier(0.2, 0.6, 0.4, 1),
          useNativeDriver: true,
        }).start(() => setPieces((all) => all.filter((x) => x.id !== p.id))),
      )
    },
  }))
  return (
    <View pointerEvents="none" style={k.confBox}>
      {pieces.map((p) => (
        <Animated.View
          key={p.id}
          style={[
            k.conf,
            {
              backgroundColor: p.color,
              opacity: p.v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 1, 0] }),
              transform: [
                {
                  translateX: p.v.interpolate({
                    inputRange: [0, 0.4, 1],
                    outputRange: [0, p.dx * 0.7, p.dx],
                  }),
                },
                {
                  translateY: p.v.interpolate({
                    inputRange: [0, 0.4, 1],
                    outputRange: [0, p.dy, p.dy + 520],
                  }),
                },
                {
                  rotate: p.v.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", `${p.rot}deg`],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  )
})

// ---------- small toys ----------

/** Fades and lifts in, for anything that appears during a step. */
export function In({
  children,
  delay = 0,
  style,
  from = 10,
}: {
  children: ReactNode
  delay?: number
  style?: StyleProp<ViewStyle>
  from?: number
}) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 300,
      delay,
      easing: Easing.out(Easing.back(1.4)),
      useNativeDriver: true,
    }).start()
  }, [v, delay])
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** A word that drops into a sentence with a bounce. */
export function Drop({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current
  useEffect(() => {
    Animated.spring(v, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start()
  }, [v])
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-26, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

function Blink({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(1)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.45, duration: 700, useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [v])
  return <Animated.View style={[style, { opacity: v }]}>{children}</Animated.View>
}

/**
 * A sentence of big words. `blank` adds a "?" slot, `caret` a blinking cursor,
 * `dropFrom` makes the words from that index drop in.
 */
export function Sent({
  words,
  blank,
  caret,
  small,
  dropFrom = 99,
  size,
}: {
  words: string[]
  blank?: boolean
  caret?: boolean
  small?: boolean
  dropFrom?: number
  size?: number
}) {
  const fs = size ?? (small ? 26 : 34)
  const t = { fontFamily: F.display, fontSize: fs, lineHeight: fs * 1.2, color: C.white }
  return (
    <View style={k.sent} accessibilityLabel={words.join(" ") + (blank ? " blank" : "")}>
      {words.map((w, i) =>
        i >= dropFrom ? (
          <Drop key={`${i}-${w}`}>
            <Text style={t}>{w}</Text>
          </Drop>
        ) : (
          <Text key={`${i}-${w}`} style={t}>
            {w}
          </Text>
        ),
      )}
      {blank ? (
        <Blink style={k.blank}>
          <Text style={[t, { color: C.lime, textAlign: "center" }]}>?</Text>
        </Blink>
      ) : null}
      {caret ? <Blink style={[k.caret, { height: fs + 2 }]}>{null}</Blink> : null}
    </View>
  )
}

export function LibHead({ left, right }: { left: string; right?: string }) {
  return (
    <View style={k.libHead}>
      <Text style={k.libHeadL}>{left}</Text>
      {right ? <Text style={k.libHeadR}>{right}</Text> : null}
    </View>
  )
}

/** One word inside the library of texts. */
export type LibMark = "plain" | "is" | "found" | "nxt" | "hint"

/** The phone's ten texts, in two columns, or one when `one`. */
export function Lib({
  lines,
  shown = 99,
  one,
  mark,
  onWord,
}: {
  lines: string[][]
  shown?: number
  one?: boolean
  mark?: (line: number, word: number) => LibMark
  onWord?: (line: number, word: number) => void
}) {
  return (
    <View style={[k.lib, one && k.libOne]}>
      {lines.map((words, li) => (
        <View
          key={li}
          style={[
            k.ln,
            one ? { width: "100%" } : { width: "50%" },
            { opacity: li < shown ? 1 : 0 },
          ]}
        >
          {words.map((w, wi) => {
            const m = mark?.(li, wi) ?? "plain"
            const tappable = !!onWord && (m === "is" || m === "hint")
            const box =
              m === "found"
                ? { backgroundColor: C.sun }
                : m === "hint"
                  ? { backgroundColor: "rgba(255,210,63,.25)" }
                  : tappable
                    ? { backgroundColor: C.s2, borderBottomColor: C.cyan, borderBottomWidth: 2 }
                    : null
            const color =
              m === "found"
                ? C.night
                : m === "nxt"
                  ? C.lime
                  : m === "is" || m === "hint"
                    ? C.white
                    : C.muted
            return (
              <Pressable
                key={wi}
                disabled={!tappable}
                onPress={() => onWord?.(li, wi)}
                hitSlop={6}
                accessibilityRole={tappable ? "button" : undefined}
                accessibilityLabel={tappable ? `${w}, in ${words.join(" ")}` : undefined}
                style={[k.wd, box]}
              >
                <Text
                  style={[
                    k.wdText,
                    one && { fontSize: 16 },
                    {
                      color,
                      fontFamily:
                        m === "nxt" || m === "is" || m === "found" ? F.bodyBold : F.bodySemi,
                    },
                  ]}
                >
                  {w}
                </Text>
              </Pressable>
            )
          })}
        </View>
      ))}
    </View>
  )
}

/** A count bar: the word, a filling bar and the number. */
export function Bar({
  word,
  n,
  max,
  top,
  end,
  onPress,
  good,
  shakeKey,
}: {
  word: string
  n: number
  max: number
  top?: boolean
  end?: boolean
  onPress?: () => void
  good?: boolean
  shakeKey?: number
}) {
  const w = useRef(new Animated.Value(0)).current
  const bump = useRef(new Animated.Value(1)).current
  const sh = useRef(new Animated.Value(0)).current
  const first = useRef(true)
  useEffect(() => {
    Animated.spring(w, {
      toValue: n / max,
      friction: 6,
      tension: 80,
      useNativeDriver: false,
    }).start()
    if (!first.current) {
      bump.setValue(1.25)
      Animated.spring(bump, { toValue: 1, friction: 4, useNativeDriver: true }).start()
    }
    first.current = false
  }, [n, max, w, bump])
  useEffect(() => {
    if (!shakeKey) return
    sh.setValue(0)
    Animated.timing(sh, { toValue: 1, duration: 300, useNativeDriver: true }).start()
  }, [shakeKey, sh])
  const body = (
    <Animated.View
      style={[
        k.bar,
        (top || good) && { borderColor: C.lime },
        good && { backgroundColor: "#2A4A20" },
        {
          transform: [
            {
              translateX: sh.interpolate({
                inputRange: [0, 0.33, 0.66, 1],
                outputRange: [0, -8, 8, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Text
        style={[k.barWord, end && { color: C.dim, fontSize: 13, letterSpacing: 1.3 }]}
        numberOfLines={1}
      >
        {end ? "END" : word}
      </Text>
      <View style={k.barTrack}>
        <Animated.View
          style={[
            k.barFill,
            { width: w.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) },
          ]}
        />
      </View>
      <Animated.Text style={[k.barN, { transform: [{ scale: bump }] }]}>{n}</Animated.Text>
    </Animated.View>
  )
  if (!onPress) return body
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${end ? "end" : word}, ${n}`}
      onPress={onPress}
    >
      {body}
    </Pressable>
  )
}

export type OptState = "plain" | "sel" | "good" | "bad"

/** A chunky answer button. */
export function Opt({
  label,
  state = "plain",
  onPress,
  disabled,
  style,
  icon,
  color,
}: {
  label: string
  state?: OptState
  onPress?: () => void
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  icon?: ReactNode
  color?: string
}) {
  const pop = useRef(new Animated.Value(1)).current
  const sh = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (state === "good" || state === "sel") {
      pop.setValue(state === "good" ? 1.12 : 1.05)
      Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start()
    }
    if (state === "bad") {
      sh.setValue(0)
      Animated.timing(sh, { toValue: 1, duration: 380, useNativeDriver: true }).start()
    }
  }, [state, pop, sh])
  const [bg, border, edge] =
    state === "sel"
      ? ["#1C3550", C.cyan, C.cyanB]
      : state === "good"
        ? ["#2A4A20", C.lime, C.limeB]
        : state === "bad"
          ? ["#4A1F33", C.pink, C.pinkB]
          : [C.s1, C.line, C.line]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: state === "sel" }}
      disabled={disabled}
      onPress={onPress}
      style={style}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            k.opt,
            {
              backgroundColor: bg,
              borderColor: border,
              borderBottomColor: edge,
              borderBottomWidth: pressed && !disabled ? 2 : 6,
              marginTop: pressed && !disabled ? 4 : 0,
              transform: [
                { scale: pop },
                {
                  translateX: sh.interpolate({
                    inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
                    outputRange: [0, -7, 7, -5, 3, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {icon}
          <Text style={[k.optText, color ? { color } : null]}>{label}</Text>
        </Animated.View>
      )}
    </Pressable>
  )
}

export function Pill({ children, icon }: { children: ReactNode; icon?: string }) {
  return (
    <View style={k.pill}>
      {icon ? <Icon xml={icon} size={16} /> : null}
      <Text style={k.pillText}>{children}</Text>
    </View>
  )
}

export function Pips({ total, on }: { total: number; on: (i: number) => boolean }) {
  return (
    <View style={k.pips}>
      {Array.from({ length: total }, (_, i) => (
        <Pip key={i} on={on(i)} />
      ))}
    </View>
  )
}
function Pip({ on }: { on: boolean }) {
  const v = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (!on) return
    v.setValue(1.4)
    Animated.spring(v, { toValue: 1, friction: 4, useNativeDriver: true }).start()
  }, [on, v])
  return (
    <Animated.View
      style={[
        k.pip,
        on && { backgroundColor: C.lime, borderColor: C.limeB },
        { transform: [{ scale: v }] },
      ]}
    />
  )
}

/** A small phone chat. */
export type Msg = { me: boolean; text: string; bold?: boolean; typing?: boolean; id: number }

export function Chat({
  msgs,
  children,
  style,
}: {
  msgs: Msg[]
  children?: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View style={[k.mini, style]}>
      {msgs.map((m) => (
        <In key={m.id} from={m.me ? 16 : 8} style={[k.msg, m.me ? k.me : k.them]}>
          {m.typing ? (
            <Dots />
          ) : (
            <Text
              style={[k.msgText, m.me && { color: C.night }, m.bold && { fontFamily: F.bodyBold }]}
            >
              {m.text}
            </Text>
          )}
        </In>
      ))}
      {children}
    </View>
  )
}

function Dots() {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [v])
  return (
    <View style={k.dots} accessibilityLabel="typing">
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={[
            k.dot,
            {
              opacity: v.interpolate({
                inputRange: [0, i * 0.15 + 0.01, i * 0.15 + 0.3, 1],
                outputRange: [0.35, 0.35, 1, 0.35],
              }),
            },
          ]}
        />
      ))}
    </View>
  )
}

/** The three-word suggestion bar of a phone keyboard. Index 1 is the best guess. */
export function SuggestBar({
  words,
  glow,
  onPick,
  dimFirst,
}: {
  words: (string | null)[]
  glow?: boolean
  onPick?: (w: string, i: number) => void
  dimFirst?: string
}) {
  const g = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!glow) {
      g.setValue(0)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(g, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(g, { toValue: 0.4, duration: 700, useNativeDriver: false }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [glow, g])
  return (
    <Animated.View
      style={[
        k.qt,
        {
          borderColor: g.interpolate({
            inputRange: [0, 1],
            outputRange: ["rgba(79,216,255,0)", C.cyan],
          }),
        },
      ]}
    >
      {words.map((w, i) => {
        const dim = (i === 0 && dimFirst) || !w
        return (
          <Pressable
            key={`${i}-${w}`}
            disabled={!!dim}
            accessibilityRole="button"
            accessibilityLabel={w ? `suggestion ${w}` : "no suggestion"}
            onPress={() => w && onPick?.(w, i)}
            style={({ pressed }) => [
              k.qtBtn,
              i < words.length - 1 && k.qtDiv,
              pressed && { backgroundColor: C.s2 },
            ]}
          >
            <Text
              style={[
                k.qtText,
                dim ? { color: C.dim, fontFamily: F.bodySemi } : null,
                i === 1 && !dim ? { fontFamily: F.bodyBold } : null,
              ]}
            >
              {i === 0 && dimFirst ? dimFirst : (w ?? "?")}
            </Text>
          </Pressable>
        )
      })}
    </Animated.View>
  )
}

/** The name card that flips in, with the NEW WORD stamp landing on it. */
export function NameStamp({
  kicker,
  title,
  text,
}: {
  kicker: string
  title: string
  text: string
}) {
  const flip = useRef(new Animated.Value(reduce ? 1 : 0)).current
  const stamp = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.timing(flip, {
      toValue: 1,
      duration: 700,
      easing: Easing.bezier(0.3, 1.4, 0.5, 1),
      useNativeDriver: true,
    }).start()
    const t = setTimeout(() => {
      Animated.spring(stamp, {
        toValue: 1,
        friction: 4,
        tension: 180,
        useNativeDriver: true,
      }).start()
    }, 650)
    return () => clearTimeout(t)
  }, [flip, stamp])
  return (
    <Animated.View
      accessibilityRole="summary"
      style={[
        k.nameCard,
        {
          opacity: flip.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
          transform: [
            { perspective: 800 },
            { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ["-90deg", "0deg"] }) },
          ],
        },
      ]}
    >
      <Animated.View
        style={[
          k.stamp,
          {
            opacity: stamp.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
            transform: [
              { rotate: "8deg" },
              { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] }) },
            ],
          },
        ]}
      >
        <Text style={k.stampText}>NEW WORD</Text>
      </Animated.View>
      <Text style={k.nameKick}>{kicker}</Text>
      <Text style={k.nameTitle}>{title}</Text>
      <Text style={k.nameText}>{text}</Text>
    </Animated.View>
  )
}

export function TryToday({ text }: { text: string }) {
  return (
    <In style={k.try}>
      <Icon xml={IC.phone} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={k.tryLabel}>TRY IT TODAY</Text>
        <Text style={k.tryText}>{text}</Text>
      </View>
    </In>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <In style={[k.card, style]}>{children}</In>
}

export const k = StyleSheet.create({
  back: {
    alignItems: "center",
    backgroundColor: C.s2,
    borderColor: C.line,
    borderRadius: 13,
    borderWidth: 2,
    bottom: 2,
    height: 26,
    justifyContent: "center",
    left: -4,
    position: "absolute",
    width: 26,
  },
  bar: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 14,
    borderWidth: 2,
    flexDirection: "row",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  barFill: { backgroundColor: C.cyan, borderRadius: 7, height: "100%" },
  barN: { color: C.sun, fontFamily: F.display, fontSize: 17, textAlign: "right", width: 30 },
  barTrack: { backgroundColor: C.s2, borderRadius: 7, flex: 1, height: 14, overflow: "hidden" },
  barWord: { color: C.white, fontFamily: F.display, fontSize: 17, width: 76 },
  blank: {
    borderBottomColor: C.lime,
    borderBottomWidth: 4,
    minWidth: 70,
  },
  bubble: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 20,
    borderWidth: 2,
    marginBottom: 8,
    minHeight: 52,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  bubbleMore: { borderColor: C.cyan },
  bubblePast: { borderStyle: "dashed" },
  bubbleSub: {
    color: C.dim,
    fontFamily: F.bodySemi,
    fontSize: 14,
    lineHeight: 19,
    marginTop: 4,
  },
  card: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    padding: 18,
  },
  caret: { alignSelf: "center", backgroundColor: C.lime, borderRadius: 2, width: 4 },
  combo: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 4,
    position: "absolute",
    zIndex: 9,
  },
  comboText: { color: C.sun, fontFamily: F.display, fontSize: 13, letterSpacing: 1 },
  conf: { borderRadius: 2, height: 14, left: "50%", position: "absolute", top: "40%", width: 9 },
  confBox: { ...StyleSheet.absoluteFillObject, zIndex: 20 },
  cta: {
    alignItems: "center",
    borderRadius: 16,
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 18,
  },
  ctaTask: {
    backgroundColor: "transparent",
    borderColor: C.line,
    borderStyle: "dashed",
    borderWidth: 2,
    gap: 8,
  },
  ctaTaskText: {
    color: C.dim,
    flexShrink: 1,
    fontFamily: F.bodyBold,
    fontSize: 16,
    lineHeight: 20,
    textAlign: "center",
  },
  ctaText: { fontFamily: F.display, fontSize: 18, letterSpacing: 1 },
  dot: { backgroundColor: C.dim, borderRadius: 4, height: 7, width: 7 },
  dots: { flexDirection: "row", gap: 4, paddingHorizontal: 2, paddingVertical: 5 },
  flash: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(200,245,96,0.14)", zIndex: 5 },
  lib: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 20,
    borderWidth: 2,
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  libHead: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  libHeadL: { color: C.dim, fontFamily: F.displaySemi, fontSize: 13, letterSpacing: 1.3 },
  libHeadR: { color: C.sun, fontFamily: F.display, fontSize: 15 },
  libOne: { paddingHorizontal: 18 },
  ln: { flexDirection: "row", flexWrap: "nowrap", gap: 3, paddingVertical: 1 },
  me: { alignSelf: "flex-end", backgroundColor: C.cyan, borderBottomRightRadius: 5 },
  mini: {
    alignSelf: "center",
    backgroundColor: "#0B0920",
    borderColor: C.line,
    borderRadius: 28,
    borderWidth: 3,
    padding: 12,
    width: 290,
  },
  more: { bottom: 4, position: "absolute", right: 10, transform: [{ scale: 0.7 }] },
  msg: {
    borderRadius: 16,
    marginBottom: 8,
    maxWidth: "80%",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  msgText: { color: C.white, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20 },
  nameCard: {
    backgroundColor: "#262052",
    borderColor: C.lime,
    borderRadius: 24,
    borderWidth: 2,
    paddingHorizontal: 18,
    paddingVertical: 22,
  },
  nameKick: {
    color: C.lime,
    fontFamily: F.displaySemi,
    fontSize: 12,
    letterSpacing: 1.7,
    textAlign: "center",
  },
  nameText: {
    color: C.muted,
    fontFamily: F.bodySemi,
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
  },
  nameTitle: {
    color: C.white,
    fontFamily: F.display,
    fontSize: 32,
    lineHeight: 36,
    marginBottom: 10,
    marginTop: 8,
    textAlign: "center",
  },
  opt: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 2,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 58,
    minWidth: 96,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  optText: { color: C.white, fontFamily: F.display, fontSize: 20, textAlign: "center" },
  pastLabel: {
    color: C.dim,
    fontFamily: F.display,
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  pill: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: C.s2,
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pillText: { color: C.muted, fontFamily: F.display, fontSize: 13, letterSpacing: 1 },
  pip: {
    backgroundColor: C.s2,
    borderColor: C.line,
    borderRadius: 11,
    borderWidth: 2,
    height: 22,
    width: 22,
  },
  pips: { flexDirection: "row", gap: 8, justifyContent: "center" },
  qt: {
    backgroundColor: "#1A1640",
    borderRadius: 12,
    borderWidth: 2,
    flexDirection: "row",
    marginTop: 8,
    overflow: "hidden",
  },
  qtBtn: { alignItems: "center", flex: 1, justifyContent: "center", minHeight: 44 },
  qtDiv: { borderRightColor: C.line, borderRightWidth: 1 },
  qtText: { color: C.white, fontFamily: F.bodySemi, fontSize: 16 },
  sent: {
    alignItems: "flex-end",
    columnGap: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    minHeight: 44,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    bottom: 0,
    gap: 8,
    left: 0,
    paddingHorizontal: 18,
    paddingTop: 18,
    position: "absolute",
    right: 0,
    zIndex: 10,
  },
  sheetHead: { alignItems: "center", flexDirection: "row", gap: 10 },
  sheetText: {
    color: C.white,
    fontFamily: F.bodySemi,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 8,
  },
  sheetTitle: { fontFamily: F.display, fontSize: 22 },
  stamp: {
    backgroundColor: C.sun,
    borderBottomColor: C.sunB,
    borderBottomWidth: 3,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    position: "absolute",
    right: -8,
    top: -14,
    zIndex: 2,
  },
  stampText: { color: C.night, fontFamily: F.display, fontSize: 14, letterSpacing: 1.1 },
  tail: {
    backgroundColor: C.s1,
    borderBottomColor: C.line,
    borderBottomWidth: 2,
    borderLeftColor: C.line,
    borderLeftWidth: 2,
    bottom: 16,
    height: 16,
    left: -9,
    position: "absolute",
    transform: [{ rotate: "45deg" }],
    width: 16,
  },
  tailMore: { borderBottomColor: C.cyan, borderLeftColor: C.cyan },
  talk: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 8,
    minHeight: 96,
    paddingHorizontal: 16,
  },
  them: { alignSelf: "flex-start", backgroundColor: C.s2, borderBottomLeftRadius: 5 },
  try: {
    alignItems: "flex-start",
    backgroundColor: "#1C3550",
    borderColor: C.cyanB,
    borderRadius: 20,
    borderWidth: 2,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  tryLabel: {
    color: C.cyan,
    fontFamily: F.display,
    fontSize: 13,
    letterSpacing: 1.3,
    marginBottom: 4,
  },
  tryText: { color: C.white, fontFamily: F.bodySemi, fontSize: 16, lineHeight: 22 },
  wd: { borderRadius: 7, paddingHorizontal: 3, paddingVertical: 2 },
  wdText: { fontFamily: F.bodySemi, fontSize: 14.5 },
  who: { height: 92, width: 92 },
})
