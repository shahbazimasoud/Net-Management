import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AccessPolicy } from '../types';
import { setRuntimeAuthToken } from '../services/api';
import { setRuntimeBridgeAuthToken } from '../utils/approvalGateBridge';
import { clearManageEngineSdpSessionStore } from '../utils/manageEngineSdpSessionStore';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: string;
  userType: 'local' | 'ad';
  policyId?: string;
  groupIds?: string[];
  isBuiltin?: boolean;
  status?: 'active' | 'disabled';
}

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  effectivePolicy: AccessPolicy | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionTimeoutMinutes: number | null;
  sessionTimeoutMode: 'idle' | 'fixed';
  sessionExpiresAt: string | null;
  login: (
    token: string,
    user: AuthUser,
    rememberMe?: boolean,
    policy?: AccessPolicy,
    sessionMeta?: {
      sessionTimeoutMinutes?: number | null;
      sessionTimeoutMode?: 'idle' | 'fixed';
      sessionExpiresAt?: string | null;
    }
  ) => void;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  refreshEffectivePolicy: () => Promise<AccessPolicy | null>;
  refreshSessionStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_STORAGE_KEY = 'nettopology_auth_token_v1';

function getUiLangHeader(): 'en' | 'fa' {
  try {
    if (typeof document !== 'undefined' && document.documentElement?.lang) {
      return document.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'fa';
    }
    return localStorage.getItem('app_language') === 'en' ? 'en' : 'fa';
  } catch {
    return 'fa';
  }
}

function syncClientAuthToken(nextToken: string | null): void {
  setRuntimeAuthToken(nextToken);
  setRuntimeBridgeAuthToken(nextToken);
}

function normalizeAuthToken(raw: string | null | undefined): string | null {
  const cleaned = typeof raw === 'string' ? raw.trim() : '';
  if (!cleaned || cleaned === 'null' || cleaned === 'undefined') {
    return null;
  }
  return cleaned;
}

function readStoredToken(): string | null {
  try {
    return (
      normalizeAuthToken(sessionStorage.getItem(TOKEN_STORAGE_KEY)) ||
      normalizeAuthToken(localStorage.getItem(TOKEN_STORAGE_KEY)) ||
      null
    );
  } catch {
    return null;
  }
}

