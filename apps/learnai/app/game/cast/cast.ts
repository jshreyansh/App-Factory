/**
 * The cast of AI Native: Professor Bramble (badger teacher, the guide), Mo (the kid with the
 * question), Glitch (a fox who makes things up) and Coach Tusk (walrus coach of the quick-fire
 * drills). Original art made for AI Native, drawn in a 120 x 120 box.
 *
 * Each character is split into layers so a talking mouth or a blink redraws only a small part:
 * back (body, head), eyes, front (glasses, props, arms), top (brows, mouth, sweat, sparkles).
 */

export type Who = "bramble" | "mo" | "glitch" | "tusk"
export type Mood =
  | "idle"
  | "ask"
  | "wait"
  | "happy"
  | "wow"
  | "think"
  | "oops"
  | "smug"
  | "confused"
  | "stern"
  | "skeptic"
  | "proud"
export type Viseme = "rest" | "C" | "A" | "E" | "O" | "M" | "F"

type Char = {
  name: string
  teacher: boolean
  eyes: [number, number][]
  brow: { c: string; w: number; off: number; sw: number }
  mouth: { t: string; fill: string }
  eye: (x: number, y: number) => string
  happy: (x: number, y: number) => string
  back: string
  front: string
}

export const CAST: Record<Who, Char> = {
  bramble: {
    name: "Professor Bramble",
    teacher: true,
    eyes: [
      [45, 57],
      [75, 57],
    ],
    brow: { c: "#F5F2FF", w: 8, off: 11, sw: 4.6 },
    mouth: { t: "translate(12 26.4) scale(.8)", fill: "#4A1C2E" },
    eye: (x: number, y: number) =>
      `<ellipse cx="${x}" cy="${y}" rx="6" ry="6.8" fill="#fff"/><g class="pup"><circle cx="${x + 0.6}" cy="${y + 0.6}" r="3.6" fill="#1E1A2E"/><circle cx="${x + 1.8}" cy="${y - 1}" r="1.3" fill="#fff"/></g>`,
    happy: (x: number, y: number) =>
      `<path d="M${x - 6} ${y + 2} Q${x} ${y - 6} ${x + 6} ${y + 2}" stroke="#fff" stroke-width="3.6" fill="none" stroke-linecap="round"/>`,
    back: '<g class="armL"><path d="M26 106 Q14 112 14 100" stroke="#23705A" stroke-width="9" stroke-linecap="round" fill="none"/><g transform="rotate(-14 12 98)"><rect x="2" y="86" width="18" height="22" rx="2.5" fill="#FF5CA8"/><rect x="4" y="88" width="3" height="18" fill="#C93A7F"/><rect x="9" y="91" width="8" height="3" rx="1" fill="#FFF7D6"/></g><circle cx="15" cy="99" r="5.6" fill="#A7A3C2"/></g><path d="M12 124 Q14 102 40 98 L80 98 Q106 102 108 124Z" fill="#2E8B6E"/><path d="M80 98 Q106 102 108 124 L92 124 Q96 108 80 98Z" fill="#23705A"/><path d="M47 98 L60 117 L73 98Z" fill="#FFF7EC"/><path d="M47 98 L57 113 L51 122 L41 104Z" fill="#23705A"/><path d="M73 98 L63 113 L69 122 L79 104Z" fill="#1C5C4A"/><circle cx="31" cy="30" r="10.5" fill="#8A85A8"/><circle cx="31" cy="30" r="5.5" fill="#FF8FB8"/><circle cx="89" cy="30" r="10.5" fill="#8A85A8"/><circle cx="89" cy="30" r="5.5" fill="#FF8FB8"/><path d="M60 18 C86 18 99 36 98 56 C97 74 84 92 68 98 Q60 101 52 98 C36 92 23 74 22 56 C21 36 34 18 60 18Z" fill="#A7A3C2"/><path d="M98 56 C97 74 84 92 68 98 Q60 101 56 99 C80 92 92 74 92 52 C92 40 88 30 80 24 C92 30 98 42 98 56Z" fill="#8A85A8" opacity=".7"/><path d="M60 18 C67 18 69 28 68 42 C67 54 65 66 64 76 L56 76 C55 66 53 54 52 42 C51 28 53 18 60 18Z" fill="#F5F2FF"/><path d="M38 23 C48 26 54 42 54 56 C54 66 55 72 56 77 L50 79 C43 73 37 64 35 54 C33 42 33 29 38 23Z" fill="#3A3550"/><path d="M82 23 C72 26 66 42 66 56 C66 66 65 72 64 77 L70 79 C77 73 83 64 85 54 C87 42 87 29 82 23Z" fill="#3A3550"/><ellipse cx="60" cy="87" rx="17" ry="12" fill="#EEEAF8"/><path d="M60 14 Q51 12 52 22 Q56 15 61 19 Q63 11 70 16 Q66 11 60 14Z" fill="#F5F2FF"/><g class="cheeks"><ellipse cx="32" cy="74" rx="5.5" ry="3.2" fill="#FF5CA8" opacity=".75"/><ellipse cx="88" cy="74" rx="5.5" ry="3.2" fill="#FF5CA8" opacity=".75"/></g>',
    front:
      '<path d="M51 76 Q60 71 69 76 Q67 84 60 85 Q53 84 51 76Z" fill="#1E1A2E"/><ellipse cx="56.5" cy="76" rx="3" ry="1.4" fill="#fff" opacity=".45"/><g class="glasses"><path d="M36 61.5 H54 A9 6.8 0 0 1 36 61.5Z" fill="#fff" fill-opacity=".14" stroke="#FFD23F" stroke-width="2.3" stroke-linejoin="round"/><path d="M66 61.5 H84 A9 6.8 0 0 1 66 61.5Z" fill="#fff" fill-opacity=".14" stroke="#FFD23F" stroke-width="2.3" stroke-linejoin="round"/><path d="M54 62 Q60 59 66 62M36 61.5 L27 56M84 61.5 L93 56" stroke="#FFD23F" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M39 63.5 L44 63.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></g><path d="M60 103 L49 97.5 L49 108.5Z M60 103 L71 97.5 L71 108.5Z" fill="#FFD23F"/><circle cx="60" cy="103" r="3" fill="#E5B92E"/><g class="armR"><path d="M94 106 Q108 110 108 98" stroke="#2E8B6E" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M104 106 L116 60" stroke="#8A5636" stroke-width="3.2" stroke-linecap="round"/><circle cx="116" cy="60" r="2.6" fill="#FFF7D6"/><circle cx="109" cy="97" r="5.6" fill="#A7A3C2"/></g>',
  },
  mo: {
    name: "Mo",
    teacher: false,
    eyes: [
      [48, 57],
      [72, 57],
    ],
    brow: { c: "#24160F", w: 6.5, off: 10, sw: 3.4 },
    mouth: { t: "translate(6 -1) scale(.9)", fill: "#4A1C1C" },
    eye: (x: number, y: number) =>
      `<ellipse cx="${x}" cy="${y}" rx="4.6" ry="5.6" fill="#24160F"/><g class="pup"><circle cx="${x + 1.5}" cy="${y - 2}" r="1.7" fill="#fff"/></g>`,
    happy: (x: number, y: number) =>
      `<path d="M${x - 5.5} ${y + 1.5} Q${x} ${y - 5.5} ${x + 5.5} ${y + 1.5}" stroke="#24160F" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
    back: '<path d="M30 98 Q60 84 90 98 L92 106 Q60 94 28 106Z" fill="#2FA8D6"/><path d="M16 124 Q18 98 46 94 L74 94 Q102 98 104 124Z" fill="#4FD8FF"/><path d="M74 94 Q102 98 104 124 L90 124 Q92 104 74 94Z" fill="#2FA8D6"/><path d="M53 96 L52 112M67 96 L68 112" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="52" cy="113" r="2" fill="#fff"/><circle cx="68" cy="113" r="2" fill="#fff"/><rect x="52" y="78" width="16" height="16" rx="3" fill="#8F5A3E"/><path d="M38 92 Q60 104 82 92" stroke="#C8F560" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="30" y="85" width="11" height="13" rx="5" fill="#C8F560"/><rect x="79" y="85" width="11" height="13" rx="5" fill="#C8F560"/><ellipse cx="29" cy="59" rx="6.5" ry="8" fill="#A86B4A"/><ellipse cx="91" cy="59" rx="6.5" ry="8" fill="#A86B4A"/><ellipse cx="29.5" cy="59" rx="2.8" ry="4" fill="#8F5A3E"/><ellipse cx="90.5" cy="59" rx="2.8" ry="4" fill="#8F5A3E"/><path d="M60 24 C80 24 91 38 91 56 C91 74 78 88 60 88 C42 88 29 74 29 56 C29 38 40 24 60 24Z" fill="#A86B4A"/><path d="M91 56 C91 74 78 88 60 88 C74 82 84 70 84 52 C84 42 80 34 74 29 C85 34 91 44 91 56Z" fill="#8F5A3E" opacity=".6"/><path d="M30 52 Q26 30 40 22 Q44 10 58 13 Q66 4 78 11 Q92 14 92 30 Q96 40 90 52 Q88 40 82 36 Q74 42 64 36 Q66 31 60 30 Q52 40 40 36 Q34 42 30 52Z" fill="#24160F"/><path d="M58 13 Q66 4 78 11 Q70 10 64 16Z" fill="#3D281C"/><path d="M58 64 Q60 70 63 66" stroke="#8F5A3E" stroke-width="2.4" fill="none" stroke-linecap="round"/><g class="cheeks"><ellipse cx="40" cy="69" rx="5.5" ry="3.2" fill="#FF7A45" opacity=".6"/><ellipse cx="80" cy="69" rx="5.5" ry="3.2" fill="#FF7A45" opacity=".6"/></g>',
    front:
      '<g class="armR"><path d="M90 116 Q100 106 97 96" stroke="#2FA8D6" stroke-width="10" stroke-linecap="round" fill="none"/><rect x="88" y="76" width="17" height="26" rx="3.5" fill="#15122E" stroke="#C8F560" stroke-width="1.6"/><rect x="90.6" y="80" width="11.8" height="16" rx="1.5" fill="#4FD8FF" opacity=".55"/><circle cx="96" cy="101" r="5.8" fill="#A86B4A"/></g>',
  },
  glitch: {
    name: "Glitch",
    teacher: false,
    eyes: [
      [46, 55],
      [74, 55],
    ],
    brow: { c: "#5A1E0C", w: 7, off: 12, sw: 3.8 },
    mouth: { t: "translate(15 26.4) scale(.75)", fill: "#3A1020" },
    eye: (x: number, y: number) =>
      `<path d="M${x - 7.5} ${y + 1} Q${x} ${y - 9} ${x + 7.5} ${y + 1} Q${x} ${y + 8} ${x - 7.5} ${y + 1}Z" fill="#fff"/><g class="pup"><circle cx="${x + 1}" cy="${y + 0.5}" r="3.8" fill="#2A1550"/><circle cx="${x + 2.4}" cy="${y - 1}" r="1.2" fill="#fff"/></g>`,
    happy: (x: number, y: number) =>
      `<path d="M${x - 7} ${y + 2} Q${x} ${y - 6} ${x + 7} ${y + 2}" stroke="#5A1E0C" stroke-width="3.6" fill="none" stroke-linecap="round"/>`,
    back: '<g class="bits"><rect x="104" y="44" width="6" height="6" fill="#C8F560"/><rect x="112" y="58" width="5" height="5" fill="#4FD8FF"/><rect x="100" y="30" width="5" height="5" fill="#FF5CA8"/></g><g class="wag"><path d="M88 118 C116 118 122 88 106 66 C108 84 102 100 84 106Z" fill="#FF7A45"/><path d="M106 66 C112 74 114 82 113 88 C108 84 104 80 104 72Z" fill="#FFF4E8"/><rect x="104" y="58" width="5" height="5" fill="#FFF4E8"/><rect x="109" y="64" width="4" height="4" fill="#FFF4E8" opacity=".7"/></g><g class="armL"><path d="M32 104 Q18 108 16 96" stroke="#D9531F" stroke-width="8" stroke-linecap="round" fill="none"/><circle cx="16" cy="94" r="5.4" fill="#2A1530"/></g><path d="M18 124 Q20 102 44 98 L76 98 Q100 102 102 124Z" fill="#FF7A45"/><path d="M46 100 Q60 124 74 100Z" fill="#FFF4E8"/><path d="M28 40 L20 4 L50 26Z" fill="#FF7A45"/><path d="M31 33 L25 12 L44 27Z" fill="#FFF4E8"/><path d="M20 4 L23 18 L29 13Z" fill="#2A1530"/><path d="M92 40 L100 4 L70 26Z" fill="#E8622F"/><path d="M89 33 L95 12 L76 27Z" fill="#FFF4E8"/><path d="M100 4 L97 18 L91 13Z" fill="#2A1530"/><path d="M60 22 C83 22 96 36 98 52 L108 64 Q98 71 89 73 C83 88 71 97 60 97 C49 97 37 88 31 73 Q22 71 12 64 L22 52 C24 36 37 22 60 22Z" fill="#FF7A45"/><path d="M98 52 L108 64 Q98 71 89 73 C83 88 71 97 64 97 C78 88 86 70 86 52 C86 40 80 30 72 25 C86 30 96 40 98 52Z" fill="#D9531F" opacity=".5"/><path d="M20 55 Q32 66 46 64 Q55 64 60 70 Q65 64 74 64 Q88 66 100 55 L107 64 Q97 71 89 73 C83 88 71 97 60 97 C49 97 37 88 31 73 Q23 71 13 64Z" fill="#FFF4E8"/><path d="M60 30 L54 40 L60 46 L66 40Z" fill="#E8622F"/><g class="cheeks"><ellipse cx="33" cy="70" rx="5" ry="3" fill="#FF5CA8" opacity=".7"/><ellipse cx="87" cy="70" rx="5" ry="3" fill="#FF5CA8" opacity=".7"/></g>',
    front:
      '<path d="M54.5 72 Q60 69 65.5 72 Q64 77 60 77.5 Q56 77 54.5 72Z" fill="#2A1530"/><ellipse cx="58" cy="72" rx="2" ry="1" fill="#fff" opacity=".5"/><path d="M38 98 Q60 108 82 98 L60 118Z" fill="#8B5CF6"/><rect x="56" y="104" width="4" height="4" fill="#C4B5FD"/><rect x="62" y="109" width="3" height="3" fill="#C4B5FD"/><rect x="50" y="101" width="3" height="3" fill="#6A3BDC"/><g class="armR"><path d="M88 104 Q102 108 104 96" stroke="#D9531F" stroke-width="8" stroke-linecap="round" fill="none"/><circle cx="104" cy="94" r="5.4" fill="#2A1530"/></g>',
  },
  tusk: {
    name: "Coach Tusk",
    teacher: true,
    eyes: [
      [48, 61],
      [72, 61],
    ],
    brow: { c: "#4A2A1C", w: 8, off: 7.5, sw: 6.2 },
    mouth: { t: "translate(24 43.2) scale(.6)", fill: "#4A1C1C" },
    eye: (x: number, y: number) =>
      `<ellipse cx="${x}" cy="${y}" rx="4.4" ry="5" fill="#fff"/><g class="pup"><circle cx="${x + 0.4}" cy="${y + 0.6}" r="3" fill="#1E1A2E"/><circle cx="${x + 1.4}" cy="${y - 0.6}" r="1" fill="#fff"/></g>`,
    happy: (x: number, y: number) =>
      `<path d="M${x - 5} ${y + 1.5} Q${x} ${y - 4.5} ${x + 5} ${y + 1.5}" stroke="#4A2A1C" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
    back: '<g class="armL"><path d="M24 106 Q12 110 12 98" stroke="#2F4FC4" stroke-width="10" stroke-linecap="round" fill="none"/><circle cx="12" cy="96" r="6.2" fill="#C98B6B"/></g><path d="M8 124 Q10 100 38 95 L82 95 Q110 100 112 124Z" fill="#3A5BD9"/><path d="M82 95 Q110 100 112 124 L96 124 Q100 106 82 95Z" fill="#2F4FC4"/><path d="M16 112 Q22 100 36 97M104 112 Q98 100 84 97" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M60 100 V124" stroke="#fff" stroke-width="1.6" opacity=".7"/><path d="M60 24 C88 24 101 42 101 63 C101 83 85 97 60 97 C35 97 19 83 19 63 C19 42 32 24 60 24Z" fill="#C98B6B"/><path d="M101 63 C101 83 85 97 60 97 C80 90 94 78 94 58 C94 46 88 36 80 30 C94 36 101 48 101 63Z" fill="#A86B4E" opacity=".6"/><path d="M24 46 C24 24 42 14 60 14 C78 14 96 24 96 46 Q60 37 24 46Z" fill="#FF5CA8"/><path d="M60 14 C78 14 96 24 96 46 Q88 44 82 43 C84 30 76 20 60 14Z" fill="#D93A85"/><circle cx="60" cy="15" r="3" fill="#D93A85"/><path d="M22 46 Q60 35 102 44 Q105 51 96 52 Q60 45 26 52 Q18 51 22 46Z" fill="#D93A85"/><g class="cheeks"><ellipse cx="32" cy="72" rx="5" ry="3" fill="#FF5CA8" opacity=".6"/><ellipse cx="88" cy="72" rx="5" ry="3" fill="#FF5CA8" opacity=".6"/></g>',
    front:
      '<path d="M50 84 Q48 97 52 106 Q56 97 56.5 85Z" fill="#FFF7D6"/><path d="M70 84 Q72 97 68 106 Q64 97 63.5 85Z" fill="#FFF7D6"/><path d="M52 104 Q53 98 55 92" stroke="#E5D8A8" stroke-width="1.4" fill="none"/><ellipse cx="50" cy="78" rx="12.5" ry="9" fill="#E8B596"/><ellipse cx="70" cy="78" rx="12.5" ry="9" fill="#E8B596"/><g fill="#A86B4E"><circle cx="44" cy="76" r="1.2"/><circle cx="49" cy="80" r="1.2"/><circle cx="43" cy="81" r="1.2"/><circle cx="76" cy="76" r="1.2"/><circle cx="71" cy="80" r="1.2"/><circle cx="77" cy="81" r="1.2"/></g><path d="M38 79 L26 76M38 82 L27 83M82 79 L94 76M82 82 L93 83" stroke="#E8D5C4" stroke-width="1.3" stroke-linecap="round"/><ellipse cx="60" cy="70" rx="6.5" ry="4.2" fill="#3A2218"/><ellipse cx="58" cy="69" rx="2.2" ry="1.1" fill="#fff" opacity=".45"/><path d="M42 96 Q52 110 60 110 Q68 110 78 96" stroke="#C8F560" stroke-width="2.2" fill="none"/><rect x="54" y="108" width="12" height="7" rx="3.2" fill="#FFD23F"/><circle cx="65" cy="111.5" r="4.4" fill="#FFD23F"/><circle cx="65" cy="111.5" r="1.8" fill="#C99A00"/><g class="armR"><path d="M96 106 Q110 110 108 96" stroke="#3A5BD9" stroke-width="10" stroke-linecap="round" fill="none"/><g transform="rotate(10 108 86)"><rect x="98" y="70" width="20" height="27" rx="2.5" fill="#8A5636"/><rect x="100.5" y="74" width="15" height="20" rx="1" fill="#FFF7EC"/><rect x="104" y="68" width="8" height="5" rx="1.5" fill="#C9CED8"/><path d="M103 79h9M103 83h9M103 87h6" stroke="#B8B0A0" stroke-width="1.3"/></g><circle cx="107" cy="96" r="6.2" fill="#C98B6B"/></g>',
  },
}

