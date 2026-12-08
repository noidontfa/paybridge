import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// The control heights are theme tokens (styles/theme.css); name them so a later `h-*` still overrides them.
const twMerge = extendTailwindMerge({
  extend: { theme: { spacing: ["control", "control-sm", "control-xs"] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
