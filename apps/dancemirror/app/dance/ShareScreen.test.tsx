import { act, fireEvent, render } from "@testing-library/react-native"

import type { Session, Take } from "./sessions"
import { ShareScreen } from "./ShareScreen"

jest.mock("react-native", () => jest.requireActual("react-native"))

const NOW = new Date(2026, 11, 19, 18, 0).getTime()
function take(id: string, score: number): Take {
  return {
    id,
    uri: `file:///takes/${id}.mov`,
    createdAt: NOW - 60_000,
    segmentStart: 2,
    segmentEnd: 10,
    speed: 1,
    score: { score, label: "Good", reason: "", weakestStep: 0, mirrored: true },
  } as Take
}
const mockSession = {
  id: "s1",
  title: "Kill This Love chorus",
  videoUri: "file:///ref.mp4",
  duration: 30,
  boundaries: [2, 4, 6, 8, 10],
  mirrored: true,
  kind: "video",
  takes: [take("a", 52), take("b", 70), take("c", 89)],
} as Session

jest.mock("expo-video", () => {
  const { View } = jest.requireActual("react-native")
  return {
    useVideoPlayer: () => ({
      pause: jest.fn(),
      play: jest.fn(),
      replaceAsync: jest.fn(() => Promise.resolve()),
      currentTime: 0,
      playbackRate: 1,
      muted: true,
    }),
    VideoView: (p: object) => <View {...p} />,
  }
})
jest.mock("./sessions", () => ({
  ...jest.requireActual("./sessions"),
  getSession: () => mockSession,
}))
jest.mock("./share", () => ({
  canFitSideBySide: true,
  hasRealProgress: true,
  openInInstagram: jest.fn(),
  previewSkeleton: jest.fn(() => Promise.resolve(null)),
  renderTemplate: jest.fn(),
  saveToPhotos: jest.fn(),
  shareFile: jest.fn(),
}))
jest.mock("@app-factory/ui", () => {
  const RN = jest.requireActual("react-native")
  return {
    Icon: () => null,
    Text: RN.Text,
    PressableScale: ({
      children,
      onPress,
      testID,
      disabled,
    }: {
      children: unknown
      onPress?: () => void
      testID?: string
      disabled?: boolean
    }) => (
      <RN.Pressable onPress={onPress} testID={testID} disabled={disabled}>
        {children}
      </RN.Pressable>
    ),
    haptics: { select: jest.fn(), success: jest.fn(), press: jest.fn() },
  }
})
jest.mock("@app-factory/telemetry", () => ({ track: jest.fn(), captureError: jest.fn() }))
jest.mock("./useStopOnLeave", () => ({ useStopOnLeave: () => undefined }))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}))

describe("share screen", () => {
  it("survives switching between whole and zoomed videos on every template", async () => {
    const nav = { goBack: jest.fn() } as never
    const route = { params: { sessionId: "s1" } } as never
    let toggled = 0
    const ui = render(<ShareScreen navigation={nav} route={route} />)
    expect(ui.getByText("Add skeleton")).toBeTruthy()
    for (const name of ["Before and after", "Side by side", "Best take", "Progress", "Journey"]) {
      const tab = ui.queryAllByText(name)
      if (!tab.length) continue
      fireEvent.press(tab[tab.length - 1])
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50))
      })
      const chip = ui.queryByTestId("share-layout")
      if (!chip) continue
      toggled++
      for (let i = 0; i < 3; i++) {
        fireEvent.press(chip)
        await act(async () => {
          await new Promise((r) => setTimeout(r, 300))
        })
      }
    }
    expect(toggled).toBe(2)
    expect(ui.getByTestId("share-download")).toBeTruthy()
  })
})
