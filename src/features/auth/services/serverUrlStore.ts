import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { normalizeVnocBaseUrl } from '@/config/env';

const SERVER_URL_STORAGE_KEY = 'vnoc.server.baseUrl.v1';

let memoryServerUrl: string | null = null;

async function canUseSecureStore() {
  if (Platform.OS === 'web') {
    return false;
  }

  return SecureStore.isAvailableAsync();
}

export async function saveServerBaseUrl(baseUrl: string) {
  const normalizedUrl = normalizeVnocBaseUrl(baseUrl);
  memoryServerUrl = normalizedUrl;

  if (await canUseSecureStore()) {
    await SecureStore.setItemAsync(SERVER_URL_STORAGE_KEY, normalizedUrl, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return normalizedUrl;
  }

  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    localStorage.setItem(SERVER_URL_STORAGE_KEY, normalizedUrl);
  }

  return normalizedUrl;
}

export async function loadServerBaseUrl() {
  if (await canUseSecureStore()) {
    return deserializeServerUrl(await SecureStore.getItemAsync(SERVER_URL_STORAGE_KEY));
  }

  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    return deserializeServerUrl(localStorage.getItem(SERVER_URL_STORAGE_KEY));
  }

  return memoryServerUrl;
}

export async function clearServerBaseUrl() {
  memoryServerUrl = null;

  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(SERVER_URL_STORAGE_KEY);
    return;
  }

  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    localStorage.removeItem(SERVER_URL_STORAGE_KEY);
  }
}

function deserializeServerUrl(value: string | null) {
  if (!value) {
    return null;
  }

  try {
    const normalizedUrl = normalizeVnocBaseUrl(value);
    memoryServerUrl = normalizedUrl;
    return normalizedUrl;
  } catch {
    return null;
  }
}