function clearStoredSession(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem('nettopology_auth_user_v1');
    sessionStorage.removeItem('nettopology_auth_user_v1');
    localStorage.removeItem('nettopology_active_user_v1');
    sessionStorage.removeItem('nettopology_active_user_v1');
  } catch {}
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [effectivePolicy, setEffectivePolicy] = useState<AccessPolicy | null>(null);
  const [token, setToken] = useState<string | null>(() => {
    const initial = readStoredToken();
    if (initial) {
      syncClientAuthToken(initial);
    }
    return initial;
  });
  const tokenRef = useRef<string | null>(token);
  tokenRef.current = token;
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState<number | null>(null);
  const [sessionTimeoutMode, setSessionTimeoutMode] = useState<'idle' | 'fixed'>('idle');
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);

  useEffect(() => {
    syncClientAuthToken(token);
  }, [token]);

  const forceClearAuthState = useCallback(() => {
    clearStoredSession();
    syncClientAuthToken(null);
    tokenRef.current = null;
    setUser(null);
    setEffectivePolicy(null);
    setToken(null);
    setSessionTimeoutMinutes(null);
    setSessionTimeoutMode('idle');
    setSessionExpiresAt(null);
  }, []);

  // Authenticate session via backend PostgreSQL token verification
  const checkAuth = useCallback(async () => {
    try {
      const storedToken = readStoredToken() || tokenRef.current;

      if (!storedToken) {
        forceClearAuthState();
        setIsLoading(false);
        return;
      }

      syncClientAuthToken(storedToken);

      const langHeader = getUiLangHeader();
      // Verify token with backend PostgreSQL database (passive to preserve idle accuracy on reload)
      const res = await fetch('/api/auth/me?passive=1', {
        headers: {
          Authorization: `Bearer ${storedToken}`,
          'Accept-Language': langHeader,
          'x-language': langHeader,
        },
        cache: 'no-store',
      });

      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && data.user) {
          syncClientAuthToken(storedToken);
          tokenRef.current = storedToken;
          setUser(data.user);
          setEffectivePolicy(data.effectivePolicy || null);
          setToken(storedToken);
          if (typeof data.sessionTimeoutMinutes === 'number') {
            setSessionTimeoutMinutes(data.sessionTimeoutMinutes);
          }
          if (data.sessionTimeoutMode === 'fixed' || data.sessionTimeoutMode === 'idle') {
            setSessionTimeoutMode(data.sessionTimeoutMode);
          }
          if (data.sessionExpiresAt !== undefined) {
            setSessionExpiresAt(data.sessionExpiresAt || null);
          }

          // Store light user identity reference for non-React audit loggers
          try {
            const activeStorage = localStorage.getItem(TOKEN_STORAGE_KEY) ? localStorage : sessionStorage;
            activeStorage.setItem(
              'nettopology_active_user_v1',
              JSON.stringify({
                username: data.user.username,
                fullName: data.user.fullName,
                email: data.user.email,
                role: data.effectivePolicy?.name || data.user.role,
                userType: data.user.userType,
              })
            );
          } catch {}

          setIsLoading(false);
          return;
        }
        // Explicitly rejected / unauthenticated JSON response
        forceClearAuthState();
        return;
      }

      if (res.status === 401 || res.status === 403) {
        forceClearAuthState();
      } else {
        // Keep stored token intact on transient 5xx/proxy errors
        console.warn(`[Auth] Transient /api/auth/me status ${res.status}; keeping session token.`);
      }
    } catch (e) {
      console.warn('[Auth] Server verification check deferred:', e);
    } finally {
      setIsLoading(false);
    }
  }, [forceClearAuthState]);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  const refreshSessionStatus = useCallback(async () => {
    const currentToken = tokenRef.current || readStoredToken();
    if (!currentToken) return;
    try {
      const langHeader = getUiLangHeader();
      const res = await fetch('/api/auth/session-status', {
        headers: {
          Authorization: `Bearer ${currentToken}`,
          'Accept-Language': langHeader,
          'x-language': langHeader,
        },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        forceClearAuthState();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (data?.authenticated === false || data?.sessionInvalidated) {
          forceClearAuthState();
          return;
        }
        if (typeof data?.timeoutMinutes === 'number') {
          setSessionTimeoutMinutes(data.timeoutMinutes);
        }
        if (data?.timeoutMode === 'fixed' || data?.timeoutMode === 'idle') {
          setSessionTimeoutMode(data.timeoutMode);
        }
        if (data?.expiresAt !== undefined) {
          setSessionExpiresAt(data.expiresAt || null);
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, [forceClearAuthState]);

  // Listen for remote session invalidation (from WS close 4001 or API 401 sessionInvalidated)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleInvalidated = () => {
      forceClearAuthState();
    };
    const handlePrefsUpdated = () => {
      void refreshSessionStatus();
    };
    window.addEventListener('nettopology_session_invalidated', handleInvalidated);
    window.addEventListener('nettopology_user_session_prefs_changed', handlePrefsUpdated);
    window.addEventListener('nettopology_general_settings_changed', handlePrefsUpdated);
    return () => {
      window.removeEventListener('nettopology_session_invalidated', handleInvalidated);
      window.removeEventListener('nettopology_user_session_prefs_changed', handlePrefsUpdated);
      window.removeEventListener('nettopology_general_settings_changed', handlePrefsUpdated);
    };
  }, [forceClearAuthState, refreshSessionStatus]);

  // Passive periodic session verification & policy sync every 30s (never touches idle activity)
  useEffect(() => {
    if (!user || !token) return;
    const pollId = setInterval(() => {
      void refreshSessionStatus();
    }, 30_000);
    const onFocus = () => {
      void refreshSessionStatus();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(pollId);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, token, refreshSessionStatus]);

  const refreshEffectivePolicy = useCallback(async (): Promise<AccessPolicy | null> => {
    const currentToken = token || readStoredToken();

    if (!currentToken) return null;

    try {
      const res = await fetch('/api/auth/effective-policy', {
        headers: {
          Authorization: `Bearer ${currentToken}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.effectivePolicy) {
          setEffectivePolicy(data.effectivePolicy);
          return data.effectivePolicy;
        }
      } else if (res.status === 401 || res.status === 403) {
        forceClearAuthState();
      }
    } catch (err) {
      console.error('[Auth] Failed to refresh effective policy from database', err);
    }
    return null;
  }, [token, forceClearAuthState]);

  const login = (
    newToken: string,
    newUser: AuthUser,
    rememberMe: boolean = false,
    policy?: AccessPolicy,
    sessionMeta?: {
      sessionTimeoutMinutes?: number | null;
      sessionTimeoutMode?: 'idle' | 'fixed';
      sessionExpiresAt?: string | null;
    }
  ) => {
    syncClientAuthToken(newToken);
    setToken(newToken);
    setUser(newUser);
    if (policy) {
      setEffectivePolicy(policy);
    }
    if (sessionMeta && typeof sessionMeta.sessionTimeoutMinutes === 'number') {
      setSessionTimeoutMinutes(sessionMeta.sessionTimeoutMinutes);
    }
    if (sessionMeta && (sessionMeta.sessionTimeoutMode === 'fixed' || sessionMeta.sessionTimeoutMode === 'idle')) {
      setSessionTimeoutMode(sessionMeta.sessionTimeoutMode);
    }
    if (sessionMeta && sessionMeta.sessionExpiresAt !== undefined) {
      setSessionExpiresAt(sessionMeta.sessionExpiresAt || null);
    }

    // Persist only the cryptographic bearer token, never plain user or permissions
    try {
      const storage = rememberMe ? localStorage : sessionStorage;
      storage.setItem(TOKEN_STORAGE_KEY, newToken);
      storage.setItem(
        'nettopology_active_user_v1',
        JSON.stringify({
          username: newUser.username,
          fullName: newUser.fullName,
          email: newUser.email,
          role: policy?.name || newUser.role,
          userType: newUser.userType,
        })
      );

      // Remove obsolete unencrypted user objects if any existed from prior versions
      localStorage.removeItem('nettopology_auth_user_v1');
      sessionStorage.removeItem('nettopology_auth_user_v1');

      if (rememberMe) {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        sessionStorage.removeItem('nettopology_active_user_v1');
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem('nettopology_active_user_v1');
      }
    } catch {}

    // Fetch authoritative database policy & session timeout metadata only if not already provided by login response
    const hasAuthoritativeMeta =
      Boolean(policy) &&
      Boolean(sessionMeta) &&
      typeof sessionMeta?.sessionTimeoutMinutes === 'number';
    if (!hasAuthoritativeMeta) {
      fetch('/api/auth/me?passive=1', {
        headers: { Authorization: `Bearer ${newToken}` },
      })
        .then((res) => res.json())
        .then((data) => {
          if (typeof data?.sessionTimeoutMinutes === 'number') {
            setSessionTimeoutMinutes(data.sessionTimeoutMinutes);
          }
          if (data?.sessionTimeoutMode === 'fixed' || data?.sessionTimeoutMode === 'idle') {
            setSessionTimeoutMode(data.sessionTimeoutMode);
          }
          if (data?.sessionExpiresAt !== undefined) {
            setSessionExpiresAt(data.sessionExpiresAt || null);
          }
          if (!policy && data?.effectivePolicy) {
            setEffectivePolicy(data.effectivePolicy);
            try {
              const storage = rememberMe ? localStorage : sessionStorage;
              storage.setItem(
                'nettopology_active_user_v1',
                JSON.stringify({
                  username: newUser.username,
                  fullName: newUser.fullName,
                  email: newUser.email,
                  role: data.effectivePolicy.name || newUser.role,
                  userType: newUser.userType,
                })
              );
            } catch {}
          }
        })
        .catch(() => {});
    }
  };

  const logout = async () => {
    try {
      const currentToken = token || readStoredToken();

      if (currentToken) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${currentToken}`,
          },
        }).catch(() => {});
      }
    } catch {
      // ignore
    } finally {
      clearManageEngineSdpSessionStore();
      forceClearAuthState();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        effectivePolicy,
        isAuthenticated: !!user && !!token,
        isLoading,
        sessionTimeoutMinutes,
        sessionTimeoutMode,
        sessionExpiresAt,
        login,
        logout,
        checkAuth,
        refreshEffectivePolicy,
        refreshSessionStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
