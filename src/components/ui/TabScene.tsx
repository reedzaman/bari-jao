import { useEffect, useRef, type PropsWithChildren } from 'react';
import { usePathname } from 'expo-router';
import { Animated, StyleSheet } from 'react-native';

export function TabScene({ children }: PropsWithChildren) {
  const pathname = usePathname();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      duration: 240,
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [pathname, progress]);

  return (
    <Animated.View
      style={[
        styles.scene,
        {
          opacity: progress,
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [18, 0],
              }),
            },
          ],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: {
    flex: 1,
  },
});
