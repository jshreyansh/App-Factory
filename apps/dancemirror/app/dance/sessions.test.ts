import { storage } from "@/utils/storage"

import {
  deleteSession,
  deleteTake,
  getCountdownSeconds,
  getSession,
  hasSeenIntro,
  listSessions,
  makeSession,
  markIntroSeen,
  saveSession,
  setCountdownSeconds,
  updateSession,
} from "./sessions"

jest.mock("expo-file-system", () => ({
  Paths: { document: "/mock-doc" },
  Directory: jest.fn().mockImplementation(() => ({
    exists: false,
    create: jest.fn(),
    delete: jest.fn(),
  })),
  File: jest.fn().mockImplementation(() => ({
    exists: false,
    copy: jest.fn(),
    delete: jest.fn(),
    uri: "file:///mock-doc/file.mp4",
  })),
}))

describe("sessions storage", () => {
  beforeEach(() => {
    storage.clearAll()
  })

  it("saves, updates, lists, and deletes sessions with named loops", () => {
    const s = makeSession({
      id: "s1",
      title: "Choreo 1",
      videoUri: "file:///ref.mp4",
      duration: 32,
    })
    saveSession(s)
    expect(listSessions()).toHaveLength(1)
    expect(getSession("s1")?.loops).toEqual([])

    const updated = updateSession("s1", {
      loops: [{ id: "l1", name: "Chorus", start: 8, end: 16 }],
      boundaries: [4, 8, 12],
      stepsFrom: "beats",
    })
    expect(updated?.loops).toEqual([{ id: "l1", name: "Chorus", start: 8, end: 16 }])
    expect(getSession("s1")?.boundaries).toEqual([4, 8, 12])

    deleteSession("s1")
    expect(listSessions()).toEqual([])
  })

  it("backfills loops array when loading older sessions without loops", () => {
    storage.set(
      "dancemirror.sessions.v1",
      JSON.stringify([
        {
          id: "legacy",
          title: "Old",
          createdAt: 1,
          updatedAt: 1,
          videoUri: "file:///old.mp4",
          duration: 20,
          boundaries: [],
          stepsFrom: "none",
          beat: null,
          beatChecked: false,
          mirrored: false,
          speed: 1,
          trim: null,
          takes: [],
        },
      ]),
    )
    expect(getSession("legacy")?.loops).toEqual([])
  })

  it("removes a take from a session", () => {
    const s = makeSession({
      id: "s2",
      title: "Practice",
      videoUri: "file:///ref.mp4",
      duration: 20,
    })
    saveSession({
      ...s,
      takes: [
        {
          id: "t1",
          uri: "file:///t1.mp4",
          createdAt: 1,
          segmentStart: 0,
          segmentEnd: 8,
          speed: 0.5,
        },
        {
          id: "t2",
          uri: "file:///t2.mp4",
          createdAt: 2,
          segmentStart: 8,
          segmentEnd: 16,
          speed: 1,
        },
      ],
    })
    deleteTake("s2", "t1")
    expect(getSession("s2")?.takes.map((t) => t.id)).toEqual(["t2"])
  })

  it("persists intro seen state and countdown preference", () => {
    expect(hasSeenIntro()).toBe(false)
    markIntroSeen()
    expect(hasSeenIntro()).toBe(true)

    expect(getCountdownSeconds()).toBe(0)
    setCountdownSeconds(3)
    expect(getCountdownSeconds()).toBe(3)
    setCountdownSeconds(25)
    expect(getCountdownSeconds()).toBe(10)
    setCountdownSeconds(5)
    expect(getCountdownSeconds()).toBe(5)
    setCountdownSeconds(10)
    expect(getCountdownSeconds()).toBe(10)
  })
})