/** Where each arm turns from. */
const ARMS: Record<Who, { L?: [number, number]; R?: [number, number] }> = {
  bramble: { L: [26, 106], R: [94, 106] },
  mo: { R: [96, 112] },
  glitch: { L: [32, 104], R: [88, 104] },
  tusk: { L: [24, 106], R: [96, 106] },
}

export const MOUTH: Record<string, string> = {
  rest: "M52 78 Q60 84 68 78 Q60 81 52 78Z",
  C: "M53 77 Q60 76.5 67 77 Q65 82 60 82 Q55 82 53 77Z",
  A: "M51 75 Q60 74 69 75 Q67 88 60 88 Q53 88 51 75Z",
  E: "M49 76 Q60 75 71 76 Q67 82.5 60 82.5 Q53 82.5 49 76Z",
  O: "M60 74 Q66.5 74 66.5 81 Q66.5 88 60 88 Q53.5 88 53.5 81 Q53.5 74 60 74Z",
  M: "M52 79 Q60 80 68 79 Q60 81.5 52 79Z",
  F: "M51 77 Q60 76 69 77 Q66 81 60 81 Q54 81 51 77Z",
  grin: "M47 75 Q60 76.5 73 75 Q69 89 60 89 Q51 89 47 75Z",
  sad: "M52 83 Q60 76 68 83 Q60 80 52 83Z",
  flat: "M53 79 L67 79 Q67 81 65 81 L55 81 Q53 81 53 79Z",
  smirk: "M50 80 Q58 81 70 75 Q66 84 58 83 Q53 82.5 50 80Z",
  wow: "M60 76 Q64 76 64 81 Q64 86 60 86 Q56 86 56 81 Q56 76 60 76Z",
}

