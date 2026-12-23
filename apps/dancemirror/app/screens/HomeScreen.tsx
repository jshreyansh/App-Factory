/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video cards use a few fixed accents alongside @app-factory/ui */
import { FC, useCallback, useEffect, useState } from "react"
import { ActivityIndicator, Alert, Image, StyleSheet, View } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useVideoPlayer, VideoView } from "expo-video"
import { track } from "@app-factory/telemetry"
import { Icon, PressableScale, Screen, Text } from "@app-factory/ui"
import { useFocusEffect } from "@react-navigation/native"

import { canKeepAnotherSession } from "@/dance/access"
import {
  canPickMusic,
  loadSampleVideo,
  pickErrorMessage,
  pickReferenceAudio,
  pickReferenceVideo,
  type PickedVideo,
} from "@/dance/pickVideo"
import {
  defaultTitle,
  deleteSession,
  displayTitle,
  displayTitles,
  listSessions,
  makeSession,
  newId,
  renameSession,
  saveSession,
  storeReferenceVideo,
  storeSessionFile,
  type Session,
} from "@/dance/sessions"
import { formatTime, stepsFromBoundaries } from "@/dance/steps"
import { useUnlocked } from "@/dance/testerPro"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface Props extends AppStackScreenProps<"Home"> {}

