import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { getJourneyRoot } from './firebaseClient';
import { analyzePosition } from '@/utils/etaEngine';
import { JourneyPayload } from '@/types/journey';

export interface HistorySample {
  timestamp: number;
  lat: number;
  lng: number;
  speed: number;
  heading?: number;
  accuracy?: number;
}

export type TripStatus = 'active' | 'completed' | 'interrupted';

export interface TripMeta {
  tripId: string;
  startedAt: number;
  endedAt?: number;
  status: TripStatus;
  startStopId?: string;
  startStopName?: string;
  endStopId?: string;
  endStopName?: string;
  distanceKm?: number;
  samples?: number;
  mode?: string;
}

export interface TripData {
  tripId: string;
  meta: TripMeta;
  samples: HistorySample[];
}

const ACTIVE_KEY = 'barijao.activeTrip';

let activeTripId: string | null = null;
let createdThisSession = false;
let sampleCount = 0;
let distanceKm = 0;
let lastLat: number | null = null;
let lastLng: number | null = null;
let initialized = false;

function webStore(): Storage | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage;
}

async function readActive(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return webStore()?.getItem(ACTIVE_KEY) ?? null;
    return await SecureStore.getItemAsync(ACTIVE_KEY);
  } catch {
    return null;
  }
}

async function writeActive(tripId: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      webStore()?.setItem(ACTIVE_KEY, tripId);
      return;
    }
    await SecureStore.setItemAsync(ACTIVE_KEY, tripId);
  } catch {
    // best-effort
  }
}

async function clearActive(): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      webStore()?.removeItem(ACTIVE_KEY);
      return;
    }
    await SecureStore.deleteItemAsync(ACTIVE_KEY);
  } catch {
    // best-effort
  }
}

function root(): string {
  return getJourneyRoot();
}

