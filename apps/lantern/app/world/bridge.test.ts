import { bootScript, cleanProgress, parseWorldMessage } from "./bridge"
import { WORLD_HTML } from "./worldHtml"

describe("world bridge", () => {
  it("keeps only read books with valid ids", () => {
    expect(
      cleanProgress({
        done: { "socrates": true, "plato": false, "Bad Id!": true },
        onboarded: true,
      }),
    ).toEqual({ done: { socrates: true }, onboarded: true })
    expect(cleanProgress(null)).toBeNull()
    expect(cleanProgress({ done: [] })).toBeNull()
  })

  it("parses the messages the page sends", () => {
    expect(parseWorldMessage('{"t":"haptic","k":"success"}')).toEqual({ t: "haptic", k: "success" })
    expect(parseWorldMessage('{"t":"haptic","k":"boom"}')).toBeNull()
    expect(
      parseWorldMessage(
        '{"t":"event","name":"book_open","props":{"id":"socrates","full":true,"x":{}}}',
      ),
    ).toEqual({ t: "event", name: "book_open", props: { id: "socrates", full: true } })
    expect(parseWorldMessage('{"t":"event","name":"Bad Name"}')).toBeNull()
    expect(
      parseWorldMessage('{"t":"save","prog":{"done":{"stoics":true},"onboarded":false}}'),
    ).toEqual({
      t: "save",
      prog: { done: { stoics: true }, onboarded: false },
    })
    expect(parseWorldMessage("not json")).toBeNull()
    expect(parseWorldMessage('{"t":"other"}')).toBeNull()
  })

  it("hands saved progress to the page before it loads", () => {
    expect(bootScript({ done: { socrates: true }, onboarded: true })).toBe(
      'window.__LANTERN_SAVED={"done":{"socrates":true},"onboarded":true};true;',
    )
    expect(bootScript(null)).toBe("window.__LANTERN_SAVED=null;true;")
  })

  it("ships the library offline, with no outside requests", () => {
    expect(WORLD_HTML).toContain("three.js")
    expect(WORLD_HTML).toContain("font/woff2;base64")
    expect(WORLD_HTML).not.toMatch(/(src|href)="https?:/)
    expect(WORLD_HTML).not.toContain("fonts.googleapis")
    expect(WORLD_HTML).not.toContain("@@FONTS@@")
    expect(WORLD_HTML).not.toContain("@@THREE@@")
  })
})
