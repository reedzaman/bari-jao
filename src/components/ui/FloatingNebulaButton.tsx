import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { AppIconImage } from '@/components/ui/AppImage';
import { vnocImages } from '@/constants/assets';
import { Radius, Shadow, Spacing, palette } from '@/constants/theme';

export function FloatingNebulaButton() {
  const router = useRouter();

  return (
    <Pressable
      accessibilityLabel="Open Nebula assistant"
      accessibilityRole="button"
      onPress={() => router.push('/nebula')}
      style={styles.button}>
      <AppIconImage
        accessibilityLabel="Nebula assistant"
        size={44}
        source={vnocImages.nebulaHead}
        style={styles.nebulaIcon}
      />
      <View style={styles.onlineDot} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: palette.brand,
    borderColor: '#ffffff',
    borderRadius: Radius.pill,
    borderWidth: 4,
    bottom: Spacing.five,
    height: 62,
    justifyContent: 'center',
    position: 'absolute',
    width: 62,
    zIndex: 20,
    ...Shadow.floating,
  },
  nebulaIcon: {
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  onlineDot: {
    backgroundColor: palette.success,
    borderColor: '#ffffff',
    borderRadius: Radius.pill,
    borderWidth: 2,
    height: 15,
    position: 'absolute',
    right: 5,
    top: 6,
    width: 15,
  },
});
