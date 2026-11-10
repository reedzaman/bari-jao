import { JourneyPayload } from '@/types/journey';

let activeDatabaseUrl = process.env.EXPO_PUBLIC_FIREBASE_DB_URL?.trim() || '';

export function setFirebaseDatabaseUrl(url: string) {
  activeDatabaseUrl = url.trim().replace(/\/+$/, '');
}

export function getFirebaseDatabaseUrl(): string {
  return activeDatabaseUrl;
}

export async function pushLocationToFirebase(payload: JourneyPayload): Promise<boolean> {
  if (!activeDatabaseUrl) {
    // If no URL is set, log locally without throwing an error
    console.log('[FirebaseClient] Offline mock push:', payload.currentStopName, `${payload.speed} km/h`);
    return true;
  }

  const endpoint = `${activeDatabaseUrl}/journey/current.json`;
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

export async function stopJourneyInFirebase(): Promise<boolean> {
  if (!activeDatabaseUrl) return true;
  const endpoint = `${activeDatabaseUrl}/journey/current.json`;
  try {
    await fetch(endpoint, {
      method: 'PUT',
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

