import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { ItemForm } from '@/components/item-form';
import { FormScreen } from '@/components/screen';
import { Skeleton } from '@/components/skeleton';
import { type CutResult, cutOutGarment, discard } from '@/lib/cut-out';
import { pickPhoto } from '@/lib/pick-photo';
import { useWardrobe } from '@/lib/wardrobe';
import { cutOut, MODEL_DOWNLOADING, NO_SUBJECT } from '@/modules/garment-cutout';

async function process(photo: string, keepBackground: boolean): Promise<CutResult> {
  try {
    if (!keepBackground) return await cutOutGarment(photo);
    return { cutout: await cutOut(photo, true) };
  } catch (error) {
    return { errorCode: (error as { code?: string }).code ?? 'ERR_UNKNOWN' };
  }
}

function errorKey(code?: string) {
  if (code === NO_SUBJECT) return 'photo.noSubject';
  if (code === MODEL_DOWNLOADING) return 'photo.downloading';
  return 'photo.failed';
}

export function NewItem({ photo }: { photo: string }) {
  const { t } = useTranslation();
  const { add } = useWardrobe();
  const router = useRouter();
  const [request, setRequest] = useState({ photo, keepBackground: false });
  const [result, setResult] = useState<CutResult>();
  const cutout = result?.cutout;

  useEffect(() => {
    let isCurrent = true;
    process(request.photo, request.keepBackground).then((next) => {
      if (isCurrent) setResult(next);
      else discard(next.cutout?.uri);
    });
    return () => {
      isCurrent = false;
    };
  }, [request]);

  // The photo and its cutout are only read, neither stays on the phone.
  useEffect(() => () => discard(request.photo), [request.photo]);
  const cutoutUri = cutout?.uri;
  useEffect(() => () => discard(cutoutUri), [cutoutUri]);

  const start = (next: typeof request) => {
    setResult(undefined);
    setRequest(next);
  };
  const changePhoto = async (source: 'camera' | 'library') => {
    const next = await pickPhoto(source);
    if (next) start({ photo: next, keepBackground: false });
  };

  return (
    <FormScreen>
      <ItemForm
        photo={cutout?.uri}
        isDisabled={!cutout}
        renderTop={(drawing) => (
          <View className="gap-3">
            <View className="h-72 flex-row gap-5">
              <View className="w-1/3 gap-2">
                <Image
                  source={request.photo}
                  contentFit="contain"
                  accessible
                  accessibilityLabel={t('photo.original')}
                  style={{ flex: 1 }}
                />
                <Text className="text-center font-regular text-sm text-muted">{t('photo.original')}</Text>
              </View>
              <View className="flex-1 gap-2">
                <View className="flex-1 justify-center">
                  {drawing ??
                    (result ? (
                      <Text className="text-center font-regular text-base text-muted">
                        {cutout ? t('photo.chooseWhat') : ''}
                      </Text>
                    ) : (
                      <Skeleton style={{ flex: 1 }} />
                    ))}
                </View>
                <Text accessibilityLiveRegion="polite" className="text-center font-regular text-sm text-muted">
                  {t(result ? 'photo.drawing' : 'photo.preparing')}
                </Text>
              </View>
            </View>
            {result?.errorCode && !cutout && (
              <>
                <Text accessibilityRole="alert" className="font-regular text-base text-ink">
                  {t(errorKey(result.errorCode))}
                </Text>
                {result.errorCode !== NO_SUBJECT && (
                  <Button label={t('common.tryAgain')} isOutlined onPress={() => start({ ...request })} />
                )}
                <Button
                  label={t('photo.useAnyway')}
                  isOutlined
                  onPress={() => start({ ...request, keepBackground: true })}
                />
              </>
            )}
            {result && (
              <View className="flex-row gap-3">
                <Button label={t('photo.retake')} isOutlined onPress={() => changePhoto('camera')} className="flex-1" />
                <Button
                  label={t('photo.chooseOther')}
                  isOutlined
                  onPress={() => changePhoto('library')}
                  className="flex-1"
                />
              </View>
            )}
          </View>
        )}
        onSave={(details, colors, logo) => {
          if (cutout && add(details, colors, logo)) router.back();
        }}
      />
    </FormScreen>
  );
}
