import { Canvas, Path, type Transforms3d } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { type LayoutRectangle, StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { arrivalEnd, DressedAvatar } from '@/components/artwork';
import { SAMPLE_GARMENTS } from '@/data/sample-garments';
import { SAMPLE_SAVED_OUTFITS } from '@/data/sample-outfits';
import type { Outfit } from '@/lib/outfit';
import { usePalette } from '@/lib/use-palette';
import { useWardrobe } from '@/lib/wardrobe';

// The logo, exactly as the splash screen in app.json shows it, so that one turns into the other.
const HANGER =
  'M51 34a9 9 0 1 1 13.5 7.8c-3.3 2.1-4.5 3.9-4.5 7.9M60 49.5 15 82c-4.5 3.3-2.5 10 3 10h84c5.5 0 7.5-6.7 3-10z';
const LOGO_SIZE = 140;

const FADE = 220;
/** How long the dressed mannequin stays before the app shows. */
const HOLD = 350;

// Without labels, screen readers skip the animation.
const SAMPLE_OUTFIT: Outfit = SAMPLE_SAVED_OUTFITS[0].flatMap((worn) =>
  SAMPLE_GARMENTS.filter(({ id }) => id === worn.id).map((garment) => ({ ...garment, label: '' })),
);

const inMiddle = ({ width, height }: LayoutRectangle) => ({
  x: width * 0.15,
  y: height * 0.17,
  width: width * 0.7,
  height: height * 0.6,
});

// Once per launch, not again after signing out and in.
let hasPlayed = false;

/** Covers the app at launch: the logo makes room for the mannequin, and its clothes fly in. */
export function Opening() {
  const isReduced = useReducedMotion();
  const [isShown, setIsShown] = useState(!hasPlayed && !isReduced);
  if (!isShown) return null;
  return (
    <Curtain
      onEnd={() => {
        hasPlayed = true;
        setIsShown(false);
      }}
    />
  );
}

function Curtain({ onEnd }: { onEnd: () => void }) {
  const wardrobe = useWardrobe();
  // Read once: a sync during the animation must not change the clothes.
  const [outfit] = useState(() => (wardrobe.outfit.length > 1 ? wardrobe.outfit : SAMPLE_OUTFIT));
  const { ink } = usePalette();
  /** Milliseconds since the start, everything below follows from it. */
  const time = useSharedValue(0);
  const still = useSharedValue<Transforms3d>([]);
  const fadeAt = arrivalEnd(outfit.length) + HOLD;
  const end = fadeAt + FADE;

  const play = (from: number, delay: number) => {
    time.set(from);
    time.set(
      withDelay(
        delay,
        withTiming(end, { duration: end - from, easing: Easing.linear }, (isFinished) => {
          if (isFinished) scheduleOnRN(onEnd);
        }),
      ),
    );
  };

  useEffect(() => {
    // The splash screen fades out first, see the root layout.
    play(0, 300);
    // Plays once, whatever changes meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const curtain = useAnimatedStyle(() => ({ opacity: Math.min(1, (end - time.get()) / FADE) }));
  const logo = useAnimatedStyle(() => {
    const share = Math.min(1, time.get() / FADE);
    return { opacity: 1 - share, transform: [{ translateY: -40 * share }] };
  });
  // Only once the logo is gone, they stand in the same place.
  const mannequin = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, time.get() / FADE - 1)) }));

  return (
    <Animated.View
      // A tap skips to the end.
      onTouchStart={() => play(fadeAt, 0)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, curtain]}
      className="items-center justify-center bg-paper">
      <Animated.View style={[StyleSheet.absoluteFill, mannequin]}>
        <DressedAvatar
          outfit={outfit}
          style={StyleSheet.absoluteFill}
          zoom={{ transform: still, place: inMiddle }}
          arrival={time}
        />
        <Text
          allowFontScaling={false}
          className="absolute bottom-[11%] self-center font-strong text-[32px] leading-[38px] tracking-[-1px] text-ink">
          Outfit Builder
        </Text>
      </Animated.View>
      <Animated.View style={logo}>
        <Canvas style={{ width: LOGO_SIZE, height: LOGO_SIZE }}>
          <Path
            path={HANGER}
            style="stroke"
            strokeWidth={3}
            strokeCap="round"
            strokeJoin="round"
            color={ink}
            transform={[{ scale: LOGO_SIZE / 120 }]}
          />
        </Canvas>
      </Animated.View>
    </Animated.View>
  );
}
