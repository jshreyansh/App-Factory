/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video cards use a few fixed accents alongside @app-factory/ui */
import { FC, useCallback, useState } from "react"
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native"
import { useVideoPlayer } from "expo-video"
import { AdBanner, useAds } from "@app-factory/ads"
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
  deleteSession,
  listSessions,
  makeSession,
  newId,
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
  const { adsOn } = useAds()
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
        : video.name?.replace(/\.[a-z0-9]+$/i, "") ||
          (video.kind === "audio" ? "Song" : "Practice"),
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

  return (
    <View style={styles.root}>
      <Screen
        scroll
        footer={adsOn ? <AdBanner placement="home" style={styles.banner} /> : undefined}
        header={
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <View style={styles.logo}>
                <Icon name="mirror" size={16} color="#fff" />
              </View>
              <Text style={styles.brand}>{factoryConfig.displayName}</Text>
            </View>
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
        }
      >
        <View style={styles.body}>
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>Learn any dance,{"\n"}step by step.</Text>
            <Text style={styles.heroSub}>
              Mirror it, slow it down, loop the hard part and record yourself beside it. Everything
              stays on your phone.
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

          {canPickMusic ? (
            <PressableScale onPress={pickMusic} disabled={busy} testID="home-pick-music">
              <View style={styles.sample}>
                <View style={styles.sampleIcon}>
                  <Icon name="music" size={16} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Practise to a song</Text>
                  <Text style={styles.cardSub}>MP3, M4A or WAV from Files. Loop any part.</Text>
                </View>
                <Icon name="chevron-right" size={18} color="rgba(255,255,255,0.5)" />
              </View>
            </PressableScale>
          ) : null}

          <PressableScale onPress={sample} disabled={busy} testID="home-sample">
            <View style={styles.sample}>
              <View style={styles.sampleIcon}>
                <Icon name="play" size={16} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Try the sample</Text>
                <Text style={styles.cardSub}>32 seconds at 120 BPM, already split into steps</Text>
              </View>
            </View>
          </PressableScale>

          <View style={{ gap: 12 }}>
            <View style={styles.sectionHeader}>
              <Text style={styles.section}>Your dances</Text>
              {!unlocked && sessions.length > 0 ? (
                <PressableScale
                  onPress={() => {
                    track("paywall_shown", { reason: "home_badge" })
                    navigation.navigate("Paywall")
                  }}
                  testID="home-unlock"
                >
                  <View style={styles.unlockPill}>
                    <Icon name="crown" size={13} color={RED} />
                    <Text style={styles.unlockText}>Unlock all</Text>
                  </View>
                </PressableScale>
              ) : null}
            </View>
            {sessions.length === 0 ? (
              <View style={styles.empty}>
                <Icon name="film" size={26} color="rgba(255,255,255,0.35)" />
                <Text style={[styles.cardSub, { textAlign: "center" }]}>
                  Your dance videos show up here. Upload one or try the sample to start.
                </Text>
              </View>
            ) : (
              sessions.map((s) => {
                const steps = stepsFromBoundaries(s.boundaries, s.duration)
                const meta = [
                  s.boundaries.length ? `${steps.length} steps` : null,
                  s.beat ? `${s.beat.bpm} BPM` : null,
                  s.loops.length ? `${s.loops.length} loop${s.loops.length > 1 ? "s" : ""}` : null,
                  s.takes.length ? `${s.takes.length} take${s.takes.length > 1 ? "s" : ""}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
                return (
                  <PressableScale
                    key={s.id}
                    onPress={() => navigation.navigate("Practice", { sessionId: s.id })}
                    onLongPress={() => remove(s)}
                    testID={`session-${s.id}`}
                  >
                    <View style={styles.session}>
                      <View style={styles.thumb}>
                        <Icon name={s.kind === "audio" ? "music" : "play"} size={18} color="#fff" />
                        <View style={styles.thumbBadge}>
                          <Text style={styles.thumbBadgeText}>{formatTime(s.duration)}</Text>
                        </View>
                      </View>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {s.isSample ? "Sample dance" : s.title}
                        </Text>
                        <Text style={styles.cardSub} numberOfLines={1}>
                          {meta || "Tap to practise"}
                        </Text>
                      </View>
                      <PressableScale onPress={() => remove(s)} accessibilityLabel="Delete session">
                        <View style={styles.trash}>
                          <Icon name="trash" size={16} color="rgba(255,255,255,0.55)" />
                        </View>
                      </PressableScale>
                    </View>
                  </PressableScale>
                )
              })
            )}
          </View>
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

const RED = "#E1002D"

const styles = StyleSheet.create({
  banner: { marginHorizontal: -20 },
  body: { gap: 18, paddingTop: 8 },
  brand: { color: "#fff", fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  brandRow: { alignItems: "center", flexDirection: "row", gap: 10 },
  cardSub: { color: "rgba(255,255,255,0.6)", fontSize: 13 },
  cardTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  empty: {
    alignItems: "center",
    backgroundColor: "#141416",
    borderRadius: 18,
    gap: 10,
    padding: 24,
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    height: 56,
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  hero: { gap: 10, paddingVertical: 6 },
  heroSub: { color: "rgba(255,255,255,0.65)", fontSize: 15, lineHeight: 21 },
  heroTitle: {
    color: "#fff",
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -0.8,
    lineHeight: 40,
  },
  iconBtn: {
    alignItems: "center",
    backgroundColor: "#1c1c1f",
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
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
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 9,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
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
  root: { backgroundColor: "#000", flex: 1 },
  sample: {
    alignItems: "center",
    backgroundColor: "#141416",
    borderRadius: 18,
    flexDirection: "row",
    gap: 12,
    padding: 14,
  },
  sampleIcon: {
    alignItems: "center",
    backgroundColor: "#26262a",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  section: { color: "#fff", fontSize: 18, fontWeight: "800" },
  sectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  session: {
    alignItems: "center",
    backgroundColor: "#141416",
    borderRadius: 18,
    flexDirection: "row",
    gap: 12,
    padding: 10,
  },
  thumb: {
    alignItems: "center",
    backgroundColor: "#26262a",
    borderRadius: 12,
    height: 64,
    justifyContent: "center",
    width: 64,
  },
  thumbBadge: {
    backgroundColor: "rgba(0,0,0,0.7)",
    borderRadius: 6,
    bottom: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    position: "absolute",
    right: 4,
  },
  thumbBadgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  trash: { padding: 8 },
  unlockPill: {
    alignItems: "center",
    backgroundColor: "rgba(225,0,45,0.15)",
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  unlockText: { color: "#ff4d6d", fontSize: 12, fontWeight: "700" },
})
