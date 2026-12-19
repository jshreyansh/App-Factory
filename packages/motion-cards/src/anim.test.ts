import assert from "node:assert/strict"
import { test } from "node:test"

import { alpha, lineChart } from "./build"
import { clockText, ease, keys, lineAt, rise, shift, valueAt, visibleAt } from "./anim"

test("holds before the first key and after the last", () => {
  const a = keys([1, 10], [2, 20])
  assert.equal(valueAt(a, 0), 10)
  assert.equal(valueAt(a, 3), 20)
  assert.equal(valueAt(a, 1.5), 15)
})

test("eases into a key", () => {
  const a = rise(0, 1)
  assert.equal(valueAt(a, 0.5), ease("out", 0.5))
  assert.ok(valueAt(rise(0, 1, "back"), 0.8) > 1, "back overshoots")
})

test("plain numbers and missing values", () => {
  assert.equal(valueAt(7, 100), 7)
  assert.equal(valueAt(undefined, 1, 3), 3)
})

test("shows a layer only in its window", () => {
  const layer = { type: "rect" as const, box: { x: 0, y: 0, w: 1, h: 1 }, from: 1, until: 2 }
  assert.equal(visibleAt(layer, 0.5), false)
  assert.equal(visibleAt(layer, 1), true)
  assert.equal(visibleAt(layer, 2), false)
})

test("shifts keyframes", () => {
  assert.deepEqual(shift(10, keys([0, -5], [1, 0])), keys([0, 5], [1, 10]))
})

test("clock and colours", () => {
  assert.equal(clockText(4.7), "0:04")
  assert.equal(alpha("#000000", 0.5), "#00000080")
})

test("the chart puts the best score at the top", () => {
  const layers = lineChart({
    points: [
      { label: "T1", value: 50 },
      { label: "T2", value: 90 },
    ],
    box: { x: 0, y: 0, w: 100, h: 100 },
    mini: true,
    draw: 1,
    line: "#FFFFFF",
    labelColor: "#999999",
    dotRing: "#000000",
  })
  const line = layers.find((l) => l.type === "line")
  assert.ok(line && line.type === "line")
  assert.ok(line.points[1][1] < line.points[0][1])
  assert.equal(layers.filter((l) => l.type === "text").length, 2)
})

test("a line draws along its points and shows dots it has reached", () => {
  const layer = {
    type: "line" as const,
    points: [
      [0, 0],
      [10, 0],
      [20, 0],
    ] as [number, number][],
    draw: 0.75,
    color: "#FFFFFF",
    width: 2,
    dot: { radius: 3, fill: "#FFFFFF", ring: "#000000", ringWidth: 1 },
    highlight: { index: 2, at: 1, radius: 6, fill: "#FF0000", scale: 1 },
  }
  const half = lineAt(layer, 0)
  assert.deepEqual(half.path[half.path.length - 1], [15, 0])
  assert.equal(half.dots.length, 2)
  const all = lineAt({ ...layer, draw: 1 }, 2)
  assert.equal(all.dots[2].fill, "#FF0000")
})
