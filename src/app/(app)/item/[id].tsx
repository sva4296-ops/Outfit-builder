import { useLocalSearchParams } from 'expo-router';

import { EditItem } from '@/screens/edit-item';

export default function EditItemRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditItem id={id} />;
}
