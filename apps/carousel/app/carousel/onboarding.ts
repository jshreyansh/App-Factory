import { loadString, saveString } from "@/utils/storage"

const KEY = "carousel.onboarded"

export const hasOnboarded = () => loadString(KEY) === "1"
export const markOnboarded = () => saveString(KEY, "1")
