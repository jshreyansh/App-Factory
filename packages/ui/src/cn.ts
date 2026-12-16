export { tv, type VariantProps } from "tailwind-variants"
import { twMerge } from "tailwind-merge"

/** Joins class names, letting later Tailwind classes win. */
export function cn(...classes: (string | false | null | undefined)[]) {
  return twMerge(classes.filter(Boolean).join(" "))
}
