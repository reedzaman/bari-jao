import { StyleSheet, Text, View } from 'react-native';

import { Spacing, palette } from '@/constants/theme';

type AppHeaderProps = {
  title: string;
  subtitle?: string;
};

export function AppHeader({ title, subtitle }: AppHeaderProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.half,
    paddingBottom: Spacing.two,
  },
  title: {
    color: palette.ink,
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 27,
  },
  subtitle: {
    color: palette.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});
