import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import type { AuthSession } from '@/features/auth/types';

const SESSION_STORAGE_KEY = 'vnoc.auth.session.v1';

let memorySession: AuthSession | null = null;

async function canUseSecureStore() {
  if (Platform.OS === 'web') {
    return false;
  }

  return SecureStore.isAvailableAsync();
}

export async function saveAuthSession(session: AuthSession) {
  memorySession = session;
  const serialized = JSON.stringify(session);

  if (await canUseSecureStore()) {
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, serialized, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return;
  }

  if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(SESSION_STORAGE_KEY, serialized);
  }
}

export async function loadAuthSession() {
  if (await canUseSecureStore()) {
    const serialized = await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
    return deserializeSession(serialized);
  }

  if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
    return deserializeSession(sessionStorage.getItem(SESSION_STORAGE_KEY));
  }

  return memorySession;
}

export async function clearAuthSession() {
  memorySession = null;

  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
    return;
  }

  if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  }
}

function deserializeSession(serialized: string | null) {
  if (!serialized) {
    return null;
  }

  try {
    const session = JSON.parse(serialized) as AuthSession;
    if (!session.token || !session.user?.id) {
      return null;
    }

    memorySession = session;
    return session;
  } catch {
    return null;
  }
}
