import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { usePalette } from '@/lib/use-palette';

// Screens set their own insets: the automatic ones would land on the first scroll view, the filter bar.
export default function TabsLayout() {
  const { t } = useTranslation();
  const { paper, ink, muted, line } = usePalette();

  return (
    <NativeTabs
      tintColor={ink}
      // Without these Android paints the bar in the colors of the phone's wallpaper.
      {...(Platform.OS === 'android' && {
        backgroundColor: paper,
        indicatorColor: line,
        rippleColor: line,
        iconColor: { default: muted, selected: ink },
        labelStyle: {
          default: { color: muted, fontFamily: 'BricolageGrotesque_400Regular' },
          selected: { color: ink, fontFamily: 'BricolageGrotesque_400Regular' },
        },
        labelVisibilityMode: 'labeled' as const,
      })}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf="hanger" md="checkroom" />
        <NativeTabs.Trigger.Label>{t('tabs.wardrobe')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="dress" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf="figure.stand" md="accessibility_new" />
        <NativeTabs.Trigger.Label>{t('tabs.dress')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="suggestions" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon
          sf={{
            default: 'rectangle.portrait.on.rectangle.portrait',
            selected: 'rectangle.portrait.on.rectangle.portrait.fill',
          }}
          md="style"
        />
        <NativeTabs.Trigger.Label>{t('tabs.suggestions')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="saved" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'bookmark', selected: 'bookmark.fill' }} md="bookmark" />
        <NativeTabs.Trigger.Label>{t('tabs.saved')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
        <NativeTabs.Trigger.Label>{t('tabs.account')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
