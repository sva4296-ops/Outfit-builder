import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';

import { GarmentArtwork } from '@/components/artwork';
import { Button } from '@/components/button';
import { Choices } from '@/components/choices';
import { KindChoice, SketchChoice } from '@/components/sketch-choice';
import { SHAPES } from '@/data/garment-shapes';
import {
  categoriesFor,
  type Category,
  type Garment,
  type GarmentDetails,
  type Kind,
  type Pattern,
  PATTERNS,
  type Season,
  SEASONS,
  type Sketch,
  type Style,
  STYLES,
} from '@/lib/outfit';
import { photoUri } from '@/lib/photo-files';
import { type LogoImage, useLogo } from '@/lib/photo-logo';
import { usePhotoTraits } from '@/lib/photo-traits';
import { useWardrobe } from '@/lib/wardrobe';

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((other) => other !== value) : [...list, value];

type ItemFormProps = {
  initial?: Garment;
  /** Uri of the cut out photo, or its path once stored. Absent for the drawn samples. */
  photo?: string;
  isDisabled?: boolean;
  /** Shown above the form, gets the drawing as chosen so far. It is null until there is one. */
  renderTop?: (drawing: ReactNode) => ReactNode;
  /** `colors` and `logo` are what was read from the photo. */
  onSave: (details: GarmentDetails, colors: string[], logo: LogoImage | null) => void;
};

export function ItemForm({ initial, photo, isDisabled, renderTop, onSave }: ItemFormProps) {
  const { t } = useTranslation();
  const [label, setLabel] = useState(initial?.label ?? '');
  const [chosenCategory, setCategory] = useState<Category | undefined>(initial?.category);
  const [chosenKind, setKind] = useState<Kind | null>(initial?.kind ?? null);
  const [styles, setStyles] = useState<Style[]>(initial?.styles ?? []);
  const [seasons, setSeasons] = useState<Season[]>(initial?.seasons ?? []);
  const [pattern, setPattern] = useState<Pattern>(initial?.pattern ?? 'plain');
  // Null until the user picks: a new garment then gets the best guess.
  const [chosenSketch, setChosenSketch] = useState<Sketch | null>(initial?.sketch ?? null);
  const traits = usePhotoTraits(photo && photoUri(photo));
  const { profile } = useWardrobe();

  const category = chosenCategory ?? traits?.category ?? undefined;
  const colors = traits?.colors ?? initial?.colors ?? [];
  const sketch: Sketch = { ...chosenSketch, color: chosenSketch?.color ?? colors[0] ?? '#8E8E8B' };
  const image = photo ? { path: photo, width: 1, height: 1 } : initial?.sketch ? initial.image : undefined;
  const logo = useLogo({ category, sketch, image });
  // The photo is not kept, so it has to be read before saving.
  const isReading = traits === undefined || logo === undefined;
  const kinds = category ? SHAPES[category].map(({ id }) => id) : [];
  const guess = category === 'top' && traits?.isLongSleeved ? 'sweater' : (kinds[0] ?? null);
  // A kind chosen before the category changed no longer counts.
  const kind = chosenKind && kinds.includes(chosenKind) ? chosenKind : guess;

  return (
    <View className="gap-8">
      {renderTop?.(
        image && category ? (
          <GarmentArtwork
            garment={{ label: t('photo.drawing'), category, kind, sketch, image }}
            style={{ flex: 1 }}
          />
        ) : null,
      )}
      <Choices
        title={t('item.what')}
        options={categoriesFor(profile?.sex).map((id) => ({ id, label: t(`category.${id}`) }))}
        selected={category ? [category] : []}
        onPress={setCategory}
      />
      {image && category && (
        <>
          <KindChoice category={category} image={image} sketch={sketch} kind={kind} onChange={setKind} />
          <SketchChoice
            category={category}
            colors={colors}
            sketch={sketch}
            hasLogo={!!logo}
            onChange={setChosenSketch}
          />
        </>
      )}
      <View className="gap-1">
        <Text className="font-strong text-base text-ink">{t('item.name')}</Text>
        <TextInput
          accessibilityLabel={t('item.name')}
          value={label}
          onChangeText={setLabel}
          maxLength={60}
          returnKeyType="done"
          placeholder={category ? t(`category.${category}`) : t('item.nameExample')}
          className="min-h-12 border-b border-line font-regular text-base text-ink placeholder:text-muted"
        />
      </View>
      <Choices
        title={t('item.style')}
        options={STYLES.map((id) => ({ id, label: t(`styles.${id}`) }))}
        selected={styles}
        onPress={(id) => setStyles(toggle(styles, id))}
      />
      <Choices
        title={t('item.season')}
        options={SEASONS.map((id) => ({ id, label: t(`seasons.${id}`) }))}
        selected={seasons}
        onPress={(id) => setSeasons(toggle(seasons, id))}
      />
      <Choices
        title={t('item.pattern')}
        options={PATTERNS.map((id) => ({ id, label: t(`patterns.${id}`) }))}
        selected={[pattern]}
        onPress={setPattern}
      />
      <Button
        label={t('item.save')}
        isDisabled={isDisabled || isReading || !category}
        onPress={() => {
          if (!category) return;
          const name = label.trim() || t(`category.${category}`);
          const details = { label: name, category, kind, styles, seasons, pattern, sketch: image ? sketch : null };
          onSave(details, colors, logo ?? null);
        }}
      />
    </View>
  );
}
