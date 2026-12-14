import { AudioSettings, JourneyPayload } from '@/types/journey';

const ENV_DATABASE_URL = (process.env.EXPO_PUBLIC_FIREBASE_DB_URL || '').trim().replace(/\/+$/, '');
let activeDatabaseUrl = ENV_DATABASE_URL;

// Locked Realtime Database path (security by obscurity, Option A).
// Must match the token used in tv-web/config.js and database.rules.json.
// Override with EXPO_PUBLIC_FIREBASE_JOURNEY_PATH if you rotate the token.
const JOURNEY_PATH = (
  process.env.EXPO_PUBLIC_FIREBASE_JOURNEY_PATH ||
  'journey/bj_9c4ff93f92ea037e862cc66b259b0f04a4d0/current'
).replace(/^\/+|\/+$/g, '');

const journeyEndpoint = () => `${activeDatabaseUrl}/${JOURNEY_PATH}.json`;

export function getEnvFirebaseDatabaseUrl(): string {
  return ENV_DATABASE_URL;
}

export function setFirebaseDatabaseUrl(url: string) {
  const cleaned = url.trim().replace(/\/+$/, '');
  activeDatabaseUrl = cleaned || ENV_DATABASE_URL;
}

export function getFirebaseDatabaseUrl(): string {
  return activeDatabaseUrl;
}

/** Root of the trip namespace (e.g. `.../journey/<token>`), or '' if unconfigured. */
export function getJourneyRoot(): string {
  if (!activeDatabaseUrl) return '';
  const rootPath = JOURNEY_PATH.replace(/\/current$/, '');
  return `${activeDatabaseUrl}/${rootPath}`;
}

export async function pushLocationToFirebase(payload: JourneyPayload): Promise<boolean> {
  if (!activeDatabaseUrl) {
    // If no URL is set, log locally without throwing an error
    console.log('[FirebaseClient] Offline mock push:', payload.currentStopName, `${payload.speed} km/h`);
    return true;
  }

  const endpoint = journeyEndpoint();
  try {
    const response = await fetch(endpoint, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.warn('[FirebaseClient] Push failed with status:', response.status);
      return false;
    }
    return true;
  } catch (error) {
    console.warn('[FirebaseClient] Push error:', error);
    return false;
  }
}

export async function pushSettingsToFirebase(settings: {
  audio: AudioSettings;
  majorStopIds: string[];
  pushIntervalSec: number;
}): Promise<boolean> {
  if (!activeDatabaseUrl) return false;
  const endpoint = journeyEndpoint();
  try {
    const response = await fetch(endpoint, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioConfig: settings.audio,
        majorStopIds: settings.majorStopIds,
        pushIntervalSec: settings.pushIntervalSec,
        settingsUpdatedAt: Date.now(),
      }),
    });
    if (!response.ok) {
      console.warn('[FirebaseClient] Settings sync failed with status:', response.status);
      return false;
    }
    return true;
  } catch (error) {
    console.warn('[FirebaseClient] Settings sync error:', error);
    return false;
  }
}

export async function stopJourneyInFirebase(): Promise<boolean> {
  if (!activeDatabaseUrl) return true;
  const endpoint = journeyEndpoint();
  try {
    await fetch(endpoint, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isTracking: false,
        timestamp: Date.now(),
      }),
    });
    return true;
  } catch {
    return false;
  }
}

