import { useEffect } from "react"

import { identifyUser } from "./telemetry"

/** Keeps crash reports and analytics tied to the signed-in account's id. */
export function useTelemetryUser(userId: string | null | undefined): void {
  useEffect(() => {
    identifyUser(userId)
  }, [userId])
}
