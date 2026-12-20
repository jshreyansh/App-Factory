import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type TextStyle,
  type ViewStyle,
} from "react-native"
import * as AppleAuthentication from "expo-apple-authentication"

import { useAuth } from "./AuthProvider"
import { isEmail, normalizeCode, resendWait } from "./authForm"

export interface AuthScreenColors {
  /** Main text. */
  text: string
  /** Secondary text and hints. */
  muted: string
  /** The app's main colour: the email button and the focused code box. */
  accent: string
  /** Text on the accent colour. */
  onAccent: string
  /** Fills of inputs and the code boxes. */
  surface: string
  /** Borders of inputs and the code boxes. */
  border: string
  /** Error text and borders. */
  danger: string
}

export interface AuthScreenFonts {
  /** The headline font, e.g. the app's display serif. */
  display?: string
  body?: string
  medium?: string
  semibold?: string
}

export interface AuthScreenProps {
  /** The headline on the first step, e.g. "Sign in to Fotodrop". */
  title?: string
  subtitle?: string
  /** The app icon, shown above the title. */
  icon?: ImageSourcePropType
  /** Up to three short lines on what signing in gets them. */
  perks?: string[]
  /** Kept for older apps; use colors.accent. */
  accentColor?: string
  colors?: Partial<AuthScreenColors>
  fonts?: AuthScreenFonts
  /** Shown as small links under the buttons. */
  termsUrl?: string
  privacyUrl?: string
  /** Digits in the email code. Must match "Email OTP length" in Supabase. */
  codeLength?: number
  /**
   * false hides "Continue with email", e.g. until the project has its own email sender.
   * Where Sign in with Apple isn't available (Android, older iPhones) email still shows,
   * so nobody is left without a way in.
   */
  emailSignIn?: boolean
  /** "white" for dark screens, where Apple's black button would vanish. */
  appleButton?: "black" | "white"
  style?: ViewStyle
  /** Shows a "Not now" link when sign-in is optional. */
  onSkip?: () => void
  onSignedIn?: () => void
}

type Step = "start" | "email" | "code"

const DEFAULT_COLORS: AuthScreenColors = {
  text: "#111111",
  muted: "#6B6B6B",
  accent: "#111111",
  onAccent: "#FFFFFF",
  surface: "#FFFFFF",
  border: "#D9D4CC",
  danger: "#C2382B",
}

const RESEND_SECONDS = 30

/**
 * The factory's sign-in screen, in three steps:
 * 1. Start: app icon, title, perks, Sign in with Apple, Continue with email, Not now.
 * 2. Email: one field that offers the phone's saved email addresses when tapped.
 * 3. Code: one box per digit. iOS offers the code from Mail above the keyboard, a pasted
 *    code fills every box, and it signs in by itself once the last digit is in.
 *
 * All the sign-in logic lives in useAuth(); apps only pass colours, fonts and copy.
 */
