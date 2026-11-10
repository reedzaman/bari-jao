import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  startLocationTracking,
  stopLocationTracking,
  addTrackerListener,
} from '@/services/locationTracker';
import {
  getFirebaseDatabaseUrl,
  setFirebaseDatabaseUrl,
} from '@/services/firebaseClient';
import { ROUTE_CHECKPOINTS } from '@/config/routeData';
import { JourneyPayload } from '@/types/journey';

export default function HomeScreen() {
  const [isTracking, setIsTracking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState<JourneyPayload | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [firebaseUrl, setFirebaseUrl] = useState(getFirebaseDatabaseUrl());

  useEffect(() => {
    const unsubscribe = addTrackerListener((newPayload) => {
      setPayload(newPayload);
      setIsTracking(newPayload.isTracking);
    });
    return () => unsubscribe();
  }, []);

  const handleToggleTracking = async () => {
    setLoading(true);
    try {
      if (!isTracking) {
        await startLocationTracking();
        setIsTracking(true);
      } else {
        await stopLocationTracking();
        setIsTracking(false);
      }
    } catch (err: any) {
      Alert.alert('অনুমতি ত্রুটি', err?.message || 'লোকেশন ট্র্যাকিং চালু করা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = () => {
    setFirebaseDatabaseUrl(firebaseUrl);
    setSettingsOpen(false);
    Alert.alert('সংরক্ষিত', 'ফায়ারবেস ডেটাবেস লিঙ্ক সফলভাবে আপডেট হয়েছে।');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.appTitle}>বাড়ি যাও 🚌</Text>
            <Text style={styles.appSubtitle}>বিমানবন্দর ➔ কিশোরগঞ্জ লাইভ ট্র্যাকার</Text>
          </View>
          <TouchableOpacity
            style={styles.settingsButton}
            onPress={() => setSettingsOpen(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.settingsIcon}>⚙️</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Main Action Start/Stop Card */}
          <View style={[styles.mainCard, isTracking && styles.mainCardActive]}>
            <View style={styles.pulseContainer}>
              <View style={[styles.statusDot, isTracking ? styles.dotGreen : styles.dotGray]} />
              <Text style={styles.statusText}>
                {isTracking ? 'লাইভ লোকেশন শেয়ার হচ্ছে' : 'ট্র্যাকিং বন্ধ আছে'}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.bigButton, isTracking ? styles.buttonStop : styles.buttonStart]}
              onPress={handleToggleTracking}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#000" size="large" />
              ) : (
                <>
                  <Text style={styles.bigButtonIcon}>{isTracking ? '⏹' : '▶'}</Text>
                  <Text style={styles.bigButtonText}>
                    {isTracking ? 'শেয়ারিং বন্ধ করুন' : 'যাত্রা শুরু করুন'}
                  </Text>
                  <Text style={styles.bigButtonSub}>
                    {isTracking ? 'বাসায় আর অবস্থান আপডেট যাবে না' : 'বাবার টিভিতে লাইভ অবস্থান যাবে'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Telemetry Info */}
          {payload && isTracking ? (
            <View style={styles.infoCard}>
              <Text style={styles.infoSectionTitle}>লাইভ যাত্রা তথ্য</Text>
              <View style={styles.infoRow}>
                <View style={styles.infoBlock}>
                  <Text style={styles.infoLabel}>বর্তমান অবস্থান</Text>
                  <Text style={styles.infoValue}>{payload.currentStopName}</Text>
                </View>
                <View style={styles.infoBlock}>
                  <Text style={styles.infoLabel}>গতি</Text>
                  <Text style={styles.infoValue}>{payload.speed} কিমি/ঘণ্টা</Text>
                </View>
              </View>

              <View style={[styles.infoRow, { marginTop: 14 }]}>
                <View style={styles.infoBlock}>
                  <Text style={styles.infoLabel}>পরবর্তী স্টপ</Text>
                  <Text style={styles.infoValue}>{payload.nextStopName}</Text>
                </View>
                <View style={styles.infoBlock}>
                  <Text style={styles.infoLabel}>আনুমানিক সময়</Text>
                  <Text style={styles.infoValue}>
                    {payload.estimatedMinutesToNext ? `~${payload.estimatedMinutesToNext} মিনিট` : '--'}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          {/* Checkpoint Preview List */}
          <View style={styles.checkpointsCard}>
            <Text style={styles.checkpointsTitle}>রুটের স্টপেজ তালিকা ({ROUTE_CHECKPOINTS.length} টি)</Text>
            {ROUTE_CHECKPOINTS.map((cp, idx) => {
              const isCurrent = payload?.currentStopId === cp.id;
              return (
                <View key={cp.id} style={[styles.checkpointRow, isCurrent && styles.checkpointRowActive]}>
                  <View style={styles.checkpointNumber}>
                    <Text style={[styles.checkpointNumText, isCurrent && styles.checkpointNumTextActive]}>
                      {idx + 1}
                    </Text>
                  </View>
                  <View style={styles.checkpointInfo}>
                    <Text style={[styles.checkpointName, isCurrent && styles.checkpointNameActive]}>
                      {cp.banglaName}
                    </Text>
                    <Text style={styles.checkpointMeta}>
                      {cp.trafficDensity} • {cp.distanceToNextKm} কিমি
                    </Text>
                  </View>
                  {isCurrent ? <Text style={styles.currentBadge}>এখন এখানে</Text> : null}
                </View>
              );
            })}
          </View>
        </ScrollView>

        {/* Settings Modal */}
        <Modal visible={settingsOpen} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>ফায়ারবেস সংযোগ সেটিংস</Text>
              <Text style={styles.modalDesc}>
                আপনার Firebase Realtime Database URL এখানে পেস্ট করুন (যেমন: https://your-project.firebaseio.com)
              </Text>
              <TextInput
                style={styles.input}
                value={firebaseUrl}
                onChangeText={setFirebaseUrl}
                placeholder="https://...firebaseio.com"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
              />
              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnCancel]}
                  onPress={() => setSettingsOpen(false)}
                >
                  <Text style={styles.modalBtnText}>বাতিল</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnSave]}
                  onPress={handleSaveSettings}
                >
                  <Text style={[styles.modalBtnText, { color: '#000', fontWeight: '700' }]}>সংরক্ষণ করুন</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0A0E17',
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  appTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  appSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  settingsButton: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#1E293B',
  },
  settingsIcon: {
    fontSize: 20,
  },
  scrollContent: {
    padding: 20,
  },
  mainCard: {
    backgroundColor: '#141B2D',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1.5,
    borderColor: '#263352',
    alignItems: 'center',
  },
  mainCardActive: {
    borderColor: '#10B981',
    backgroundColor: '#0E1E28',
  },
  pulseContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  dotGreen: {
    backgroundColor: '#10B981',
  },
  dotGray: {
    backgroundColor: '#64748B',
  },
  statusText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '600',
  },
  bigButton: {
    width: '100%',
    paddingVertical: 20,
    borderRadius: 16,
    alignItems: 'center',
  },
  buttonStart: {
    backgroundColor: '#10B981',
  },
  buttonStop: {
    backgroundColor: '#EF4444',
  },
  bigButtonIcon: {
    fontSize: 28,
    marginBottom: 4,
    color: '#000',
  },
  bigButtonText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#000',
  },
  bigButtonSub: {
    fontSize: 12,
    color: 'rgba(0,0,0,0.7)',
    marginTop: 4,
  },
  infoCard: {
    backgroundColor: '#141B2D',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#263352',
    marginTop: 18,
  },
  infoSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#38BDF8',
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  infoBlock: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
  checkpointsCard: {
    backgroundColor: '#141B2D',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#263352',
    marginTop: 18,
  },
  checkpointsTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#F8FAFC',
    marginBottom: 12,
  },
  checkpointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  checkpointRowActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
  },
  checkpointNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkpointNumText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  checkpointNumTextActive: {
    color: '#38BDF8',
  },
  checkpointInfo: {
    flex: 1,
  },
  checkpointName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  checkpointNameActive: {
    color: '#38BDF8',
    fontWeight: '800',
  },
  checkpointMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  currentBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#38BDF8',
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#141B2D',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#38BDF8',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 8,
  },
  modalDesc: {
    fontSize: 13,
    color: '#94A3B8',
    lineHeight: 18,
    marginBottom: 16,
  },
  input: {
    backgroundColor: '#0A0E17',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    padding: 12,
    color: '#FFF',
    fontSize: 14,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  modalBtnCancel: {
    backgroundColor: '#1E293B',
  },
  modalBtnSave: {
    backgroundColor: '#10B981',
  },
  modalBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
