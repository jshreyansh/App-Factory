/**
 * Small pure helpers for the sign-in form. Kept free of imports so they can be tested alone.
 */

/** A light check that catches typos like a missing @ or dot; the email itself is the real test. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
}

/**
 * Keeps only digits, up to the code's length. Mail and pasted codes can carry spaces or
 * dashes ("123 456", "123-456"), so those still fill the boxes.
 */
export function normalizeCode(value: string, length: number): string {
  return value.replace(/\D/g, "").slice(0, length)
}

/** Whole seconds left before another code can be sent, or 0 when it can. */
export function resendWait(sentAt: number | null, now: number, seconds: number): number {
  if (sentAt === null) return 0
  return Math.max(0, Math.ceil((sentAt + seconds * 1000 - now) / 1000))
}
