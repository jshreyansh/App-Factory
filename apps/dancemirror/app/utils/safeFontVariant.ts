/**
 * React Native's fontVariant style reads `.split` on its value. When a redraw drops fontVariant
 * from a text's style, the value passed is null and the screen fails ("Cannot read property
 * 'split' of null", seen on the share screen). This makes a missing value mean "no variants".
 */
type Process = (v: unknown) => unknown

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const attrs = require("react-native/Libraries/Components/View/ReactNativeStyleAttributes")
  const table = (attrs?.default ?? attrs) as Record<string, { process?: Process } | undefined>
  const entry = table?.fontVariant
  const original = entry?.process
  if (entry && original && !(original as { safe?: boolean }).safe) {
    const safe: Process & { safe?: boolean } = (v) => (v == null ? [] : original(v))
    safe.safe = true
    entry.process = safe
  }
} catch {
  // A different React Native layout: the style fix in each screen still applies.
}

export {}
