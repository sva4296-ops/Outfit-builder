import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from 'expo-image-picker';
import { Alert, Linking } from 'react-native';

import { i18next } from '@/lib/i18n';

async function launchCamera() {
  const { granted } = await requestCameraPermissionsAsync();
  if (granted) return launchCameraAsync({ mediaTypes: ['images'] });
  Alert.alert(i18next.t('photo.cameraBlocked'), i18next.t('photo.cameraBlockedHint'), [
    { text: i18next.t('common.cancel'), style: 'cancel' },
    { text: i18next.t('photo.openSettings'), onPress: () => Linking.openSettings() },
  ]);
  return null;
}

/** Resolves to the photo's URI, or undefined when the user gives up. */
export async function pickPhoto(source: 'camera' | 'library') {
  try {
    const result =
      source === 'camera' ? await launchCamera() : await launchImageLibraryAsync({ mediaTypes: ['images'] });
    return result?.assets?.[0]?.uri;
  } catch {
    Alert.alert(i18next.t('photo.notOpened'), i18next.t('photo.notOpenedHint'));
    return undefined;
  }
}
