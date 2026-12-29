import { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

/** A softly pulsing block, in the place of something that is still loading. */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const opacity = useSharedValue(1);
  const isReduced = useReducedMotion();

  useEffect(() => {
    if (!isReduced) opacity.set(withRepeat(withTiming(0.4, { duration: 700 }), -1, true));
  }, [isReduced, opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View pointerEvents="none" className="rounded-2xl bg-line" style={[style, pulse]} />;
}