type Eyes = "open" | "happy" | "wide" | "half" | "down"
type Brow = "normal" | "up" | "worried" | "smug" | "curious" | "stern" | "skeptic"
type MoodSpec = { eyes: Eyes; brow: Brow; mouth: string; cheeks?: boolean; look?: [number, number] }

export const MOODS: Record<Mood, MoodSpec> = {
  idle: { eyes: "open", brow: "normal", mouth: "rest" },
  ask: { eyes: "open", brow: "curious", mouth: "rest" },
  wait: { eyes: "open", brow: "normal", mouth: "flat" },
  happy: { eyes: "happy", brow: "up", mouth: "grin", cheeks: true },
  wow: { eyes: "wide", brow: "up", mouth: "wow" },
  think: { eyes: "open", brow: "up", mouth: "flat", look: [1.5, -2.5] },
  oops: { eyes: "down", brow: "worried", mouth: "sad" },
  smug: { eyes: "half", brow: "smug", mouth: "smirk" },
  confused: { eyes: "open", brow: "curious", mouth: "smirk", look: [-1.5, 0] },
  stern: { eyes: "half", brow: "stern", mouth: "flat" },
  skeptic: { eyes: "open", brow: "skeptic", mouth: "flat", look: [1.2, 0] },
  proud: { eyes: "happy", brow: "up", mouth: "smirk", cheeks: true },
}

