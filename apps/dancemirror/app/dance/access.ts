/**
 * Free vs unlocked. Practising and watching takes are free.
 * The one-time unlock is asked at the moment of value: saving a take to Photos,
 * or keeping more than one practice session.
 */
export const FREE_SESSION_LIMIT = 1

export function canKeepAnotherSession(sessionCount: number, unlocked: boolean): boolean {
  return unlocked || sessionCount < FREE_SESSION_LIMIT
}

export function canSaveTake(unlocked: boolean): boolean {
  return unlocked
}

/**
 * Native builds that may show the tester Pro switch. iOS gives JS no way to tell TestFlight from
 * the App Store (both ship the same binary with no provisioning profile), so the switch is pinned
 * to TestFlight-only build numbers until a native receipt check lands in build 3.
 */
export const TESTER_BUILDS: readonly string[] = ["2"]

/**
 * A tester-only Pro switch exists in dev builds, or in a listed TestFlight build that has no
 * RevenueCat key (nothing can be bought there anyway). A store build carries the RevenueCat key
 * and is never listed, so there the switch is gone and any saved value is ignored.
 */
export function testerProAllowed(
  dev: boolean,
  revenueCatKey: string,
  nativeBuild: string | null,
  /** From the native receipt check (build 3 and later); null on older builds. */
  isTestFlight: boolean | null = null,
): boolean {
  if (dev) return true
  // Build 3 and later can tell TestFlight from the App Store, so testers keep the switch there.
  if (isTestFlight !== null) return isTestFlight
  return !revenueCatKey && nativeBuild !== null && TESTER_BUILDS.includes(nativeBuild)
}
