import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import type { HistorySample } from '@/services/historyStore';
import { getCachedMatchedRoute, MapMatchResult, matchRouteToRoads } from '@/services/mapMatcher';
import { buildJourneyMapHtml } from './journeyMapHtml';

export interface JourneyMapProps {
  samples: HistorySample[];
  style?: StyleProp<ViewStyle>;
  onInteractionChange?: (active: boolean) => void;
}

export function JourneyMap({ samples, style, onInteractionChange }: JourneyMapProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const mapReadyRef = useRef(false);
  const matchResultRef = useRef<MapMatchResult | null>(null);

  const initialCached = useMemo(() => getCachedMatchedRoute(samples), [samples]);
  const html = useMemo(
    () => buildJourneyMapHtml(samples, initialCached?.matched ? initialCached.points : null),
    [samples, initialCached]
  );

  const pushMatchedToIframe = useCallback((result: MapMatchResult) => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'matched-route', points: result.points, matched: result.matched },
      '*'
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
          pushMatchedToIframe(result);
        }
      })
      .catch(() => {
        // Fallback to raw GPS if aborted or offline
      });

    return () => {
      controller.abort();
    };
  }, [samples, initialCached, pushMatchedToIframe]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (iframeRef.current && ev.source !== iframeRef.current.contentWindow) return;
      const msg = ev.data as { type?: string; active?: boolean } | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'map-interact') {
        onInteractionChange?.(Boolean(msg.active));
      } else if (msg.type === 'map-ready') {
        mapReadyRef.current = true;
        if (matchResultRef.current && !initialCached) {
          pushMatchedToIframe(matchResultRef.current);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      onInteractionChange?.(false);
    };
  }, [onInteractionChange, initialCached, pushMatchedToIframe]);

  return (
    <View style={[styles.wrap, style]}>
      <iframe
        ref={iframeRef}
        title="যাত্রার ম্যাপ"
        srcDoc={html}
        sandbox="allow-scripts"
        style={{
          border: 'none',
          width: '100%',
          height: '100%',
          display: 'block',
          background: '#0b1216',
          touchAction: 'none',
          overscrollBehavior: 'contain',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, overflow: 'hidden', backgroundColor: '#0b1216' },
});
