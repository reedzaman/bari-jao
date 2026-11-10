import { StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, severityColors } from '@/constants/theme';
import type { Severity } from '@/types/monitoring';
import { titleCase } from '@/utils/format';

type SeverityBadgeProps = {
  severity: Severity;
};

export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const tone = severityColors[severity];

  return (
    <View style={styles.container}>
      <View style={[styles.dot, { backgroundColor: tone.color }]} />
      <Text style={[styles.text, { color: tone.color }]}>{titleCase(severity)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
  },
  dot: {
    borderRadius: Radius.pill,
    height: 7,
    width: 7,
  },
  text: {
    fontSize: 12,
    fontWeight: '800',
  },
});
