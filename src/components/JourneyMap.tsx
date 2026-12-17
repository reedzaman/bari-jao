import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import type { HistorySample } from '@/services/historyStore';
import { getCachedMatchedRoute, MapMatchResult, matchRouteToRoads } from '@/services/mapMatcher';
import { buildJourneyMapHtml } from './journeyMapHtml';

export interface JourneyMapProps {
  samples: HistorySample[];
  style?: StyleProp<ViewStyle>;
  onInteractionChange?: (active: boolean) => void;
}

export function JourneyMap({ samples, style, onInteractionChange }: JourneyMapProps) {
  const webViewRef = useRef<React.ComponentRef<typeof WebView>>(null);
  const mapReadyRef = useRef(false);
  const matchResultRef = useRef<MapMatchResult | null>(null);

  const initialCached = useMemo(() => getCachedMatchedRoute(samples), [samples]);
  const html = useMemo(
    () => buildJourneyMapHtml(samples, initialCached?.matched ? initialCached.points : null),
    [samples, initialCached]
  );

  const pushMatchedToWebView = useCallback((result: MapMatchResult) => {
    const payload = JSON.stringify(result.points);
    const matched = result.matched ? 'true' : 'false';
    webViewRef.current?.injectJavaScript(
      `window.__applyMatchedRoute && window.__applyMatchedRoute(${payload}, ${matched}); true;`
    );
  }, []);

  useEffect(() => {
    mapReadyRef.current = false;
    matchResultRef.current = initialCached;

    if (initialCached || samples.length < 2) return undefined;

    const controller = new AbortController();
    matchRouteToRoads(samples, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        matchResultRef.current = result;
        if (mapReadyRef.current) {
          pushMatchedToWebView(result);
        }
      })
      .catch(() => {
        // Fallback to raw GPS if aborted or offline
      });

    return () => {
      controller.abort();
    };
  }, [samples, initialCached, pushMatchedToWebView]);

  useEffect(() => {
    return () => {
      onInteractionChange?.(false);
    };
  }, [onInteractionChange]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data) as { type?: string; active?: boolean };
        if (msg.type === 'map-interact') {
          onInteractionChange?.(Boolean(msg.active));
        } else if (msg.type === 'map-ready') {
          mapReadyRef.current = true;
          if (matchResultRef.current && !initialCached) {
            pushMatchedToWebView(matchResultRef.current);
          }
        }
      } catch {
        // ignore non-JSON messages
      }
    },
    [onInteractionChange, initialCached, pushMatchedToWebView]
  );

  return (
    <View
      style={[styles.wrap, style]}
      onTouchStart={() => onInteractionChange?.(true)}
      onTouchEnd={() => onInteractionChange?.(false)}
      onTouchCancel={() => onInteractionChange?.(false)}
    >
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        nestedScrollEnabled
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        onMessage={handleMessage}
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
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0b1216',
  },
});
