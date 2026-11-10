import { StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, statusColors } from '@/constants/theme';

type StatusBadgeProps = {
  status: keyof typeof statusColors;
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const tone = statusColors[status];

  return (
    <View style={[styles.badge, { backgroundColor: tone.background }]}>
      <View style={[styles.dot, { backgroundColor: tone.color }]} />
      <Text style={[styles.text, { color: tone.color }]}>{status.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    borderRadius: Radius.pill,
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  dot: {
    borderRadius: Radius.pill,
    height: 7,
    width: 7,
  },
  text: {
    fontSize: 10,
    fontWeight: '900',
  },
});
