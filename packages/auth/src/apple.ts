import * as AppleAuthentication from "expo-apple-authentication"
import * as Crypto from "expo-crypto"

export interface AppleCredentialResult {
  idToken: string
  /** The unhashed nonce, which Supabase needs to check the token. */
  nonce: string
  fullName: string | null
}

/** Opens the native Sign in with Apple sheet. Returns null if the user cancels. */
export async function getAppleCredential(): Promise<AppleCredentialResult | null> {
  const nonce = Crypto.randomUUID()
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce)
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    })
    if (!credential.identityToken) throw new Error("Apple did not return an identity token.")
    // Apple only sends the name the first time a user signs in to this app.
    const name = [credential.fullName?.givenName, credential.fullName?.familyName]
      .filter(Boolean)
      .join(" ")
    return { idToken: credential.identityToken, nonce, fullName: name || null }
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return null
    throw e
  }
}

export const isAppleSignInAvailable = () => AppleAuthentication.isAvailableAsync()
