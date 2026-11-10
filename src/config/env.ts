const rawBaseUrl = process.env.EXPO_PUBLIC_VNOC_BASE_URL?.trim() ?? '';
const rawVnocApiPath = process.env.EXPO_PUBLIC_VNOC_API_PATH?.trim() ?? '/api_jsonrpc.php';

export const VNOC_API_PATH = rawVnocApiPath.startsWith('/') ? rawVnocApiPath : `/${rawVnocApiPath}`;
export const DEFAULT_VNOC_BASE_URL = normalizeOptionalVnocBaseUrl(rawBaseUrl);

let activeVnocBaseUrl = DEFAULT_VNOC_BASE_URL;

export const NEBULA_SOCKET_PATH = '/nebula-socket/socket.io';

export function normalizeVnocBaseUrl(value: string) {
  let candidate = value.trim();

  if (!candidate) {
    throw new Error('Enter a valid vNOC server URL.');
  }

  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(candidate);
  } catch {
    throw new Error('Enter a valid vNOC server URL.');
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol) || !parsedUrl.hostname) {
    throw new Error('Enter a valid vNOC server URL.');
  }

  parsedUrl.hash = '';
  parsedUrl.search = '';

  const normalizedPath = parsedUrl.pathname.replace(/\/+$/, '');
  let normalizedUrl = `${parsedUrl.protocol}//${parsedUrl.host}${normalizedPath}`.replace(/\/+$/, '');

  if (normalizedUrl.endsWith(VNOC_API_PATH)) {
    normalizedUrl = normalizedUrl.slice(0, -VNOC_API_PATH.length).replace(/\/+$/, '');
  }

  return normalizedUrl;
}

export function getDefaultVnocBaseUrl() {
  return DEFAULT_VNOC_BASE_URL;
}

export function getVnocBaseUrl() {
  if (!activeVnocBaseUrl) {
    throw new Error('Missing vNOC server URL.');
  }

  return activeVnocBaseUrl;
}

export function getVnocHostLabel() {
  if (!activeVnocBaseUrl) {
    return 'vNOC server';
  }

  try {
    return new URL(activeVnocBaseUrl).host;
  } catch {
    return activeVnocBaseUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  }
}

export function hasVnocBaseUrl() {
  return Boolean(activeVnocBaseUrl);
}

export function setActiveVnocBaseUrl(value: string) {
  activeVnocBaseUrl = normalizeVnocBaseUrl(value);
  return activeVnocBaseUrl;
}

export function getVnocApiUrl() {
  return `${getVnocBaseUrl()}${VNOC_API_PATH}`;
}

function normalizeOptionalVnocBaseUrl(value: string) {
  if (!value.trim()) {
    return '';
  }

  try {
    return normalizeVnocBaseUrl(value);
  } catch {
    return value.replace(/\/+$/, '');
  }
}
