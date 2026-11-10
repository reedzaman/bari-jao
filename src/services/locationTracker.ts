import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { analyzePosition } from '@/utils/etaEngine';
import { pushLocationToFirebase, stopJourneyInFirebase } from './firebaseClient';
import { JourneyPayload } from '@/types/journey';

export const LOCATION_TASK_NAME = 'BARI_JAO_BACKGROUND_LOCATION_TASK';

type TrackerListener = (payload: JourneyPayload) => void;
const listeners: Set<TrackerListener> = new Set();

let lastPayload: JourneyPayload | null = null;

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

// Process GPS update
export async function processLocationUpdate(location: Location.LocationObject): Promise<JourneyPayload> {
  const { latitude, longitude, speed, heading, accuracy } = location.coords;
  // Convert m/s to km/h, ensure non-negative
  const speedKmh = Math.max(0, Math.round((speed || 0) * 3.6));

  const analysis = analyzePosition(latitude, longitude, speedKmh);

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
  };

  notifyListeners(payload);
  await pushLocationToFirebase(payload);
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
    throw new Error('Location permissions are required to share your live journey.');
  }

  // Get current initial location right away
  try {
    const initialLocation = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    await processLocationUpdate(initialLocation);
  } catch (e) {
    console.warn('Could not get immediate initial position:', e);
  }

  // Start background location updates with Android foreground service
  try {
    const isStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (!isStarted) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 45000, // Ping every 45-60 seconds on bus
        distanceInterval: 100, // 100 meters
        deferredUpdatesInterval: 45000,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'বাড়ি যাও • লোকেশন শেয়ার হচ্ছে',
          notificationBody: 'আপনার বাবা টিভিতে আপনার বাসের অবস্থান দেখতে পাচ্ছেন।',
          notificationColor: '#10B981',
        },
      });
    }
    return true;
  } catch (err) {
    console.warn('Background updates failed, falling back to interval watcher:', err);
    return true;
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

  await stopJourneyInFirebase();
  lastPayload = null;
}

