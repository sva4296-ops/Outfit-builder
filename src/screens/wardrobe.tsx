import { Canvas, Path } from '@shopify/react-native-skia';
import { getPendingResultAsync } from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView, Text, TouchableOpacity, useColorScheme, View } from 'react-native';

import { GarmentArtwork } from '@/components/artwork';
import { Button } from '@/components/button';
import { FilterBar } from '@/components/filter-bar';
import { useKindFilter } from '@/components/kind-filter';
import { Screen, Title } from '@/components/screen';
import { shownImage } from '@/data/garment-shapes';
import { categoriesFor, type Category, type Garment, placeOnBody } from '@/lib/outfit';
import { useWardrobe } from '@/lib/wardrobe';

const HANGER =
  'M154 42a22 22 0 1 1 34 18.5c-8 5-11.5 9-11.5 19M176.5 79.5 14 164c-12 6.5-8 22 6 22h313c14 0 18-15.5 6-22z';
// Points per drawing unit, so a coat stays bigger than a pair of shoes in the grid.
const GRID_SCALE = 0.63;

function gridSize(garment: Garment) {
  const image = shownImage(garment);
  if ('path' in image) {
    const { width, height } = placeOnBody(garment.category, image);
    return { width: width * GRID_SCALE, height: height * GRID_SCALE };
  }
  const [, , width, height] = image.viewBox.split(' ').map(Number);
  return { width: width * GRID_SCALE, height: height * GRID_SCALE };
}

export function Wardrobe() {
  const { t } = useTranslation();
  const { profile, garments, loadSamples } = useWardrobe();
  const [chosen, setFilter] = useState<Category | 'all'>('all');
  // A new garment comes first in the list, and a filter must not hide it.
  const newestId = garments[0]?.id;
  const [seenId, setSeenId] = useState(newestId);
  if (newestId !== seenId) {
    setSeenId(newestId);
    setFilter('all');
  }
  const filters: { id: Category | 'all'; label: string }[] = [
    { id: 'all', label: t('wardrobe.all') },
    ...categoriesFor(profile?.sex).map((id) => ({ id, label: t(`categories.${id}`) })),
  ];
  // The mannequin may have changed since the filter was chosen.
  const filter = filters.some(({ id }) => id === chosen) ? chosen : 'all';
  const { shown, bar } = useKindFilter(
    filter === 'all' ? [] : [filter],
    garments.filter(({ category }) => filter === 'all' || category === filter),
  );
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const isEmpty = garments.length === 0;

  const addGarment = () => router.push('/item/add');

  // Android may restart the app while its camera is open, the photo is then handed over here.
  useEffect(() => {
    getPendingResultAsync().then((result) => {
      const photo = result && 'assets' in result ? result.assets?.[0]?.uri : undefined;
      if (photo) router.push({ pathname: '/item/new', params: { photo } });
    });
  }, [router]);

  if (isEmpty) {
    return (
      <Screen>
        <ScrollView contentContainerClassName="grow px-5 pb-4">
          <Title>{t('wardrobe.title')}</Title>
          <View className="grow justify-center py-6">
            <Canvas style={{ width: 353, height: 190, maxWidth: '100%' }}>
              <Path
                path={HANGER}
                style="stroke"
                strokeWidth={2}
                strokeCap="round"
                strokeJoin="round"
                color={isDark ? '#F4F3EE' : '#141414'}
              />
            </Canvas>
            <Text accessibilityRole="header" className="mt-10 font-strong text-[32px] leading-[38px] tracking-[-1px] text-ink">
              {t('wardrobe.emptyTitle')}
            </Text>
            <Text className="mt-3 max-w-[320px] font-regular text-base text-muted">
              {t('wardrobe.emptyHint')}
            </Text>
          </View>
          <View className="gap-3">
            <Button label={t('wardrobe.addFirst')} onPress={addGarment} />
            <Button label={t('wardrobe.trySamples')} isOutlined onPress={() => loadSamples()} />
          </View>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen isScrollable>
      <View className="flex-row items-center justify-between px-5 pb-3">
        <Title>{t('wardrobe.title')}</Title>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('wardrobe.add')}
          onPress={addGarment}
          className="h-12 w-12 items-center justify-center rounded-full bg-ink">
          <View className="absolute h-0.5 w-[18px] rounded-full bg-paper" />
          <View className="absolute h-[18px] w-0.5 rounded-full bg-paper" />
        </TouchableOpacity>
      </View>
      <FilterBar options={filters} selected={filter} onSelect={setFilter} />
      {bar}
      <FlatList
        // Back to the top for a new garment.
        key={newestId}
        data={shown}
        keyExtractor={({ id }) => id}
        numColumns={2}
        contentInsetAdjustmentBehavior="automatic"
        ListEmptyComponent={
          <Text className="px-5 pt-8 font-regular text-base text-muted">{t('wardrobe.emptyCategory')}</Text>
        }
        renderItem={({ item, index }) => (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={item.label}
            onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
            className={`h-[278px] w-1/2 border-b border-line pb-3.5 pt-4 ${index % 2 === 0 ? 'border-r' : ''}`}>
            <View className="flex-1 items-center justify-center">
              <GarmentArtwork garment={item} style={gridSize(item)} />
            </View>
            <Text numberOfLines={1} className="px-5 font-regular text-sm text-ink">
              {item.label}
            </Text>
          </TouchableOpacity>
        )}
      />
    </Screen>
  );
}
