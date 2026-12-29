import { ScrollView, Text, TouchableOpacity } from 'react-native';

type FilterBarProps<Id extends string> = {
  options: { id: Id; label: string }[];
  selected: Id;
  onSelect: (id: Id) => void;
};

export function FilterBar<Id extends string>({ options, selected, onSelect }: FilterBarProps<Id>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0 }}
      className="border-b border-line"
      contentContainerClassName="gap-6 px-5">
      {options.map(({ id, label }) => {
        const isSelected = id === selected;
        return (
          <TouchableOpacity
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(id)}
            className={`min-h-11 min-w-11 items-center justify-center border-b-2 ${
              isSelected ? 'border-ink' : 'border-transparent'
            }`}>
            <Text className={`text-base ${isSelected ? 'font-strong text-ink' : 'font-regular text-muted'}`}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
