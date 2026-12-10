import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { analyzePosition } from '@/utils/etaEngine';
import { pushLocationToFirebase, stopJourneyInFirebase } from './firebaseClient';
import { getAppSettings } from './settings';
import { appendSample, beginTrip, endTrip, getActiveTripId, initHistory } from './historyStore';
import { JourneyPayload } from '@/types/journey';

export const LOCATION_TASK_NAME = 'BARI_JAO_BACKGROUND_LOCATION_TASK';

type TrackerListener = (payload: JourneyPayload) => void;
const listeners: Set<TrackerListener> = new Set();

let lastPayload: JourneyPayload | null = null;
let trackingActive = false;
// Timestamp of the most recent manual announcement trigger. The TV watches this
// value and plays an announcement whenever it changes.
let announceAt = 0;

export function addTrackerListener(fn: TrackerListener) {
  listeners.add(fn);
  if (lastPayload) fn(lastPayload);
  return () => {
    listeners.delete(fn);
  };
}

function notifyListeners(payload: JourneyPayload) {
  lastPayload = payload;
  listeners.forEach((fn) => {
    try {
      fn(payload);
    } catch (e) {
      console.warn('Listener error:', e);
    }
  });
}

function pushIntervalMs(): number {
  const sec = getAppSettings().pushIntervalSec;
  return Math.max(10, Number.isFinite(sec) ? sec : 30) * 1000;
}

function buildTrackingOptions(): Location.LocationTaskOptions {
  const interval = pushIntervalMs();
  return {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: interval,
    distanceInterval: 0,
    deferredUpdatesInterval: interval,
    showsBackgroundLocationIndicator: true,
    pausesUpdatesAutomatically: false,
    foregroundService: {
      notificationTitle: 'বাড়ি যাও • লোকেশন শেয়ার হচ্ছে',
      notificationBody: 'আপনার বাবা টিভিতে আপনার বাসের অবস্থান দেখতে পাচ্ছেন।',
      notificationColor: '#F2A93B',
    },
  };
}

// Process GPS update
export async function processLocationUpdate(location: Location.LocationObject): Promise<JourneyPayload> {
  const { latitude, longitude, speed, heading, accuracy } = location.coords;
  const speedKmh = Math.max(0, Math.round((speed || 0) * 3.6));

  const analysis = analyzePosition(latitude, longitude, speedKmh);
  const settings = getAppSettings();

  const payload: JourneyPayload = {
    timestamp: location.timestamp || Date.now(),
    lat: latitude,
    lng: longitude,
    speed: speedKmh,
    heading: heading || 0,
    accuracy: accuracy || 0,
    isTracking: true,
    currentStopId: analysis.currentCheckpoint.id,
    currentStopName: analysis.currentCheckpoint.banglaName,
    nextStopId: analysis.nextCheckpoint.id,
    nextStopName: analysis.nextCheckpoint.banglaName,
    estimatedMinutesToNext: analysis.estimatedMinutesToNext,
    mode: analysis.currentCheckpoint.mode,
    majorStopIds: settings.majorStopIds,
    announceAt: announceAt || undefined,
  };

  notifyListeners(payload);
  await pushLocationToFirebase(payload);
  // History write is additive and fire-and-forget — never blocks the live push.
  appendSample(payload);
  return payload;
}

// Define the background location task
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }: TaskManager.TaskManagerTaskBody<any>) => {
  if (error) {
    console.warn('[LocationTask] Background task error:', error);
    return;
  }
  if (data && data.locations && data.locations.length > 0) {
    const latestLocation = data.locations[data.locations.length - 1];
    await processLocationUpdate(latestLocation);
  }
});

export async function requestLocationPermissions(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    return false;
  }

  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
    return bg.status === 'granted';
  } catch (err) {
    console.warn('[Location] Background permission not available or skipped:', err);
    return true; // Foreground is sufficient
  }
}

export async function startLocationTracking(): Promise<boolean> {
  const hasPermission = await requestLocationPermissions();
  if (!hasPermission) {
    throw new Error('লোকেশন অনুমতি ছাড়া যাত্রা শুরু করা যাবে না।');
  }

  trackingActive = true;

  await initHistory().catch(() => {});
  try {
    const initialLocation = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    const { latitude, longitude } = initialLocation.coords;
    const analysis = analyzePosition(latitude, longitude, 0);
    await beginTrip({
      startStopId: analysis.currentCheckpoint.id,
      startStopName: analysis.currentCheckpoint.banglaName,
      mode: analysis.currentCheckpoint.mode,
    }).catch(() => {});
    await processLocationUpdate(initialLocation);
  } catch (e) {
    console.warn('Could not get immediate initial position:', e);
    await beginTrip().catch(() => {});
  }

  try {
    const isStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (!isStarted) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, buildTrackingOptions());
    }
    return true;
  } catch (err) {
    console.warn('Background updates failed, falling back to interval watcher:', err);
    return true;
  }
}

/** Restart the background task so a changed push interval takes effect. */
export async function refreshTrackingInterval(): Promise<void> {
  try {
    const isStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (isStarted) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, buildTrackingOptions());
    }
  } catch (err) {
    console.warn('Could not refresh tracking interval:', err);
  }
}

/**
 * Manual announcement: stamp a new announceAt and push the latest position now,
 * so the TV sees the change on its next poll and speaks.
 */
export async function triggerManualAnnouncement(): Promise<boolean> {
  if (!trackingActive) return false;
  announceAt = Date.now();
  try {
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    await processLocationUpdate(loc);
    return true;
  } catch {
    if (lastPayload) {
      const payload: JourneyPayload = { ...lastPayload, timestamp: Date.now(), announceAt };
      notifyListeners(payload);
      await pushLocationToFirebase(payload);
      return true;
    }
    return false;
  }
}

export async function stopLocationTracking(): Promise<void> {
  try {
    const isStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (isStarted) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    }
  } catch (e) {
    console.warn('Error stopping background updates:', e);
  }

  await endTrip({
    endStopId: lastPayload?.currentStopId,
    endStopName: lastPayload?.currentStopName,
  }).catch(() => {});
  await stopJourneyInFirebase();
  trackingActive = false;
  lastPayload = null;
}

/** Finalize a trip left active after the app was killed (when not currently tracking). */
export async function reconcileActiveTrip(): Promise<void> {
  await initHistory().catch(() => {});
  if (!getActiveTripId()) return;
  let started = false;
  try {
    started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  } catch {
    started = false;
  }
  if (!started) {
    await endTrip({ interrupted: true }).catch(() => {});
  }
}
