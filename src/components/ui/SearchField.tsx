import { StyleSheet, TextInput, View } from 'react-native';

import { Radius, Spacing, palette } from '@/constants/theme';

type SearchFieldProps = {
  value: string;
  placeholder: string;
  onChangeText: (value: string) => void;
};

export function SearchField({ value, placeholder, onChangeText }: SearchFieldProps) {
  return (
    <View style={styles.container}>
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#b2bdcc"
        style={styles.input}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: Radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 48,
    paddingHorizontal: Spacing.three,
  },
  input: {
    color: palette.ink,
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    minWidth: 0,
  },
});
