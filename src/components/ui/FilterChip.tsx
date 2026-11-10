import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, palette } from '@/constants/theme';

type FilterChipProps = {
  label: string;
  selected?: boolean;
  dotColor?: string;
  onPress?: () => void;
};

export function FilterChip({ label, selected = false, dotColor, onPress }: FilterChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, selected ? styles.selectedChip : styles.defaultChip]}>
      {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
      <Text style={[styles.text, selected ? styles.selectedText : styles.defaultText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignItems: 'center',
    borderRadius: Radius.pill,
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 34,
    paddingHorizontal: Spacing.three,
  },
  defaultChip: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
  },
  selectedChip: {
    backgroundColor: '#3478f6',
    borderColor: '#3478f6',
    borderWidth: 1,
  },
  dot: {
    borderRadius: Radius.pill,
    height: 8,
    width: 8,
  },
  text: {
    fontSize: 12,
    fontWeight: '800',
  },
  defaultText: {
    color: palette.ink,
  },
  selectedText: {
    color: '#ffffff',
  },
});
