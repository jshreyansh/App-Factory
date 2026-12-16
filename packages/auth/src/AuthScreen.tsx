import { useState } from "react"
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from "react-native"
import * as AppleAuthentication from "expo-apple-authentication"

import { useAuth } from "./AuthProvider"

export interface AuthScreenProps {
  title?: string
  subtitle?: string
  accentColor?: string
  style?: ViewStyle
  /** Shows a "Not now" link when sign-in is optional. */
  onSkip?: () => void
  onSignedIn?: () => void
}

/**
 * A plain sign-in screen: Sign in with Apple (iOS) and a 6-digit email code.
 * Restyle per app; all the logic lives in useAuth().
 */
export function AuthScreen({
  title = "Sign in",
  subtitle = "Keep your purchases and work safe across devices.",
  accentColor = "#111111",
  style,
  onSkip,
  onSignedIn,
}: AuthScreenProps) {
  const { enabled, isAppleAvailable, signInWithApple, sendEmailCode, verifyEmailCode } = useAuth()
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [codeSent, setCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<boolean | void>) {
    setBusy(true)
    try {
      const done = await action()
      if (done !== false) return true
    } catch (e) {
      Alert.alert("Couldn't sign in", e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
    return false
  }

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>

      {!enabled ? <Text style={styles.notice}>Sign-in isn't set up in this build yet.</Text> : null}

      {enabled && isAppleAvailable ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={12}
          style={styles.apple}
          onPress={async () => {
            if (await run(signInWithApple)) onSignedIn?.()
          }}
        />
      ) : null}

      {enabled ? (
        <View style={styles.form}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            editable={!codeSent && !busy}
            style={styles.input}
          />
          {codeSent ? (
            <TextInput
              value={code}
              onChangeText={setCode}
              placeholder="6-digit code"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              editable={!busy}
              style={styles.input}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy || (!codeSent ? !email.includes("@") : code.length < 6)}
            style={[styles.button, { backgroundColor: accentColor }, busy && styles.disabled]}
            onPress={async () => {
              if (!codeSent) {
                if (await run(() => sendEmailCode(email))) setCodeSent(true)
              } else if (await run(() => verifyEmailCode(email, code))) {
                onSignedIn?.()
              }
            }}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>{codeSent ? "Verify code" : "Email me a code"}</Text>
            )}
          </Pressable>
          {codeSent ? (
            <Pressable
              onPress={() => {
                setCodeSent(false)
                setCode("")
              }}
            >
              <Text style={styles.link}>Use a different email</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {onSkip ? (
        <Pressable onPress={onSkip}>
          <Text style={styles.link}>Not now</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: "center", gap: 14 },
  title: { fontSize: 28, fontWeight: "700" },
  subtitle: { fontSize: 16, opacity: 0.7 },
  notice: { fontSize: 14, opacity: 0.7 },
  apple: { height: 50, width: "100%" },
  form: { gap: 10 },
  input: {
    borderWidth: 1,
    borderColor: "#d0d0d0",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
  },
  button: { borderRadius: 12, padding: 16, alignItems: "center" },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  link: { textAlign: "center", textDecorationLine: "underline", opacity: 0.7 },
})
