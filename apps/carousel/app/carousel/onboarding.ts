import { loadString, saveString } from "@/utils/storage"

import type { Vibe } from "./vibes"

const KEY = "carousel.onboarded"
const VIBE_KEY = "carousel.vibe"

export const hasOnboarded = () => loadString(KEY) === "1"
export const markOnboarded = () => saveString(KEY, "1")

export const loadVibe = () => loadString(VIBE_KEY) as Vibe | null
export const saveVibe = (vibe: Vibe) => saveString(VIBE_KEY, vibe)
