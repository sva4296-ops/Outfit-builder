import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { DEFAULT_PROFILE, DressedAvatar } from '@/components/artwork';
import { Button } from '@/components/button';
import { Choices } from '@/components/choices';
import { SKIN_TONES } from '@/data/sample-garments';
import type { Build, Sex } from '@/lib/body';
import { useWardrobe } from '@/lib/wardrobe';

const SEXES: Sex[] = ['female', 'male'];
const BUILDS: Build[] = ['slim', 'average', 'athletic', 'full'];
const LIMITS = { height: [120, 220], weight: [30, 250] };
const isWithin = (value: number, [least, most]: number[]) => value >= least && value <= most;

type NumberFieldProps = {
  label: string;
  unit: string;
  text: string;
  limits: number[];
  onChange: (text: string) => void;
};

function NumberField({ label, unit, text, limits, onChange }: NumberFieldProps) {
  const { t } = useTranslation();
  const value = Number(text);
  const step = (by: number) => onChange(String(Math.min(limits[1], Math.max(limits[0], value + by))));
  const stepButton = (by: number, sign: string, action: string) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={action}
      onPress={() => step(by)}
      className="h-11 w-11 items-center justify-center rounded-full border border-line">
      <Text className="font-regular text-xl text-ink">{sign}</Text>
    </TouchableOpacity>
  );

  return (
    <View className="flex-1 gap-2">
      <Text className="font-strong text-base text-ink">
        {label} ({unit})
      </Text>
      <View className="flex-row items-center">
        {stepButton(-1, '−', t('mannequin.less', { label }))}
        <TextInput
          accessibilityLabel={t('mannequin.unit', { label, unit })}
          value={text}
          onChangeText={(next) => onChange(next.replace(/\D/g, ''))}
          keyboardType="number-pad"
          maxLength={3}
          selectTextOnFocus
          className="min-h-12 flex-1 text-center font-strong text-xl text-ink"
        />
        {stepButton(1, '+', t('mannequin.more', { label }))}
      </View>
    </View>
  );
}

/** Sets up the mannequin's body, with a live preview. */
export function MannequinForm({ onSaved }: { onSaved?: () => void }) {
  const { t } = useTranslation();
  const { profile, outfit, setProfile } = useWardrobe();
  const initial = profile ?? DEFAULT_PROFILE;
  // Not chosen for the user: it stays open until they pick one.
  const [sex, setSex] = useState<Sex | undefined>(profile?.sex);
  const [height, setHeight] = useState(String(initial.heightCm));
  const [weight, setWeight] = useState(String(initial.weightKg));
  const [build, setBuild] = useState<Build>(initial.build);
  const [skinTone, setSkinTone] = useState(initial.skinTone);

  const heightCm = Number(height);
  const weightKg = Number(weight);
  const isValid = isWithin(heightCm, LIMITS.height) && isWithin(weightKg, LIMITS.weight);
  const shown = { sex: sex ?? DEFAULT_PROFILE.sex, heightCm, weightKg, build, skinTone };

  return (
    <View className="flex-1">
      <DressedAvatar outfit={outfit} profile={shown} style={{ height: '38%', marginBottom: 8 }} />
      <ScrollView
        className="flex-1 border-t border-line"
        contentContainerClassName="gap-7 px-5 pb-8 pt-5"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled">
        <Choices title={t('mannequin.sex')} options={SEXES.map((id) => ({ id, label: t(`sexes.${id}`) }))} selected={sex ? [sex] : []} onPress={setSex} />
        <View className="flex-row gap-6">
          <NumberField label={t('mannequin.height')} unit="cm" text={height} limits={LIMITS.height} onChange={setHeight} />
          <NumberField label={t('mannequin.weight')} unit="kg" text={weight} limits={LIMITS.weight} onChange={setWeight} />
        </View>
        {!isValid && (
          <Text accessibilityRole="alert" className="-mt-3 font-regular text-sm text-muted">
            {t('mannequin.limits', {
              minHeight: LIMITS.height[0],
              maxHeight: LIMITS.height[1],
              minWeight: LIMITS.weight[0],
              maxWeight: LIMITS.weight[1],
            })}
          </Text>
        )}
        <Choices title={t('mannequin.build')} options={BUILDS.map((id) => ({ id, label: t(`builds.${id}`) }))} selected={[build]} onPress={setBuild} />
        <View className="gap-3">
          <Text accessibilityRole="header" className="font-strong text-base text-ink">
            {t('mannequin.skinTone')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {SKIN_TONES.map((tone, index) => (
              <TouchableOpacity
                key={tone}
                accessibilityRole="button"
                accessibilityLabel={t('mannequin.skinToneOption', { number: index + 1, total: SKIN_TONES.length })}
                accessibilityState={{ selected: tone === skinTone }}
                onPress={() => setSkinTone(tone)}
                className={`h-11 w-11 rounded-full border-2 p-1 ${tone === skinTone ? 'border-ink' : 'border-line'}`}>
                <View className="flex-1 rounded-full" style={{ backgroundColor: tone }} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <Button
          label={t(sex ? 'mannequin.save' : 'mannequin.pickSex')}
          isDisabled={!sex || !isValid}
          onPress={() => {
            if (sex && setProfile({ ...shown, sex })) onSaved?.();
          }}
        />
      </ScrollView>
    </View>
  );
}