export const HomeScreen: FC<Props> = function HomeScreen({ navigation }) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [busy, setBusy] = useState(false)
  const { isActive: unlocked } = useUnlocked()
  // Used only to read a picked video's duration when the picker doesn't give one.
  const probe = useVideoPlayer(null)

  useFocusEffect(
    useCallback(() => {
      setSessions(listSessions())
    }, []),
  )

  async function durationOf(video: PickedVideo): Promise<number> {
    if (video.duration && video.duration > 0) return video.duration
    try {
      await probe.replaceAsync(video.uri)
      for (let i = 0; i < 30 && !(probe.duration > 0); i++) {
        await new Promise((r) => setTimeout(r, 100))
      }
      return probe.duration > 0 ? probe.duration : 0
    } catch {
      return 0
    }
  }

  async function open(video: PickedVideo, isSample = false) {
    const id = newId()
    const uri = storeReferenceVideo(id, video.uri)
    const duration = await durationOf({ ...video, uri })
    const count = listSessions().length
    let posterUri: string | undefined
    if (video.posterUri) {
      try {
        posterUri = storeSessionFile(id, video.posterUri, "poster.jpg")
      } catch {
        posterUri = undefined
      }
    }
    const session = makeSession({
      id,
      title: isSample
        ? "Sample beat"
        : defaultTitle(
            video.name,
            video.kind ?? "video",
            Date.now(),
            listSessions().map((x) => x.title),
          ),
      videoUri: uri,
      duration,
      isSample,
      kind: video.kind,
      posterUri,
      artist: video.artist,
    })
    saveSession(session)
    setSessions(listSessions())
    track(isSample ? "sample_opened" : "reference_picked", {
      sessions: count + 1,
      kind: video.kind ?? "video",
    })
    navigation.navigate("Practice", { sessionId: id })
  }

  /** Free users keep one session. A new one asks for the unlock, or replaces the oldest. */
  async function start(video: PickedVideo, isSample = false) {
    const existing = listSessions()
    if (canKeepAnotherSession(existing.length, unlocked)) {
      await open(video, isSample)
      return
    }
    Alert.alert(
      "Keep more than one session?",
      "The free version keeps one practice session on this phone. Unlock once to keep them all.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Replace oldest",
          style: "destructive",
          onPress: () => {
            deleteSession(existing[existing.length - 1].id)
            open(video, isSample)
          },
        },
        {
          text: "Unlock",
          onPress: () => {
            track("paywall_shown", { reason: "second_session" })
            navigation.navigate("Paywall")
          },
        },
      ],
    )
  }

  async function pick() {
    setBusy(true)
    try {
      const video = await pickReferenceVideo()
      if (video) await start(video)
    } catch (e) {
      track("pick_failed", { reason: e instanceof Error ? e.message.slice(0, 120) : "unknown" })
      Alert.alert("Couldn't open that video", pickErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function pickMusic() {
    setBusy(true)
    try {
      const song = await pickReferenceAudio()
      if (song) await start(song)
    } catch (e) {
      track("pick_failed", {
        kind: "audio",
        reason: e instanceof Error ? e.message.slice(0, 120) : "unknown",
      })
      Alert.alert("Couldn't open that song", pickErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function sample() {
    setBusy(true)
    try {
      const existing = listSessions().find((s) => s.isSample)
      if (existing) {
        navigation.navigate("Practice", { sessionId: existing.id })
        return
      }
      await start(await loadSampleVideo(), true)
    } finally {
      setBusy(false)
    }
  }

  function rename(s: Session) {
    Alert.prompt(
      "Rename",
      undefined,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Save",
          onPress: (value?: string) => {
            if (!value?.trim()) return
            renameSession(s.id, value)
            setSessions(listSessions())
            track("session_renamed")
          },
        },
      ],
      "plain-text",
      displayTitle(s),
    )
  }

  /** Long press on a dance, or its ⋯ button: rename or delete. */
  function menu(s: Session) {
    Alert.alert(displayTitle(s), undefined, [
      { text: "Rename", onPress: () => rename(s) },
      { text: "Delete", style: "destructive", onPress: () => remove(s) },
      { text: "Cancel", style: "cancel" },
    ])
  }

  function remove(s: Session) {
    Alert.alert("Delete this session?", "Its video and takes are removed from this phone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteSession(s.id)
          setSessions(listSessions())
        },
      },
    ])
  }

  const names = displayTitles(sessions)
  const latest = sessions[0]
  const earlier = sessions.slice(1)
  const live = (s: Session) => sessions.indexOf(s) < LIVE_FRAMES

  const metaOf = (s: Session) => {
    const steps = stepsFromBoundaries(s.boundaries, s.duration)
    return [
      s.boundaries.length ? `${steps.length} steps` : null,
      s.beat ? `${Math.round(s.beat.bpm)} BPM` : null,
      s.takes.length ? `${s.takes.length} take${s.takes.length > 1 ? "s" : ""}` : null,
    ]
      .filter(Boolean)
      .join(" · ")
  }

  const openSession = (s: Session) => navigation.navigate("Practice", { sessionId: s.id })

  const songTile = canPickMusic ? (
    <Tile
      icon="music"
      title="Song"
      sub="MP3 or M4A"
      onPress={pickMusic}
      disabled={busy}
      testID="home-pick-music"
    />
  ) : null
  const sampleTile = (
    <Tile
      icon="play"
      title="Sample"
      sub="32s, in steps"
      onPress={sample}
      disabled={busy}
      testID="home-sample"
    />
  )

  return (
    <View style={styles.root}>
      <Screen
        scroll
        header={
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <Image source={APP_ICON} style={styles.logo} />
              <Text style={styles.brand}>{factoryConfig.displayName}</Text>
            </View>
            <View style={styles.headerActions}>
              <PressableScale
                onPress={() => navigation.navigate("CoachLab")}
                accessibilityLabel="Coach lab"
                testID="home-coach-lab"
              >
                <View style={styles.labBtn}>
                  <Icon name="skeleton" size={18} color="#fff" />
                  <Text style={styles.labText}>Coach lab</Text>
                </View>
              </PressableScale>
              <PressableScale
                onPress={() => navigation.navigate("Settings")}
                accessibilityLabel="Settings"
                testID="home-settings"
              >
                <View style={styles.iconBtn}>
                  <Icon name="settings" size={20} color="#fff" />
                </View>
              </PressableScale>
            </View>
          </View>
        }
      >
        <View style={styles.body}>
          {latest ? (
            <>
              <Text style={styles.kicker}>Pick up where you left off</Text>
              <PressableScale
                onPress={() => openSession(latest)}
                onLongPress={() => menu(latest)}
                testID={`session-${latest.id}`}
              >
                <View style={styles.hero}>
                  <Frame session={latest} live />
                  <LinearGradient
                    colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.55)", "rgba(0,0,0,0.92)"]}
                    locations={[0.3, 0.65, 1]}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  />
                  <MoreButton onPress={() => menu(latest)} style={styles.heroMore} />
                  <View style={styles.heroDuration}>
                    <Text style={styles.badgeText}>{formatTime(latest.duration)}</Text>
                  </View>
                  <View style={styles.heroFoot}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.heroTitle} numberOfLines={1}>
                        {names[latest.id]}
                      </Text>
                      <Text style={styles.heroMeta} numberOfLines={1}>
                        {metaOf(latest) || "Tap to practise"}
                      </Text>
                    </View>
                    <View style={styles.playBtn}>
                      <Icon name="play" size={20} color="#fff" />
                    </View>
                  </View>
                </View>
              </PressableScale>

              <View style={styles.tiles}>
                <Tile
                  icon="film"
                  title="Video"
                  sub="From Photos"
                  primary
                  onPress={pick}
                  disabled={busy}
                  testID="home-pick"
                />
                {songTile}
                {sampleTile}
              </View>
            </>
          ) : (
            <>
              <View style={styles.intro}>
                <Text style={styles.introTitle}>Learn any dance,{"\n"}step by step.</Text>
                <Text style={styles.introSub}>
                  Mirror it, slow it down, loop the hard part and record yourself beside it.
                  Everything stays on your phone.
                </Text>
              </View>
              <PressableScale onPress={pick} disabled={busy} testID="home-pick">
                <View style={styles.pick}>
                  <View style={styles.pickIcon}>
                    <Icon name="film" size={24} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickTitle}>Upload a dance video</Text>
                    <Text style={styles.pickSub}>From your photo library</Text>
                  </View>
                  <Icon name="chevron-right" size={20} color="#fff" />
                </View>
              </PressableScale>
              <View style={styles.tiles}>
                {songTile}
                {sampleTile}
              </View>
            </>
          )}

          {earlier.length ? (
            <View style={{ gap: 12 }}>
              <View style={styles.sectionHeader}>
                <Text style={styles.section}>Your dances</Text>
                <Text style={styles.count}>{sessions.length}</Text>
              </View>
              <View style={styles.grid}>
                {earlier.map((s) => (
                  <PressableScale
                    key={s.id}
                    onPress={() => openSession(s)}
                    onLongPress={() => menu(s)}
                    style={styles.cell}
                    testID={`session-${s.id}`}
                  >
                    <View style={{ gap: 8 }}>
                      <View style={styles.cellFrame}>
                        <Frame session={s} live={live(s)} />
                        <MoreButton onPress={() => menu(s)} style={styles.cellMore} small />
                        {s.takes.length ? (
                          <View style={styles.takesBadge}>
                            <Icon name="record" size={10} color="#fff" />
                            <Text style={styles.badgeText}>{s.takes.length}</Text>
                          </View>
                        ) : null}
                        <View style={styles.cellDuration}>
                          <Text style={styles.badgeText}>{formatTime(s.duration)}</Text>
                        </View>
                      </View>
                      <View style={{ gap: 2, paddingHorizontal: 2 }}>
                        <Text style={styles.cellTitle} numberOfLines={1}>
                          {names[s.id]}
                        </Text>
                        <Text style={styles.cellMeta} numberOfLines={1}>
                          {metaOf(s) || "Not practised yet"}
                        </Text>
                      </View>
                    </View>
                  </PressableScale>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </Screen>
      {busy ? (
        <View style={styles.loading} pointerEvents="auto" testID="home-loading">
          <View style={styles.loadingCard}>
            <ActivityIndicator color="#fff" size="large" />
            <Text style={styles.loadingTitle}>Getting your video</Text>
            <Text style={styles.loadingSub}>
              Videos kept in iCloud download first, so long ones can take a moment. Keep the app
              open.
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}

const APP_ICON = require("@assets/images/app-icon-ios.png")
/** Dances past this many show an icon instead of a live frame, to keep the screen light. */
const LIVE_FRAMES = 12

/** The dance's picture: a still frame of the video, the song's cover, or a red gradient. */
function Frame({ session: s, live }: { session: Session; live: boolean }) {
  if (s.kind === "audio") {
    return s.posterUri ? (
      <Image source={{ uri: s.posterUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
    ) : (
      <LinearGradient
        colors={["#5a0014", "#1a0509"]}
        style={[StyleSheet.absoluteFill, styles.center]}
      >
        <Icon name="music" size={28} color="rgba(255,255,255,0.8)" />
      </LinearGradient>
    )
  }
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, styles.frameBg]}>
      <Icon name="film" size={24} color="rgba(255,255,255,0.3)" />
      {live ? <StillFrame uri={s.videoUri} duration={s.duration} /> : null}
    </View>
  )
}

/** A paused, muted player showing one frame a little way into the video. It never plays. */
function StillFrame({ uri, duration }: { uri: string; duration: number }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true
    p.loop = false
  })
  useEffect(() => {
    const at = Math.max(0, Math.min(1.5, duration / 4))
    const seek = () => {
      try {
        player.currentTime = at
      } catch {
        // The frame at zero is fine too.
      }
    }
    if (player.status === "readyToPlay") seek()
    const sub = player.addListener("statusChange", ({ status }) => {
      if (status === "readyToPlay") seek()
    })
    return () => sub.remove()
  }, [player, duration])
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      allowsPictureInPicture={false}
      allowsVideoFrameAnalysis={false}
      pointerEvents="none"
    />
  )
}

function MoreButton({
  onPress,
  style,
  small,
}: {
  onPress: () => void
  style: object
  small?: boolean
}) {
  return (
    <PressableScale onPress={onPress} accessibilityLabel="Rename or delete" style={style}>
      <View style={[styles.more, small && styles.moreSmall]}>
        <Icon name="more" size={small ? 14 : 18} color="#fff" />
      </View>
    </PressableScale>
  )
}

function Tile({
  icon,
  title,
  sub,
  primary,
  onPress,
  disabled,
  testID,
}: {
  icon: "film" | "music" | "play"
  title: string
  sub: string
  primary?: boolean
  onPress: () => void
  disabled?: boolean
  testID: string
}) {
  return (
    <PressableScale onPress={onPress} disabled={disabled} testID={testID} style={{ flex: 1 }}>
      <View style={[styles.tile, primary && styles.tilePrimary]}>
        <View style={[styles.tileIcon, primary && styles.tileIconPrimary]}>
          <Icon name={icon} size={18} color="#fff" />
        </View>
        <View style={{ gap: 1 }}>
          <Text style={styles.tileTitle}>{title}</Text>
          <Text style={[styles.tileSub, primary && styles.tileSubPrimary]} numberOfLines={1}>
            {sub}
          </Text>
        </View>
      </View>
    </PressableScale>
  )
}

const RED = "#E1002D"

const styles = StyleSheet.create({
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  body: { gap: 16, paddingBottom: 24, paddingTop: 4 },
  brand: { color: "#fff", fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  brandRow: { alignItems: "center", flexDirection: "row", gap: 10 },
  cell: { width: "48%" },
  cellDuration: {
    backgroundColor: "rgba(0,0,0,0.65)",
    borderRadius: 6,
    bottom: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    position: "absolute",
    right: 8,
    zIndex: 2,
  },
  cellFrame: {
    aspectRatio: 3 / 4,
    backgroundColor: "#141416",
    borderRadius: 18,
    overflow: "hidden",
  },
  cellMeta: { color: "rgba(255,255,255,0.55)", fontSize: 12 },
  cellMore: { position: "absolute", right: 6, top: 6, zIndex: 2 },
  cellTitle: { color: "#fff", fontSize: 15, fontWeight: "700" },
  center: { alignItems: "center", justifyContent: "center" },
  count: { color: "rgba(255,255,255,0.45)", fontSize: 15, fontWeight: "700" },
  frameBg: { backgroundColor: "#1a1a1d" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 18 },
  header: {
    alignItems: "center",
    flexDirection: "row",
    height: 56,
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  headerActions: { alignItems: "center", flexDirection: "row", gap: 8 },
  hero: {
    backgroundColor: "#141416",
    borderRadius: 26,
    height: 300,
    overflow: "hidden",
  },
  heroDuration: {
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 8,
    left: 14,
    paddingHorizontal: 8,
    paddingVertical: 3,
    position: "absolute",
    top: 14,
    zIndex: 2,
  },
  heroFoot: {
    alignItems: "flex-end",
    bottom: 0,
    flexDirection: "row",
    gap: 12,
    left: 0,
    padding: 18,
    position: "absolute",
    right: 0,
    zIndex: 2,
  },
  heroMeta: { color: "rgba(255,255,255,0.75)", fontSize: 14 },
  heroMore: { position: "absolute", right: 12, top: 12, zIndex: 2 },
  heroTitle: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.4,
    lineHeight: 29,
  },
  iconBtn: {
    alignItems: "center",
    backgroundColor: "#1c1c1f",
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  intro: { gap: 10, paddingVertical: 6 },
  introSub: { color: "rgba(255,255,255,0.65)", fontSize: 15, lineHeight: 21 },
  introTitle: {
    color: "#fff",
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -0.8,
    lineHeight: 40,
  },
  kicker: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  labBtn: {
    alignItems: "center",
    backgroundColor: "#1c1c1f",
    borderRadius: 20,
    flexDirection: "row",
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
  },
  labText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "center",
    padding: 32,
  },
  loadingCard: {
    alignItems: "center",
    backgroundColor: "#141416",
    borderRadius: 20,
    gap: 10,
    maxWidth: 320,
    padding: 24,
  },
  loadingSub: { color: "#9a9aa2", fontSize: 14, lineHeight: 20, textAlign: "center" },
  loadingTitle: { color: "#fff", fontSize: 17, fontWeight: "700", marginTop: 6 },
  logo: {
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    height: 32,
    width: 32,
  },
  more: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  moreSmall: { borderRadius: 14, height: 28, width: 28 },
  pick: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 20,
    flexDirection: "row",
    gap: 14,
    padding: 18,
  },
  pickIcon: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 24,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  pickSub: { color: "rgba(255,255,255,0.85)", fontSize: 13 },
  pickTitle: { color: "#fff", fontSize: 18, fontWeight: "800" },
  playBtn: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 26,
    height: 52,
    justifyContent: "center",
    paddingLeft: 3,
    width: 52,
  },
  root: { backgroundColor: "#000", flex: 1 },
  section: { color: "#fff", fontSize: 20, fontWeight: "800" },
  sectionHeader: { alignItems: "baseline", flexDirection: "row", gap: 8, marginTop: 10 },
  takesBadge: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 8,
    flexDirection: "row",
    gap: 4,
    left: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    position: "absolute",
    top: 8,
    zIndex: 2,
  },
  tile: {
    backgroundColor: "#141416",
    borderRadius: 18,
    gap: 12,
    padding: 14,
  },
  tileIcon: {
    alignItems: "center",
    backgroundColor: "#26262a",
    borderRadius: 17,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  tileIconPrimary: { backgroundColor: "rgba(255,255,255,0.2)" },
  tilePrimary: { backgroundColor: RED },
  tileSub: { color: "rgba(255,255,255,0.55)", fontSize: 12 },
  tileSubPrimary: { color: "rgba(255,255,255,0.85)" },
  tileTitle: { color: "#fff", fontSize: 15, fontWeight: "700" },
  tiles: { flexDirection: "row", gap: 10 },
})
