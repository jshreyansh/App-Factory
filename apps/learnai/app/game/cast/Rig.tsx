/**
 * A living character: it breathes, blinks, glances around, talks with its mouth, and reacts
 * (hop, droop, stern stare, sparkles, sweat). Steps drive it through the handle:
 *
 *   const rig = useRef<RigHandle>(null)
 *   <Rig ref={rig} who="bramble" size={84} />
 *   rig.current?.react("yay")
 */
import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react"
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native"
import { SvgXml } from "react-native-svg"

import {
  backLayer,
  CAST,
  eyesLayer,
  frontLayer,
  MOODS,
  REST_POSE,
  topLayer,
  type Mood,
  type Pose,
  type Viseme,
  type Who,
} from "./cast"

export type Reaction = "yay" | "oops" | "wow" | "think" | "laugh" | "stern"
export type Move = "pop" | "hop" | "droop" | "shake" | "poof" | "zoom"

export type RigHandle = {
  who: Who
  teacher: boolean
  mood: (m: Mood) => void
  current: () => Mood
  react: (kind: Reaction) => void
  move: (name: Move) => void
  arms: (name: "wave" | "cheer") => void
  glitch: () => void
  look: (dx: number, dy: number) => void
  startTalk: () => void
  stopTalk: () => void
  viseme: (v: Viseme) => void
  accent: (strong: boolean) => void
}

let reduceMotion = false
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => {
    reduceMotion = !!v
  })
  .catch(() => {})

const Layer = memo(function Layer({ xml, size }: { xml: string; size: number }) {
  return <SvgXml xml={xml} width={size} height={size} style={StyleSheet.absoluteFill} />
})

type Frames = [number, number][]

/** Plays keyframes (offset 0..1, value) on one value over `dur` ms. */
function frames(v: Animated.Value, kf: Frames, dur: number, easing = Easing.out(Easing.quad)) {
  v.setValue(kf[0][1])
  const seq: Animated.CompositeAnimation[] = []
  for (let i = 1; i < kf.length; i++) {
    seq.push(
      Animated.timing(v, {
        toValue: kf[i][1],
        duration: Math.max(1, (kf[i][0] - kf[i - 1][0]) * dur),
        easing,
        useNativeDriver: true,
      }),
    )
  }
  return Animated.sequence(seq)
}

type Body = {
  tx: Animated.Value
  ty: Animated.Value
  rot: Animated.Value
  sx: Animated.Value
  sy: Animated.Value
  op: Animated.Value
}
const makeBody = (): Body => ({
  tx: new Animated.Value(0),
  ty: new Animated.Value(0),
  rot: new Animated.Value(0),
  sx: new Animated.Value(1),
  sy: new Animated.Value(1),
  op: new Animated.Value(1),
})

/** Transforms that turn and squash from the feet, like the design page (origin at the bottom). */
function bodyTransform(b: Body, size: number, k: number) {
  return [
    { translateY: size / 2 },
    { translateX: Animated.multiply(b.tx, k) },
    { translateY: Animated.multiply(b.ty, k) },
    { rotate: b.rot.interpolate({ inputRange: [-360, 360], outputRange: ["-360deg", "360deg"] }) },
    { scaleX: b.sx },
    { scaleY: b.sy },
    { translateY: -size / 2 },
  ]
}

type Props = {
  who: Who
  size?: number
  /** Starting mood. */
  mood?: Mood
  /** How it arrives. */
  enter?: Move
  /** Called once the handle is ready. */
  onReady?: (rig: RigHandle) => void
}

