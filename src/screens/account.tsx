import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Choices } from '@/components/choices';
import { Screen, Title } from '@/components/screen';
import { LANGUAGES, setLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/lib/use-user';
import { useWardrobe } from '@/lib/wardrobe';

export function Account() {
  const { t, i18n } = useTranslation();
  const user = useUser();
  const router = useRouter();
  const { garments, profile, clear, syncStatus, sync } = useWardrobe();
  const [hasFailed, setHasFailed] = useState(false);

  const signOut = async () => {
    const result = await supabase?.auth.signOut({ scope: 'local' });
    setHasFailed(Boolean(result?.error));
  };

  const confirmClear = () =>
    Alert.alert(
      t('account.clearTitle'),
      t('account.clearHint'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.delete'), style: 'destructive', onPress: clear },
      ],
    );

  return (
    <Screen>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-6">
        <Title>{t('account.title')}</Title>
        <View className="mb-4 gap-1">
          <Text className="font-regular text-base text-muted">{t('account.signedInAs', { email: user?.email })}</Text>
          <Text accessibilityLiveRegion="polite" className="font-regular text-base text-muted">
            {t(`account.sync.${syncStatus}`)}
          </Text>
        </View>
        {syncStatus === 'failed' && <Button label={t('common.tryAgain')} isOutlined onPress={sync} />}
        <Choices
          title={t('account.language')}
          options={LANGUAGES}
          selected={LANGUAGES.filter(({ id }) => id === i18n.language).map(({ id }) => id)}
          onPress={setLanguage}
        />
        <Button label={t('account.mannequin')} isOutlined onPress={() => router.push('/mannequin')} />
        <Button
          label={t('account.clear')}
          isOutlined
          isDisabled={garments.length === 0 && !profile}
          onPress={confirmClear}
        />
        <Button label={t('account.signOut')} onPress={signOut} />
        {hasFailed && (
          <Text accessibilityRole="alert" className="font-regular text-sm text-red-700 dark:text-red-400">
            {t('account.signOutFailed')}
          </Text>
        )}
      </ScrollView>
    </Screen>
  );
}
