import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { getDefaultVnocBaseUrl, getVnocBaseUrl, getVnocHostLabel, setActiveVnocBaseUrl } from '@/config/env';
import { loadServerBaseUrl, saveServerBaseUrl } from '@/features/auth/services/serverUrlStore';
import { clearAuthSession, loadAuthSession, saveAuthSession } from '@/features/auth/services/sessionStore';
import { loginToVnoc, logoutFromVnoc } from '@/features/auth/services/vnocAuthApi';
import type { AuthSession } from '@/features/auth/types';

type AuthContextValue = {
  session: AuthSession | null;
  serverBaseUrl: string;
  serverHostLabel: string;
  isAuthenticated: boolean;
  isRestoringSession: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  saveServerUrl: (baseUrl: string) => Promise<string>;
  getAuthToken: () => string | null;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [serverBaseUrl, setServerBaseUrl] = useState(() => {
    try {
      return getVnocBaseUrl();
    } catch {
      return getDefaultVnocBaseUrl();
    }
  });
  const [serverHostLabel, setServerHostLabel] = useState(getVnocHostLabel);
  const [isRestoringSession, setRestoringSession] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      try {
        const storedServerBaseUrl = await loadServerBaseUrl();
        if (storedServerBaseUrl) {
          setActiveVnocBaseUrl(storedServerBaseUrl);
        }

        const storedSession = await loadAuthSession();
        if (isMounted) {
          setServerBaseUrl(storedServerBaseUrl ?? getDefaultVnocBaseUrl());
          setServerHostLabel(getVnocHostLabel());
          setSession(storedSession);
        }
      } finally {
        if (isMounted) {
          setRestoringSession(false);
        }
      }
    }

    void restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      serverBaseUrl,
      serverHostLabel,
      isAuthenticated: Boolean(session),
      isRestoringSession,
      login: async (username, password) => {
        const nextSession = await loginToVnoc({ username, password });
        await saveAuthSession(nextSession);
        setSession(nextSession);
      },
      logout: async () => {
        const activeToken = session?.token;
        setSession(null);
        await clearAuthSession();

        if (activeToken) {
          try {
            await logoutFromVnoc(activeToken);
          } catch {
            // Local logout must still complete if the remote token is already invalid.
          }
        }
      },
      saveServerUrl: async (baseUrl) => {
        const normalizedUrl = await saveServerBaseUrl(baseUrl);
        setActiveVnocBaseUrl(normalizedUrl);
        setServerBaseUrl(normalizedUrl);
        setServerHostLabel(getVnocHostLabel());
        return normalizedUrl;
      },
      getAuthToken: () => session?.token ?? null,
    }),
    [isRestoringSession, serverBaseUrl, serverHostLabel, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error('useAuth must be used within AuthProvider.');
  }

  return value;
}
