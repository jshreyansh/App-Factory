import { useState } from "react"
import { ScrollView, StyleSheet, View } from "react-native"
import {
  Button,
  Icon,
  IconButton,
  PressableScale,
  Slider,
  Text,
  cn,
  haptics,
} from "@app-factory/ui"

import { LookPreview, mix } from "@/carousel/CarouselSlide"
import {
  ADJUST_LIMITS,
  COLLAGE_STYLES,
  COLLAGE_SWATCHES,
  layoutsFor,
  MAX_COLLAGE_SLIDES,
  MAX_PER_SLIDE,
  type CollageAdjust,
  type CollageSpec,
  type CollageStyle,
  type GridLayout,
} from "@/carousel/collage"
import {
  FONT_CATEGORIES,
  FONT_KEYS,
  fontInfo,
  TEXT_COLORS,
  type FontCategory,
  type FontKey,
} from "@/carousel/fonts"
import type { TextStyleChoice } from "@/carousel/layout"
import { LOOK_GROUPS, LOOKS, getLook, type LookChoice, type LookGroup } from "@/carousel/looks"
import type { Project } from "@/carousel/project"
import type { TextElement } from "@/carousel/templates"

/** A labelled slider that shows its value, for spacing, padding, corners and strength. */
export function ValueSlider({
  label,
  value,
  max,
  unit = "",
  onChange,
  testID,
}: {
  label: string
  value: number
  max: number
  unit?: string
  onChange: (value: number) => void
  testID?: string
}) {
  return (
    <View className="gap-1.5" testID={testID}>
      <View className="flex-row items-center justify-between">
        <Text variant="label" className="font-sans-semibold">
          {label}
        </Text>
        <Text variant="caption" tone="muted">
          {Math.round(value)}
          {unit}
        </Text>
      </View>
      <Slider
        value={value}
        minValue={0}
        maxValue={max}
        step={1}
        onChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
      >
        <Slider.Track>
          <Slider.Fill />
          <Slider.Thumb />
        </Slider.Track>
      </Slider>
    </View>
  )
}

/** A small pill button, for choosing between a few options in a row. */
export function Pill({
  label,
  selected,
  onPress,
  pro,
  testID,
}: {
  label: string
  selected: boolean
  onPress: () => void
  pro?: boolean
  testID?: string
}) {
  return (
    <PressableScale
      testID={testID}
      haptic="select"
      accessibilityLabel={pro ? `${label}, Pro` : label}
      accessibilityState={{ selected }}
      onPress={onPress}
    >
      <View
        className={cn(
          "flex-row items-center gap-1 rounded-full px-3.5 py-2",
          selected ? "bg-foreground" : "bg-surface",
        )}
      >
        <Text
          variant="label"
          className={cn("font-sans-semibold text-[13px]", selected && "text-background")}
        >
          {label}
        </Text>
        {pro ? <Icon name="crown" size={11} tone={selected ? "background" : "brand"} /> : null}
      </View>
    </PressableScale>
  )
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text variant="overline" tone="muted">
      {children}
    </Text>
  )
}

// ——— Looks ———

