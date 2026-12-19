import "./safeFontVariant"

describe("fontVariant guard", () => {
  it("treats a dropped fontVariant as no variants instead of throwing", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const attrs = require("react-native/Libraries/Components/View/ReactNativeStyleAttributes")
    const process = (attrs.default ?? attrs).fontVariant.process
    expect(() => process(null)).not.toThrow()
    expect(process(null)).toEqual([])
    expect(process(["tabular-nums"])).toEqual(["tabular-nums"])
    expect(process("small-caps tabular-nums")).toEqual(["small-caps", "tabular-nums"])
  })
})
