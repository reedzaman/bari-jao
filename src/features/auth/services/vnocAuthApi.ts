import { getVnocApiUrl, hasVnocBaseUrl } from '@/config/env';
import type { AuthSession, LoginCredentials, VnocLoginUser, VnocRpcResponse } from '@/features/auth/types';

const REQUEST_TIMEOUT_MS = 15000;
let requestId = 1;

class VnocApiError extends Error {
  code?: number;

  constructor(message: string, code?: number) {
    super(message);
    this.name = 'VnocApiError';
    this.code = code;
  }
}

export async function loginToVnoc({ username, password }: LoginCredentials): Promise<AuthSession> {
  const normalizedUsername = username.trim();

  if (!normalizedUsername || !password.trim()) {
    throw new VnocApiError('Username and password are required.');
  }

  const user = await vnocApiRequest<VnocLoginUser>('user.login', {
    username: normalizedUsername,
    password,
    userData: true,
  });

  if (!user.sessionid) {
    throw new VnocApiError('vNOC did not return a valid session.');
  }

  return {
    token: user.sessionid,
    secret: user.secret,
    user: {
      id: user.userid,
      username: user.username,
      name: getDisplayName(user),
      initials: getInitials(user),
    },
    issuedAt: new Date().toISOString(),
  };
}

export async function logoutFromVnoc(token: string) {
  if (!token) {
    return;
  }

  await vnocApiRequest<boolean>('user.logout', [], token);
}

export async function vnocApiRequest<TResult>(
  method: string,
  params: unknown,
  token?: string,
): Promise<TResult> {
  if (!hasVnocBaseUrl()) {
    throw new VnocApiError('Missing vNOC server URL.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(getVnocApiUrl(), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json-rpc',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method,
        params,
        id: requestId++,
      }),
      signal: controller.signal,
    });

    const payload = (await parseVnocResponse(response)) as VnocRpcResponse<TResult>;

    if (payload.error) {
      throw new VnocApiError(normalizeVnocError(payload.error.message, payload.error.data), payload.error.code);
    }

    if (!('result' in payload)) {
      throw new VnocApiError('vNOC returned an empty response.');
    }

    return payload.result as TResult;
  } catch (error) {
    if (error instanceof VnocApiError) {
      throw error;
    }

    if (error instanceof Error && error.name === 'AbortError') {
      throw new VnocApiError('vNOC request timed out.');
    }

    throw new VnocApiError('Could not connect to vNOC.');
  } finally {
    clearTimeout(timeout);
  }
}

async function parseVnocResponse(response: Response) {
  const text = await response.text();

  if (!response.ok) {
    throw new VnocApiError(`vNOC returned HTTP ${response.status}.`);
  }

  if (!text) {
    throw new VnocApiError('vNOC returned an empty response.');
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new VnocApiError('vNOC returned an invalid response.');
  }
}

function normalizeVnocError(message: string, data?: string) {
  const details = `${message} ${data ?? ''}`.toLowerCase();

  if (details.includes('login name or password is incorrect') || details.includes('incorrect user name or password')) {
    return 'Username or password is incorrect.';
  }

  if (details.includes('user is blocked') || details.includes('blocked')) {
    return 'This vNOC user is blocked.';
  }

  if (details.includes('mfa') || details.includes('multi-factor')) {
    return 'This vNOC user requires MFA and cannot sign in through this app yet.';
  }

  if (details.includes('not authorized') || details.includes('session terminated') || details.includes('invalid auth')) {
    return 'Your vNOC session is no longer valid.';
  }

  if (details.includes('incorrect api "vnoc"') || details.includes("incorrect api 'vnoc'")) {
    return 'The mobile dashboard API is not enabled on this vNOC server yet.';
  }

  return data || message || 'vNOC rejected the request.';
}

function getDisplayName(user: VnocLoginUser) {
  const fullName = [user.name, user.surname].filter(Boolean).join(' ').trim();
  return fullName || user.username;
}

function getInitials(user: VnocLoginUser) {
  const displayName = getDisplayName(user);
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return initials || user.username.slice(0, 2).toUpperCase();
}
