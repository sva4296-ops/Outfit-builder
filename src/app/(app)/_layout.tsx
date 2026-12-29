import { type ErrorBoundaryProps, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, Text } from 'react-native';

import { Button } from '@/components/button';
import { Opening } from '@/components/opening';
import { Screen } from '@/components/screen';
import { usePalette } from '@/lib/use-palette';
import { useUser } from '@/lib/use-user';
import { WardrobeProvider } from '@/lib/wardrobe';

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Text
        accessibilityRole="alert"
        className="mt-16 px-5 font-strong text-[32px] leading-[38px] tracking-[-1px] text-ink">
        {t('errors.title')}
      </Text>
      <Text className="mb-10 mt-3 px-5 font-regular text-base text-muted">
        {t('errors.wardrobe')}
      </Text>
      <Button label={t('common.tryAgain')} onPress={retry} className="mx-5" />
    </Screen>
  );
}

export default function AppLayout() {
  const { t } = useTranslation();
  const user = useUser();
  const { paper, ink } = usePalette();
  if (!user) return null;

  return (
    <WardrobeProvider key={user.id} userId={user.id}>
      <Stack
        screenOptions={{
          headerShown: false,
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: ink,
          headerTitleStyle: { fontFamily: 'BricolageGrotesque_600SemiBold' },
          contentStyle: { backgroundColor: paper },
          ...(Platform.OS === 'android' && {
            headerStyle: { backgroundColor: paper },
            headerShadowVisible: false,
          }),
        }}>
        {/* The title is what screen readers say for the back button. */}
        <Stack.Screen name="(tabs)" options={{ title: 'Outfit Builder' }} />
        <Stack.Screen
          name="item/add"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: 'fitToContents',
            sheetGrabberVisible: true,
            sheetCornerRadius: 28,
          }}
        />
        <Stack.Screen name="item/new" options={{ headerShown: true, title: t('headers.newItem') }} />
        <Stack.Screen name="item/[id]" options={{ headerShown: true, title: t('headers.editItem') }} />
        <Stack.Screen name="mannequin" options={{ headerShown: true, title: t('headers.mannequin') }} />
      </Stack>
      <Opening />
    </WardrobeProvider>
  );
}
