import { useEffect, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { cn } from "./cn";
import { haptics } from "./haptics";
import { springs } from "./motion";

/**
 * A tool tray docked to the bottom of a screen, like the editing trays in Instagram's Edits,
 * InShot and Instagram comments. It sits over the content above it with rounded top corners:
 * drag its handle (or the header under it) up to take almost the whole screen, with the content
 * dimmed behind, or down to tuck it away to its header so the content shows in full. Scrolling
 * its body while it sits low lifts it to full height first.
 *
 * Place it last inside a container that fills the space it may cover. `heights` are the sheet's
 * visible heights, lowest first: tucked, resting and full. Colours come from class names only,
 * so nothing on the UI thread depends on a theme value.
 */
export function DockSheet({
  heights,
  index,
  onIndexChange,
  header,
  children,
  bottomInset = 0,
  className,
  testID,
}: {
  heights: [tucked: number, resting: number, full: number];
  /** Which height it sits at: 0 tucked, 1 resting, 2 full. */
  index: 0 | 1 | 2;
  onIndexChange: (index: 0 | 1 | 2) => void;
  /** Drawn under the handle and draggable with it, such as tabs. */
  header?: ReactNode;
  children?: ReactNode;
  /** Space to keep clear at the bottom of the body, such as the home bar. */
  bottomInset?: number;
  className?: string;
  testID?: string;
}) {
  const [low, mid, high] = heights;
  const height = useSharedValue(heights[index]);
  const start = useSharedValue(0);

  // Follow the index and the heights when they change from outside, such as a new screen size.
  useEffect(() => {
    height.value = withSpring(heights[index], springs.settle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, low, mid, high]);

  const settle = (next: 0 | 1 | 2) => {
    if (next !== index) haptics.select();
    onIndexChange(next);
  };

  const pan = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .onBegin(() => {
      start.value = height.value;
    })
    .onUpdate((e) => {
      const next = start.value - e.translationY;
      // Past either end it moves at a third of the finger's speed.
      if (next > high) height.value = high + (next - high) / 3;
      else if (next < low) height.value = low - (low - next) / 3;
      else height.value = next;
    })
    .onEnd((e) => {
      // Aim where the flick would carry it, then take the nearest height.
      const aim = height.value - e.velocityY * 0.12;
      const options = [low, mid, high];
      let best = 0;
      for (let i = 1; i < options.length; i++) {
        if (Math.abs(options[i] - aim) < Math.abs(options[best] - aim))
          best = i;
      }
      height.value = withSpring(options[best], springs.settle);
      runOnJS(settle)(best as 0 | 1 | 2);
    });

  const sheetStyle = useAnimatedStyle(() => ({ height: height.value }));
  // Tucked away, the body fades out so only the handle and header show.
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(height.value, [low, low + 48], [0, 1], "clamp"),
  }))
  // The content behind dims as the sheet rises from resting to full.
  const dimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(height.value, [mid, high], [0, 0.28], "clamp"),
  }));

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View
        pointerEvents={index === 2 ? "auto" : "none"}
        className="absolute inset-0 bg-black"
        style={dimStyle}
      >
        <Pressable
          accessibilityLabel="Lower the tools"
          style={{ flex: 1 }}
          onPress={() => settle(1)}
        />
      </Animated.View>
      <Animated.View
        testID={testID}
        className={cn(
          "absolute bottom-0 left-0 right-0 overflow-hidden rounded-t-[28px] bg-surface shadow-overlay",
          className,
        )}
        style={sheetStyle}
      >
        <GestureDetector gesture={pan}>
          <View collapsable={false}>
            <Pressable
              accessibilityRole="adjustable"
              accessibilityLabel="Tools tray"
              accessibilityHint="Drag up for more room, down to see your slides"
              onPress={() => settle(index === 2 ? 1 : 2)}
              className="items-center pb-2 pt-2.5"
              hitSlop={8}
            >
              <View className="h-[5px] w-10 rounded-full bg-foreground/15" />
            </Pressable>
            {header ? <View className="px-5 pb-3">{header}</View> : null}
          </View>
        </GestureDetector>
        <Animated.ScrollView
          style={[{ flex: 1 }, bodyStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: bottomInset + 24,
          }}
          onScrollBeginDrag={() => {
            if (index < 2) settle(2);
          }}
        >
          {children}
        </Animated.ScrollView>
      </Animated.View>
    </View>
  );
}
