#!/usr/bin/env node
/**
 * Creates a new app from apps/template.
 *
 *   pnpm new-app carousel --name "Carousel Studio" --bundle com.feynest.appfactory.carousel
 *
 * --name    the name under the app icon (default: the slug in Title Case)
 * --bundle  the iOS bundle id / Android package (default: com.feynest.appfactory.<slug>)
 * --mode    paywall mode: subscription | one_time | both (default: subscription)
 */
import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"

const root = join(fileURLToPath(import.meta.url), "..", "..")
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: "string" },
    bundle: { type: "string" },
    mode: { type: "string", default: "subscription" },
  },
})

const slug = positionals[0]
if (!slug || !/^[a-z][a-z0-9-]*$/.test(slug)) {
  console.error(
    'Usage: pnpm new-app <slug> [--name "Display Name"] [--bundle com.feynest.appfactory.myapp] [--mode subscription|one_time|both]',
  )
  console.error("The slug must be lowercase letters, numbers and dashes, starting with a letter.")
  process.exit(1)
}
if (!["subscription", "one_time", "both"].includes(values.mode)) {
  console.error("--mode must be subscription, one_time or both")
  process.exit(1)
}

const displayName =
  values.name ??
  slug
    .split("-")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ")
const bundleId = values.bundle ?? `com.feynest.appfactory.${slug.replace(/-/g, "")}`
if (!/^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(bundleId)) {
  console.error(`"${bundleId}" is not a valid bundle id (letters and numbers separated by dots).`)
  process.exit(1)
}

const from = join(root, "apps", "template")
const to = join(root, "apps", slug)
if (existsSync(to)) {
  console.error(`apps/${slug} already exists.`)
  process.exit(1)
}

const skip = new Set(["node_modules", ".expo", "ios", "android", "dist", ".env"])
cpSync(from, to, {
  recursive: true,
  filter: (src) =>
    !relative(from, src)
      .split(/[\\/]/)
      .some((part) => skip.has(part)),
})

function edit(file, change) {
  const path = join(to, file)
  writeFileSync(path, change(readFileSync(path, "utf8")))
}

edit("package.json", (text) => {
  const pkg = JSON.parse(text)
  pkg.name = `@app-factory/${slug}`
  pkg.scripts["test:maestro"] = `maestro test -e MAESTRO_APP_ID=${bundleId} .maestro/flows`
  return JSON.stringify(pkg, null, 2) + "\n"
})

edit("app.json", (text) => {
  const app = JSON.parse(text)
  app.name = displayName
  app.slug = slug
  app.scheme = slug.replace(/-/g, "")
  app.ios.bundleIdentifier = bundleId
  app.android.package = bundleId
  // Each app gets its own Expo project from `eas init`, so drop the template's link.
  delete app.owner
  if (app.extra?.eas) delete app.extra.eas
  if (app.updates?.url) delete app.updates.url
  return JSON.stringify(app, null, 2) + "\n"
})

edit("app/factory.config.ts", (text) =>
  text
    .replace(/appSlug: "[^"]*"/, `appSlug: "${slug}"`)
    .replace(/displayName: "[^"]*"/, `displayName: ${JSON.stringify(displayName)}`)
    .replace(/mode: "[^"]*" as PurchaseMode/, `mode: "${values.mode}" as PurchaseMode`),
)

console.log(`Created apps/${slug} (${displayName}, ${bundleId}, paywall: ${values.mode}).

Next:
  pnpm install
  cp apps/${slug}/.env.example apps/${slug}/.env   # then fill in the keys
  cd apps/${slug} && pnpm ios                     # builds a dev client on the iOS simulator

For cloud builds, run once in apps/${slug}: eas init, eas update:configure,
eas credentials --platform ios, and add its EXPO_PUBLIC_ keys with eas env:create
(see "Build in the cloud" in the README).

Before release: add ${bundleId} to the Supabase Apple provider's client IDs,
create the app in App Store Connect and RevenueCat, and replace the terms/privacy links
in app/factory.config.ts.`)
