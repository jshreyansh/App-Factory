import { readFileSync } from "fs"
import { join } from "path"

// The phone build must not resolve packages through their "browser" builds. Uniwind ships a web
// build there, and loading it on iOS left every className unstyled and fed the animation library
// empty colours (Dec 2026 TestFlight crash). Expo adds "browser" for web by itself.
test("metro only adds the browser condition on web", () => {
  const config = readFileSync(join(__dirname, "..", "metro.config.js"), "utf8")
  const line = config.split("\n").find((l) => l.includes("unstable_conditionNames ="))
  expect(line).toBeDefined()
  expect(line).not.toContain("browser")
})
