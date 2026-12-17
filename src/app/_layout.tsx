import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const BUS_IMAGE = require('../../assets/images/bus.png');

export default function RootLayout() {
  const [showSplash, setShowSplash] = useState(true);
  const fadeOut = useRef(new Animated.Value(1)).current;
  const busSlide = useRef(new Animated.Value(-28)).current;
  const busOpacity = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const roadScale = useRef(new Animated.Value(0.2)).current;

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {});

    const intro = Animated.parallel([
      Animated.timing(busOpacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.timing(busSlide, {
        toValue: 0,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(roadScale, {
        toValue: 1,
        duration: 580,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(180),
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 380,
          useNativeDriver: true,
        }),
      ]),
    ]);

    const timer = setTimeout(() => {
      Animated.timing(fadeOut, {
        toValue: 0,
        duration: 340,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setShowSplash(false);
      });
    }, 1150);

    intro.start();
    return () => {
      clearTimeout(timer);
      intro.stop();
    };
  }, [busOpacity, busSlide, fadeOut, roadScale, textOpacity]);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#090D10' },
        }}
      />

      {showSplash ? (
        <Animated.View style={[styles.splash, { opacity: fadeOut }]} pointerEvents="none">
          <View style={styles.glow} />
          <Animated.View
            style={[
              styles.busWrap,
              {
                opacity: busOpacity,
                transform: [{ translateX: busSlide }],
              },
            ]}
          >
            <Image source={BUS_IMAGE} style={styles.busImg} resizeMode="contain" />
          </Animated.View>

          <Animated.View style={[styles.roadTrack, { transform: [{ scaleX: roadScale }] }]}>
            <View style={styles.roadAccent} />
          </Animated.View>

          <Animated.View style={[styles.copy, { opacity: textOpacity }]}>
            <Text style={styles.wordmark}>বাড়ি যাও</Text>
            <Text style={styles.subtitle}>ঢাকা বিমানবন্দর → কিশোরগঞ্জ</Text>
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#090D10' },
  splash: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#090D10',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    paddingHorizontal: 32,
  },
  glow: {
    position: 'absolute',
    width: 280,
    height: 180,
    borderRadius: 140,
    backgroundColor: 'rgba(242, 169, 59, 0.11)',
    transform: [{ translateY: -36 }],
  },
  busWrap: {
    width: 260,
    height: 102,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busImg: {
    width: 256,
    height: 98,
  },
  roadTrack: {
    width: 220,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#22323B',
    marginTop: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  roadAccent: {
    width: 120,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#F2A93B',
  },
  copy: {
    alignItems: 'center',
    marginTop: 22,
  },
  wordmark: {
    color: '#F2ECE1',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  subtitle: {
    color: '#B4BFC4',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
    letterSpacing: 0.4,
  },
});
