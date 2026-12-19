/* eslint-disable react-native/no-color-literals, no-restricted-imports -- the poster uses a fixed dark gradient and plain RN Text */
import { memo } from "react"
import { Image, StyleSheet, Text as RNText, View } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { Icon } from "@app-factory/ui"

type Props = {
  title: string
  artist?: string
  posterUri?: string
  /** Smaller type for picture-in-picture and side-by-side panes. */
  compact?: boolean
}

/**
 * What shows in place of the video when the reference is a music file: its cover art, blurred
 * behind itself, or a dark template with a music note when the file has none.
 */
export const PosterView = memo(function PosterView({ title, artist, posterUri, compact }: Props) {
  return (
    <View style={styles.fill}>
      {posterUri ? (
        <>
          <Image
            source={{ uri: posterUri }}
            style={styles.fill}
            blurRadius={40}
            resizeMode="cover"
          />
          <View style={[styles.fill, styles.dim]} />
        </>
      ) : (
        <LinearGradient
          colors={["#1B1B22", "#0B0B0E", "#2A0A12"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fill}
        />
      )}
      <View style={[styles.fill, styles.center, compact ? styles.bodySmall : styles.body]}>
        <View style={[styles.cover, compact ? styles.coverSmall : null]}>
          {posterUri ? (
            <Image source={{ uri: posterUri }} style={styles.coverImage} resizeMode="cover" />
          ) : (
            <Icon name="music" size={compact ? 26 : 64} color="rgba(255,255,255,0.85)" />
          )}
        </View>
        {compact ? null : (
          <View style={styles.center}>
            <RNText style={styles.title} numberOfLines={2}>
              {title}
            </RNText>
            {artist ? (
              <RNText style={styles.artist} numberOfLines={1}>
                {artist}
              </RNText>
            ) : null}
          </View>
        )}
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  artist: { color: "rgba(255,255,255,0.65)", fontSize: 15, marginTop: 4, textAlign: "center" },
  body: { gap: 18, padding: 28 },
  bodySmall: { gap: 6, padding: 8 },
  center: { alignItems: "center", justifyContent: "center" },
  cover: {
    alignItems: "center",
    aspectRatio: 1,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 22,
    justifyContent: "center",
    maxWidth: 260,
    overflow: "hidden",
    width: "62%",
  },
  coverImage: { height: "100%", width: "100%" },
  coverSmall: { borderRadius: 10, width: "70%" },
  dim: { backgroundColor: "rgba(0,0,0,0.45)" },
  fill: { ...StyleSheet.absoluteFillObject },
  title: { color: "#fff", fontSize: 22, fontWeight: "800", textAlign: "center" },
})
