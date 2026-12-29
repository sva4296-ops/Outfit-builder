import { Canvas, Group, Path } from '@shopify/react-native-skia';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GarmentArtwork } from '@/components/artwork';
import { Button } from '@/components/button';
import { SAMPLE_GARMENTS } from '@/data/sample-garments';
import { signInWithGoogle } from '@/lib/google-sign-in';
import { supabase } from '@/lib/supabase';

// Google's "G" mark in its official colors, on a 48 unit grid.
const GOOGLE_MARK = [
  { color: '#EA4335', path: 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z' },
  { color: '#4285F4', path: 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z' },
  { color: '#FBBC05', path: 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z' },
  { color: '#34A853', path: 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z' },
];
const MARK_SIZE = 20;
const COAT = SAMPLE_GARMENTS.find(({ id }) => id === 'grey-coat');

export function SignIn() {
  const { t } = useTranslation();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<'signIn.noKeys' | 'signIn.failed'>();

  const signIn = async () => {
    if (!supabase) {
      setError('signIn.noKeys');
      return;
    }
    setIsBusy(true);
    setError(undefined);
    try {
      await signInWithGoogle(supabase);
    } catch {
      setError('signIn.failed');
    }
    setIsBusy(false);
  };

  return (
    <View className="flex-1 bg-paper">
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        <View className="flex-1 px-5 pb-6">
          <View className="flex-1">
            {COAT && (
              <GarmentArtwork
                garment={{ ...COAT, label: t('samples.grey-coat') }}
                style={{ position: 'absolute', top: 12, bottom: 20, left: '26%', right: 0 }}
              />
            )}
          </View>
          <Text
            accessibilityRole="header"
            allowFontScaling={false}
            className="font-strong text-[84px] leading-[84px] tracking-[-4px] text-ink">
            Outfit{'\n'}Builder
          </Text>
          <Text className="mb-10 mt-4 font-regular text-lg text-muted">{t('signIn.tagline')}</Text>
          {error && (
            <Text accessibilityRole="alert" className="mb-4 font-regular text-sm text-red-700 dark:text-red-400">
              {t(error)}
            </Text>
          )}
          <Button
            label={t('signIn.google')}
            onPress={signIn}
            isBusy={isBusy}
            icon={
              // Google's sign-in branding rules require its mark on the button.
              <Canvas style={{ width: MARK_SIZE, height: MARK_SIZE }}>
                <Group transform={[{ scale: MARK_SIZE / 48 }]}>
                  {GOOGLE_MARK.map(({ color, path }) => (
                    <Path key={color} path={path} color={color} />
                  ))}
                </Group>
              </Canvas>
            }
          />
        </View>
      </SafeAreaView>
    </View>
  );
}
