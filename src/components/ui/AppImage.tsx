import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View, type ViewStyle } from 'react-native';

type AppImageProps = {
  source: ImageSource | number;
  size: number;
  accessibilityLabel: string;
  style?: ViewStyle;
};

export function AppIconImage({ accessibilityLabel, size, source, style }: AppImageProps) {
  return (
    <View style={[styles.iconBox, { height: size, width: size }, style]}>
      <Image
        accessibilityLabel={accessibilityLabel}
        contentFit="contain"
        source={source}
        style={styles.image}
      />
    </View>
  );
}

export function AppLogoImage({ accessibilityLabel, source, style }: Omit<AppImageProps, 'size'>) {
  return (
    <View style={[styles.logoBox, style]}>
      <Image
        accessibilityLabel={accessibilityLabel}
        contentFit="contain"
        source={source}
        style={styles.image}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBox: {
    height: 30,
    width: 112,
  },
  image: {
    height: '100%',
    width: '100%',
  },
});
