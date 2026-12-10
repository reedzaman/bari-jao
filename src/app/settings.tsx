import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ROUTE_CHECKPOINTS } from '@/config/routeData';
import { AppSettings, getAppSettings, loadAppSettings, saveAppSettings } from '@/services/settings';
import { setFirebaseDatabaseUrl } from '@/services/firebaseClient';
import { refreshTrackingInterval, triggerManualAnnouncement } from '@/services/locationTracker';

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
} as const;

const INTERVAL_OPTIONS = [15, 30, 60, 120];

export default function SettingsScreen() {
  const router = useRouter();
  const [settings, setSettings] = useState<AppSettings>(getAppSettings());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [announcing, setAnnouncing] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const loaded = await loadAppSettings();
      if (active) {
        setSettings(loaded);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const toggleMajor = useCallback((id: string) => {
    setSettings((prev) => {
      const has = prev.majorStopIds.includes(id);
      return {
        ...prev,
        majorStopIds: has ? prev.majorStopIds.filter((x) => x !== id) : [...prev.majorStopIds, id],
      };
    });
  }, []);

  const persist = useCallback(async () => {
    const next = await saveAppSettings({
      firebaseDbUrl: settings.firebaseDbUrl.trim().replace(/\/+$/, ''),
      pushIntervalSec: settings.pushIntervalSec,
      majorStopIds: settings.majorStopIds,
    });
    setFirebaseDatabaseUrl(next.firebaseDbUrl);
    await refreshTrackingInterval();
    setSettings(next);
    return next;
  }, [settings]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await persist();
      Alert.alert('সংরক্ষিত', 'সেটিংস সংরক্ষণ করা হয়েছে।');
    } finally {
      setSaving(false);
    }
  }, [persist]);

  const handleManualAnnounce = useCallback(async () => {
    setAnnouncing(true);
    try {
      await persist();
      const ok = await triggerManualAnnouncement();
      if (ok) {
        Alert.alert('ঘোষণা পাঠানো হয়েছে', 'টিভি পরবর্তী আপডেটে ঘোষণা দেবে।');
      } else {
        Alert.alert('পাঠানো যায়নি', 'প্রথমে “যাত্রা শুরু করুন” চাপুন, তারপর আবার চেষ্টা করুন।');
      }
    } finally {
      setAnnouncing(false);
    }
  }, [persist]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={C.signal} />
        </View>
      </SafeAreaView>
    );
  }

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
        <Text style={styles.title}>সেটিংস</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Firebase */}
        <Text style={styles.sectionTitle}>ফায়ারবেস</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Realtime Database URL</Text>
          <TextInput
            style={styles.input}
            value={settings.firebaseDbUrl}
            onChangeText={(v) => setSettings((s) => ({ ...s, firebaseDbUrl: v }))}
            placeholder="https://your-project-default-rtdb.firebaseio.com"
            placeholderTextColor={C.muted2}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <Text style={styles.hint}>টিভির config.js-এ ব্যবহৃত একই লিংক দিন।</Text>
        </View>

        {/* Push interval */}
        <Text style={styles.sectionTitle}>লোকেশন পাঠানোর সময়</Text>
        <View style={styles.card}>
          <Text style={styles.label}>প্রতি কত সেকেন্ডে অবস্থান পাঠাবে</Text>
          <View style={styles.chipRow}>
            {INTERVAL_OPTIONS.map((sec) => {
              const active = settings.pushIntervalSec === sec;
              return (
                <Pressable
                  key={sec}
                  onPress={() => setSettings((s) => ({ ...s, pushIntervalSec: sec }))}
                  style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressedDim]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{sec} সেকেন্ড</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hint}>কম সময় = বেশি আপডেট, বেশি ব্যাটারি। (ডিফল্ট ৩০ সেকেন্ড)</Text>
        </View>

        {/* Major checkpoints */}
        <Text style={styles.sectionTitle}>মেজর চেকপয়েন্ট</Text>
        <View style={styles.card}>
          <Text style={styles.label}>এই স্টপগুলোতে টিভি সাথে সাথে ঘোষণা দেবে</Text>
          <Text style={styles.hint}>{settings.majorStopIds.length} টি নির্বাচিত</Text>
          <View style={styles.stopList}>
            {ROUTE_CHECKPOINTS.map((cp) => {
              const checked = settings.majorStopIds.includes(cp.id);
              return (
                <Pressable
                  key={cp.id}
                  onPress={() => toggleMajor(cp.id)}
                  style={({ pressed }) => [styles.stopRow, pressed && styles.pressedDim]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={cp.banglaName}
                >
                  <View style={[styles.checkbox, checked && styles.checkboxOn]}>
                    {checked ? <Text style={styles.checkmark}>✓</Text> : null}
                  </View>
                  <Text style={styles.stopName}>{cp.banglaName}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Manual announcement */}
        <Text style={styles.sectionTitle}>ম্যানুয়াল ঘোষণা</Text>
        <View style={styles.card}>
          <Text style={styles.body}>চাপ দিলে এখনই অবস্থান পাঠানো হবে এবং টিভি ঘোষণা দেবে।</Text>
          <Pressable
            onPress={handleManualAnnounce}
            disabled={announcing}
            style={({ pressed }) => [styles.announceBtn, pressed && styles.pressedDim, announcing && styles.disabled]}
          >
            {announcing ? (
              <ActivityIndicator color={C.signalInk} />
            ) : (
              <Text style={styles.announceText}>এখনই ঘোষণা করুন</Text>
            )}
          </Pressable>
        </View>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={({ pressed }) => [styles.saveBtn, pressed && styles.pressedDim, saving && styles.disabled]}
        >
          {saving ? <ActivityIndicator color={C.signalInk} /> : <Text style={styles.saveText}>সংরক্ষণ করুন</Text>}
        </Pressable>

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.ink },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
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

  sectionTitle: {
    color: C.cream,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 10,
    marginBottom: 2,
  },
  card: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    padding: 14,
  },
  label: { color: C.creamDim, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  body: { color: C.muted, fontSize: 12.5, lineHeight: 18, marginBottom: 12 },
  hint: { color: C.muted2, fontSize: 11.5, marginTop: 8, lineHeight: 16 },
  input: {
    backgroundColor: C.ink,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: C.cream,
    fontSize: 13,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.panel2,
  },
  chipActive: { borderColor: C.signal, backgroundColor: 'rgba(242, 169, 59, 0.12)' },
  chipText: { color: C.muted, fontSize: 12.5, fontWeight: '700' },
  chipTextActive: { color: C.signal },

  stopList: { marginTop: 10, borderTopWidth: 1, borderTopColor: C.lineSoft },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.lineSoft,
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: C.muted2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: C.signal, borderColor: C.signal },
  checkmark: { color: C.signalInk, fontSize: 13, fontWeight: '900', marginTop: -1 },
  stopName: { color: C.creamDim, fontSize: 13.5, flex: 1 },

  announceBtn: {
    backgroundColor: C.panel2,
    borderWidth: 1,
    borderColor: C.signal,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  announceText: { color: C.signal, fontSize: 14, fontWeight: '800' },

  saveBtn: {
    marginTop: 14,
    backgroundColor: C.signal,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  saveText: { color: C.signalInk, fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.65 },
  pressedDim: { opacity: 0.85 },
  bottomSpacer: { height: 30 },
});