function browPath(cx: number, cy: number, side: number, kind: Brow, w: number, off: number) {
  const inner = cx - side * w
  const outer = cx + side * w
  let yo = cy - off + 1
  let yi = cy - off + 1
  let ctl = cy - off - 2
  if (kind === "up") {
    yo -= 3
    yi -= 3
    ctl -= 3
  }
  if (kind === "worried") {
    yi = cy - off - 3
    yo = cy - off + 2
    ctl = cy - off - 1
  }
  if (kind === "smug") {
    yi = cy - off + 3
    yo = cy - off - 2
    ctl = cy - off - 1
  }
  if (kind === "curious" && side < 0) {
    yo -= 4
    yi -= 4
    ctl -= 5
  }
  if (kind === "stern") {
    yi = cy - off + 5
    yo = cy - off - 3
    ctl = cy - off
  }
  if (kind === "skeptic") {
    if (side < 0) {
      yo -= 6
      yi -= 5
      ctl -= 8
    } else {
      yi = cy - off + 4
      yo = cy - off - 2
      ctl = cy - off
    }
  }
  return `M${outer} ${yo} Q${cx} ${ctl} ${inner} ${yi}`
}

/** Which mouth shape each letter makes. Talking is silent: only the mouth moves. */
export function visemesFor(word: string): Viseme[] {
  const out: Viseme[] = []
  for (const ch of word.toLowerCase().replace(/[^a-z]/g, "")) {
    let v: Viseme = "C"
    if (ch === "a") v = "A"
    else if ("eiy".includes(ch)) v = "E"
    else if ("ouw".includes(ch)) v = "O"
    else if ("mbp".includes(ch)) v = "M"
    else if ("fv".includes(ch)) v = "F"
    if (out[out.length - 1] !== v) out.push(v)
  }
  return out
}

