import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { AppState, type AppStateStatus } from "react-native";
import * as Updates from "expo-updates";
import type { ReloadScreenOptions } from "expo-updates";

import {
  checkAndDownload,
  isCheckDue,
  type CheckOptions,
  type CheckOutcome,
} from "./check";
import { getUpdateInfo, type UpdateInfo } from "./info";

export interface OtaConfig {
  /**
   * How long the first check at launch may hold the app back. If an update downloads in that
   * time the app restarts into it straight away, behind the splash, so people never see the old
   * version. If not, the app opens as it is and the update applies the next time it comes back.
   * 0 opens the app at once. Default 2500.
   */
  launchWaitMs?: number;
  /** The shortest gap between checks when the app comes back to the front. Default 15 minutes. */
  resumeIntervalMs?: number;
  /**
   * When a downloaded update is applied after launch.
   * "resume" (default): the next time the app comes back from the background.
   * "manual": never on its own; show your own prompt and call applyUpdate().
   */
  apply?: "resume" | "manual";
  /** Look of the short screen shown while the app restarts into an update. */
  reloadScreen?: ReloadScreenOptions;
  /**
   * Runs just before the app restarts into an update. Release native objects here (audio
   * players and the like), so none is torn down mid-restart. Errors are ignored.
   */
  beforeReload?: () => void | Promise<void>;
  /** Timeouts and retries for each check. */
  check?: CheckOptions;
}

export interface OtaState {
  /** What the last check came to; null before the first one finishes. */
  lastOutcome: CheckOutcome | null;
  checking: boolean;
  /** An update is downloaded and applies on restart. */
  updateReady: boolean;
  /** Restart into the downloaded update now. */
  applyUpdate: () => Promise<void>;
  /** Ask the server now, whatever the interval. */
  checkNow: () => Promise<CheckOutcome>;
  info: UpdateInfo;
}

const OtaContext = createContext<OtaState | null>(null);

/**
 * Wrap the app in this, inside nothing else that waits on the network. Every factory app gets
 * it from apps/template, so an update published with `[eas update ...]` reaches people on the
 * next launch or the next time they come back to the app.
 */
export function OtaUpdates({
  config = {},
  children,
}: {
  config?: OtaConfig;
  children: ReactNode;
}) {
  const {
    launchWaitMs = 2_500,
    resumeIntervalMs = 15 * 60_000,
    apply = "resume",
    reloadScreen,
    beforeReload,
    check,
  } = config;

  const [launchDone, setLaunchDone] = useState(
    launchWaitMs <= 0 || !Updates.isEnabled,
  );
  const [checking, setChecking] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<CheckOutcome | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const lastCheckedAt = useRef<number | null>(null);
  const inFlight = useRef<Promise<CheckOutcome> | null>(null);
  const readyRef = useRef(false);

  const applyUpdate = useCallback(async () => {
    if (!Updates.isEnabled) return;
    try {
      await beforeReload?.();
    } catch {
      // Never let cleanup stop the update.
    }
    try {
      await Updates.reloadAsync(
        reloadScreen ? { reloadScreenOptions: reloadScreen } : undefined,
      );
    } catch {
      // Keep running the current version; the update applies on the next cold start.
    }
  }, [reloadScreen, beforeReload]);

  const checkNow = useCallback(() => {
    if (inFlight.current) return inFlight.current;
    setChecking(true);
    lastCheckedAt.current = Date.now();
    const run = checkAndDownload(Updates, check).then((outcome) => {
      inFlight.current = null;
      setChecking(false);
      setLastOutcome(outcome);
      if (outcome === "ready") {
        readyRef.current = true;
        setUpdateReady(true);
      }
      return outcome;
    });
    inFlight.current = run;
    return run;
    // `check` is read once per call; callers pass a stable object or nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The check at launch.
  useEffect(() => {
    if (!Updates.isEnabled) return;
    let opened = launchWaitMs <= 0;
    const timer = opened
      ? undefined
      : setTimeout(() => {
          opened = true;
          setLaunchDone(true);
        }, launchWaitMs);
    checkNow().then((outcome) => {
      if (!opened && outcome === "ready") {
        clearTimeout(timer);
        applyUpdate();
        return;
      }
      clearTimeout(timer);
      opened = true;
      setLaunchDone(true);
    });
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Checks, and applying a waiting update, when the app comes back to the front.
  useEffect(() => {
    if (!Updates.isEnabled) return;
    let previous: AppStateStatus = AppState.currentState;
    const sub = AppState.addEventListener("change", (next) => {
      // Only after a real trip to the background. "inactive" also covers Control Center, a
      // notification pulled down or a system prompt, and restarting then wipes the screen the
      // person is using.
      const cameBack = next === "active" && previous === "background";
      if (next !== "inactive") previous = next;
      if (!cameBack) return;
      if (readyRef.current && apply === "resume") {
        applyUpdate();
        return;
      }
      if (isCheckDue(lastCheckedAt.current, Date.now(), resumeIntervalMs))
        checkNow();
    });
    return () => sub.remove();
  }, [apply, applyUpdate, checkNow, resumeIntervalMs]);

  const value = useMemo<OtaState>(
    () => ({
      lastOutcome,
      checking,
      updateReady,
      applyUpdate,
      checkNow,
      info: getUpdateInfo(),
    }),
    [lastOutcome, checking, updateReady, applyUpdate, checkNow],
  );

  return (
    <OtaContext.Provider value={value}>
      {launchDone ? children : null}
    </OtaContext.Provider>
  );
}

/** Update state for any screen, such as a Settings footer or an "Update ready" banner. */
export function useOtaUpdates(): OtaState {
  const value = useContext(OtaContext);
  if (value) return value;
  // Outside the provider (tests, Storybook): report the running version and do nothing.
  return {
    lastOutcome: null,
    checking: false,
    updateReady: false,
    applyUpdate: async () => {},
    checkNow: async () => "disabled",
    info: getUpdateInfo(),
  };
}
