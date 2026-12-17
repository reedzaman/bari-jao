import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { buildTripExport, deleteTrip, getTrip, TripData } from '@/services/historyStore';
import { loadAppSettings } from '@/services/settings';
import { setFirebaseDatabaseUrl } from '@/services/firebaseClient';
import { shareJson } from '@/services/exportTrips';
import { JourneyMap } from '@/components/JourneyMap';
import { formatDateTime, formatDistance, formatDuration } from '@/utils/historyFormat';

const C = {
  ink: '#090D10',
  panel: '#111A20',
  panel2: '#16222A',
  line: '#22323B',
  lineSoft: '#1A262E',
  cream: '#F2ECE1',
  creamDim: '#C8C2B6',
  muted: '#B4BFC4',
  muted2: '#5C6A72',
  signal: '#F2A93B',
  signalInk: '#241704',
  jam: '#E5603E',
  arrive: '#5BC89A',
} as const;

function statusLabel(status?: string): { text: string; color: string } {
  if (status === 'completed') return { text: 'সম্পূর্ণ', color: C.arrive };
  if (status === 'active') return { text: 'চলমান', color: C.signal };
  return { text: 'অসম্পূর্ণ', color: C.jam };
}

export default function TripDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tripId: string }>();
  const tripId = Array.isArray(params.tripId) ? params.tripId[0] : params.tripId;
  const { width } = useWindowDimensions();
  const [trip, setTrip] = useState<TripData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [mapInteracting, setMapInteracting] = useState(false);

  const load = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    const settings = await loadAppSettings();
    if (settings.firebaseDbUrl) setFirebaseDatabaseUrl(settings.firebaseDbUrl);
    const data = await getTrip(String(tripId));
    setTrip(data);
    setLoading(false);
  }, [tripId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const download = useCallback(async () => {
    if (!tripId) return;
    setExporting(true);
    try {
      const data = await buildTripExport(String(tripId));
      const res = await shareJson(`bari-jao-trip-${tripId}.json`, data);
      if (res === 'unavailable') Alert.alert('শেয়ার করা যায়নি', 'এই ডিভাইসে ফাইল শেয়ারিং উপলব্ধ নেই।');
    } catch {
      Alert.alert('ব্যর্থ হয়েছে', 'যাত্রাটি এক্সপোর্ট করা যায়নি।');
    } finally {
      setExporting(false);
    }
  }, [tripId]);

  const performDelete = useCallback(async () => {
    if (!tripId) return;
    setDeleting(true);
    try {
      const ok = await deleteTrip(String(tripId));
      if (ok) {
        if (router.canGoBack()) router.back();
        else router.replace('/history');
      } else {
        Alert.alert('ব্যর্থ হয়েছে', 'যাত্রাটি মুছে ফেলা যায়নি।');
      }
    } finally {
      setDeleting(false);
    }
  }, [tripId, router]);

  const confirmDelete = useCallback(() => {
    const title = 'যাত্রাটি মুছে ফেলবেন?';
    const msg = 'এই যাত্রার সব রেকর্ড ও ম্যাপ ডেটা স্থায়ীভাবে মুছে যাবে।';
    if (Platform.OS === 'web') {
      const g: any = globalThis as any;
      if (typeof g.confirm === 'function' && !g.confirm(`${title}\n\n${msg}`)) return;
      void performDelete();
    } else {
      Alert.alert(title, msg, [
        { text: 'বাতিল', style: 'cancel' },
        { text: 'মুছে ফেলুন', style: 'destructive', onPress: () => void performDelete() },
      ]);
    }
  }, [performDelete]);

  const chartW = Math.max(240, Math.min(width, 720) - 68);
  const mapH = Math.max(300, Math.min(400, Math.round(Math.min(width, 720) * 0.6)));
  const meta = trip?.meta;
  const samples = trip?.samples || [];
  const st = statusLabel(meta?.status);

  // Route plot (normalized lat/lng → chart box, north up)
  const routeH = 190;
  const pad = 18;
  const lats = samples.map((s) => s.lat);
  const lngs = samples.map((s) => s.lng);
  const minLat = lats.length ? Math.min(...lats) : 0;
  const maxLat = lats.length ? Math.max(...lats) : 0;
  const minLng = lngs.length ? Math.min(...lngs) : 0;
  const maxLng = lngs.length ? Math.max(...lngs) : 0;
  const dLat = maxLat - minLat || 1e-6;
  const dLng = maxLng - minLng || 1e-6;
  const innerW = chartW - pad * 2;
  const innerH = routeH - pad * 2;
  const routePts = samples.map((s) => ({
    x: pad + ((s.lng - minLng) / dLng) * innerW,
    y: pad + ((maxLat - s.lat) / dLat) * innerH,
  }));
  const routeStr = routePts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  // Speed chart
  const speedH = 110;
  const maxSpeed = samples.length ? Math.max(1, ...samples.map((s) => s.speed)) : 1;
  const speedPts = samples.map((s, i) => ({
    x: pad + (samples.length > 1 ? i / (samples.length - 1) : 0) * innerW,
    y: speedH - pad - (Math.min(s.speed, maxSpeed) / maxSpeed) * (speedH - pad * 2),
  }));
  const speedStr = speedPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const avgSpeed = samples.length
    ? Math.round(samples.reduce((a, s) => a + s.speed, 0) / samples.length)
    : 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/history');
          }}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressedDim]}
          accessibilityRole="button"
          accessibilityLabel="ফিরে যান"
          hitSlop={10}
        >
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>যাত্রার বিবরণ</Text>
        <View style={styles.headerSpacer} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.signal} />
        </View>
      ) : !trip || !meta ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>যাত্রাটি খুঁজে পাওয়া যায়নি।</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!mapInteracting}
          nestedScrollEnabled
        >
          {/* Summary */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryTop}>
              <Text style={styles.summaryDate}>{formatDateTime(meta.startedAt)}</Text>
              <Text style={[styles.statusPill, { color: st.color, borderColor: st.color }]}>{st.text}</Text>
            </View>
            <Text style={styles.summaryRoute} numberOfLines={2}>
              {meta.startStopName || '—'} → {meta.endStopName || '—'}
            </Text>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>সময়কাল</Text>
              <Text style={styles.statValue}>{formatDuration(meta.startedAt, meta.endedAt)}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>দূরত্ব</Text>
              <Text style={styles.statValue}>{formatDistance(meta.distanceKm)}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>গড় গতি</Text>
              <Text style={styles.statValue}>{avgSpeed} কিমি/ঘ</Text>
            </View>
          </View>

          {/* Map */}
          <Text style={styles.sectionTitle}>ম্যাপ</Text>
          <View style={[styles.mapCard, { height: mapH }]}>
            <JourneyMap samples={samples} onInteractionChange={setMapInteracting} />
          </View>

          {/* Route visualization */}
          <Text style={styles.sectionTitle}>রুট স্কেচ</Text>
          <View style={styles.chartCard}>
            {samples.length === 0 ? (
              <Text style={styles.chartEmpty}>কোনো লোকেশন নমুনা নেই।</Text>
            ) : (
              <Svg width={chartW} height={routeH}>
                <Line x1={pad} y1={routeH - pad} x2={chartW - pad} y2={routeH - pad} stroke={C.lineSoft} strokeWidth={1} />
                <Line x1={pad} y1={pad} x2={pad} y2={routeH - pad} stroke={C.lineSoft} strokeWidth={1} />
                {routePts.length > 1 ? (
                  <Polyline points={routeStr} fill="none" stroke={C.signal} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
                ) : null}
                <Circle cx={routePts[0].x} cy={routePts[0].y} r={5} fill={C.arrive} />
                {routePts.length > 1 ? (
                  <Circle cx={routePts[routePts.length - 1].x} cy={routePts[routePts.length - 1].y} r={5} fill={C.signal} />
                ) : null}
              </Svg>
            )}
            <View style={styles.legend}>
              <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: C.arrive }]} /><Text style={styles.legendText}>শুরু</Text></View>
              <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: C.signal }]} /><Text style={styles.legendText}>শেষ</Text></View>
            </View>
          </View>

          {/* Speed chart */}
          <Text style={styles.sectionTitle}>গতি (কিমি/ঘণ্টা)</Text>
          <View style={styles.chartCard}>
            {samples.length === 0 ? (
              <Text style={styles.chartEmpty}>কোনো স্পিড নমুনা নেই।</Text>
            ) : (
              <>
                <Svg width={chartW} height={speedH}>
                  <Line x1={pad} y1={speedH - pad} x2={chartW - pad} y2={speedH - pad} stroke={C.lineSoft} strokeWidth={1} />
                  <Line x1={pad} y1={pad} x2={chartW - pad} y2={pad} stroke={C.lineSoft} strokeWidth={1} strokeDasharray="4 6" />
                  {speedPts.length > 1 ? (
                    <Polyline points={speedStr} fill="none" stroke={C.signal} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  ) : (
                    <Circle cx={speedPts[0].x} cy={speedPts[0].y} r={4} fill={C.signal} />
                  )}
                  {speedPts.length > 1 ? (
                    <Circle cx={speedPts[speedPts.length - 1].x} cy={speedPts[speedPts.length - 1].y} r={4} fill={C.signal} />
                  ) : null}
                </Svg>
                <View style={styles.chartLegendRow}>
                  <Text style={styles.chartLegendText}>সর্বোচ্চ {maxSpeed} কিমি/ঘ</Text>
                  <Text style={styles.chartLegendText}>{samples.length} নমুনা</Text>
                </View>
              </>
            )}
          </View>

          <Pressable
            onPress={download}
            disabled={exporting || deleting}
            style={({ pressed }) => [styles.downloadBtn, pressed && styles.pressedDim, (exporting || deleting) && styles.disabled]}
          >
            {exporting ? (
              <ActivityIndicator color={C.signalInk} />
            ) : (
              <Text style={styles.downloadText}>JSON ডাউনলোড করুন</Text>
            )}
          </Pressable>

          <Pressable
            onPress={confirmDelete}
            disabled={deleting || exporting}
            style={({ pressed }) => [styles.deleteTripBtn, pressed && styles.pressedDim, (deleting || exporting) && styles.disabled]}
          >
            {deleting ? (
              <ActivityIndicator color={C.jam} />
            ) : (
              <Text style={styles.deleteTripText}>যাত্রাটি মুছে ফেলুন</Text>
            )}
          </Pressable>

          <View style={styles.bottomSpacer} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.ink },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.lineSoft,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { color: C.cream, fontSize: 30, lineHeight: 32, marginTop: -4 },
  title: { flex: 1, textAlign: 'center', color: C.cream, fontSize: 18, fontWeight: '800' },
  headerSpacer: { width: 40 },

  scroll: { flex: 1 },
  content: { padding: 18, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { color: C.muted, fontSize: 14 },

  summaryCard: { backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 16 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  summaryDate: { color: C.cream, fontSize: 15, fontWeight: '800', flexShrink: 1 },
  statusPill: {
    fontSize: 10.5, fontWeight: '700', borderWidth: 1, borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden',
  },
  summaryRoute: { color: C.creamDim, fontSize: 13.5, marginTop: 8, lineHeight: 20 },

  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line,
    borderRadius: 12, padding: 12,
  },
  statLabel: { color: C.muted, fontSize: 10.5, fontWeight: '700', marginBottom: 5 },
  statValue: { color: C.cream, fontSize: 14.5, fontWeight: '800' },

  sectionTitle: { color: C.cream, fontSize: 13, fontWeight: '800', letterSpacing: 0.5, marginTop: 8 },
  mapCard: {
    backgroundColor: C.panel, borderWidth: 1, borderColor: C.line,
    borderRadius: 14, overflow: 'hidden',
  },
  chartCard: {
    backgroundColor: C.panel, borderWidth: 1, borderColor: C.line, borderRadius: 14,
    padding: 14, alignItems: 'center',
  },
  chartEmpty: { color: C.muted, fontSize: 12.5, paddingVertical: 20 },
  legend: { flexDirection: 'row', gap: 16, marginTop: 8, alignSelf: 'flex-start' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: C.muted, fontSize: 11.5 },
  chartLegendRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 6 },
  chartLegendText: { color: C.muted, fontSize: 11 },

  downloadBtn: {
    marginTop: 12, backgroundColor: C.signal, borderRadius: 14,
    paddingVertical: 15, alignItems: 'center',
  },
  downloadText: { color: C.signalInk, fontSize: 15, fontWeight: '800' },
  deleteTripBtn: {
    marginTop: 4,
    backgroundColor: 'rgba(229, 96, 62, 0.1)',
    borderWidth: 1,
    borderColor: '#5C382E',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  deleteTripText: { color: C.jam, fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  pressedDim: { opacity: 0.85 },
  bottomSpacer: { height: 24 },
});