/** Everything that can change on a character from moment to moment. */
export type Pose = {
  mood: Mood
  /** A mouth shape while talking, or null for the mood's own mouth. */
  viseme: Viseme | null
  blink: boolean
  look: [number, number]
  armL: number
  armR: number
  /** How far the glasses lift (Professor Bramble). */
  specs: number
  /** Tail angle (Glitch). */
  wag: number
  sweat: boolean
  sparkle: boolean
}

export const REST_POSE: Pose = {
  mood: "idle",
  viseme: null,
  blink: false,
  look: [0, 0],
  armL: 0,
  armR: 0,
  specs: 0,
  wag: 0,
  sweat: false,
  sparkle: false,
}

const svg = (body: string) => `<svg viewBox="0 0 120 120">${body}</svg>`
const r1 = (n: number) => Math.round(n * 10) / 10

function arms(who: Who, s: string, armL: number, armR: number) {
  const a = ARMS[who]
  return s
    .replace(
      '<g class="armL">',
      a.L ? `<g transform="rotate(${r1(armL)} ${a.L[0]} ${a.L[1]})">` : "<g>",
    )
    .replace(
      '<g class="armR">',
      a.R ? `<g transform="rotate(${r1(armR)} ${a.R[0]} ${a.R[1]})">` : "<g>",
    )
}