export function LooksPanel({
  look,
  photo,
  onPick,
  onIntensity,
}: {
  look: LookChoice
  photo: Project["photos"][number] | undefined
  onPick: (id: string) => void
  onIntensity: (value: number) => void
}) {
  const [group, setGroup] = useState<LookGroup>(getLook(look.id).group)
  const current = getLook(look.id)
  return (
    <View className="gap-4">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.gap8}
      >
        {LOOK_GROUPS.map((g) => (
          <Pill key={g} label={g} selected={g === group} onPress={() => setGroup(g)} />
        ))}
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.gap10}
      >
        {LOOKS.filter((l) => l.group === group).map((l) => {
          const selected = l.id === look.id
          return (
            <PressableScale
              key={l.id}
              testID={`look-${l.id}`}
              haptic="select"
              accessibilityLabel={l.pro ? `${l.label} look, Pro` : `${l.label} look`}
              accessibilityState={{ selected }}
              onPress={() => onPick(l.id)}
            >
              <View className="items-center gap-1.5">
                <View
                  className={cn(
                    "overflow-hidden rounded-2xl border-2",
                    selected ? "border-foreground" : "border-transparent",
                  )}
                >
                  <LookPreview
                    source={photo}
                    look={{ id: l.id, intensity: 1 }}
                    width={66}
                    height={84}
                  />
                  {l.pro ? (
                    <View className="absolute right-1 top-1 size-5 items-center justify-center rounded-full bg-black/55">
                      <Icon name="crown" size={10} tone="brand-foreground" />
                    </View>
                  ) : null}
                </View>
                <Text
                  variant="caption"
                  className={cn("text-[12px]", selected && "font-sans-semibold")}
                >
                  {l.label}
                </Text>
              </View>
            </PressableScale>
          )
        })}
      </ScrollView>
      {current.id !== "original" ? (
        <ValueSlider
          testID="look-strength"
          label="Strength"
          value={Math.round(look.intensity * 100)}
          max={100}
          unit="%"
          onChange={(v) => onIntensity(v / 100)}
        />
      ) : (
        <Text variant="caption" tone="muted">
          Pick a look to set its strength. Looks go on every photo.
        </Text>
      )}
    </View>
  )
}

// ——— Text ———

