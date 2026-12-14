import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AudioSettings } from '@/types/journey';

export type AppSettings = {
  firebaseDbUrl: string;
  pushIntervalSec: number;
  majorStopIds: string[];
  audio: AudioSettings;
};

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  enabled: true,
  playChime: true,
  announceLocation: true,
  announceSpeed: true,
  announceNextStop: true,
  announceEta: true,
  announceSpecialAlerts: true,
  intervalMinutes: 15,
};

const KEY = 'barijao.settings.v1';
const LEGACY_DB_KEY = 'barijao.firebaseDbUrl';

const ENV_FIREBASE_DB_URL = (process.env.EXPO_PUBLIC_FIREBASE_DB_URL || '').trim().replace(/\/+$/, '');

const DEFAULTS: AppSettings = {
  firebaseDbUrl: ENV_FIREBASE_DB_URL,
  pushIntervalSec: 30,
  majorStopIds: [],
  audio: { ...DEFAULT_AUDIO_SETTINGS },
};

let current: AppSettings = {
  ...DEFAULTS,
  audio: { ...DEFAULT_AUDIO_SETTINGS },
};

function sanitizeAudio(raw?: Partial<AudioSettings> | null): AudioSettings {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_AUDIO_SETTINGS.enabled,
    playChime: typeof src.playChime === 'boolean' ? src.playChime : DEFAULT_AUDIO_SETTINGS.playChime,
    announceLocation:
      typeof src.announceLocation === 'boolean' ? src.announceLocation : DEFAULT_AUDIO_SETTINGS.announceLocation,
    announceSpeed:
      typeof src.announceSpeed === 'boolean' ? src.announceSpeed : DEFAULT_AUDIO_SETTINGS.announceSpeed,
    announceNextStop:
      typeof src.announceNextStop === 'boolean' ? src.announceNextStop : DEFAULT_AUDIO_SETTINGS.announceNextStop,
    announceEta: typeof src.announceEta === 'boolean' ? src.announceEta : DEFAULT_AUDIO_SETTINGS.announceEta,
    announceSpecialAlerts:
      typeof src.announceSpecialAlerts === 'boolean'
        ? src.announceSpecialAlerts
        : DEFAULT_AUDIO_SETTINGS.announceSpecialAlerts,
    intervalMinutes:
      typeof src.intervalMinutes === 'number' && Number.isFinite(src.intervalMinutes) && src.intervalMinutes >= 0
        ? src.intervalMinutes
        : DEFAULT_AUDIO_SETTINGS.intervalMinutes,
  };
}

function webStore(): Storage | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage;
}

async function readRaw(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return webStore()?.getItem(key) ?? null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeRaw(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      webStore()?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // storage is best-effort; in-memory values still apply this session
  }
}

export async function loadAppSettings(): Promise<AppSettings> {
  const raw = await readRaw(KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      const storedUrl =
        typeof parsed.firebaseDbUrl === 'string' ? parsed.firebaseDbUrl.trim().replace(/\/+$/, '') : '';
      current = {
        firebaseDbUrl: storedUrl || DEFAULTS.firebaseDbUrl,
        pushIntervalSec:
          typeof parsed.pushIntervalSec === 'number' && parsed.pushIntervalSec >= 10
            ? parsed.pushIntervalSec
            : DEFAULTS.pushIntervalSec,
        majorStopIds: Array.isArray(parsed.majorStopIds) ? parsed.majorStopIds.filter((v) => typeof v === 'string') : [],
        audio: sanitizeAudio(parsed.audio),
      };
      return current;
    } catch {
      // fall through to legacy/empty
    }
  }
  const legacyUrl = await readRaw(LEGACY_DB_KEY);
  if (legacyUrl) current.firebaseDbUrl = legacyUrl;
  return current;
}

export function getAppSettings(): AppSettings {
  return current;
}

export async function saveAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  current = {
    ...current,
    ...patch,
    audio: patch.audio ? sanitizeAudio(patch.audio) : current.audio,
  };
  await writeRaw(KEY, JSON.stringify(current));
  return current;
}