function strip(s: string) {
  return s.replace(/ class="[^"]*"/g, "")
}

export function backLayer(who: Who, cheeks: boolean, armL: number, wag: number): string {
  let s = arms(who, CAST[who].back, armL, 0)
  s = s.replace('<g class="cheeks">', `<g opacity="${cheeks ? 1 : 0}">`)
  s = s.replace('<g class="wag">', `<g transform="rotate(${r1(wag)} 90 112)">`)
  return svg(strip(s))
}

export function eyesLayer(who: Who, eyes: Eyes, blink: boolean, look: [number, number]): string {
  const c = CAST[who]
  if (eyes === "happy") return svg(c.eyes.map(([x, y]) => c.happy(x, y)).join(""))
  const [sx, sy] =
    eyes === "wide"
      ? [1.25, 1.25]
      : eyes === "half"
        ? [1, 0.5]
        : eyes === "down"
          ? [1, 0.78]
          : [1, 1]
  const by = blink ? 0.08 : 1
  const body = c.eyes
    .map(([x, y]) => {
      const inner = c
        .eye(x, y)
        .replace('<g class="pup">', `<g transform="translate(${r1(look[0])} ${r1(look[1])})">`)
      const oy = y + 1.5
      return `<g transform="translate(${x} ${oy}) scale(${sx} ${r1(sy * by * 100) / 100}) translate(${-x} ${-oy})">${inner}</g>`
    })
    .join("")
  return svg(strip(body))
}

