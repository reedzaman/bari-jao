import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  DimensionValue,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  startLocationTracking,
  stopLocationTracking,
  addTrackerListener,
  reconcileActiveTrip,
} from '@/services/locationTracker';
import { getFirebaseDatabaseUrl, setFirebaseDatabaseUrl } from '@/services/firebaseClient';
import { loadAppSettings } from '@/services/settings';
import { ROUTE_CHECKPOINTS, SHORTCUT_CHECKPOINTS } from '@/config/routeData';
import { JourneyPayload } from '@/types/journey';

const C = {
  ink: '#090D10',
  ink2: '#0C1216',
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
  rick: '#4FB6C4',
  arrive: '#5BC89A',
  pass: '#E7E0D1',
} as const;

const ROUTE = ROUTE_CHECKPOINTS;

const ROUTE_MODEL = (() => {
  const cumulative: number[] = [];
  let total = 0;
  for (const cp of ROUTE) {
    cumulative.push(total);
    total += cp.distanceToNextKm || 0;
  }
  return { cumulative, total: total || 1 };
})();

type StatusKind = 'live' | 'idle' | 'setup';

export default function HomeScreen() {
  const router = useRouter();
  const [isTracking, setIsTracking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState<JourneyPayload | null>(null);
  const [firebaseUrl, setFirebaseUrl] = useState(getFirebaseDatabaseUrl());
  const [now, setNow] = useState(() => Date.now());

  const [pulse] = useState(() => new Animated.Value(0));

  const applySettings = useCallback(async () => {
    const s = await loadAppSettings();
    if (s.firebaseDbUrl) {
      setFirebaseDatabaseUrl(s.firebaseDbUrl);
      setFirebaseUrl(s.firebaseDbUrl);
    } else {
      setFirebaseUrl(getFirebaseDatabaseUrl());
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void applySettings();
    }, [applySettings])
  );

  useEffect(() => {
    const unsubscribe = addTrackerListener((next) => {
      setPayload(next);
      setIsTracking(next.isTracking);
      setNow(Date.now());
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    void reconcileActiveTrip();
  }, []);

  useEffect(() => {
    if (!isTracking) return;
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, [isTracking]);

  useEffect(() => {
    if (isTracking) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }
    pulse.setValue(0);
    return undefined;
  }, [isTracking, pulse]);

  const performStop = useCallback(async () => {
    setLoading(true);
    try {
      await stopLocationTracking();
      setIsTracking(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'লোকেশন বন্ধ করা যায়নি।';
      Alert.alert('ত্রুটি', message);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleToggle = useCallback(async () => {
    if (loading) return;
    if (isTracking) {
      const title = 'শেয়ারিং বন্ধ করবেন?';
      const msg = 'এখন বন্ধ করলে আপনার বাবা আর টিভিতে আপনার লাইভ অবস্থান দেখতে পারবেন না।';
      if (Platform.OS === 'web') {
        const g: any = globalThis as any;
        if (typeof g.confirm === 'function' && !g.confirm(`${title}\n\n${msg}`)) {
          return;
        }
        await performStop();
      } else {
        Alert.alert(title, msg, [
          { text: 'না, চালু থাকুক', style: 'cancel' },
          { text: 'হ্যাঁ, বন্ধ করুন', style: 'destructive', onPress: () => void performStop() },
        ]);
      }
      return;
    }

    setLoading(true);
    try {
      await startLocationTracking();
      setIsTracking(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'লোকেশন চালু করা যায়নি।';
      Alert.alert(
        'লোকেশন প্রয়োজন',
        `${message}\n\nফোনের সেটিংস থেকে লোকেশন অনুমতি দিন, তারপর আবার চেষ্টা করুন।`
      );
    } finally {
      setLoading(false);
    }
  }, [isTracking, loading, performStop]);

  const openSettings = useCallback(() => {
    router.push('/settings');
  }, [router]);

  const trimmedUrl = firebaseUrl.trim();

  const activeShortcut = useMemo(
    () => (payload?.shortcutPointId ? SHORTCUT_CHECKPOINTS.find((s) => s.id === payload.shortcutPointId) ?? null : null),
    [payload]
  );

  const currentIndex = useMemo(() => {
    if (!payload) return -1;
    const direct = ROUTE.findIndex((cp) => cp.id === payload.currentStopId);
    if (direct >= 0) return direct;
    if (activeShortcut) {
      const shikkhokIdx = ROUTE.findIndex((cp) => cp.id === 'shikkhok_polli');
      return shikkhokIdx >= 0 ? shikkhokIdx : Math.floor(activeShortcut.equivalentRouteIndex);
    }
    return -1;
  }, [payload, activeShortcut]);

  const { visibleStops, windowStart } = useMemo(() => {
    const WINDOW_SIZE = 5;
    if (ROUTE.length <= WINDOW_SIZE) {
      return { visibleStops: ROUTE, windowStart: 0 };
    }
    const anchor = currentIndex >= 0 ? currentIndex : 0;
    const maxStart = ROUTE.length - WINDOW_SIZE;
    const start = Math.max(0, Math.min(anchor - 2, maxStart));
    return {
      visibleStops: ROUTE.slice(start, start + WINDOW_SIZE),
      windowStart: start,
    };
  }, [currentIndex]);

  const coveredKm = useMemo(() => {
    if (activeShortcut) {
      const fi = Math.max(0, Math.min(ROUTE.length - 1, activeShortcut.equivalentRouteIndex));
      const lo = Math.floor(fi);
      const hi = Math.min(ROUTE.length - 1, lo + 1);
      const t = fi - lo;
      return ROUTE_MODEL.cumulative[lo] + (ROUTE_MODEL.cumulative[hi] - ROUTE_MODEL.cumulative[lo]) * t;
    }
    return currentIndex >= 0 ? ROUTE_MODEL.cumulative[currentIndex] : 0;
  }, [activeShortcut, currentIndex]);
  const totalKm = ROUTE_MODEL.total;
  const progressPct = Math.max(0, Math.min(100, (coveredKm / totalKm) * 100));

  const speed = payload && isTracking ? payload.speed : 0;
  const speedBar = `${speed > 0 ? Math.max(2, Math.min(100, (speed / 80) * 100)) : 0}%` as DimensionValue;
  const progressBar = `${progressPct}%` as DimensionValue;

  const nextName = payload?.nextStopName ?? '—';
  const etaMinutes = payload?.estimatedMinutesToNext;

  const secondsAgo = payload ? Math.max(0, Math.round((now - payload.timestamp) / 1000)) : 0;
  const updatedLabel =
    secondsAgo < 5 ? 'এইমাত্র' : secondsAgo < 60 ? `${secondsAgo} সেকেন্ড আগে` : `${Math.floor(secondsAgo / 60)} মিনিট আগে`;

  let statusLabel = 'প্রস্তুত';
  let statusKind: StatusKind = 'idle';
  if (isTracking) {
    statusLabel = trimmedUrl ? 'লাইভ' : 'শুধু ফোনে';
    statusKind = 'live';
  } else if (!trimmedUrl) {
    statusLabel = 'সেটআপ প্রয়োজন';
    statusKind = 'setup';
  }
  const statusColor = activeShortcut ? C.rick : statusKind === 'live' ? C.signal : statusKind === 'setup' ? C.jam : C.muted;

  const heroName = payload && (isTracking || currentIndex >= 0) ? payload.currentStopName : 'যাত্রা শুরু করুন';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.wordmark}>বাড়ি যাও</Text>
          <Text style={styles.routeText}>ঢাকা বিমানবন্দর → কিশোরগঞ্জ</Text>
        </View>
        <Pressable
          onPress={openSettings}
          style={({ pressed }) => [styles.gear, pressed && styles.gearPressed]}
          accessibilityRole="button"
          accessibilityLabel="সেটিংস"
          hitSlop={10}
        >
          <Text style={styles.gearIcon}>⚙</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {!trimmedUrl ? (
          <Pressable style={styles.setupBanner} onPress={openSettings}>
            <Text style={styles.setupBannerTitle}>ফায়ারবেস সংযুক্ত নয়</Text>
            <Text style={styles.setupBannerBody}>
              টিভিতে যাত্রা দেখাতে ডেটাবেস লিংক যোগ করুন। ট্যাপ করুন।
            </Text>
          </Pressable>
        ) : null}

        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.captionRow}>
            <View style={[styles.captionSquare, { backgroundColor: statusColor }]} />
            <Text style={styles.caption}>বর্তমান অবস্থান</Text>
            <View style={styles.statusChip}>
              <Animated.View
                style={[
                  styles.statusDot,
                  { backgroundColor: statusColor },
                  isTracking && {
                    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }),
                    transform: [
                      { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) },
                    ],
                  },
                ]}
              />
              <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
            </View>
          </View>

          <Text style={styles.heroName} numberOfLines={2}>
            {heroName}
          </Text>

          {activeShortcut ? (
            <View style={styles.shortcutPill}>
              <Text style={styles.shortcutPillText}>শর্টকাট · রিকশায় বাসার দিকে এগোচ্ছে</Text>
            </View>
          ) : null}

          {isTracking ? (
            <Text style={styles.heroMeta}>সর্বশেষ আপডেট · {updatedLabel}</Text>
          ) : (
            <Text style={styles.heroMeta}>নিচের বাটনে চাপ দিয়ে যাত্রা শুরু করুন</Text>
          )}
        </View>

        {/* Readouts */}
        <View style={styles.readoutRow}>
          <View style={styles.readoutCard}>
            <Text style={styles.readoutLabel}>গতি</Text>
            <View style={styles.speedLine}>
              <Text style={styles.readoutValue}>{isTracking ? speed : '—'}</Text>
              <Text style={styles.readoutUnit}>কিমি/ঘণ্টা</Text>
            </View>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: speedBar }]} />
            </View>
          </View>

          <View style={[styles.readoutCard, styles.readoutCardWide]}>
            <Text style={styles.readoutLabel}>পরবর্তী স্টপ</Text>
            <Text style={styles.nextName} numberOfLines={1}>
              {isTracking ? nextName : '—'}
            </Text>
            <Text style={[styles.nextEta, activeShortcut && { color: C.rick }]}>
              {activeShortcut
                ? 'বিকল্প পথ (রিকশা)'
                : isTracking && etaMinutes
                  ? `~${etaMinutes} মিনিট বাকি`
                  : 'অপেক্ষায়'}
            </Text>
          </View>
        </View>

        {/* Progress */}
        <View style={styles.progressCard}>
          <View style={styles.progressHead}>
            <Text style={styles.progressLabel}>যাত্রার অগ্রগতি</Text>
            <Text style={styles.progressPct}>{Math.round(progressPct)}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: progressBar }]} />
          </View>
          <View style={styles.progressFoot}>
            <Text style={styles.progressFootText}>{coveredKm.toFixed(1)} কিমি সম্পন্ন</Text>
            <Text style={styles.progressFootText}>{Math.max(0, totalKm - coveredKm).toFixed(1)} কিমি বাকি</Text>
          </View>
        </View>

        <Pressable
          onPress={() => router.push('/history')}
          style={({ pressed }) => [styles.historyLink, pressed && styles.pressedDim]}
          accessibilityRole="button"
          accessibilityLabel="যাত্রার ইতিহাস"
        >
          <Text style={styles.historyLinkText}>যাত্রার ইতিহাস</Text>
          <Text style={styles.historyLinkArrow}>›</Text>
        </Pressable>

        {/* Route list (5-stop window centered on current stop) */}
        <Text style={styles.sectionTitle}>
          রুটের স্টপেজ · {windowStart + 1}–{windowStart + visibleStops.length} / {ROUTE.length}
        </Text>
        <View style={styles.listCard}>
          {visibleStops.map((cp, offset) => {
            const i = windowStart + offset;
            const isCurrent = payload?.currentStopId === cp.id;
            const isPassed = currentIndex >= 0 && i < currentIndex;
            return (
              <View
                key={cp.id}
                style={[styles.stopRow, isCurrent && styles.stopRowActive, isPassed && styles.stopRowPassed]}
              >
                <View style={[styles.stopNum, isCurrent && styles.stopNumActive]}>
                  <Text style={[styles.stopNumText, isCurrent && styles.stopNumTextActive]}>{i + 1}</Text>
                </View>
                <View style={styles.stopBody}>
                  <Text style={[styles.stopName, isCurrent && styles.stopNameActive]} numberOfLines={1}>
                    {cp.banglaName}
                  </Text>
                  <Text style={styles.stopMeta}>
                    {cp.trafficDensity} · {cp.distanceToNextKm} কিমি
                  </Text>
                </View>
                {isCurrent ? <Text style={styles.currentBadge}>এখন এখানে</Text> : null}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Sticky primary action */}
      <View style={styles.footer}>
        <Pressable
          onPress={handleToggle}
          disabled={loading}
          style={({ pressed }) => [
            styles.cta,
            isTracking ? styles.ctaStop : styles.ctaStart,
            pressed && styles.ctaPressed,
            loading && styles.ctaDisabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel={isTracking ? 'শেয়ারিং বন্ধ করুন' : 'যাত্রা শুরু করুন'}
        >
          {loading ? (
            <ActivityIndicator color={isTracking ? C.cream : C.signalInk} />
          ) : (
            <>
              <Text style={[styles.ctaTitle, isTracking ? styles.ctaStopText : styles.ctaStartText]}>
                {isTracking ? 'শেয়ারিং বন্ধ করুন' : 'যাত্রা শুরু করুন'}
              </Text>
              <Text style={[styles.ctaSub, isTracking ? styles.ctaStopSub : styles.ctaStartSub]}>
                {isTracking ? 'বাবা আর নতুন অবস্থান দেখবেন না' : 'বাবার টিভিতে লাইভ অবস্থান যাবে'}
              </Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Settings live on /settings */}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.ink },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.lineSoft,
  },
  headerLeft: { flexShrink: 1 },
  wordmark: { color: C.cream, fontSize: 21, fontWeight: '800', letterSpacing: 0.2 },
  routeText: { color: C.muted, fontSize: 12, marginTop: 3, letterSpacing: 0.3 },
  gear: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearPressed: { backgroundColor: C.panel2 },
  gearIcon: { color: C.cream, fontSize: 18 },

  scroll: { flex: 1 },
  content: { padding: 18, paddingBottom: 26, gap: 16 },

  setupBanner: {
    borderWidth: 1,
    borderColor: '#4a3320',
    backgroundColor: 'rgba(242, 169, 59, 0.08)',
    borderRadius: 14,
    padding: 14,
  },
  setupBannerTitle: { color: C.signal, fontWeight: '800', fontSize: 14, marginBottom: 3 },
  setupBannerBody: { color: C.creamDim, fontSize: 12.5, lineHeight: 18 },

  hero: { paddingTop: 2 },
  captionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  captionSquare: { width: 7, height: 7, borderRadius: 2 },
  caption: { color: C.muted, fontSize: 12.5, fontWeight: '600', letterSpacing: 1 },
  statusChip: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 'auto' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },

  heroName: {
    color: C.cream,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginTop: 8,
  },
  heroMeta: { color: C.muted, fontSize: 12.5, marginTop: 6 },
  shortcutPill: {
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: 'rgba(79, 182, 196, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(79, 182, 196, 0.45)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  shortcutPillText: { color: C.rick, fontSize: 11.5, fontWeight: '700' },

  readoutRow: { flexDirection: 'row', gap: 12 },
  readoutCard: {
    flex: 1,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    padding: 14,
  },
  readoutCardWide: { flex: 1.25 },
  readoutLabel: { color: C.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginBottom: 6 },
  speedLine: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  readoutValue: { color: C.cream, fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  readoutUnit: { color: C.muted, fontSize: 11.5, fontWeight: '600' },
  nextName: { color: C.cream, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  nextEta: { color: C.signal, fontSize: 13, fontWeight: '600' },
  barTrack: { height: 4, backgroundColor: C.panel2, borderRadius: 2, overflow: 'hidden', marginTop: 10 },
  barFill: { height: '100%', backgroundColor: C.signal, borderRadius: 2 },

  progressCard: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    padding: 14,
  },
  progressHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  progressLabel: { color: C.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  progressPct: { color: C.cream, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  progressTrack: { height: 8, backgroundColor: C.panel2, borderRadius: 4, overflow: 'hidden', marginTop: 10 },
  progressFill: { height: '100%', backgroundColor: C.signal, borderRadius: 4 },
  progressFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  progressFootText: { color: C.muted, fontSize: 11.5 },
  historyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  historyLinkText: { color: C.cream, fontSize: 14, fontWeight: '700' },
  historyLinkArrow: { color: C.signal, fontSize: 22, lineHeight: 24, marginTop: -2 },

  sectionTitle: { color: C.cream, fontSize: 14, fontWeight: '700', letterSpacing: 0.3, marginTop: 2 },
  listCard: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    overflow: 'hidden',
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.lineSoft,
  },
  stopRowActive: {
    backgroundColor: 'rgba(242, 169, 59, 0.08)',
    borderLeftWidth: 3,
    borderLeftColor: C.signal,
  },
  stopRowPassed: { opacity: 0.5 },
  stopNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: C.panel2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  stopNumActive: { backgroundColor: 'rgba(242, 169, 59, 0.18)' },
  stopNumText: { color: C.muted, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stopNumTextActive: { color: C.signal },
  stopBody: { flex: 1 },
  stopName: { color: C.creamDim, fontSize: 14, fontWeight: '600' },
  stopNameActive: { color: C.cream, fontWeight: '800' },
  stopMeta: { color: C.muted, fontSize: 11, marginTop: 2 },
  currentBadge: {
    color: C.signal,
    fontSize: 10.5,
    fontWeight: '700',
    backgroundColor: 'rgba(242, 169, 59, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },

  footer: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: C.lineSoft,
    backgroundColor: C.ink,
  },
  cta: {
    minHeight: 64,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  ctaStart: { backgroundColor: C.signal },
  ctaStop: { backgroundColor: C.jam },
  ctaPressed: { transform: [{ scale: 0.985 }], opacity: 0.95 },
  ctaDisabled: { opacity: 0.7 },
  ctaTitle: { fontSize: 17, fontWeight: '800' },
  ctaStartText: { color: C.signalInk },
  ctaStopText: { color: '#2a0d06' },
  ctaSub: { fontSize: 11.5, marginTop: 3 },
  ctaStartSub: { color: 'rgba(36, 23, 4, 0.7)' },
  ctaStopSub: { color: 'rgba(42, 13, 6, 0.72)' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(3, 6, 8, 0.82)',
    justifyContent: 'center',
    padding: 22,
  },
  modalCard: {
    backgroundColor: C.panel,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    padding: 20,
  },
  modalTitle: { color: C.cream, fontSize: 18, fontWeight: '800', marginBottom: 8 },
  modalBody: { color: C.muted, fontSize: 13, lineHeight: 19, marginBottom: 14 },
  input: {
    backgroundColor: C.ink,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: C.cream,
    fontSize: 13.5,
  },
  modalHint: { color: C.muted2, fontSize: 11.5, marginTop: 8 },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  modalBtn: { paddingVertical: 11, paddingHorizontal: 18, borderRadius: 11 },
  modalBtnCancel: { backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line },
  modalBtnSave: { backgroundColor: C.signal },
  modalBtnText: { color: C.cream, fontSize: 14, fontWeight: '700' },
  modalBtnSaveText: { color: C.signalInk },
  pressedDim: { opacity: 0.8 },
});
