import * as Updates from "expo-updates"

export interface UpdateInfo {
  /** False in development builds, Expo Go and on the web. */
  enabled: boolean
  /** The EAS Update channel the build listens to: development, preview or production. */
  channel: string | null
  /** Builds only take updates made for the same runtime version. */
  runtimeVersion: string | null
  /** The running update, or null when the build is running the version it shipped with. */
  updateId: string | null
  createdAt: Date | null
  isEmbeddedLaunch: boolean
  /** One line for a Settings footer, for example "Update 3f2a1c9 · Dec 16" or "Built-in version". */
  label: string
}

/** What the app is running right now, for Settings and bug reports. */
export function getUpdateInfo(): UpdateInfo {
  const enabled = Updates.isEnabled
  const updateId = enabled && !Updates.isEmbeddedLaunch ? Updates.updateId : null
  const createdAt = enabled ? Updates.createdAt : null
  let label = "Development build"
  if (enabled) {
    label = updateId
      ? `Update ${updateId.slice(0, 7)}${createdAt ? ` · ${formatDay(createdAt)}` : ""}`
      : "Built-in version"
  }
  return {
    enabled,
    channel: enabled ? Updates.channel : null,
    runtimeVersion: enabled ? Updates.runtimeVersion : null,
    updateId,
    createdAt,
    isEmbeddedLaunch: enabled ? Updates.isEmbeddedLaunch : true,
    label,
  }
}

function formatDay(date: Date) {
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}
