// shortcut: throwaway milestone 0 screen with hardcoded Romanian labels, replaced by the Dress screen in milestone 4.
import { Canvas, Group, Image, Shadow, useImage } from '@shopify/react-native-skia';
import { useState } from 'react';
import { type LayoutRectangle, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import { type SharedValue, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, AVATAR_HEIGHT, AVATAR_WIDTH } from './avatar';

// Ordered back to front. `top` and `width` are in avatar units.
const GARMENTS = [
  { id: 'shoes', label: 'Pantofi', source: require('@/assets/prototype/shoes.png'), top: 815, width: 120 },
  { id: 'bottom', label: 'Pantaloni', source: require('@/assets/prototype/bottom.png'), top: 385, width: 175 },
  { id: 'top', label: 'Top', source: require('@/assets/prototype/top.png'), top: 162, width: 245 },
  { id: 'dress', label: 'Rochie', source: require('@/assets/prototype/dress.png'), top: 165, width: 240 },
  { id: 'outerwear', label: 'Geacă', source: require('@/assets/prototype/outerwear.png'), top: 155, width: 290 },
] as const;

type Garment = (typeof GARMENTS)[number];
type GarmentId = Garment['id'];
type Fit = { x: number; y: number; scale: number };
type Fits = Record<GarmentId, Fit>;

const INITIAL_FIT: Fit = { x: 0, y: 0, scale: 1 };
const INITIAL_FITS: Fits = {
  shoes: INITIAL_FIT,
  bottom: INITIAL_FIT,
  top: INITIAL_FIT,
  dress: INITIAL_FIT,
  outerwear: INITIAL_FIT,
};
const MIN_SCALE = 0.4;
const MAX_SCALE = 2.5;

function GarmentImage({ garment, fits }: { garment: Garment; fits: SharedValue<Fits> }) {
  const image = useImage(garment.source);
  const { id, top, width } = garment;
  const height = image ? (width * image.height()) / image.width() : 0;

  const transform = useDerivedValue(() => {
    const { x, y, scale } = fits.get()[id];
    return [{ translateX: x }, { translateY: y }, { scale }];
  });

  return (
    <Group transform={transform} origin={{ x: AVATAR_WIDTH / 2, y: top + height / 2 }}>
      <Image image={image} x={(AVATAR_WIDTH - width) / 2} y={top} width={width} height={height} fit="fill">
        <Shadow dx={0} dy={3} blur={5} color="rgba(0,0,0,0.28)" />
      </Image>
    </Group>
  );
}

export function Prototype() {
  const [layout, setLayout] = useState<LayoutRectangle>();
  const [visible, setVisible] = useState<GarmentId[]>(['shoes', 'bottom', 'top']);
  const [active, setActive] = useState<GarmentId>('top');
  const fits = useSharedValue(INITIAL_FITS);

  const viewScale = layout ? Math.min(layout.width / AVATAR_WIDTH, layout.height / AVATAR_HEIGHT) : 1;
  const offsetX = layout ? (layout.width - AVATAR_WIDTH * viewScale) / 2 : 0;
  const offsetY = layout ? (layout.height - AVATAR_HEIGHT * viewScale) / 2 : 0;

  // Gestures cover the whole canvas and move the active item, so small items stay easy to pinch.
  const pan = usePanGesture({
    averageTouches: true,
    onUpdate: (event) => {
      'worklet';
      const all = fits.get();
      const fit = all[active];
      fits.set({
        ...all,
        [active]: {
          ...fit,
          x: fit.x + event.changeX / viewScale,
          y: fit.y + event.changeY / viewScale,
        },
      });
    },
  });
  const pinch = usePinchGesture({
    onUpdate: (event) => {
      'worklet';
      const all = fits.get();
      const fit = all[active];
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit.scale * event.scaleChange));
      fits.set({ ...all, [active]: { ...fit, scale } });
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch);

  const toggle = (id: GarmentId) => {
    if (!visible.includes(id)) {
      setVisible([...visible, id]);
      setActive(id);
    } else if (id !== active) {
      setActive(id);
    } else {
      const remaining = visible.filter((other) => other !== id);
      setVisible(remaining);
      setActive(remaining.at(-1) ?? id);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }} className="bg-neutral-50 dark:bg-neutral-950">
      <GestureDetector gesture={gesture}>
        <View className="flex-1" onLayout={(event) => setLayout(event.nativeEvent.layout)}>
          <Canvas style={{ flex: 1 }}>
            <Group transform={[{ translateX: offsetX }, { translateY: offsetY }, { scale: viewScale }]}>
              <Avatar />
              {GARMENTS.filter(({ id }) => visible.includes(id)).map((garment) => (
                <GarmentImage key={garment.id} garment={garment} fits={fits} />
              ))}
            </Group>
          </Canvas>
        </View>
      </GestureDetector>
      <Text className="px-5 pt-3 text-center text-xs text-neutral-500 dark:text-neutral-400">
        Alege o haină, apoi trage sau ciupește. Apasă din nou ca să o ascunzi.
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerClassName="gap-2 px-5 py-3">
        {GARMENTS.map(({ id, label }) => {
          const isVisible = visible.includes(id);
          const isActive = isVisible && id === active;
          return (
            <TouchableOpacity
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive, checked: isVisible }}
              onPress={() => toggle(id)}
              className={`min-h-12 justify-center rounded-full border px-5 ${
                isActive
                  ? 'border-neutral-900 bg-neutral-900 dark:border-white dark:bg-white'
                  : 'border-neutral-300 dark:border-neutral-700'
              }`}>
              <Text
                className={
                  isActive
                    ? 'text-white dark:text-black'
                    : isVisible
                      ? 'text-neutral-900 dark:text-white'
                      : 'text-neutral-400 dark:text-neutral-500'
                }>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
