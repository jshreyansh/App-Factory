import { HISTORY_LIMIT, record, redo, startHistory, undo } from "./history"

describe("history", () => {
  it("undoes and redoes a step", () => {
    let h = startHistory(1)
    h = record(h, 2)
    h = undo(h)
    expect(h.present).toBe(1)
    h = redo(h)
    expect(h.present).toBe(2)
  })

  it("joins quick changes with the same key", () => {
    let h = startHistory("")
    h = record(h, "h", "text", 1000)
    h = record(h, "hi", "text", 1500)
    expect(h.past).toEqual([""])
    h = record(h, "hi!", "text", 9000)
    expect(h.past).toEqual(["", "hi"])
  })

  it("drops the redo steps after a new change", () => {
    let h = record(record(startHistory(0), 1), 2)
    h = undo(h)
    h = record(h, 5)
    expect(h.future).toEqual([])
  })

  it("keeps a limited number of steps", () => {
    let h = startHistory(0)
    for (let i = 1; i <= HISTORY_LIMIT + 10; i++) h = record(h, i)
    expect(h.past).toHaveLength(HISTORY_LIMIT)
  })

  it("ignores a change that changed nothing", () => {
    const h = startHistory({ a: 1 })
    expect(record(h, h.present)).toBe(h)
  })
})
