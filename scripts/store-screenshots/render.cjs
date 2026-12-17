#!/usr/bin/env node
/**
 * App Store screenshot maker.
 *
 *   node scripts/store-screenshots/render.cjs apps/<slug>/store/screenshots.json [outDir]
 *
 * Reads a config (see README.md next to this file), lays each frame out in HTML
 * (background, headline, an iPhone frame around a real screen, floating layers)
 * and saves one PNG per frame at the config's size. The default is 1206 x 2622,
 * the "iPhone with Dynamic Island (medium display)" slot that App Store Connect
 * now shows first; it also takes 1179 x 2556. Override with SIZE=1290x2796.
 * Frames are laid out on a canvas 1290 wide (`layoutWidth`) and scaled to the
 * output size, so one config works at every size.
 *
 * Needs a Chromium: `puppeteer` if installed, or `puppeteer-core` plus
 * CHROME_PATH (or @sparticuz/chromium). Nothing is installed by this script.
 */
const fs = require("fs")
const path = require("path")

const configPath = path.resolve(process.argv[2] || "")
if (!process.argv[2] || !fs.existsSync(configPath)) {
  console.error("Usage: node scripts/store-screenshots/render.cjs <screenshots.json> [outDir]")
  process.exit(1)
}
const base = path.dirname(configPath)
const config = JSON.parse(fs.readFileSync(configPath, "utf8"))
const outDir = path.resolve(process.argv[3] || path.join(base, config.out || "screenshots"))
const [W, H] = process.env.SIZE ? process.env.SIZE.split("x").map(Number) : config.size || [1206, 2622]
// Layout canvas: coordinates in configs are in this space (1290 wide), then scaled to W x H.
const LW = config.layoutWidth || 1290
const S = W / LW
const LH = Math.ceil(H / S)
const repoRoot = path.resolve(__dirname, "../..")

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", ttf: "font/ttf", otf: "font/otf", svg: "image/svg+xml" }
const cache = new Map()
function dataUrl(p) {
  // Paths starting with "~/" are from the repo root, others from the config's folder.
  const file = p.startsWith("~/") ? path.join(repoRoot, p.slice(2)) : path.resolve(base, p)
  if (!cache.has(file)) {
    const ext = path.extname(file).slice(1).toLowerCase()
    cache.set(file, `data:${MIME[ext] || "application/octet-stream"};base64,${fs.readFileSync(file).toString("base64")}`)
  }
  return cache.get(file)
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
// *word* in a headline gets the accent style; a newline breaks the line.
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<span class="accent">$1</span>').replace(/\n/g, "<br>")

const theme = {
  headlineFont: "Display",
  headlineSize: 176,
  headlineColor: "#ffffff",
  accentFont: "Display",
  accentColor: "inherit",
  subFont: "Display",
  subSize: 56,
  subColor: "rgba(255,255,255,.86)",
  headlineTop: 210,
  phoneWidth: 1010,
  phoneTop: 860,
  phoneColor: "#1c1a19",
  statusBg: "#f4efe7",
  statusColor: "#16130f",
  ...config.theme,
}

function fontFaces() {
  return Object.entries(config.fonts || {})
    .map(([name, file]) => `@font-face{font-family:"${name}";src:url(${dataUrl(file)})}`)
    .join("\n")
}

function background(bg = {}) {
  const parts = []
  if (bg.image) {
    parts.push(
      `<div class="bgimg" style="background-image:url(${dataUrl(bg.image)});filter:blur(${bg.blur ?? 0}px) saturate(${bg.saturate ?? 1});background-position:${bg.position || "center"}"></div>`,
    )
  }
  const fill = bg.gradient || bg.color
  if (fill) parts.push(`<div class="bgfill" style="background:${fill};opacity:${bg.image ? (bg.overlay ?? 0.45) : 1}"></div>`)
  if (bg.glow) parts.push(`<div class="bgfill" style="background:${bg.glow}"></div>`)
  if (bg.grain !== false) parts.push(`<div class="grain"></div>`)
  return parts.join("")
}

function statusBar(t) {
  const c = t.statusColor
  return `<div class="status" style="background:${t.statusBg};color:${c}">
    <span class="time">9:41</span>
    <span class="icons">
      <svg viewBox="0 0 18 12" width="1.1em" height=".75em"><rect x="0" y="8" width="3" height="4" rx="1" fill="${c}"/><rect x="5" y="5.5" width="3" height="6.5" rx="1" fill="${c}"/><rect x="10" y="3" width="3" height="9" rx="1" fill="${c}"/><rect x="15" y="0" width="3" height="12" rx="1" fill="${c}"/></svg>
      <svg viewBox="0 0 16 12" width="1em" height=".75em"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8 .5 10.2 10.2 0 0 0 .8 3.4L2 4.6a8.5 8.5 0 0 1 6-2.4Zm0 3.4c1.4 0 2.7.5 3.6 1.4l1.2-1.2A6.8 6.8 0 0 0 8 3.9a6.8 6.8 0 0 0-4.8 1.9l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c.5 0 1 .2 1.3.6L8 11.1 6.7 9.6c.3-.4.8-.6 1.3-.6Z" fill="${c}"/></svg>
      <svg viewBox="0 0 27 13" width="1.6em" height=".78em"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="${c}" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2.5" fill="${c}"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="${c}" opacity=".45"/></svg>
    </span>
  </div>`
}

function phone(frame, t) {
  const p = { ...frame.phone }
  const w = p.width ?? t.phoneWidth
  const top = p.top ?? t.phoneTop
  const left = p.left ?? (LW - w) / 2
  const st = { ...t, ...(frame.status || {}) }
  // iPhone 16 Pro Max proportions: 440 x 956 pt screen, thin bezel, Dynamic Island.
  const bez = w * 0.032
  const screenW = w - 2 * bez
  const screenH = (screenW * 956) / 440
  const statusH = (screenW * 59) / 440
  const scale = screenW / 440
  return `<div class="phone" style="left:${left}px;top:${top}px;width:${w}px;height:${screenH + 2 * bez}px;padding:${bez}px;border-radius:${w * 0.165}px;background:${t.phoneColor};transform:rotate(${p.rotate || 0}deg)">
    <div class="screen" style="border-radius:${w * 0.165 - bez}px;height:${screenH}px">
      <div style="height:${statusH}px;font-size:${17 * scale}px">${statusBar(st)}</div>
      <img src="${dataUrl(frame.screen)}" style="width:100%;display:block">
      <div class="island" style="width:${126 * scale}px;height:${37 * scale}px;top:${11 * scale}px;border-radius:${20 * scale}px"></div>
      <div class="glare"></div>
    </div>
  </div>`
}

function layer(l) {
  const pos = `left:${l.x ?? 0}px;top:${l.y ?? 0}px;transform:rotate(${l.rotate || 0}deg);z-index:${l.z ?? 3};${l.style || ""}`
  if (l.type === "image") {
    const frameCss =
      l.frame === "polaroid"
        ? `background:#fffdf9;padding:${l.w * 0.05}px ${l.w * 0.05}px ${l.w * 0.2}px;border-radius:6px;`
        : l.frame === "border"
          ? `background:#fffdf9;padding:${l.w * 0.035}px;border-radius:${l.radius ?? 18}px;`
          : ""
    const label = l.label ? `<div class="label" style="${l.labelStyle || ""}">${esc(l.label)}</div>` : ""
    return `<div class="layer" style="${pos};${frameCss}width:${l.w}px">
      <div style="width:100%;aspect-ratio:${l.aspect || "4/5"};border-radius:${l.frame === "polaroid" ? 2 : (l.radius ?? 24)}px;background:url(${dataUrl(l.src)}) ${l.position || "center"}/${l.fit || "cover"} no-repeat;filter:${l.filter || "none"}"></div>${label}</div>`
  }
  if (l.type === "strip") {
    // One photo cut across n rounded slides with small gaps: a finished seamless carousel.
    const n = l.slides || 3
    const gap = l.gap ?? 14
    const sw = (l.w - gap * (n - 1)) / n
    const sh = sw * (l.slideAspect || 1.25)
    const total = sw * n + gap * (n - 1)
    let html = ""
    for (let i = 0; i < n; i++) {
      html += `<div style="position:absolute;left:${i * (sw + gap)}px;top:0;width:${sw}px;height:${sh}px;border-radius:${l.radius ?? 22}px;overflow:hidden;box-shadow:0 30px 60px rgba(0,0,0,.28)"><div style="position:absolute;left:${-i * (sw + gap)}px;top:0;width:${total}px;height:${sh}px;background:url(${dataUrl(l.src)}) ${l.position || "center"}/cover"></div></div>`
    }
    return `<div class="layer" style="${pos};width:${l.w}px;height:${sh}px;box-shadow:none">${html}</div>`
  }
  if (l.type === "text") {
    return `<div class="layer text" style="${pos};font-family:'${l.font || "Display"}';font-size:${l.size || 80}px;color:${l.color || "#fff"};background:${l.bg || "transparent"};padding:${l.padding || "0"};border-radius:${l.radius ?? 0}px;${l.bg ? "" : "box-shadow:none;"}">${rich(l.text)}</div>`
  }
  return `<div class="layer" style="${pos};box-shadow:none">${l.html || ""}</div>`
}

function frameHtml(frame) {
  const t = { ...theme, ...(frame.theme || {}) }
  const layers = (frame.layers || []).map(layer).join("")
  return `<!doctype html><html><head><style>
${fontFaces()}
*{box-sizing:border-box}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
.frame{position:relative;width:${LW}px;height:${LH}px;overflow:hidden;background:#111;transform:scale(${S});transform-origin:0 0}
.bgimg{position:absolute;inset:-60px;background-size:cover}
.bgfill{position:absolute;inset:0}
.grain{position:absolute;inset:0;opacity:.07;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
.copy{position:absolute;left:0;right:0;top:${t.headlineTop}px;text-align:center;z-index:5;padding:0 70px}
h1{margin:0;font-family:"${t.headlineFont}";font-weight:800;font-size:${t.headlineSize}px;line-height:.98;letter-spacing:-.035em;color:${t.headlineColor};text-shadow:0 6px 30px rgba(0,0,0,.18)}
h1 .accent{font-family:"${t.accentFont}";color:${t.accentColor};${t.accentStyle || ""}}
p.sub{margin:34px 0 0;font-family:"${t.subFont}";font-size:${t.subSize}px;line-height:1.25;color:${t.subColor}}
.phone{position:absolute;z-index:2;box-shadow:0 0 0 4px rgba(255,255,255,.08) inset,0 80px 140px rgba(0,0,0,.38),0 20px 40px rgba(0,0,0,.2)}
.screen{position:relative;overflow:hidden;background:${t.statusBg}}
.status{height:100%;display:flex;align-items:center;justify-content:space-between;padding:0 8.5%;font-family:-apple-system,"SF Pro Text","Manrope","Display",sans-serif;font-weight:700}
.status .time{font-size:1em;padding-left:.6em;letter-spacing:-.01em;font-family:"Display";font-weight:800}
.status .icons{display:flex;gap:.3em;align-items:center}
.island{position:absolute;left:50%;transform:translateX(-50%);background:#000}
.glare{position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,255,255,.08),transparent 30%);pointer-events:none}
.layer{position:absolute;box-shadow:0 34px 70px rgba(0,0,0,.30)}
.layer.text{white-space:nowrap;line-height:1.1}
.label{font-family:"Display";font-size:34px;color:#16130f;text-align:center;margin-top:14px}
</style></head><body><div class="frame">
${background(frame.background)}
<div class="copy"><h1>${rich(frame.headline || "")}</h1>${frame.sub ? `<p class="sub">${rich(frame.sub)}</p>` : ""}</div>
${frame.screen ? phone(frame, t) : ""}
${layers}
</div></body></html>`
}

async function launch() {
  let puppeteer
  try {
    puppeteer = require("puppeteer")
    return await puppeteer.launch({ headless: true })
  } catch {}
  puppeteer = require("puppeteer-core")
  let executablePath = process.env.CHROME_PATH
  let args = []
  if (!executablePath) {
    const chromium = require("@sparticuz/chromium").default
    executablePath = await chromium.executablePath()
    args = chromium.args
  }
  return puppeteer.launch({ headless: true, executablePath, args })
}

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await launch()
  const page = await browser.newPage()
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 })
  const only = process.env.ONLY ? process.env.ONLY.split(",") : null
  for (const [i, frame] of config.frames.entries()) {
    const id = frame.id || String(i + 1)
    if (only && !only.includes(id)) continue
    await page.setContent(frameHtml(frame), { waitUntil: "load" })
    await page.evaluate(() => document.fonts.ready)
    await new Promise((r) => setTimeout(r, 300))
    const file = path.join(outDir, `${String(i + 1).padStart(2, "0")}-${id}.png`)
    await page.screenshot({ path: file, omitBackground: false })
    console.log("saved", path.relative(process.cwd(), file))
  }
  await browser.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
