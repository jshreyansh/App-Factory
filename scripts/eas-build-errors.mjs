#!/usr/bin/env node
/**
 * Prints the error lines of a failed EAS build so they show in the GitHub
 * Actions log. Reads the JSON that `eas build:view <id> --json` wrote.
 *
 *   node scripts/eas-build-errors.mjs build.json
 */
import { readFileSync } from "node:fs"

const build = JSON.parse(readFileSync(process.argv[2] ?? "build.json", "utf8"))
// Compiler and fastlane failures, not compiler flags like -Werror.
const ERROR = /(\berror:|\bfatal error\b|❌|\*\* (BUILD|ARCHIVE) FAILED|The following build commands failed|exited with|Killed|Terminated)/i
const MAX_LINES = 120

async function text(url) {
  try {
    const res = await fetch(url)
    return res.ok ? await res.text() : ""
  } catch {
    return ""
  }
}

/** EAS build logs are JSON lines with a msg field; Xcode logs are plain text. */
function lines(body) {
  return body.split("\n").map((line) => {
    try {
      const entry = JSON.parse(line)
      return typeof entry.msg === "string" ? entry.msg : line
    } catch {
      return line
    }
  })
}

console.log(`Log sources in build.json: logFiles=${(build.logFiles ?? []).length}, xcode=${Boolean(build.artifacts?.xcodeBuildLogsUrl)}`)

const sources = [
  ...(build.logFiles ?? []).map((url) => ["Build log", url]),
  ["Xcode log", build.artifacts?.xcodeBuildLogsUrl],
].filter(([, url]) => url)

for (const [name, url] of sources) {
  const all = lines(await text(url)).filter(Boolean)
  if (!all.length) continue
  const errors = all.filter((line) => ERROR.test(line) && !/warning:/i.test(line))
  console.log(`::group::${name}: error lines (${errors.length})`)
  console.log(errors.slice(-MAX_LINES).join("\n"))
  console.log("::endgroup::")
  console.log(`::group::${name}: last 60 lines`)
  console.log(all.slice(-60).join("\n"))
  console.log("::endgroup::")
}
