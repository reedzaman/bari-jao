import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type AppSettings = {
  firebaseDbUrl: string;
  pushIntervalSec: number;
  majorStopIds: string[];
};

const KEY = 'barijao.settings.v1';
const LEGACY_DB_KEY = 'barijao.firebaseDbUrl';

const DEFAULTS: AppSettings = {
  firebaseDbUrl: '',
  pushIntervalSec: 30,
  majorStopIds: [],
};

let current: AppSettings = { ...DEFAULTS };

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
      current = {
        firebaseDbUrl: typeof parsed.firebaseDbUrl === 'string' ? parsed.firebaseDbUrl : DEFAULTS.firebaseDbUrl,
        pushIntervalSec:
          typeof parsed.pushIntervalSec === 'number' && parsed.pushIntervalSec >= 10
            ? parsed.pushIntervalSec
            : DEFAULTS.pushIntervalSec,
        majorStopIds: Array.isArray(parsed.majorStopIds) ? parsed.majorStopIds.filter((v) => typeof v === 'string') : [],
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
  current = { ...current, ...patch };
  await writeRaw(KEY, JSON.stringify(current));
  return current;
}
