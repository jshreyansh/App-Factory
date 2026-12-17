/**
 * @app-factory/ui: the factory's design system.
 *
 * HeroUI Native supplies the base components; this package adds the factory's own pieces
 * and is the only place apps import UI from. Each app sets its look in its own theme.css.
 */

// Our own pieces
export { UIProvider } from "./UIProvider"
export { Text, type TextProps } from "./Text"
export { Button, type ButtonProps } from "./Button"
export { IconButton, type IconButtonProps } from "./IconButton"
export { Icon, useThemeColor, type IconName, type IconTone } from "./Icon"
export { ICONS } from "./icons"
export { PressableScale, type PressableScaleProps } from "./PressableScale"
export { Screen } from "./Screen"
export { TopBar } from "./TopBar"
export { Badge } from "./Badge"
export { BrandGradient, useBrandGradient } from "./BrandGradient"
export { ProgressBar, StepDots } from "./ProgressBar"
export { OptionCard } from "./OptionCard"
export { Segmented, type SegmentedItem } from "./Segmented"
export { ListSection, ListRow } from "./List"
export { Sheet } from "./Sheet"
export { DockSheet } from "./DockSheet"
export { Marquee } from "./Marquee"
export { BusyOverlay } from "./BusyOverlay"
export { haptics, type HapticKind } from "./haptics"
export { springs, durations, easing, enterUp, enterFade, exitFade } from "./motion"
export { cn, tv, type VariantProps } from "./cn"

// HeroUI Native components we use as they are
export {
  Avatar,
  BottomSheet,
  Card,
  Checkbox,
  Chip,
  Description,
  Dialog,
  Input,
  Label,
  Separator,
  Skeleton,
  Slider,
  Spinner,
  Surface,
  Switch,
  Tabs,
  TextArea,
  TextField,
  useToast,
  type BottomSheetRef,
} from "heroui-native"
