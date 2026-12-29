import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { GarmentArtwork } from '@/components/artwork';
import { Button } from '@/components/button';
import { ItemForm } from '@/components/item-form';
import { FormScreen } from '@/components/screen';
import { toggleGarment } from '@/lib/outfit';
import { useWardrobe } from '@/lib/wardrobe';

export function EditItem({ id }: { id: string }) {
  const { t } = useTranslation();
  const { garments, outfit, wear, update, remove } = useWardrobe();
  const router = useRouter();
  const garment = garments.find((other) => other.id === id);
  if (!garment) return null;

  const tryOn = () => {
    if (!outfit.some((other) => other.id === id)) wear(toggleGarment(outfit, garment));
    router.dismissTo('/dress');
  };

  const confirmRemove = () =>
    Alert.alert(t('item.deleteTitle'), t('item.deleteHint'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          if (remove(garment)) router.back();
        },
      },
    ]);

  return (
    <FormScreen>
      <GarmentArtwork garment={garment} style={{ height: 320 }} />
      <Button label={t('item.tryOn')} onPress={tryOn} />
      <ItemForm
        initial={garment}
        // Clothes from before still have their photo.
        photo={'path' in garment.image && !garment.sketch?.logo ? garment.image.path : undefined}
        onSave={(details) => {
          if (update(id, details)) router.back();
        }}
      />
      <Button label={t('item.delete')} isOutlined onPress={confirmRemove} className="-mt-4" />
    </FormScreen>
  );
}