export function AuthScreen({
  title = "Sign in",
  subtitle = "Keep your purchases and work safe across devices.",
  icon,
  perks,
  accentColor,
  colors: colorOverrides,
  fonts = {},
  termsUrl,
  privacyUrl,
  codeLength = 6,
  emailSignIn = true,
  appleButton = "black",
  style,
  onSkip,
  onSignedIn,
}: AuthScreenProps) {
  const c: AuthScreenColors = {
    ...DEFAULT_COLORS,
    ...(accentColor ? { accent: accentColor } : null),
    ...colorOverrides,
  }
  const { enabled, isSignedIn, isAppleAvailable, signInWithApple, sendEmailCode, verifyEmailCode } =
    useAuth()

  const [step, setStep] = useState<Step>("start")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState<null | "apple" | "email" | "code">(null)
  const [error, setError] = useState<string | null>(null)
  const [sentAt, setSentAt] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())

  // Calls onSignedIn once, whichever comes first: a button finishing, or a sign-in from the
  // email link, which happens outside this screen.
  const wasSignedIn = useRef(isSignedIn)
  const finished = useRef(false)
  const finish = () => {
    if (finished.current) return
    finished.current = true
    onSignedIn?.()
  }
  useEffect(() => {
    if (isSignedIn && !wasSignedIn.current) finish()
    wasSignedIn.current = isSignedIn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn])

  // Ticks the resend countdown while it runs.
  const wait = resendWait(sentAt, now, RESEND_SECONDS)
  useEffect(() => {
    if (step !== "code" || wait === 0) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [step, wait])

  // Fades each step in.
  const fade = useRef(new Animated.Value(1)).current
  function go(next: Step) {
    setError(null)
    fade.setValue(0)
    setStep(next)
    Animated.timing(fade, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start()
  }

  async function apple() {
    setError(null)
    setBusy("apple")
    try {
      await signInWithApple()
      finish()
    } catch (e) {
      const message = errorText(e)
      // Closing Apple's sheet is not an error worth showing.
      if (!/cancel/i.test(message)) setError(message)
    } finally {
      setBusy(null)
    }
  }

  async function sendCode() {
    if (!isEmail(email)) {
      setError("That email doesn't look right. Check it and try again.")
      return
    }
    setError(null)
    setBusy("email")
    try {
      await sendEmailCode(email.trim())
      setCode("")
      setSentAt(Date.now())
      setNow(Date.now())
      if (step !== "code") go("code")
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  async function verify(value: string) {
    setError(null)
    setBusy("code")
    try {
      await verifyEmailCode(email.trim(), value)
      finish()
    } catch (e) {
      setCode("")
      setError(
        /expired|invalid/i.test(errorText(e))
          ? "That code didn't work. Check the newest email, or send a new code."
          : errorText(e),
      )
    } finally {
      setBusy(null)
    }
  }

  function onCodeChange(text: string) {
    const next = normalizeCode(text, codeLength)
    setCode(next)
    if (error) setError(null)
    if (next.length === codeLength && busy !== "code") verify(next)
  }

  const display: TextStyle = fonts.display ? { fontFamily: fonts.display } : { fontWeight: "700" }
  const body: TextStyle = fonts.body ? { fontFamily: fonts.body } : {}
  const medium: TextStyle = fonts.medium ? { fontFamily: fonts.medium } : { fontWeight: "500" }
  const semibold: TextStyle = fonts.semibold
    ? { fontFamily: fonts.semibold }
    : { fontWeight: "600" }

  const errorLine = error ? (
    <Text accessibilityLiveRegion="polite" style={[styles.error, body, { color: c.danger }]}>
      {error}
    </Text>
  ) : null

  let content: ReactNode
  if (!enabled) {
    content = (
      <View style={styles.center}>
        <Text style={[styles.subtitle, body, { color: c.muted }]}>
          Sign-in isn&apos;t set up in this build yet.
        </Text>
        {onSkip ? (
          <LinkButton label="Not now" onPress={onSkip} color={c.muted} font={medium} />
        ) : null}
      </View>
    )
  } else if (step === "start") {
    content = (
      <>
        <View style={styles.hero}>
          {icon ? (
            <Image source={icon} style={styles.icon} accessibilityIgnoresInvertColors />
          ) : null}
          <Text accessibilityRole="header" style={[styles.title, display, { color: c.text }]}>
            {title}
          </Text>
          <Text style={[styles.subtitle, body, { color: c.muted }]}>{subtitle}</Text>
          {perks?.length ? (
            <View style={styles.perks}>
              {perks.slice(0, 3).map((perk) => (
                <View key={perk} style={styles.perk}>
                  <View style={[styles.tick, { backgroundColor: c.accent }]}>
                    <Text style={[styles.tickMark, { color: c.onAccent }]}>✓</Text>
                  </View>
                  <Text style={[styles.perkText, body, { color: c.text }]}>{perk}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          {errorLine}
          {isAppleAvailable ? (
            <View>
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={
                  appleButton === "white"
                    ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                    : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                }
                cornerRadius={16}
                style={styles.apple}
                onPress={busy ? () => {} : apple}
              />
              {busy === "apple" ? (
                <View style={[StyleSheet.absoluteFill, styles.appleBusy]}>
                  <ActivityIndicator color="#FFFFFF" />
                </View>
              ) : null}
            </View>
          ) : null}
          {emailSignIn || !isAppleAvailable ? (
            <PrimaryButton
              label="Continue with email"
              onPress={() => go("email")}
              disabled={!!busy}
              filled={!isAppleAvailable}
              colors={c}
              font={semibold}
            />
          ) : null}
          {onSkip ? (
            <LinkButton label="Not now" onPress={onSkip} color={c.muted} font={medium} />
          ) : null}
          {termsUrl || privacyUrl ? (
            <Text style={[styles.legal, body, { color: c.muted }]}>
              By continuing you accept our{" "}
              {termsUrl ? (
                <Text style={styles.legalLink} onPress={() => Linking.openURL(termsUrl)}>
                  Terms
                </Text>
              ) : null}
              {termsUrl && privacyUrl ? " and " : null}
              {privacyUrl ? (
                <Text style={styles.legalLink} onPress={() => Linking.openURL(privacyUrl)}>
                  Privacy Policy
                </Text>
              ) : null}
              .
            </Text>
          ) : null}
        </View>
      </>
    )
  } else if (step === "email") {
    content = (
      <View style={styles.form}>
        <BackButton onPress={() => go("start")} color={c.text} font={medium} />
        <Text accessibilityRole="header" style={[styles.stepTitle, display, { color: c.text }]}>
          What&apos;s your email?
        </Text>
        <Text style={[styles.subtitle, body, { color: c.muted }]}>
          We&apos;ll email you a {codeLength}-digit code. No password needed.
        </Text>
        <TextInput
          value={email}
          onChangeText={(t) => {
            setEmail(t)
            if (error) setError(null)
          }}
          placeholder="you@example.com"
          placeholderTextColor={c.muted}
          // These make iOS offer the email addresses saved on the phone above the keyboard,
          // and Android offer its autofill.
          textContentType="emailAddress"
          autoComplete="email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoFocus
          returnKeyType="send"
          onSubmitEditing={sendCode}
          editable={busy !== "email"}
          accessibilityLabel="Email address"
          style={[
            styles.input,
            body,
            {
              color: c.text,
              backgroundColor: c.surface,
              borderColor: error ? c.danger : c.border,
            },
          ]}
        />
        {errorLine}
        <PrimaryButton
          label="Send code"
          onPress={sendCode}
          disabled={!email.trim()}
          busy={busy === "email"}
          filled
          colors={c}
          font={semibold}
        />
      </View>
    )
  } else {
    content = (
      <View style={styles.form}>
        <BackButton onPress={() => go("email")} color={c.text} font={medium} />
        <Text accessibilityRole="header" style={[styles.stepTitle, display, { color: c.text }]}>
          Check your email
        </Text>
        <Text style={[styles.subtitle, body, { color: c.muted }]}>
          Enter the {codeLength}-digit code we sent to{" "}
          <Text style={[medium, { color: c.text }]}>{email.trim()}</Text>
        </Text>
        <CodeBoxes
          value={code}
          length={codeLength}
          onChange={onCodeChange}
          busy={busy === "code"}
          hasError={!!error}
          colors={c}
          font={semibold}
        />
        {errorLine}
        <Text style={[styles.hint, body, { color: c.muted }]}>
          Got a link instead? Open it on this phone and you&apos;re in.
        </Text>
        <View style={styles.row}>
          <LinkButton
            label={wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
            onPress={sendCode}
            disabled={wait > 0 || !!busy}
            color={wait > 0 ? c.muted : c.text}
            font={medium}
          />
          <LinkButton
            label="Change email"
            onPress={() => go("email")}
            color={c.muted}
            font={medium}
          />
        </View>
      </View>
    )
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.container, style]}
    >
      <Animated.View style={[styles.flex, { opacity: fade }]}>{content}</Animated.View>
    </KeyboardAvoidingView>
  )
}

/**
 * One box per digit over a hidden field. The hidden field takes typing, pasting and the
 * code iOS offers from Mail, so all of those fill the boxes.
 */
function CodeBoxes({
  value,
  length,
  onChange,
  busy,
  hasError,
  colors: c,
  font,
}: {
  value: string
  length: number
  onChange: (text: string) => void
  busy: boolean
  hasError: boolean
  colors: AuthScreenColors
  font: TextStyle
}) {
  const input = useRef<TextInput>(null)
  const [focused, setFocused] = useState(true)
  return (
    <Pressable onPress={() => input.current?.focus()} accessible={false}>
      <View style={styles.boxes}>
        {Array.from({ length }, (_, i) => {
          const current = focused && !busy && i === Math.min(value.length, length - 1)
          return (
            <View
              key={i}
              style={[
                styles.box,
                {
                  backgroundColor: c.surface,
                  borderColor: hasError ? c.danger : current ? c.accent : c.border,
                  borderWidth: current || hasError ? 2 : 1,
                },
              ]}
            >
              <Text style={[styles.digit, font, { color: c.text }]}>{value[i] ?? ""}</Text>
            </View>
          )
        })}
        {busy ? (
          <View style={[StyleSheet.absoluteFill, styles.boxesBusy]}>
            <ActivityIndicator color={c.accent} />
          </View>
        ) : null}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus
        editable={!busy}
        caretHidden
        accessibilityLabel={`${length}-digit code`}
        style={styles.hiddenInput}
      />
    </Pressable>
  )
}

function PrimaryButton({
  label,
  onPress,
  disabled,
  busy,
  filled,
  colors: c,
  font,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  filled?: boolean
  colors: AuthScreenColors
  font: TextStyle
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        filled
          ? { backgroundColor: c.accent }
          : {
              backgroundColor: c.surface,
              borderColor: c.border,
              borderWidth: 1,
            },
        (disabled || pressed) && styles.dim,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={filled ? c.onAccent : c.text} />
      ) : (
        <Text style={[styles.buttonText, font, { color: filled ? c.onAccent : c.text }]}>
          {label}
        </Text>
      )}
    </Pressable>
  )
}

function LinkButton({
  label,
  onPress,
  disabled,
  color,
  font,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  color: string
  font: TextStyle
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      hitSlop={10}
      style={styles.link}
    >
      <Text style={[styles.linkText, font, { color }]}>{label}</Text>
    </Pressable>
  )
}

function BackButton({
  onPress,
  color,
  font,
}: {
  onPress: () => void
  color: string
  font: TextStyle
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      hitSlop={12}
      style={styles.back}
    >
      <Text style={[styles.backText, font, { color }]}>‹ Back</Text>
    </Pressable>
  )
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

const styles = StyleSheet.create({
  actions: { gap: 12, paddingBottom: 8 },
  apple: { height: 54, width: "100%" },
  appleBusy: {
    alignItems: "center",
    backgroundColor: "#000000",
    borderRadius: 16,
    justifyContent: "center",
  },
  back: { alignSelf: "flex-start", marginBottom: 8, paddingVertical: 4 },
  backText: { fontSize: 16 },
  box: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    height: 58,
    justifyContent: "center",
  },
  boxes: { flexDirection: "row", gap: 8, marginTop: 8 },
  boxesBusy: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.6)",
    borderRadius: 14,
    justifyContent: "center",
  },
  button: {
    alignItems: "center",
    borderRadius: 16,
    height: 54,
    justifyContent: "center",
  },
  buttonText: { fontSize: 17 },
  center: { flex: 1, gap: 16, justifyContent: "center" },
  container: { flex: 1, paddingHorizontal: 24, paddingVertical: 16 },
  digit: { fontSize: 26 },
  dim: { opacity: 0.55 },
  error: { fontSize: 14, lineHeight: 20 },
  flex: { flex: 1 },
  form: { flex: 1, gap: 12, paddingTop: 8 },
  hero: { flex: 1, gap: 10, justifyContent: "center" },
  hiddenInput: { height: 1, opacity: 0, position: "absolute", width: 1 },
  hint: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  icon: { borderRadius: 22, height: 88, marginBottom: 14, width: 88 },
  input: {
    borderRadius: 16,
    borderWidth: 1,
    fontSize: 17,
    height: 56,
    marginTop: 8,
    paddingHorizontal: 16,
  },
  legal: { fontSize: 12, lineHeight: 17, marginTop: 4, textAlign: "center" },
  legalLink: { textDecorationLine: "underline" },
  link: { alignItems: "center", paddingVertical: 8 },
  linkText: { fontSize: 15 },
  perk: { alignItems: "center", flexDirection: "row", gap: 10 },
  perkText: { flex: 1, fontSize: 16, lineHeight: 22 },
  perks: { gap: 10, marginTop: 14 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  stepTitle: { fontSize: 34, lineHeight: 38 },
  subtitle: { fontSize: 16, lineHeight: 23 },
  tick: {
    alignItems: "center",
    borderRadius: 11,
    height: 22,
    justifyContent: "center",
    width: 22,
  },
  tickMark: { fontSize: 13, fontWeight: "700" },
  title: { fontSize: 40, lineHeight: 44 },
})
