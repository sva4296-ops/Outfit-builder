import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, TouchableOpacity, View } from 'react-native';

import { DressedAvatar } from '@/components/artwork';
import { NameDialog } from '@/components/name-dialog';
import { Screen, Title } from '@/components/screen';
import { type Outfit, outfitKey, outfitLabel } from '@/lib/outfit';
import { useWardrobe } from '@/lib/wardrobe';

export function Saved() {
  const { t } = useTranslation();
  const { saved, wear, rename } = useWardrobe();
  const [renamed, setRenamed] = useState<{ outfit: Outfit; name: string } | null>(null);
  const router = useRouter();

  return (
    <Screen isScrollable>
      <View className="border-b border-line px-5 pb-3">
        <Title>{t('saved.title')}</Title>
      </View>
      <FlatList
        data={saved}
        keyExtractor={({ outfit }) => outfitKey(outfit)}
        numColumns={2}
        contentInsetAdjustmentBehavior="automatic"
        ListEmptyComponent={
          <View className="px-5 pt-16">
            <Text className="font-strong text-[32px] leading-[38px] tracking-[-1px] text-ink">
              {t('saved.emptyTitle')}
            </Text>
            <Text className="mt-3 max-w-[320px] font-regular text-base text-muted">
              {t('saved.emptyHint')}
            </Text>
          </View>
        }
        renderItem={({ item: { outfit, name }, index }) => (
          <View className={`w-1/2 border-b border-line ${index % 2 === 0 ? 'border-r' : ''}`}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={name ? `${name}: ${outfitLabel(outfit)}` : outfitLabel(outfit)}
              onPress={() => {
                wear(outfit);
                router.navigate('/dress');
              }}
              className="h-[306px] items-center justify-end">
              <DressedAvatar outfit={outfit} style={{ width: 98, height: 286 }} />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={name ? t('saved.rename', { name }) : t('saved.addName')}
              onPress={() => setRenamed({ outfit, name })}
              className="min-h-12 justify-center px-3">
              <Text
                numberOfLines={1}
                className={`text-center text-base ${name ? 'font-strong text-ink' : 'font-regular text-muted'}`}>
                {name || t('saved.addName')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      />
      {renamed && (
        <NameDialog
          name={renamed.name}
          onSave={(name) => rename(renamed.outfit, name)}
          onClose={() => setRenamed(null)}
        />
      )}
    </Screen>
  );
}
