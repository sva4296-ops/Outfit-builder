import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';

type Props = {
  name?: string;
  /** Returns whether the name was stored, the dialog stays open otherwise. */
  onSave: (name: string) => boolean;
  onClose: () => void;
};

/** Asks what an outfit is called. The name may stay empty. */
export function NameDialog({ name = '', onSave, onClose }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState(name);
  const submit = () => {
    if (onSave(text.trim())) onClose();
  };

  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* High on the screen, so the keyboard never covers it. */}
      <View className="flex-1 bg-black/50 px-5 pt-36">
        <View className="gap-5 rounded-3xl bg-paper p-5">
          <Text accessibilityRole="header" className="font-strong text-2xl tracking-[-0.6px] text-ink">
            {t('outfitName.title')}
          </Text>
          <TextInput
            autoFocus
            accessibilityLabel={t('outfitName.title')}
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            maxLength={40}
            returnKeyType="done"
            placeholder={t('outfitName.example')}
            className="min-h-12 border-b border-line font-regular text-base text-ink placeholder:text-muted"
          />
          <View className="flex-row gap-3">
            <Button label={t('common.cancel')} isOutlined onPress={onClose} className="flex-1" />
            <Button label={t('outfitName.save')} onPress={submit} className="flex-1" />
          </View>
        </View>
      </View>
    </Modal>
  );
}
