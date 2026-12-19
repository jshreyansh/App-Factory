import { useSyncExternalStore } from "react"
import * as Application from "expo-application"
import { useEntitlement } from "@app-factory/paywall"

import { env } from "@/config/env"
import { factoryConfig } from "@/factory.config"
import { storage } from "@/utils/storage"

import { testerProAllowed } from "./access"
import MirrorStudio from "../../modules/mirror-studio"

const KEY = "tester.pro"
const listeners = new Set<() => void>()

/** Whether this build shows the tester Pro switch (see testerProAllowed). */
export function testerProAvailable(): boolean {
  return testerProAllowed(
    __DEV__,
    env.revenueCatIosKey,
    Application.nativeBuildVersion,
    readTestFlight(),
  )
}

let testFlight: boolean | null | undefined
function readTestFlight(): boolean | null {
  if (testFlight !== undefined) return testFlight
  try {
    testFlight = MirrorStudio ? MirrorStudio.isTestFlight() : null
  } catch {
    testFlight = null
  }
  return testFlight
}

export function isTesterPro(): boolean {
  if (!testerProAvailable()) return false
  try {
    return storage.getBoolean(KEY) === true
  } catch {
    return false
  }
}

export function setTesterPro(on: boolean) {
  if (!testerProAvailable()) return
  storage.set(KEY, on)
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useTesterPro(): boolean {
  return useSyncExternalStore(subscribe, isTesterPro, isTesterPro)
}

/** Use this instead of useEntitlement in the app: real Pro, or the tester switch. */
export function useUnlocked() {
  const { isActive, loading } = useEntitlement()
  const tester = useTesterPro()
  // A free app has nothing to buy: everything is open for everyone.
  if (!factoryConfig.features.pro) return { isActive: true, loading: false, tester: false }
  return { isActive: isActive || tester, loading, tester }
}
