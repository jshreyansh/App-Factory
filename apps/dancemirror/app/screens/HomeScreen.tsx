/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video cards use a few fixed accents alongside @app-factory/ui */
import { FC, useCallback, useState } from "react"
import { Alert, StyleSheet, View } from "react-native"
import { useVideoPlayer } from "expo-video"
import { useEntitlement } from "@app-factory/paywall"
import { track } from "@app-factory/telemetry"
import { BrandGradient, Icon, IconButton, PressableScale, Screen, Text } from "@app-factory/ui"
import { useFocusEffect } from "@react-navigation/native"

import { canKeepAnotherSession } from "@/dance/access"
import { loadSampleVideo, pickReferenceVideo, type PickedVideo } from "@/dance/pickVideo"
import {
  deleteSession,
  listSessions,
  makeSession,
  newId,
  saveSession,
  storeReferenceVideo,
  type Session,
} from "@/dance/sessions"
import { formatTime, stepsFromBoundaries } from "@/dance/steps"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface Props extends AppStackScreenProps<"Home"> {}

export const HomeScreen: FC<Props> = function HomeScreen({ navigation }) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [busy, setBusy] = useState(false)
  const { isActive: unlocked } = useEntitlement()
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
    const session = makeSession({
      id,
      title: isSample ? "Sample beat" : video.name?.replace(/\.[a-z0-9]+$/i, "") || "Practice",
      videoUri: uri,
      duration,
      isSample,
    })
    saveSession(session)
    setSessions(listSessions())
    track(isSample ? "sample_opened" : "reference_picked", { sessions: count + 1 })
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
      Alert.alert("Couldn't open that video", e instanceof Error ? e.message : "Try another one.")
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
    <Screen
      scroll
      header={
        <View style={styles.header}>
          <Text variant="heading">{factoryConfig.displayName}</Text>
          <IconButton
            icon="settings"
            accessibilityLabel="Settings"
            onPress={() => navigation.navigate("Settings")}
            testID="home-settings"
          />
        </View>
      }
    >
      <View className="gap-6 pt-2">
        <Text variant="body" tone="muted">
          Learn any dance from a video: mirror it, slow it down, split it into 8-beat steps, save
          named loops and record yourself beside it. Everything stays on your phone.
        </Text>

        <PressableScale onPress={pick} disabled={busy} testID="home-pick">
          <View style={styles.pick}>
            <BrandGradient angle="diagonal" style={StyleSheet.absoluteFill} />
            <View style={styles.pickIcon}>
              <Icon name="photos" size={26} tone="brand-foreground" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.pickTitle}>Pick a dance video</Text>
              <Text style={styles.pickSub}>From your photo library</Text>
            </View>
            <Icon name="chevron-right" size={20} tone="brand-foreground" />
          </View>
        </PressableScale>

        <PressableScale onPress={sample} disabled={busy} testID="home-sample">
          <View style={styles.sample}>
            <Icon name="sparkles" size={20} tone="brand" />
            <View style={{ flex: 1 }}>
              <Text variant="label">Try the sample</Text>
              <Text variant="caption" tone="muted">
                A 32-second 120 BPM clip to try mirror, slow-mo, loops and beat steps
              </Text>
            </View>
          </View>
        </PressableScale>

        <View className="gap-3">
          <View style={styles.sectionHeader}>
            <Text variant="subheading">Your sessions</Text>
            {!unlocked && sessions.length > 0 ? (
              <PressableScale
                onPress={() => {
                  track("paywall_shown", { reason: "home_badge" })
                  navigation.navigate("Paywall")
                }}
                testID="home-unlock"
              >
                <View style={styles.unlockPill}>
                  <Icon name="crown" size={14} tone="brand" />
                  <Text variant="caption" tone="brand">
                    Unlock forever
                  </Text>
                </View>
              </PressableScale>
            ) : null}
          </View>
          {sessions.length === 0 ? (
            <View style={styles.empty}>
              <Text variant="body" tone="muted" align="center">
                No sessions yet. Pick a video or try the sample to start practising.
              </Text>
            </View>
          ) : (
            sessions.map((s) => {
              const steps = stepsFromBoundaries(s.boundaries, s.duration)
              return (
                <PressableScale
                  key={s.id}
                  onPress={() => navigation.navigate("Practice", { sessionId: s.id })}
                  onLongPress={() => remove(s)}
                  testID={`session-${s.id}`}
                >
                  <View style={styles.session}>
                    <View style={styles.thumb}>
                      <Icon name="camera" size={22} tone="brand" />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="label" numberOfLines={1}>
                        {s.title}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {formatTime(s.duration)}
                        {s.boundaries.length ? ` · ${steps.length} steps` : ""}
                        {s.beat ? ` · ${s.beat.bpm} BPM` : ""}
                        {s.loops.length
                          ? ` · ${s.loops.length} loop${s.loops.length > 1 ? "s" : ""}`
                          : ""}
                        {s.takes.length
                          ? ` · ${s.takes.length} take${s.takes.length > 1 ? "s" : ""}`
                          : ""}
                      </Text>
                    </View>
                    <PressableScale onPress={() => remove(s)} accessibilityLabel="Delete session">
                      <Icon name="trash" size={18} tone="muted" />
                    </PressableScale>
                  </View>
                </PressableScale>
              )
            })
          )}
        </View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  empty: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 22 },
  header: {
    alignItems: "center",
    flexDirection: "row",
    height: 56,
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  pick: {
    alignItems: "center",
    borderRadius: 24,
    flexDirection: "row",
    gap: 14,
    overflow: "hidden",
    padding: 18,
  },
  pickIcon: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 24,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  pickSub: { color: "rgba(255,255,255,0.88)", fontSize: 13 },
  pickTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  sample: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    flexDirection: "row",
    gap: 12,
    padding: 14,
  },
  sectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  session: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    flexDirection: "row",
    gap: 12,
    padding: 12,
  },
  thumb: {
    alignItems: "center",
    backgroundColor: "#FCE4F0",
    borderRadius: 12,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  unlockPill: {
    alignItems: "center",
    backgroundColor: "#FCE4F0",
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
})
