import React, { useMemo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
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
      <iframe
        title="যাত্রার ম্যাপ"
        srcDoc={html}
        sandbox="allow-scripts"
        style={{ border: 'none', width: '100%', height: '100%', display: 'block', background: '#0b1216' }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, overflow: 'hidden', backgroundColor: '#0b1216' },
});
