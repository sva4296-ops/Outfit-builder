import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, useWindowDimensions, View } from 'react-native';

import { DressedAvatar } from '@/components/artwork';
import { Button } from '@/components/button';
import { FilterBar } from '@/components/filter-bar';
import { NameDialog } from '@/components/name-dialog';
import { Screen, Title } from '@/components/screen';
import { type Outfit, outfitKey, type Season, SEASONS, type Style, STYLES } from '@/lib/outfit';
import { seasonOf, suggestOutfits, type Suggestion } from '@/lib/suggest';
import { useWardrobe } from '@/lib/wardrobe';

// Each name covers the hues up to its number of degrees.
const HUES = [
  { end: 15, name: 'red' },
  { end: 45, name: 'orange' },
  { end: 70, name: 'yellow' },
  { end: 165, name: 'green' },
  { end: 195, name: 'turquoise' },
  { end: 255, name: 'blue' },
  { end: 290, name: 'purple' },
  { end: 345, name: 'pink' },
  { end: 360, name: 'red' },
] as const;

export function Suggestions() {
  const { t } = useTranslation();
  const { garments, saved, wearToday, save, noteSuggested } = useWardrobe();
  const [now] = useState(Date.now);
  const [style, setStyle] = useState<Style>('casual');
  const [season, setSeason] = useState<Season>(() => seasonOf(new Date()));
  const [page, setPage] = useState(0);
  const [named, setNamed] = useState<Outfit | null>(null);
  const { width } = useWindowDimensions();
  const router = useRouter();

  const reasonOf = ({ palette, hue }: Suggestion) => {
    const name = hue !== null && HUES.find(({ end }) => hue <= end)?.name;
    return name ? t('suggestions.accentOf', { color: t(`colors.${name}`) }) : t(`palettes.${palette}`);
  };

  const { suggestions, missing } = suggestOutfits(garments, { style, season, now });
  // The list may have become shorter since the last swipe.
  const index = Math.min(page, suggestions.length - 1);
  const shown = suggestions.at(index)?.outfit;
  const shownKey = shown && outfitKey(shown);

  useEffect(() => {
    if (shown) noteSuggested(shown);
    // Once for every outfit that comes on screen, not whenever the wardrobe changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey]);

  return (
    <Screen>
      <View className="px-5">
        <Title>{t('suggestions.title')}</Title>
      </View>
      <FilterBar
        options={STYLES.map((id) => ({ id, label: t(`styles.${id}`) }))}
        selected={style}
        onSelect={(next) => {
          setStyle(next);
          setPage(0);
        }}
      />
      <FilterBar
        options={SEASONS.map((id) => ({ id, label: t(`seasons.${id}`) }))}
        selected={season}
        onSelect={(next) => {
          setSeason(next);
          setPage(0);
        }}
      />
      {shown ? (
        <>
          <FlatList
            // Back to the first outfit when the question changes.
            key={`${style}-${season}`}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            data={suggestions}
            keyExtractor={({ outfit }) => outfitKey(outfit)}
            getItemLayout={(_, position) => ({ length: width, offset: width * position, index: position })}
            initialNumToRender={1}
            windowSize={3}
            onMomentumScrollEnd={({ nativeEvent }) => setPage(Math.round(nativeEvent.contentOffset.x / width))}
            className="flex-1"
            renderItem={({ item, index: position }) => (
              <View style={{ width }}>
                <DressedAvatar
                  outfit={item.outfit}
                  style={{ position: 'absolute', top: 14, bottom: 14, left: '40%', right: '4%' }}
                />
                <View className="absolute bottom-10 left-5 w-[36%] gap-3">
                  <Text className="font-strong text-2xl leading-[29px] tracking-[-0.6px] text-ink">
                    {reasonOf(item)}
                  </Text>
                  <Text
                    accessibilityLabel={t('suggestions.position', { number: position + 1, total: suggestions.length })}
                    className="font-regular text-base text-muted">
                    {position + 1} / {suggestions.length}
                  </Text>
                </View>
              </View>
            )}
          />
          <View className="flex-row gap-3 px-5 pb-3">
            <Button
              label={t('suggestions.save')}
              isOutlined
              onPress={() => setNamed(shown)}
              className="flex-1"
            />
            <Button
              label={t('suggestions.wearToday')}
              onPress={() => {
                wearToday(shown);
                router.navigate('/dress');
              }}
              className="flex-1"
            />
          </View>
        </>
      ) : (
        <View className="flex-1 justify-center gap-8 px-5">
          <View className="gap-3">
            <Text accessibilityRole="header" className="font-strong text-[32px] leading-[38px] tracking-[-1px] text-ink">
              {t('suggestions.emptyTitle')}
            </Text>
            <Text className="max-w-[320px] font-regular text-base text-muted">
              {missing.length > 0
                ? t('suggestions.missing', { categories: missing.map((id) => t(`missing.${id}`)).join(', ') })
                : t('suggestions.allBold')}
            </Text>
          </View>
          <Button label={t('wardrobe.add')} onPress={() => router.push('/item/add')} />
        </View>
      )}
      {named && (
        <NameDialog
          name={saved.find(({ outfit }) => outfitKey(outfit) === outfitKey(named))?.name}
          onSave={(name) => {
            const isSaved = save(named, name);
            if (isSaved) router.navigate('/saved');
            return isSaved;
          }}
          onClose={() => setNamed(null)}
        />
      )}
    </Screen>
  );
}
