/**
 * Sign-in links in emails.
 *
 * The apps ask for a 6-digit code, but Supabase only puts the code in its emails once the
 * templates include {{ .Token }}, and its templates can only be edited after a custom email
 * sender (SMTP) is set up. Until then the email carries a link instead. Tapping it opens
 * Supabase, which redirects to <scheme>://auth-callback with the session in the address,
 * and AuthProvider signs the user in from there. Once the templates send codes, both work.
 *
 * Kept free of imports so it can be tested on its own.
 */

/** The path the email link returns to, e.g. carousel://auth-callback. */
export const EMAIL_LINK_PATH = "auth-callback"

export type EmailLinkResult =
  | { kind: "session"; accessToken: string; refreshToken: string }
  | { kind: "error"; message: string }

function readParams(part: string, into: Record<string, string>) {
  for (const pair of part.split("&")) {
    if (!pair) continue
    const eq = pair.indexOf("=")
    const key = eq === -1 ? pair : pair.slice(0, eq)
    const value = eq === -1 ? "" : pair.slice(eq + 1)
    try {
      into[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, " "))
    } catch {
      into[key] = value
    }
  }
}

/** Reads a deep link. Returns null when it isn't a sign-in link. */
export function parseEmailLink(url: string): EmailLinkResult | null {
  const hashAt = url.indexOf("#")
  const beforeHash = hashAt === -1 ? url : url.slice(0, hashAt)
  const hash = hashAt === -1 ? "" : url.slice(hashAt + 1)
  const queryAt = beforeHash.indexOf("?")
  const path = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt)
  if (!path.replace(/\/+$/, "").endsWith(EMAIL_LINK_PATH)) return null

  const params: Record<string, string> = {}
  if (queryAt !== -1) readParams(beforeHash.slice(queryAt + 1), params)
  readParams(hash, params)

  if (params.access_token && params.refresh_token) {
    return { kind: "session", accessToken: params.access_token, refreshToken: params.refresh_token }
  }
  if (params.error || params.error_description) {
    const expired = params.error_code === "otp_expired"
    return {
      kind: "error",
      message: expired
        ? "That sign-in link has expired or was already used. Ask for a new email."
        : params.error_description || "That sign-in link didn't work. Ask for a new email.",
    }
  }
  return null
}
