import { useRouter } from 'expo-router';
import { Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-screens/experimental';

import { MannequinForm } from '@/components/mannequin-form';

export function EditMannequin() {
  const router = useRouter();
  return (
    <View className="flex-1 bg-paper">
      <SafeAreaView edges={{ top: Platform.OS === 'ios', bottom: true }} style={{ flex: 1 }}>
        <MannequinForm onSaved={router.back} />
      </SafeAreaView>
    </View>
  );
}
