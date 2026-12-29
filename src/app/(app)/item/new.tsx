import { useLocalSearchParams } from 'expo-router';

import { NewItem } from '@/screens/new-item';

export default function NewItemRoute() {
  const { photo } = useLocalSearchParams<{ photo: string }>();
  return <NewItem photo={photo} />;
}
