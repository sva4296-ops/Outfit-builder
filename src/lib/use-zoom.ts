import type { Transforms3d } from '@shopify/react-native-skia';
import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { useAnimatedReaction, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { NO_ZOOM, zoomBy } from './zoom';

const STILL = { x: 0, y: 0 };
const TAP_SCALE = 2.5;

/** Pinch to zoom, drag to move, double tap to zoom in or back out. */
export function useZoom() {
  const [isZoomed, setIsZoomed] = useState(false);
  const size = useSharedValue({ width: 0, height: 0 });
  const zoom = useSharedValue(NO_ZOOM);

  const pinch = usePinchGesture({
    onUpdate: ({ scaleChange, focalX, focalY }) => {
      'worklet';
      zoom.set(zoomBy(zoom.get(), scaleChange, { x: focalX, y: focalY }, STILL, size.get()));
    },
  });
  const pan = usePanGesture({
    // Leaves scrolling next to the mannequin alone until there is something to move.
    enabled: isZoomed,
    onUpdate: ({ changeX, changeY }) => {
      'worklet';
      zoom.set(zoomBy(zoom.get(), 1, STILL, { x: changeX, y: changeY }, size.get()));
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: ({ x, y }) => {
      'worklet';
      const next = zoom.get().scale > 1 ? NO_ZOOM : zoomBy(NO_ZOOM, TAP_SCALE, { x, y }, STILL, size.get());
      zoom.set(withTiming(next, { duration: 250 }));
    },
  });

  useAnimatedReaction(
    () => zoom.get().scale > 1,
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setIsZoomed, now);
    },
  );

  return {
    gesture: useSimultaneousGestures(pinch, pan, doubleTap),
    transform: useDerivedValue<Transforms3d>(() => {
      const { scale, x, y } = zoom.get();
      return [{ translateX: x }, { translateY: y }, { scale }];
    }),
    isZoomed,
    reset: () => zoom.set(withTiming(NO_ZOOM, { duration: 250 })),
    onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      size.set({ width: layout.width, height: layout.height }),
  };
}