export function frontLayer(who: Who, armR: number, specs: number): string {
  let s = arms(who, CAST[who].front, 0, armR)
  s = s.replace('<g class="glasses">', `<g transform="translate(0 ${r1(-specs)})">`)
  return svg(strip(s))
}

const SPARKS = [
  ["M14 30 l3 -8 3 8 -8 -3 8 0Z", "#FFD23F"],
  ["M104 22 l2.5 -6 2.5 6 -6 -2.5 6 0Z", "#C8F560"],
  ["M108 70 l2 -5 2 5 -5 -2 5 0Z", "#4FD8FF"],
  ["M8 74 l2 -5 2 5 -5 -2 5 0Z", "#FF5CA8"],
]

export function topLayer(who: Who, pose: Pose): string {
  const c = CAST[who]
  const M = MOODS[pose.mood]
  const brows = c.eyes
    .map(([x, y], i) => browPath(x, y, i ? 1 : -1, M.brow, c.brow.w, c.brow.off))
    .join(" ")
  const mouth = MOUTH[pose.viseme ?? M.mouth] ?? MOUTH.rest
  let s = `<path d="${brows}" stroke="${c.brow.c}" stroke-width="${c.brow.sw}" fill="none" stroke-linecap="round"/>`
  s += `<g transform="${c.mouth.t}"><path d="${mouth}" fill="${c.mouth.fill}"/></g>`
  if (pose.sweat) s += '<path d="M100 38 Q104 46 100 50 Q96 46 100 38Z" fill="#7FE3FF"/>'
  if (pose.sparkle) s += SPARKS.map(([d, f]) => `<path d="${d}" fill="${f}"/>`).join("")
  return svg(s)
}

/** The whole character in one picture, for places that don't move (map, road, profile). */
export function castSvg(who: Who, mood: Mood = "idle"): string {
  const M = MOODS[mood]
  const pose: Pose = { ...REST_POSE, mood, look: M.look ?? [0, 0] }
  const inner = (x: string) => x.replace(/^<svg viewBox="0 0 120 120">/, "").replace(/<\/svg>$/, "")
  return svg(
    inner(backLayer(who, !!M.cheeks, 0, 0)) +
      inner(eyesLayer(who, M.eyes, false, pose.look)) +
      inner(frontLayer(who, 0, 0)) +
      inner(topLayer(who, pose)),
  )
}
