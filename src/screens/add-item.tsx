import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { pickPhoto } from '@/lib/pick-photo';

/** The sheet that asks where the photo comes from. */
export function AddItem() {
  const { t } = useTranslation();
  const router = useRouter();

  const pick = async (source: 'camera' | 'library') => {
    const photo = await pickPhoto(source);
    if (photo) router.replace({ pathname: '/item/new', params: { photo } });
  };

  return (
    <View className="gap-3 bg-paper px-5 pb-10 pt-8">
      <Text accessibilityRole="header" className="font-strong text-[28px] leading-[34px] tracking-[-0.8px] text-ink">
        {t('wardrobe.add')}
      </Text>
      <Text className="mb-5 font-regular text-base text-muted">{t('photo.hint')}</Text>
      <Button label={t('photo.take')} onPress={() => pick('camera')} />
      <Button label={t('photo.choose')} isOutlined onPress={() => pick('library')} />
    </View>
  );
}
