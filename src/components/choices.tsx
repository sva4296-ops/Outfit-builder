import { Text, TouchableOpacity, View } from 'react-native';

type ChoicesProps<Id extends string> = {
  title: string;
  options: { id: Id; label: string }[];
  selected: Id[];
  onPress: (id: Id) => void;
};

export function Choices<Id extends string>({ title, options, selected, onPress }: ChoicesProps<Id>) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="font-strong text-base text-ink">
        {title}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map(({ id, label }) => {
          const isSelected = selected.includes(id);
          return (
            <TouchableOpacity
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onPress(id)}
              className={`min-h-11 justify-center rounded-full border px-4 ${
                isSelected ? 'border-ink bg-ink' : 'border-line'
              }`}>
              <Text className={`font-regular text-base ${isSelected ? 'text-paper' : 'text-ink'}`}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
