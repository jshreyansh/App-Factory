import type { AndroidSymbol, SFSymbol } from "expo-symbols"

/**
 * The factory's icon set. Each icon names an SF Symbol for iPhone and its closest
 * Material Symbol for Android (and the web preview), so every app looks native on both.
 * Add an icon here once and every app can use it by name.
 */
export const ICONS = {
  "add-photo": { ios: "photo.badge.plus", android: "add_photo_alternate" },
  "alert": { ios: "exclamationmark.circle", android: "error" },
  "align-center": { ios: "text.aligncenter", android: "format_align_center" },
  "align-left": { ios: "text.alignleft", android: "format_align_left" },
  "align-right": { ios: "text.alignright", android: "format_align_right" },
  "arrow-right": { ios: "arrow.right", android: "arrow_forward" },
  "arrow-up-right": { ios: "arrow.up.right", android: "arrow_outward" },
  "back": { ios: "chevron.left", android: "arrow_back" },
  "briefcase": { ios: "briefcase", android: "work" },
  "calendar": { ios: "calendar", android: "calendar_month" },
  "camera": { ios: "camera", android: "photo_camera" },
  "carousel": { ios: "rectangle.split.3x1", android: "view_carousel" },
  "check": { ios: "checkmark", android: "check" },
  "chevron-right": { ios: "chevron.right", android: "chevron_right" },
  "close": { ios: "xmark", android: "close" },
  "coffee": { ios: "cup.and.saucer", android: "local_cafe" },
  "crown": { ios: "crown.fill", android: "crown" },
  "document": { ios: "doc.text", android: "description" },
  "download": { ios: "square.and.arrow.down", android: "download" },
  "grid": { ios: "square.grid.2x2", android: "grid_view" },
  "leaf": { ios: "leaf", android: "eco" },
  "lock": { ios: "lock.fill", android: "lock" },
  "looks": { ios: "camera.filters", android: "photo_filter" },
  "minus": { ios: "minus", android: "remove" },
  "photos": { ios: "photo.on.rectangle.angled", android: "photo_library" },
  "plane": { ios: "airplane", android: "flight" },
  "plus": { ios: "plus", android: "add" },
  "privacy": { ios: "hand.raised", android: "privacy_tip" },
  "redo": { ios: "arrow.uturn.forward", android: "redo" },
  "restore": { ios: "arrow.counterclockwise", android: "restore" },
  "rotate": { ios: "rotate.right", android: "rotate_right" },
  "send": { ios: "paperplane", android: "send" },
  "settings": { ios: "slider.horizontal.3", android: "tune" },
  "share": { ios: "square.and.arrow.up", android: "ios_share" },
  "shuffle": { ios: "shuffle", android: "shuffle" },
  "sign-in": { ios: "person.crop.circle", android: "login" },
  "sign-out": { ios: "rectangle.portrait.and.arrow.right", android: "logout" },
  "sparkles": { ios: "sparkles", android: "auto_awesome" },
  "stack": { ios: "square.stack", android: "filter_none" },
  "swap": { ios: "arrow.left.arrow.right", android: "swap_horiz" },
  "text": { ios: "textformat", android: "text_fields" },
  "trash": { ios: "trash", android: "delete" },
  "undo": { ios: "arrow.uturn.backward", android: "undo" },
  "verified": { ios: "checkmark.seal.fill", android: "verified" },
  "zoom-in": { ios: "plus.magnifyingglass", android: "zoom_in" },
  "zoom-out": { ios: "minus.magnifyingglass", android: "zoom_out" },
} as const satisfies Record<string, { ios: SFSymbol; android: AndroidSymbol }>

export type IconName = keyof typeof ICONS