async function putJson(url: string, body: unknown, method: 'PUT' | 'PATCH' = 'PUT'): Promise<void> {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeDistanceKm(samples: HistorySample[]): number {
  let d = 0;
  for (let i = 1; i < samples.length; i++) {
    d += haversineKm(samples[i - 1].lat, samples[i - 1].lng, samples[i].lat, samples[i].lng);
  }
  return d;
}

/** Load a persisted active trip id once (used for crash/relaunch recovery). */
export async function initHistory(): Promise<void> {
  if (initialized) return;
  initialized = true;
  const raw = await readActive();
  if (raw) activeTripId = raw;
}

export function getActiveTripId(): string | null {
  return activeTripId;
}

/** Start a new trip, or resume the persisted one. Returns null if Firebase is unconfigured. */
export async function beginTrip(info?: {
  startStopId?: string;
  startStopName?: string;
  mode?: string;
}): Promise<string | null> {
  await initHistory();
  if (activeTripId) {
    createdThisSession = false;
    return activeTripId;
  }
  const base = root();
  if (!base) return null;

  const now = Date.now();
  const tripId = String(now);
  const meta: TripMeta = {
    tripId,
    startedAt: now,
    status: 'active',
    startStopId: info?.startStopId,
    startStopName: info?.startStopName,
    mode: info?.mode,
  };
  try {
    await putJson(`${base}/tripIndex/${tripId}.json`, meta);
  } catch (e) {
    console.warn('[History] beginTrip failed:', e);
    return null;
  }

  activeTripId = tripId;
  createdThisSession = true;
  sampleCount = 0;
  distanceKm = 0;
  lastLat = null;
  lastLng = null;
  await writeActive(tripId);
  return tripId;
}

/**
 * Append one compact sample for the active trip. Fire-and-forget: it must never
 * block or affect the live location push.
 */
export function appendSample(payload: JourneyPayload): void {
  const tripId = activeTripId;
  const base = root();
  if (!tripId || !base) return;

  if (lastLat !== null && lastLng !== null) {
    distanceKm += haversineKm(lastLat, lastLng, payload.lat, payload.lng);
  }
  lastLat = payload.lat;
  lastLng = payload.lng;
  sampleCount += 1;

  const ts = payload.timestamp || Date.now();
  const sample = {
    lat: payload.lat,
    lng: payload.lng,
    speed: payload.speed,
    heading: payload.heading ?? 0,
    accuracy: payload.accuracy ?? 0,
  };
  putJson(`${base}/tripSamples/${tripId}/${ts}.json`, sample).catch((e) =>
    console.warn('[History] sample write failed:', e)
  );
}

async function readAllSamples(tripId: string): Promise<HistorySample[]> {
  const base = root();
  if (!base) return [];
  try {
    const raw = await getJson(`${base}/tripSamples/${tripId}.json`);
    if (!raw) return [];
    return Object.keys(raw)
      .map((k) => ({ timestamp: Number(k), ...raw[k] } as HistorySample))
      .sort((a, b) => a.timestamp - b.timestamp);
  } catch {
    return [];
  }
}

export async function endTrip(opts?: {
  interrupted?: boolean;
  endStopId?: string;
  endStopName?: string;
}): Promise<void> {
  const tripId = activeTripId;
  if (!tripId) return;
  activeTripId = null;
  await clearActive();

  const base = root();
  if (!base) return;

  let endedAt = Date.now();
  let count = sampleCount;
  let dist = distanceKm;

  // If we resumed a trip (or it was cut short), recompute from stored samples.
  if (opts?.interrupted || !createdThisSession) {
    const samples = await readAllSamples(tripId);
    count = samples.length;
    if (samples.length) endedAt = samples[samples.length - 1].timestamp;
    dist = computeDistanceKm(samples);
  }

  const patch = {
    endedAt,
    status: opts?.interrupted ? 'interrupted' : 'completed',
    samples: count,
    distanceKm: Math.round(dist * 100) / 100,
    endStopId: opts?.endStopId,
    endStopName: opts?.endStopName,
  };
  try {
    await putJson(`${base}/tripIndex/${tripId}.json`, patch, 'PATCH');
  } catch (e) {
    console.warn('[History] endTrip failed:', e);
  }

  createdThisSession = false;
  sampleCount = 0;
  distanceKm = 0;
  lastLat = null;
  lastLng = null;
}

export async function listTrips(): Promise<TripMeta[]> {
  const base = root();
  if (!base) return [];
  try {
    const raw = await getJson(`${base}/tripIndex.json`);
    if (!raw) return [];
    return Object.keys(raw)
      .map((id) => ({ tripId: id, ...raw[id] } as TripMeta))
      .sort((a, b) => b.startedAt - a.startedAt);
  } catch (e) {
    console.warn('[History] listTrips failed:', e);
    return [];
  }
}

export async function getTrip(tripId: string): Promise<TripData | null> {
  const base = root();
  if (!base) return null;

  const [metaRaw, samples] = await Promise.all([
    getJson(`${base}/tripIndex/${tripId}.json`).catch(() => null),
    readAllSamples(tripId),
  ]);

  const meta: TripMeta = metaRaw
    ? ({ tripId, ...metaRaw } as TripMeta)
    : { tripId, startedAt: Number(tripId) || Date.now(), status: 'interrupted' };

  if (meta.distanceKm == null && samples.length) {
    meta.distanceKm = Math.round(computeDistanceKm(samples) * 100) / 100;
  }
  if (meta.samples == null) meta.samples = samples.length;
  if (meta.startStopName == null && samples.length) {
    const a = analyzePosition(samples[0].lat, samples[0].lng, 0);
    meta.startStopId = a.currentCheckpoint.id;
    meta.startStopName = a.currentCheckpoint.banglaName;
  }
  if (meta.endStopName == null && samples.length) {
    const last = samples[samples.length - 1];
    const a = analyzePosition(last.lat, last.lng, 0);
    meta.endStopId = a.currentCheckpoint.id;
    meta.endStopName = a.currentCheckpoint.banglaName;
  }

  return { tripId, meta, samples };
}

export async function deleteTrip(tripId: string): Promise<boolean> {
  const base = root();
  if (!base || !tripId) return false;
  try {
    const [resIndex, resSamples] = await Promise.all([
      fetch(`${base}/tripIndex/${encodeURIComponent(tripId)}.json`, { method: 'DELETE' }),
      fetch(`${base}/tripSamples/${encodeURIComponent(tripId)}.json`, { method: 'DELETE' }),
    ]);
    if (!resIndex.ok || !resSamples.ok) {
      return false;
    }
    if (activeTripId === tripId) {
      activeTripId = null;
      await clearActive();
    }
    return true;
  } catch (e) {
    console.warn('[History] deleteTrip failed:', e);
    return false;
  }
}

export async function buildTripExport(tripId: string): Promise<any> {
  const trip = await getTrip(tripId);
  if (!trip) throw new Error('trip not found');
  return { tripId, meta: trip.meta, samples: trip.samples };
}

export async function buildHistoryExport(tripIds: string[]): Promise<any> {
  const trips: any[] = [];
  for (const id of tripIds) {
    const trip = await getTrip(id);
    if (trip) trips.push({ tripId: id, meta: trip.meta, samples: trip.samples });
  }
  return { exportedAt: Date.now(), count: trips.length, trips };
}
