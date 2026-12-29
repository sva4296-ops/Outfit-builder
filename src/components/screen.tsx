import type { ReactNode } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-screens/experimental';

/** On iOS `isScrollable` screens let their list run behind the see-through tab bar; the rest stop above it. */
export function Screen({ children, isScrollable = false }: { children: ReactNode; isScrollable?: boolean }) {
  return (
    <View className="flex-1 bg-paper">
      <SafeAreaView
        edges={{ top: true, bottom: Platform.OS === 'android' || !isScrollable }}
        style={{ flex: 1 }}>
        {children}
      </SafeAreaView>
    </View>
  );
}

/** The scrolling page under a header, for forms. */
export function FormScreen({ children }: { children: ReactNode }) {
  return (
    <View className="flex-1 bg-paper">
      <SafeAreaView edges={{ bottom: Platform.OS === 'android' }} style={{ flex: 1 }}>
        <ScrollView
          contentContainerClassName="gap-8 px-5 pb-12 pt-4"
          contentInsetAdjustmentBehavior="automatic"
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export function Title({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={1.2}
      className="font-strong text-[48px] leading-[62px] tracking-[-1.7px] text-ink">
      {children}
    </Text>
  );
}
