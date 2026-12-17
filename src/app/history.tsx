import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { buildHistoryExport, deleteTrip, listTrips, TripMeta } from '@/services/historyStore';
import { loadAppSettings } from '@/services/settings';
import { getFirebaseDatabaseUrl, setFirebaseDatabaseUrl } from '@/services/firebaseClient';
import { shareJson } from '@/services/exportTrips';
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

function statusLabel(status: TripMeta['status']): { text: string; color: string } {
  if (status === 'completed') return { text: 'সম্পূর্ণ', color: C.arrive };
  if (status === 'active') return { text: 'চলমান', color: C.signal };
  return { text: 'অসম্পূর্ণ', color: C.jam };
}

export default function HistoryScreen() {
  const router = useRouter();
  const [trips, setTrips] = useState<TripMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [configured, setConfigured] = useState(!!getFirebaseDatabaseUrl().trim());

  const load = useCallback(async () => {
    const settings = await loadAppSettings();
    if (settings.firebaseDbUrl) setFirebaseDatabaseUrl(settings.firebaseDbUrl);
    const hasUrl = !!getFirebaseDatabaseUrl().trim();
    setConfigured(hasUrl);
    if (hasUrl) {
      const list = await listTrips();
      setTrips(list);
    } else {
      setTrips([]);
    }
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allSelected = trips.length > 0 && selected.size === trips.length;
  const toggleAll = useCallback(() => {
    setSelected((prev) => (prev.size === trips.length ? new Set() : new Set(trips.map((t) => t.tripId))));
  }, [trips]);

  const download = useCallback(
    async (ids: string[]) => {
      if (!ids.length) {
        Alert.alert('কোনো যাত্রা নেই', 'প্রথমে যাত্রা শুরু করুন।');
        return;
      }
      setExporting(true);
      try {
        const data = await buildHistoryExport(ids);
        const result = await shareJson(`bari-jao-history-${ids.length}.json`, data);
        if (result === 'unavailable') {
          Alert.alert('শেয়ার করা যায়নি', 'এই ডিভাইসে ফাইল শেয়ারিং উপলব্ধ নেই।');
        }
      } catch {
        Alert.alert('ব্যর্থ হয়েছে', 'ইতিহাস এক্সপোর্ট করা যায়নি।');
      } finally {
        setExporting(false);
      }
    },
    []
  );

  const idsToExport = selected.size ? Array.from(selected) : trips.map((t) => t.tripId);

  const performDelete = useCallback(async (tripId: string) => {
    setDeletingId(tripId);
    try {
      const ok = await deleteTrip(tripId);
      if (ok) {
        setTrips((prev) => prev.filter((t) => t.tripId !== tripId));
        setSelected((prev) => {
          if (!prev.has(tripId)) return prev;
          const next = new Set(prev);
          next.delete(tripId);
          return next;
        });
      } else {
        Alert.alert('ব্যর্থ হয়েছে', 'যাত্রাটি মুছে ফেলা যায়নি। আবার চেষ্টা করুন।');
      }
    } finally {
      setDeletingId(null);
    }
  }, []);

  const confirmDelete = useCallback(
    (trip: TripMeta) => {
      const title = 'যাত্রাটি মুছে ফেলবেন?';
      const msg = `${formatDateTime(trip.startedAt)} তারিখের যাত্রার সব রেকর্ড স্থায়ীভাবে মুছে যাবে।`;
      if (Platform.OS === 'web') {
        const g: any = globalThis as any;
        if (typeof g.confirm === 'function' && !g.confirm(`${title}\n\n${msg}`)) return;
        void performDelete(trip.tripId);
      } else {
        Alert.alert(title, msg, [
          { text: 'বাতিল', style: 'cancel' },
          { text: 'মুছে ফেলুন', style: 'destructive', onPress: () => void performDelete(trip.tripId) },
        ]);
      }
    },
    [performDelete]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressedDim]}
          accessibilityRole="button"
          accessibilityLabel="ফিরে যান"
          hitSlop={10}
        >
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>যাত্রার ইতিহাস</Text>
        <View style={styles.headerSpacer} />
      </View>

      {configured ? (
        <View style={styles.toolbar}>
          <Pressable onPress={toggleAll} style={({ pressed }) => [styles.toolBtn, pressed && styles.pressedDim]}>
            <Text style={styles.toolBtnText}>{allSelected ? 'সব বাতিল' : 'সব বাছাই'}</Text>
          </Pressable>
          <Pressable
            onPress={() => download(idsToExport)}
            disabled={exporting || trips.length === 0}
            style={({ pressed }) => [
              styles.downloadBtn,
              pressed && styles.pressedDim,
              (exporting || trips.length === 0) && styles.disabled,
            ]}
          >
            {exporting ? (
              <ActivityIndicator color={C.signalInk} />
            ) : (
              <Text style={styles.downloadText}>
                {selected.size ? `নির্বাচিত ডাউনলোড (${selected.size})` : 'সব ডাউনলোড'}
              </Text>
            )}
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.signal} />}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={C.signal} />
          </View>
        ) : !configured ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>ফায়ারবেস সংযুক্ত নেই</Text>
            <Text style={styles.emptyBody}>ইতিহাস দেখতে সেটিংসে ডেটাবেস লিংক যোগ করুন।</Text>
            <Pressable
              onPress={() => router.push('/settings')}
              style={({ pressed }) => [styles.emptyBtn, pressed && styles.pressedDim]}
            >
              <Text style={styles.emptyBtnText}>সেটিংস খুলুন</Text>
            </Pressable>
          </View>
        ) : trips.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>এখনও কোনো যাত্রা নেই</Text>
            <Text style={styles.emptyBody}>
              “যাত্রা শুরু করুন” চাপলে এই যাত্রা স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে এবং এখানে দেখা যাবে।
            </Text>
          </View>
        ) : (
          trips.map((t) => {
            const isSel = selected.has(t.tripId);
            const st = statusLabel(t.status);
            return (
              <View key={t.tripId} style={[styles.card, isSel && styles.cardSelected]}>
                <Pressable
                  onPress={() => toggle(t.tripId)}
                  style={({ pressed }) => [styles.checkbox, isSel && styles.checkboxOn, pressed && styles.pressedDim]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSel }}
                  accessibilityLabel="নির্বাচন করুন"
                >
                  {isSel ? <Text style={styles.checkmark}>✓</Text> : null}
                </Pressable>

                <Pressable
                  style={styles.cardBody}
                  onPress={() => router.push(`/history/${t.tripId}`)}
                  accessibilityRole="button"
                  accessibilityLabel={formatDateTime(t.startedAt)}
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.cardDate}>{formatDateTime(t.startedAt)}</Text>
                    <Text style={[styles.statusPill, { color: st.color, borderColor: st.color }]}>{st.text}</Text>
                  </View>
                  <Text style={styles.cardRoute} numberOfLines={1}>
                    {t.startStopName || '—'} → {t.endStopName || '—'}
                  </Text>
                  <View style={styles.cardMeta}>
                    <Text style={styles.cardMetaText}>{formatDuration(t.startedAt, t.endedAt)}</Text>
                    <Text style={styles.cardMetaDot}>·</Text>
                    <Text style={styles.cardMetaText}>{formatDistance(t.distanceKm)}</Text>
                    <Text style={styles.cardMetaDot}>·</Text>
                    <Text style={styles.cardMetaText}>{t.samples || 0} স্যাম্পল</Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => confirmDelete(t)}
                  disabled={deletingId === t.tripId}
                  style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressedDim]}
                  accessibilityRole="button"
                  accessibilityLabel="যাত্রাটি মুছুন"
                  hitSlop={8}
                >
                  {deletingId === t.tripId ? (
                    <ActivityIndicator size="small" color={C.jam} />
                  ) : (
                    <Text style={styles.deleteBtnText}>✕</Text>
                  )}
                </Pressable>
              </View>
            );
          })
        )}
        <View style={styles.bottomSpacer} />
      </ScrollView>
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

  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.lineSoft,
  },
  toolBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.panel,
  },
  toolBtnText: { color: C.creamDim, fontSize: 12.5, fontWeight: '700' },
  downloadBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: C.signal,
    minWidth: 150,
    alignItems: 'center',
  },
  downloadText: { color: C.signalInk, fontSize: 13, fontWeight: '800' },

  scroll: { flex: 1 },
  content: { padding: 18, gap: 10 },
  center: { paddingVertical: 40, alignItems: 'center' },

  emptyCard: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    padding: 18,
    marginTop: 10,
  },
  emptyTitle: { color: C.cream, fontSize: 16, fontWeight: '800', marginBottom: 6 },
  emptyBody: { color: C.muted, fontSize: 13, lineHeight: 19, marginBottom: 14 },
  emptyBtn: {
    alignSelf: 'flex-start',
    backgroundColor: C.panel2,
    borderWidth: 1,
    borderColor: C.signal,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  emptyBtnText: { color: C.signal, fontSize: 13, fontWeight: '800' },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    padding: 14,
  },
  cardSelected: { borderColor: C.signal, backgroundColor: 'rgba(242, 169, 59, 0.07)' },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: C.muted2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: C.signal, borderColor: C.signal },
  checkmark: { color: C.signalInk, fontSize: 14, fontWeight: '900', marginTop: -1 },
  cardBody: { flex: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardDate: { color: C.cream, fontSize: 14, fontWeight: '800', flexShrink: 1 },
  statusPill: {
    fontSize: 10.5,
    fontWeight: '700',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  cardRoute: { color: C.creamDim, fontSize: 12.5, marginTop: 4 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 },
  cardMetaText: { color: C.muted, fontSize: 11.5 },
  cardMetaDot: { color: C.muted2, fontSize: 11.5 },

  disabled: { opacity: 0.55 },
  pressedDim: { opacity: 0.85 },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#4A2B23',
    backgroundColor: 'rgba(229, 96, 62, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  deleteBtnText: { color: C.jam, fontSize: 14, fontWeight: '800' },
  bottomSpacer: { height: 24 },
});
