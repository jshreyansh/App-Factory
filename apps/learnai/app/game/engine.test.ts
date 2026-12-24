import {
  CHOP_WORD,
  END,
  dialOdds,
  dialWeights,
  greedySentence,
  isNewSentence,
  isValidChop,
  nextCounts,
  piecesOf,
  starsFor,
  topWord,
  writeSentence,
} from "./engine"

describe("the word counter", () => {
  it("counts what came after a word", () => {
    expect(nextCounts("my")).toEqual({ cat: 5, dog: 2 })
    expect(nextCounts("is")).toEqual({ soft: 3, asleep: 1, loud: 1, hot: 1 })
    expect(nextCounts("cat")).toEqual({ [END]: 2, is: 3 })
  })

  it("picks the tallest bar", () => {
    expect(topWord(nextCounts("is"))).toBe("soft")
    expect(topWord(nextCounts("love"))).toBe("my")
  })

  it("writes the funny safe sentence", () => {
    expect(greedySentence()).toBe("i love my cat is soft")
  })
})

describe("the creativity dial", () => {
  it("is certain at the safe end", () => {
    expect(dialWeights("my", 0)).toEqual({ cat: 1 })
    expect(writeSentence(0)).toBe(writeSentence(0))
  })

  it("spreads the odds when turned up", () => {
    const low = dialOdds("my", 0.2)
    const high = dialOdds("my", 1)
    expect(low[0][0]).toBe("cat")
    expect(high[0][1]).toBeLessThan(low[0][1])
    expect(high.length).toBeGreaterThan(2)
  })

  it("can write something new at a high setting", () => {
    let seed = 1
    const random = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const found = Array.from({ length: 40 }, () => writeSentence(0.9, random)).some(isNewSentence)
    expect(found).toBe(true)
  })
})

describe("the word chopper", () => {
  it("accepts un | happi | ness", () => {
    const cuts = new Set([2, 7])
    expect(piecesOf(CHOP_WORD, cuts)).toEqual(["un", "happi", "ness"])
    expect(isValidChop(CHOP_WORD, cuts)).toBe(true)
  })

  it("refuses pieces that are not on the list", () => {
    expect(isValidChop(CHOP_WORD, new Set())).toBe(false)
    expect(isValidChop(CHOP_WORD, new Set([2]))).toBe(false)
  })
})

describe("stars", () => {
  it("gives 3, 2 or 1", () => {
    expect(starsFor([true, true, true])).toBe(3)
    expect(starsFor([true, false, true, true])).toBe(2)
    expect(starsFor([false, false, false, true])).toBe(1)
  })
})
