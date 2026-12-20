import { isEmail, normalizeCode, resendWait } from "../../../packages/auth/src/authForm"

describe("sign-in form helpers", () => {
  it("accepts real-looking emails and catches typos", () => {
    expect(isEmail(" you@example.com ")).toBe(true)
    expect(isEmail("a.b+c@mail.co.in")).toBe(true)
    expect(isEmail("you@example")).toBe(false)
    expect(isEmail("youexample.com")).toBe(false)
    expect(isEmail("you @example.com")).toBe(false)
  })

  it("keeps only digits up to the code length", () => {
    expect(normalizeCode("123 456", 6)).toBe("123456")
    expect(normalizeCode("123-4567", 6)).toBe("123456")
    expect(normalizeCode("12a", 6)).toBe("12")
  })

  it("counts down the resend wait", () => {
    expect(resendWait(null, 0, 30)).toBe(0)
    expect(resendWait(1000, 1000, 30)).toBe(30)
    expect(resendWait(1000, 20_500, 30)).toBe(11)
    expect(resendWait(1000, 40_000, 30)).toBe(0)
  })
})