export function TextPanel({
  texts,
  values,
  styles: textStyles,
  selected,
  onSelect,
  onStyle,
  onAdd,
  onRemove,
  onEdit,
}: {
  texts: TextElement[]
  values: Record<string, string>
  styles: Record<string, TextStyleChoice>
  selected: string | null
  onSelect: (id: string) => void
  onStyle: (id: string, change: TextStyleChoice) => void
  onAdd: () => void
  onRemove: (id: string) => void
  /** Opens the full-screen editor to type the words */
  onEdit: (id: string) => void
}) {
  const active = texts.find((t) => t.id === selected) ?? texts[0]
  const [category, setCategory] = useState<FontCategory | "All">("All")
  const fonts = FONT_KEYS.filter((k) => category === "All" || fontInfo(k).category === category)
  const style = active ? (textStyles[active.id] ?? {}) : {}

  return (
    <View className="gap-5">
      <Button testID="add-text" label="Add text" icon="text" variant="secondary" onPress={onAdd} />

      {texts.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.gap8}
        >
          {texts.map((t, i) => (
            <Pill
              key={t.id}
              testID={`text-pick-${i}`}
              label={textName(t, i, values)}
              selected={t.id === active?.id}
              onPress={() => (t.id === active?.id ? onEdit(t.id) : onSelect(t.id))}
            />
          ))}
        </ScrollView>
      ) : (
        <Text variant="caption" tone="muted">
          Add a text box, then drag it where you want it.
        </Text>
      )}

      {active ? (
        <View className="gap-5">
          <PressableScale
            testID="text-input"
            accessibilityRole="button"
            accessibilityLabel={`Edit the words: ${values[active.id] ?? active.default}`}
            onPress={() => onEdit(active.id)}
          >
            <View className="flex-row items-center gap-3 rounded-2xl bg-default px-4 py-3.5">
              <Text
                numberOfLines={2}
                className="flex-1"
                style={{ fontFamily: fontInfo(style.font ?? active.font).family }}
              >
                {(values[active.id] ?? active.default) || "Tap to type"}
              </Text>
              <View className="flex-row items-center gap-1">
                <Icon name="text" size={15} tone="muted" />
                <Text variant="label" tone="muted">
                  Edit
                </Text>
              </View>
            </View>
          </PressableScale>

          <View className="gap-3">
            <SectionTitle>Font</SectionTitle>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.gap8}
            >
              {(["All", ...FONT_CATEGORIES] as const).map((c) => (
                <Pill key={c} label={c} selected={c === category} onPress={() => setCategory(c)} />
              ))}
            </ScrollView>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.gap8}
            >
              {fonts.map((k) => (
                <FontChip
                  key={k}
                  font={k}
                  selected={(style.font ?? active.font) === k}
                  onPress={() => onStyle(active.id, { font: k })}
                />
              ))}
            </ScrollView>
          </View>

          <View className="gap-3">
            <SectionTitle>Colour</SectionTitle>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.gap10}
            >
              {TEXT_COLORS.map((c) => {
                const isOn = (style.color ?? active.color ?? "ink") === c
                return (
                  <PressableScale
                    key={c}
                    testID={`text-colour-${c}`}
                    haptic="select"
                    accessibilityLabel={c === "ink" ? "Slide's own colour" : `Colour ${c}`}
                    accessibilityState={{ selected: isOn }}
                    onPress={() => onStyle(active.id, { color: c })}
                  >
                    <View
                      className={cn(
                        "rounded-full border-2 p-0.5",
                        isOn ? "border-foreground" : "border-transparent",
                      )}
                    >
                      <View
                        className="size-8 items-center justify-center rounded-full border border-black/10"
                        style={{ backgroundColor: c === "ink" ? INK_SAMPLE : c }}
                      >
                        {c === "ink" ? (
                          <Text variant="caption" className="text-[11px] font-sans-semibold">
                            Aa
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </PressableScale>
                )
              })}
            </ScrollView>
          </View>

          <View className="flex-row items-center gap-2">
            <IconButton
              icon="zoom-out"
              size="sm"
              variant="soft"
              accessibilityLabel="Smaller text"
              onPress={() =>
                onStyle(active.id, { scale: Math.max((style.scale ?? 1) / 1.15, 0.4) })
              }
            />
            <IconButton
              icon="zoom-in"
              size="sm"
              variant="soft"
              accessibilityLabel="Bigger text"
              onPress={() => onStyle(active.id, { scale: Math.min((style.scale ?? 1) * 1.15, 3) })}
            />
            <View className="w-2" />
            {(["left", "center", "right"] as const).map((a) => (
              <IconButton
                key={a}
                icon={`align-${a}`}
                size="sm"
                variant={(style.align ?? active.align ?? "left") === a ? "inverse" : "soft"}
                accessibilityLabel={`Align ${a}`}
                onPress={() => onStyle(active.id, { align: a })}
              />
            ))}
            <View className="flex-1" />
            {active.placed ? (
              <IconButton
                icon="trash"
                size="sm"
                variant="soft"
                testID="text-remove"
                accessibilityLabel="Remove this text"
                onPress={() => onRemove(active.id)}
              />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  )
}

function textName(t: TextElement, i: number, values: Record<string, string>): string {
  const words = (values[t.id] ?? t.default).replace(/\s+/g, " ").trim()
  if (!words) return `Text ${i + 1}`
  return words.length > 14 ? words.slice(0, 13) + "…" : words
}

function FontChip({
  font,
  selected,
  onPress,
}: {
  font: FontKey
  selected: boolean
  onPress: () => void
}) {
  const info = fontInfo(font)
  return (
    <PressableScale
      testID={`font-${font}`}
      haptic="select"
      accessibilityLabel={info.pro ? `${info.label} font, Pro` : `${info.label} font`}
      accessibilityState={{ selected }}
      onPress={onPress}
    >
      <View
        className={cn(
          "h-[58px] min-w-[76px] items-center justify-center rounded-2xl border-2 bg-surface px-3",
          selected ? "border-foreground" : "border-transparent",
        )}
      >
        <Text
          style={[
            styles.fontSample,
            { fontFamily: info.family, lineHeight: 20 * (info.leading ?? 1.2) },
          ]}
        >
          Aa
        </Text>
        <View className="flex-row items-center gap-0.5">
          <Text variant="caption" tone="muted" className="text-[10px]">
            {info.label}
          </Text>
          {info.pro ? <Icon name="crown" size={9} tone="brand" /> : null}
        </View>
      </View>
    </PressableScale>
  )
}

// ——— Collage layout ———

/** A tiny drawing of a grid, for the layout picker. */
function GridSample({ layout, selected }: { layout: GridLayout; selected: boolean }) {
  const size = 44
  const h = size * 1.25
  return (
    <View style={{ width: size, height: h }}>
      {layout.cells.map((c, i) => (
        <View
          key={i}
          className={cn("absolute rounded-[3px]", selected ? "bg-foreground" : "bg-foreground/25")}
          style={{
            left: c.x * size + 1.5,
            top: c.y * h + 1.5,
            width: c.w * size - 3,
            height: c.h * h - 3,
          }}
        />
      ))}
    </View>
  )
}

export function CollagePanel({
  spec,
  page,
  photoCount,
  leftover,
  swatch,
  onStyle,
  onSlidePhotos,
  onSlideLayout,
  onSlides,
  onAdjust,
  onSwatch,
  onUseLeftovers,
}: {
  spec: CollageSpec
  /** The slide in view */
  page: number
  photoCount: number
  leftover: number
  swatch: number
  onStyle: (style: CollageStyle) => void
  onSlidePhotos: (slide: number, count: number) => void
  onSlideLayout: (slide: number, id: string) => void
  onSlides: (slides: number) => void
  onAdjust: (change: Partial<CollageAdjust>) => void
  onSwatch: (i: number) => void
  onUseLeftovers: () => void
}) {
  const slide = Math.min(page, Math.max(spec.counts.length - 1, 0))
  const count = spec.counts[slide] ?? 1
  const layouts = layoutsFor(count)
  const layoutId = spec.layouts[slide] ?? layouts[0]?.id
  const adjustable = (Object.keys(ADJUST_LIMITS) as (keyof CollageAdjust)[]).filter(
    (k) => spec.style !== "film" && !(spec.style === "torn" && k === "spacing"),
  )

  return (
    <View className="gap-6">
      <View className="gap-3">
        <SectionTitle>Style</SectionTitle>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.gap8}
        >
          {COLLAGE_STYLES.map((s) => (
            <Pill
              key={s.value}
              testID={`collage-style-${s.value}`}
              label={s.label}
              pro={s.pro}
              selected={s.value === spec.style}
              onPress={() => onStyle(s.value)}
            />
          ))}
        </ScrollView>
        <Text variant="caption" tone="muted">
          {COLLAGE_STYLES.find((s) => s.value === spec.style)?.blurb}
        </Text>
      </View>

      {leftover > 0 ? (
        <View className="flex-row items-center gap-3 rounded-3xl bg-surface p-4" testID="leftovers">
          <Icon name="stack" size={22} tone="brand" />
          <Text variant="label" className="flex-1">
            {leftover} {leftover === 1 ? "photo doesn't" : "photos don't"} fit this style.
          </Text>
          {spec.style === "grid" && spec.counts.length < MAX_COLLAGE_SLIDES ? (
            <Button label="Add slides" size="sm" onPress={onUseLeftovers} />
          ) : spec.style !== "grid" ? (
            <Button
              label="Use a grid"
              size="sm"
              variant="secondary"
              onPress={() => onStyle("grid")}
            />
          ) : null}
        </View>
      ) : null}

      {spec.style === "grid" ? (
        <View className="gap-3">
          <SectionTitle>{`Slide ${slide + 1}`}</SectionTitle>
          <View className="flex-row gap-2">
            {Array.from({ length: MAX_PER_SLIDE }, (_, i) => i + 1).map((n) => (
              <PressableScale
                key={n}
                testID={`slide-photos-${n}`}
                haptic="select"
                accessibilityLabel={`${n} ${n === 1 ? "photo" : "photos"} on this slide`}
                accessibilityState={{ selected: n === count }}
                onPress={() => onSlidePhotos(slide, n)}
                className="flex-1"
              >
                <View
                  className={cn(
                    "h-10 items-center justify-center rounded-xl",
                    n === count ? "bg-foreground" : "bg-surface",
                  )}
                >
                  <Text
                    variant="label"
                    className={cn("font-sans-semibold", n === count && "text-background")}
                  >
                    {n}
                  </Text>
                </View>
              </PressableScale>
            ))}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.gap10}
          >
            {layouts.map((l) => (
              <PressableScale
                key={l.id}
                testID={`grid-${l.id}`}
                haptic="select"
                accessibilityLabel={`Layout ${l.id}`}
                accessibilityState={{ selected: l.id === layoutId }}
                onPress={() => onSlideLayout(slide, l.id)}
              >
                <View
                  className={cn(
                    "rounded-2xl border-2 bg-surface p-2",
                    l.id === layoutId ? "border-foreground" : "border-transparent",
                  )}
                >
                  <GridSample layout={l} selected={l.id === layoutId} />
                </View>
              </PressableScale>
            ))}
          </ScrollView>
          <View className="flex-row items-center gap-4 rounded-3xl bg-surface p-4">
            <View className="flex-1 gap-0.5">
              <Text variant="subheading">Slides</Text>
              <Text variant="caption" tone="muted">
                Your {photoCount} photos spread over them.
              </Text>
            </View>
            <IconButton
              icon="minus"
              size="sm"
              variant="soft"
              testID="collage-fewer"
              accessibilityLabel="Fewer slides"
              disabled={spec.counts.length <= 1}
              onPress={() => onSlides(spec.counts.length - 1)}
            />
            <Text variant="heading" className="w-8 text-center" testID="collage-slide-count">
              {spec.counts.length}
            </Text>
            <IconButton
              icon="plus"
              size="sm"
              variant="soft"
              testID="collage-more"
              accessibilityLabel="More slides"
              disabled={spec.counts.length >= Math.min(MAX_COLLAGE_SLIDES, photoCount)}
              onPress={() => onSlides(spec.counts.length + 1)}
            />
          </View>
        </View>
      ) : null}

      {adjustable.length > 0 ? (
        <View className="gap-4">
          <SectionTitle>Adjust</SectionTitle>
          {adjustable.map((k) => (
            <ValueSlider
              key={k}
              testID={`adjust-${k}`}
              label={ADJUST_LIMITS[k].label}
              value={spec.adjust[k]}
              max={ADJUST_LIMITS[k].max}
              onChange={(v) => onAdjust({ [k]: v })}
            />
          ))}
        </View>
      ) : null}

      <View className="gap-3">
        <SectionTitle>Background</SectionTitle>
        <View className="flex-row flex-wrap gap-2.5">
          {COLLAGE_SWATCHES.map((s, i) => {
            const isOn = swatch === i
            return (
              <PressableScale
                key={s.bg}
                testID={`background-${i}`}
                haptic="select"
                accessibilityLabel={`Background ${i + 1}`}
                accessibilityState={{ selected: isOn }}
                onPress={() => {
                  haptics.select()
                  onSwatch(i)
                }}
              >
                <View
                  className={cn(
                    "rounded-full border-2 p-0.5",
                    isOn ? "border-foreground" : "border-transparent",
                  )}
                >
                  <View
                    className="size-9 rounded-full"
                    style={[
                      styles.hairline,
                      { backgroundColor: s.bg, borderColor: mix(s.bg, s.ink, 0.15) },
                    ]}
                  />
                </View>
              </PressableScale>
            )
          })}
        </View>
      </View>
    </View>
  )
}

/** The sample behind "Aa" for the slide's own text colour. */
const INK_SAMPLE = "#F3EDE4"

const styles = StyleSheet.create({
  fontSample: { fontSize: 20 },
  gap10: { gap: 10 },
  gap8: { gap: 8 },
  hairline: { borderWidth: 1 },
})