export const Rig = forwardRef<RigHandle, Props>(function Rig(
  { who, size = 84, mood = "idle", enter, onReady },
  ref,
) {
  const [pose, setPose] = useState<Pose>({ ...REST_POSE, mood, look: MOODS[mood].look ?? [0, 0] })
  const poseRef = useRef(pose)
  const set = (patch: Partial<Pose>) => {
    poseRef.current = { ...poseRef.current, ...patch }
    setPose(poseRef.current)
  }
  const alive = useRef(true)
  const talking = useRef(false)
  const busy = useRef(false)
  const armHold = useRef(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const later = (ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      if (alive.current) fn()
    }, ms)
    timers.current.push(t)
    if (timers.current.length > 60) timers.current.splice(0, 30)
  }

  const mover = useRef(makeBody()).current
  const all = useRef(makeBody()).current
  const accentB = useRef(makeBody()).current
  const breathe = useRef(new Animated.Value(0)).current
  const k = size / 110

  // ---------- life: breathing, blinking, fidgets ----------
  useEffect(() => {
    alive.current = true
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()

    const blink = () => {
      later(1800 + Math.random() * 3800, () => {
        if (MOODS[poseRef.current.mood].eyes !== "happy") {
          set({ blink: true })
          later(110, () => set({ blink: false }))
          if (Math.random() < 0.18) {
            later(220, () => set({ blink: true }))
            later(320, () => set({ blink: false }))
          }
        }
        blink()
      })
    }
    blink()

    const fidget = () => {
      later(5200 + Math.random() * 4200, () => {
        if (!talking.current && !busy.current && !reduceMotion) {
          const special =
            who === "bramble"
              ? "specs"
              : who === "glitch"
                ? "flick"
                : who === "tusk"
                  ? "glare"
                  : "bounce"
          const pick = ["glance", "tilt", "bounce", special, special][Math.floor(Math.random() * 5)]
          doFidget(pick)
        }
        fidget()
      })
    }
    fidget()

    if (enter) handle.move(enter)
    onReady?.(handle)
    return () => {
      alive.current = false
      loop.stop()
      timers.current.forEach(clearTimeout)
      timers.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function doFidget(f: string) {
    if (f === "glance") {
      const keep = poseRef.current.look
      set({ look: [-2.4, 0] })
      later(520, () => set({ look: [2.4, -0.5] }))
      later(1100, () => set({ look: keep }))
    } else if (f === "tilt") {
      frames(
        all.rot,
        [
          [0, 0],
          [0.3, -5],
          [0.7, -5],
          [1, 0],
        ],
        1400,
        Easing.inOut(Easing.quad),
      ).start()
    } else if (f === "bounce") {
      Animated.parallel([
        frames(
          all.sx,
          [
            [0, 1],
            [0.2, 1.05],
            [0.5, 0.97],
            [0.8, 1.02],
            [1, 1],
          ],
          520,
        ),
        frames(
          all.sy,
          [
            [0, 1],
            [0.2, 0.94],
            [0.5, 1.04],
            [0.8, 0.98],
            [1, 1],
          ],
          520,
        ),
        frames(
          all.ty,
          [
            [0, 0],
            [0.2, 0],
            [0.5, -5],
            [0.8, 0],
            [1, 0],
          ],
          520,
        ),
      ]).start()
    } else if (f === "specs") {
      specs()
    } else if (f === "flick") {
      handle.glitch()
      boing()
    } else if (f === "glare") {
      const m = poseRef.current.mood
      handle.mood("skeptic")
      later(1300, () => handle.mood(m))
    }
  }

  function specs() {
    if (who !== "bramble") return
    set({ specs: 1.5 })
    later(90, () => set({ specs: 3 }))
    later(520, () => set({ specs: 1.5 }))
    later(640, () => set({ specs: 0 }))
  }

  function boing() {
    if (who === "bramble") return specs()
    if (who !== "glitch") return
    const steps = [-18, 13, -7, 3, 0]
    steps.forEach((a, i) => later(70 + i * 130, () => set({ wag: a })))
  }

  function armsFor(L: number, R: number, ms: number) {
    armHold.current = true
    set({ armL: L, armR: R })
    later(ms, () => {
      armHold.current = false
      set({ armL: 0, armR: 0 })
    })
  }

  // While talking, the arms gesture gently.
  useEffect(() => {
    const id = setInterval(() => {
      if (!talking.current || armHold.current) return
      const p = poseRef.current
      set(p.armL ? { armL: 0, armR: 0 } : { armL: 9, armR: -11 })
    }, 600)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handle: RigHandle = useMemo(
    () => ({
      who,
      teacher: CAST[who].teacher,
      current: () => poseRef.current.mood,
      mood: (m: Mood) => {
        const M = MOODS[m] ?? MOODS.idle
        set({
          mood: m,
          look: M.look ?? [0, 0],
          viseme: talking.current ? poseRef.current.viseme : null,
        })
      },
      look: (dx: number, dy: number) => set({ look: [dx, dy] }),
      viseme: (v: Viseme) => set({ viseme: v }),
      startTalk: () => {
        talking.current = true
      },
      stopTalk: () => {
        talking.current = false
        if (!armHold.current) set({ viseme: null, armL: 0, armR: 0 })
        else set({ viseme: null })
      },
      accent: (strong: boolean) => {
        if (reduceMotion) return
        const d = strong ? 230 : 170
        Animated.parallel([
          frames(
            accentB.sx,
            [
              [0, 1],
              [0.35, 1.025],
              [0.7, 0.985],
              [1, 1],
            ],
            d,
          ),
          frames(
            accentB.sy,
            [
              [0, 1],
              [0.35, 0.97],
              [0.7, 1.03],
              [1, 1],
            ],
            d,
          ),
          frames(
            accentB.ty,
            [
              [0, 0],
              [0.35, strong ? 1.5 : 1],
              [0.7, strong ? -2.5 : -1.5],
              [1, 0],
            ],
            d,
          ),
        ]).start()
      },
      glitch: () => {
        if (reduceMotion) return
        frames(
          all.tx,
          [
            [0, 3],
            [0.25, -3],
            [0.5, 3],
            [0.75, -3],
            [1, 0],
          ],
          450,
          Easing.step0,
        ).start()
      },
      arms: (name) => {
        if (name === "cheer") armsFor(70, -70, 900)
        else {
          armHold.current = true
          ;[-55, -30, -55, -30, 0].forEach((a, i) =>
            later(i * 180, () => {
              set({ armR: a })
              if (i === 4) armHold.current = false
            }),
          )
        }
      },
      move: (name: Move) => {
        if (reduceMotion && name !== "pop") return
        mover.op.setValue(1)
        let anim: Animated.CompositeAnimation
        if (name === "pop") {
          anim = Animated.parallel([
            frames(
              mover.sx,
              [
                [0, 0.2],
                [0.55, 1.12],
                [0.75, 0.95],
                [1, 1],
              ],
              500,
            ),
            frames(
              mover.sy,
              [
                [0, 0.2],
                [0.55, 0.88],
                [0.75, 1.06],
                [1, 1],
              ],
              500,
            ),
            frames(
              mover.ty,
              [
                [0, 30],
                [0.55, 0],
                [1, 0],
              ],
              500,
            ),
            frames(
              mover.op,
              [
                [0, 0],
                [0.4, 1],
                [1, 1],
              ],
              500,
            ),
          ])
        } else if (name === "hop") {
          anim = Animated.parallel([
            frames(
              mover.sx,
              [
                [0, 1.1],
                [0.35, 0.94],
                [0.7, 1.08],
                [1, 1],
              ],
              550,
            ),
            frames(
              mover.sy,
              [
                [0, 0.88],
                [0.35, 1.08],
                [0.7, 0.92],
                [1, 1],
              ],
              550,
            ),
            frames(
              mover.ty,
              [
                [0, 0],
                [0.35, -22],
                [0.7, 0],
                [1, 0],
              ],
              550,
            ),
          ])
        } else if (name === "droop") {
          anim = Animated.parallel([
            frames(
              mover.ty,
              [
                [0, 0],
                [0.3, 5],
                [0.7, 5],
                [1, 0],
              ],
              900,
            ),
            frames(
              mover.rot,
              [
                [0, 0],
                [0.3, -6],
                [0.7, -6],
                [1, 0],
              ],
              900,
            ),
            frames(
              mover.sy,
              [
                [0, 1],
                [0.3, 0.95],
                [0.7, 0.95],
                [1, 1],
              ],
              900,
            ),
          ])
        } else if (name === "shake") {
          anim = frames(
            mover.tx,
            [
              [0, 0],
              [0.2, -6],
              [0.4, 6],
              [0.6, -6],
              [0.8, 6],
              [1, 0],
            ],
            400,
          )
        } else if (name === "poof") {
          anim = Animated.parallel([
            frames(
              mover.sx,
              [
                [0, 1],
                [1, 1.4],
              ],
              500,
            ),
            frames(
              mover.sy,
              [
                [0, 1],
                [1, 1.4],
              ],
              500,
            ),
            frames(
              mover.op,
              [
                [0, 1],
                [1, 0],
              ],
              500,
            ),
          ])
        } else {
          anim = Animated.parallel([
            frames(
              mover.tx,
              [
                [0, 160],
                [1, 0],
              ],
              600,
              Easing.bezier(0.5, 0, 0.3, 1.4),
            ),
            frames(
              mover.rot,
              [
                [0, 25],
                [1, 0],
              ],
              600,
              Easing.bezier(0.5, 0, 0.3, 1.4),
            ),
            frames(
              mover.sx,
              [
                [0, 0.6],
                [1, 1],
              ],
              600,
            ),
            frames(
              mover.sy,
              [
                [0, 0.6],
                [1, 1],
              ],
              600,
            ),
            frames(
              mover.op,
              [
                [0, 0],
                [0.5, 1],
                [1, 1],
              ],
              600,
            ),
          ])
        }
        anim.start()
      },
      react: (kind: Reaction) => {
        if (!alive.current) return
        busy.current = true
        later(1200, () => (busy.current = false))
        if (kind === "yay") {
          handle.mood("happy")
          handle.move("hop")
          boing()
          set({ sparkle: true })
          later(800, () => set({ sparkle: false }))
        } else if (kind === "oops") {
          handle.mood("oops")
          if (!reduceMotion)
            frames(
              all.rot,
              [
                [0, 0],
                [0.2, -7],
                [0.4, 6],
                [0.6, -4],
                [0.8, 2],
                [1, 0],
              ],
              560,
            ).start()
          set({ sweat: true })
          later(1200, () => set({ sweat: false }))
        } else if (kind === "wow") {
          handle.mood("wow")
          if (!reduceMotion)
            Animated.parallel([
              frames(
                all.ty,
                [
                  [0, 0],
                  [0.33, -7],
                  [0.66, 0],
                  [1, 0],
                ],
                480,
              ),
              frames(
                all.sx,
                [
                  [0, 1],
                  [0.33, 1.06],
                  [0.66, 0.98],
                  [1, 1],
                ],
                480,
              ),
              frames(
                all.sy,
                [
                  [0, 1],
                  [0.33, 1.06],
                  [0.66, 1.02],
                  [1, 1],
                ],
                480,
              ),
            ]).start()
          boing()
        } else if (kind === "stern") {
          handle.mood("stern")
          if (!reduceMotion)
            Animated.parallel([
              frames(
                all.ty,
                [
                  [0, 0],
                  [0.25, -3],
                  [0.75, -3],
                  [1, 0],
                ],
                900,
                Easing.inOut(Easing.quad),
              ),
              frames(
                all.sx,
                [
                  [0, 1],
                  [0.25, 1.07],
                  [0.75, 1.07],
                  [1, 1],
                ],
                900,
                Easing.inOut(Easing.quad),
              ),
              frames(
                all.sy,
                [
                  [0, 1],
                  [0.25, 1.07],
                  [0.75, 1.07],
                  [1, 1],
                ],
                900,
                Easing.inOut(Easing.quad),
              ),
            ]).start()
          specs()
        } else if (kind === "laugh") {
          handle.mood("happy")
          if (!reduceMotion)
            frames(
              all.ty,
              [
                [0, 0],
                [0.16, -3],
                [0.33, 0],
                [0.5, -3],
                [0.66, 0],
                [0.83, -2],
                [1, 0],
              ],
              620,
            ).start()
        } else if (kind === "think") {
          handle.mood("think")
          if (!reduceMotion) {
            frames(
              all.rot,
              [
                [0, 0],
                [1, 6],
              ],
              500,
            ).start()
            later(1900, () =>
              frames(
                all.rot,
                [
                  [0, 6],
                  [1, 0],
                ],
                400,
                Easing.inOut(Easing.quad),
              ).start(),
            )
          }
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [who],
  )
  useImperativeHandle(ref, () => handle, [handle])

  const M = MOODS[pose.mood]
  const back = useMemo(
    () => backLayer(who, !!M.cheeks, pose.armL, pose.wag),
    [who, M.cheeks, pose.armL, pose.wag],
  )
  const eyes = useMemo(
    () => eyesLayer(who, M.eyes, pose.blink, pose.look),
    [who, M.eyes, pose.blink, pose.look],
  )
  const front = useMemo(() => frontLayer(who, pose.armR, pose.specs), [who, pose.armR, pose.specs])
  const top = topLayer(who, pose)

  const bsx = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] })
  const bsy = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] })
  const inner = {
    ...accentB,
    sx: Animated.multiply(accentB.sx, bsx) as unknown as Animated.Value,
    sy: Animated.multiply(accentB.sy, bsy) as unknown as Animated.Value,
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        opacity: mover.op,
        transform: bodyTransform(mover, size, k),
      }}
    >
      <Animated.View style={[styles.fill, { transform: bodyTransform(all, size, k) }]}>
        <Animated.View style={[styles.fill, { transform: bodyTransform(inner, size, k) }]}>
          <View style={styles.fill}>
            <Layer xml={back} size={size} />
            <Layer xml={eyes} size={size} />
            <Layer xml={front} size={size} />
            <Layer xml={top} size={size} />
          </View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  )
})

const styles = StyleSheet.create({ fill: { flex: 1 } })
