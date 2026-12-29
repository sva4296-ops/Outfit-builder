import { Canvas, Path } from '@shopify/react-native-skia';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type LayoutRectangle, ScrollView, StyleSheet, Text, TouchableOpacity, useColorScheme, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { DressedAvatar, GarmentArtwork } from '@/components/artwork';
import { useKindFilter } from '@/components/kind-filter';
import { MannequinForm } from '@/components/mannequin-form';
import { NameDialog } from '@/components/name-dialog';
import { Screen, Title } from '@/components/screen';
import { categoriesFor, type Category, outfitKey, outfitLabel, type Slot, SLOTS, toggleGarment } from '@/lib/outfit';
import { useZoom } from '@/lib/use-zoom';
import { useWardrobe } from '@/lib/wardrobe';

const SLOT_ORDER = Object.keys(SLOTS) as Slot[];
const STAR = 'M14 3.5L17.1 10.6L24.8 11.3L19 16.4L20.7 23.9L14 19.9L7.3 23.9L9 16.4L3.2 11.3L10.9 10.6Z';

/** Leaves room for the slots on the left. */
const besideSlots = ({ width, height }: LayoutRectangle) => ({
  x: width * 0.33,
  y: 4,
  width: width * 0.57,
  height: height - 12,
});

export function Dress() {
  const { t } = useTranslation();
  const { profile, garments, outfit, saved, wear, save, unsave, loadSamples } = useWardrobe();
  const [slot, setSlot] = useState<Slot>('body');
  const [isNaming, setIsNaming] = useState(false);
  const [chosen, setChosen] = useState<Category>('top');
  const offered = categoriesFor(profile?.sex);
  const groups: Category[][] = SLOTS[slot].filter(([first]) => offered.includes(first));
  const categories = groups.find(([first]) => first === chosen) ?? groups[0];
  const isSaved = saved.some((other) => outfitKey(other.outfit) === outfitKey(outfit));
  const isDark = useColorScheme() === 'dark';
  const { gesture, transform, isZoomed, reset, onLayout } = useZoom();
  const { kind, shown, bar } = useKindFilter(
    categories,
    garments.filter(({ category }) => categories.includes(category)),
  );

  if (!profile) {
    return (
      <Screen>
        <View className="px-5">
          <Title>{t('mannequin.title')}</Title>
        </View>
        <MannequinForm />
      </Screen>
    );
  }

  return (
    <Screen>
      <GestureDetector gesture={gesture}>
        <View className="flex-1" onLayout={onLayout}>
          <DressedAvatar outfit={outfit} style={StyleSheet.absoluteFill} zoom={{ transform, place: besideSlots }} />
          {/* Hidden rather than removed, a finger may still be on it. */}
          <View
            pointerEvents={isZoomed ? 'none' : 'auto'}
            accessibilityElementsHidden={isZoomed}
            importantForAccessibility={isZoomed ? 'no-hide-descendants' : 'auto'}
            className={`flex-1 px-5 ${isZoomed ? 'opacity-0' : ''}`}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              className="mt-1.5 self-start"
              contentContainerClassName="gap-1.5 pb-2">
              {SLOT_ORDER.map((id) => {
                const isOpen = id === slot;
                const inSlot: Category[] = SLOTS[id].flat();
                const worn = outfit.filter(({ category }) => inSlot.includes(category));
                const outermost = worn.at(-1);
                const name = t(`slots.${id}`);
                return (
                  <View key={id}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={outermost ? `${name}: ${outfitLabel(worn)}` : name}
                      accessibilityState={{ selected: isOpen }}
                      onPress={() => setSlot(id)}
                      className={`h-[64px] w-[76px] items-center justify-center rounded-xl border-[1.5px] bg-paper ${
                        isOpen ? 'border-ink' : 'border-line'
                      }`}>
                      {outermost ? (
                        <GarmentArtwork garment={outermost} style={{ width: 62, height: 52 }} />
                      ) : (
                        <Text className={`text-xs ${isOpen ? 'font-strong text-ink' : 'font-regular text-muted'}`}>
                          {name}
                        </Text>
                      )}
                      {worn.length > 1 && (
                        <Text className="absolute right-1.5 top-0.5 font-strong text-xs text-ink">+{worn.length - 1}</Text>
                      )}
                    </TouchableOpacity>
                    {isOpen &&
                      groups.length > 1 &&
                      groups.map((group) => {
                        const isChosen = group === categories;
                        return (
                          <TouchableOpacity
                            key={group[0]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isChosen }}
                            onPress={() => setChosen(group[0])}
                            className="min-h-11 justify-center self-start pl-1 pr-3">
                            <Text
                              className={`text-sm ${isChosen ? 'font-strong text-ink underline' : 'font-regular text-muted'}`}>
                              {group.length > 1 ? t('dress.tops') : t(`categories.${group[0]}`)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </View>
                );
              })}
            </ScrollView>
          </View>
          {outfit.length > 0 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('dress.save')}
              accessibilityState={{ selected: isSaved }}
              onPress={() => (isSaved ? unsave(outfit) : setIsNaming(true))}
              className="absolute right-3 top-1 h-11 w-11 items-center justify-center">
              <Canvas pointerEvents="none" style={{ width: 28, height: 28 }}>
                <Path
                  path={STAR}
                  style={isSaved ? 'fill' : 'stroke'}
                  strokeWidth={1.8}
                  strokeJoin="round"
                  color={isDark ? '#F4F3EE' : '#141414'}
                />
              </Canvas>
            </TouchableOpacity>
          )}
          {isZoomed && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={reset}
              className="absolute left-5 top-2 min-h-11 justify-center rounded-full border border-line bg-paper px-4">
              <Text className="font-regular text-sm text-ink">{t('dress.seeAll')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </GestureDetector>
      {/* Keeps its height without filters, so the mannequin does not jump between groups. */}
      {bar ?? <View className="h-[45px] border-b border-line" />}
      {shown.length > 0 ? (
        <ScrollView
          // Starts at the left again for every group and kind.
          key={`${categories.join()}-${kind}`}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 0, marginBottom: 12 }}
          contentContainerClassName="gap-6 px-5 pt-1.5">
          {shown.map((garment) => {
            const isWorn = outfit.some(({ id }) => id === garment.id);
            return (
              <TouchableOpacity
                key={garment.id}
                accessibilityRole="button"
                accessibilityLabel={garment.label}
                accessibilityState={{ selected: isWorn }}
                onPress={() => wear(toggleGarment(outfit, garment))}
                className="h-[122px] items-center justify-between">
                <GarmentArtwork garment={garment} style={{ width: 88, height: 112 }} />
                <View className={`h-[3px] w-6 ${isWorn ? 'bg-ink' : ''}`} />
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : (
        <View className="mb-3 h-[128px] px-5 pt-3">
          <Text className="font-regular text-base text-muted">{t('wardrobe.emptyCategory')}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => loadSamples(categories)}
            className="min-h-11 justify-center self-start">
            <Text className="font-regular text-base text-ink underline">{t('wardrobe.addSamples')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {isNaming && <NameDialog onSave={(name) => save(outfit, name)} onClose={() => setIsNaming(false)} />}
    </Screen>
  );
}
