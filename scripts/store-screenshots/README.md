# Store screenshots

Makes App Store screenshots in the style top photo apps use: a bold two-line headline, a strong background, the real app screen inside an iPhone frame (status bar, Dynamic Island), and floating layers that pop out of the phone. One config per app, so every app gets the same quality with its own screens and words.

```sh
node scripts/store-screenshots/render.cjs apps/<slug>/store/screenshots.json [outDir]
# only some frames while you iterate:
ONLY=carousel,film node scripts/store-screenshots/render.cjs apps/<slug>/store/screenshots.json /tmp/shots
```

Output is one PNG per frame at `size` (default 1206 x 2622, the "iPhone with Dynamic Island (medium display)" slot App Store Connect now shows; it also takes 1179 x 2556). Run with `SIZE=1290x2796` for the 6.9 inch size. Layout coordinates are always on a canvas 1290 wide (`layoutWidth`) and get scaled, so the same config works at any size. It goes to `out` in the config (Fotodrop: `.store-screenshots/carousel/`, ignored by git) unless you pass a folder.

It needs a Chromium through `puppeteer`, or `puppeteer-core` with `CHROME_PATH` or `@sparticuz/chromium`. The script installs nothing; in an agent sandbox point `NODE_PATH` at a folder that has them.

## Getting the screens

1. `npx expo export -p web --output-dir /tmp/webout` in the app folder (Fotodrop sets `EXPO_PUBLIC_SCREENSHOTS=1` for sample paywall prices) and serve the folder.
2. Drive it with Puppeteer at **440 x 897, deviceScaleFactor 3**. That is the iPhone 16 Pro Max screen below the status bar, so the frame's status bar sits on top with nothing hidden.
3. Save the best 6 to 8 screens as JPEG (quality 90) in `apps/<slug>/store/screens/`. Use the app's own sample photos, never stock or other apps' images.

## Config

```jsonc
{
  "size": [1206, 2622],
  "out": "../../../.store-screenshots/<slug>",
  "fonts": { "Display": "~/node_modules/...ttf", "Serif": "...", "Hand": "..." }, // "~/" = repo root
  "theme": { "accentFont": "Serif", "statusBg": "#f4efe7", "statusColor": "#16130f" },
  "frames": [
    {
      "id": "carousel",
      "headline": "12 photos.\n*One carousel.*",   // \n breaks the line, *...* is the accent
      "sub": "Drop them in, Fotodrop lays them out",
      "background": { "gradient": "linear-gradient(...)" },  // or color, or image + blur + color + overlay, plus glow
      "screen": "screens/b-dump-ways.jpg",
      "phone": { "top": 1400 },                       // width, left, rotate also work
      "theme": { "headlineColor": "#16130f" },          // per-frame overrides
      "layers": [
        { "type": "strip", "src": "../assets/samples/sample-1.jpg", "x": -90, "y": 760, "w": 1470, "slides": 3, "rotate": -3, "z": 4 },
        { "type": "image", "src": "...", "frame": "polaroid", "x": -40, "y": 1520, "w": 380, "rotate": -11, "filter": "sepia(.4)", "label": "Film 98" },
        { "type": "text", "text": "summer dump", "font": "Hand", "size": 120, "bg": "#fffdf9", "padding": "10px 44px", "radius": 40, "x": 640, "y": 1260, "rotate": -7 },
        { "type": "html", "html": "<div>anything</div>", "x": 0, "y": 0 }
      ]
    }
  ]
}
```

Layers with `z` above 2 sit over the phone, below 2 behind it.

## What makes them work

- Frame 1 sells the finished result (Fotodrop: a seamless carousel strip over the phone), because most people only see the first three.
- Two short lines per headline, readable as a thumbnail; one accent word in the brand's second font.
- A different strong background per frame (brand gradients, a blurred sample photo) so the row reads as a set.
- Only real app screens inside the phone. Floating layers show the app's own output (prints, looks, text, stickers).
- Look at every frame before handing them over: nothing should cover the headline or the app's key UI.
