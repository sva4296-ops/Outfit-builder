import type { ReactNode } from 'react';
import { ActivityIndicator, Text, TouchableOpacity } from 'react-native';

type ButtonProps = {
  label: string;
  onPress: () => void;
  isOutlined?: boolean;
  isDisabled?: boolean;
  isBusy?: boolean;
  icon?: ReactNode;
  className?: string;
};

export function Button({ label, onPress, isOutlined, isDisabled, isBusy, icon, className }: ButtonProps) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled || isBusy, busy: isBusy }}
      disabled={isDisabled || isBusy}
      onPress={onPress}
      className={`min-h-[52px] flex-row items-center justify-center gap-3 rounded-full border-[1.5px] border-ink px-5 ${
        isOutlined ? '' : 'bg-ink'
      } ${isDisabled ? 'opacity-30' : ''} ${className ?? ''}`}>
      {isBusy ? (
        <ActivityIndicator className="text-paper" />
      ) : (
        <>
          {icon}
          <Text className={`font-strong text-base ${isOutlined ? 'text-ink' : 'text-paper'}`}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}
