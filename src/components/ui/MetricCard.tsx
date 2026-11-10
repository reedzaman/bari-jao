import { StyleSheet, Text, View } from 'react-native';

import { AppIconImage } from '@/components/ui/AppImage';
import { Radius, Spacing, palette } from '@/constants/theme';

type MetricCardProps = {
  label: string;
  value: string | number;
  tone: 'blue' | 'red' | 'amber' | 'green';
  icon: number;
};

const tones = {
  blue: { background: '#eaf3ff', icon: '#6aa5ef' },
  red: { background: '#fdebec', icon: palette.danger },
  amber: { background: '#fff2df', icon: palette.warning },
  green: { background: '#e8f8f0', icon: palette.success },
};

export function MetricCard({ label, value, tone, icon }: MetricCardProps) {
  const color = tones[tone];

  return (
    <View style={[styles.card, { backgroundColor: color.background }]}>
      <View>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>
      <View style={[styles.iconPlate, { backgroundColor: color.background }]}>
        <AppIconImage accessibilityLabel="" size={22} source={icon} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.md,
    minHeight: 72,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    justifyContent: 'space-between',
  },
  label: {
    color: palette.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  value: {
    color: palette.ink,
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 26,
  },
  iconPlate: {
    alignSelf: 'flex-end',
    alignItems: 'center',
    borderRadius: Radius.sm,
    justifyContent: 'center',
  },
});
