/** Event properties PostHog accepts: plain values only, never photos or free text. */
export type EventProps = Record<string, string | number | boolean | null | undefined>

/** Drops undefined values and cuts long strings, so a stray value can't bloat or leak into an event. */
export function cleanProps(props: EventProps = {}): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {}
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue
    out[key] = typeof value === "string" && value.length > 120 ? value.slice(0, 120) : value
  }
  return out
}

/** Whether a key is set: empty strings and the .env.example placeholders count as missing. */
export function hasKey(value: string | undefined): value is string {
  return !!value && value.trim().length > 0 && !/x{6,}|YOUR[-_]/i.test(value)
}
