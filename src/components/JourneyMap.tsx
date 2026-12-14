import React, { useMemo } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import type { HistorySample } from '@/services/historyStore';
import { buildJourneyMapHtml } from './journeyMapHtml';

export interface JourneyMapProps {
  samples: HistorySample[];
  style?: StyleProp<ViewStyle>;
}

export function JourneyMap({ samples, style }: JourneyMapProps) {
  const html = useMemo(() => buildJourneyMapHtml(samples), [samples]);

  return (
    <View style={[styles.wrap, style]}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator color="#F2A93B" />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, overflow: 'hidden', backgroundColor: '#0b1216' },
  webview: { flex: 1, backgroundColor: '#0b1216' },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0b1216',
  },
});
