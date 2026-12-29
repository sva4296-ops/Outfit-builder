import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { GarmentArtwork } from '@/components/artwork';
import { Choices } from '@/components/choices';
import { SHAPES } from '@/data/garment-shapes';
import { type Cut, CUTS, hasCuts } from '@/lib/cut';
import type { Category, Kind, Sketch } from '@/lib/outfit';

type KindChoiceProps = {
  category: Category;
  photo: string;
  sketch: Sketch;
  kind: Kind | null;
  onChange: (kind: Kind) => void;
};

/** The kinds of a category, each as a drawing. */
export function KindChoice({ category, photo, sketch, kind, onChange }: KindChoiceProps) {
  const { t } = useTranslation();
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="font-strong text-base text-ink">
        {t('item.kind')}
      </Text>
      <ScrollView
        // Starts at the left again for every category.
        key={category}
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-5"
        contentContainerClassName="gap-2 px-5">
        {SHAPES[category].map(({ id, sample }) => {
          const label = t(`kinds.${id}`);
          const isSelected = id === kind;
          return (
            <TouchableOpacity
              key={sample}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onChange(id)}
              className={`w-28 items-center gap-2 rounded-2xl border p-2 ${isSelected ? 'border-ink' : 'border-line'}`}>
              <GarmentArtwork
                garment={{ label, category, kind: id, sketch, image: { path: photo, width: 1, height: 1 } }}
                style={{ width: 72, height: 88 }}
              />
              <Text
                numberOfLines={2}
                className={`text-center text-sm text-ink ${isSelected ? 'font-strong' : 'font-regular'}`}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

type SketchChoiceProps = {
  category: Category;
  /** Found in the photo, to choose from. */
  colors: string[];
  sketch: Sketch;
  /** Whether the photo has a logo to show or leave out. */
  hasLogo: boolean;
  onChange: (sketch: Sketch) => void;
};

/** What to change about the drawing: how wide it is, its logo and its color. */
export function SketchChoice({ category, colors, sketch, hasLogo, onChange }: SketchChoiceProps) {
  const { t } = useTranslation();
  return (
    <>
      {hasCuts(category) && (
        <Choices<Cut>
          title={t('item.cut')}
          options={CUTS.map((id) => ({ id, label: t(`cuts.${id}`) }))}
          selected={[sketch.cut ?? 'regular']}
          onPress={(cut) => onChange({ ...sketch, cut })}
        />
      )}
      {hasLogo && (
        <Choices
          title={t('item.logo')}
          options={[
            { id: 'shown', label: t('item.withLogo') },
            { id: 'hidden', label: t('item.withoutLogo') },
          ]}
          selected={[sketch.isLogoHidden ? 'hidden' : 'shown']}
          onPress={(id) => onChange({ ...sketch, isLogoHidden: id === 'hidden' })}
        />
      )}
      {colors.length > 1 && (
        <View className="gap-3">
          <Text accessibilityRole="header" className="font-strong text-base text-ink">
            {t('item.color')}
          </Text>
          <View className="flex-row gap-2">
            {colors.map((option, index) => (
              <TouchableOpacity
                key={option}
                accessibilityRole="button"
                accessibilityLabel={t('item.photoColor', { number: index + 1 })}
                accessibilityState={{ selected: option === sketch.color }}
                onPress={() => onChange({ ...sketch, color: option })}
                className={`h-11 w-11 rounded-full border-2 p-1 ${option === sketch.color ? 'border-ink' : 'border-line'}`}>
                <View className="flex-1 rounded-full" style={{ backgroundColor: option }} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
    </>
  );
}
