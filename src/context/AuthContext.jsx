import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  api,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client.js';

const AuthContext = createContext(null);

export function getDefaultRouteForRole(role) {
  if (role === 'focal_person' || role === 'trainer') {
    return '/submit';
  }
  // super_admin, admin, support
  return '/dashboard';
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(getStoredToken()));

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // Hydrate authenticated user profile on mount or token change
  useEffect(() => {
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    if (user) {
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);

    api
      .get('/api/v1/auth/me', { signal: controller.signal })
      .then((profile) => {
        setUser(profile);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          clearSession();
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [token, user, clearSession]);

  const login = useCallback(async ({ username, password }) => {
    const data = await api.post(
      '/api/v1/auth/login',
      { username: username.trim().toLowerCase(), password },
      { auth: false }
    );

    const accessToken = data.access_token || data.token;
    if (!accessToken) {
      throw new Error('Authentication succeeded but no token was returned.');
    }

    setStoredToken(accessToken);
    setToken(accessToken);

    if (data.user) {
      setUser(data.user);
      return data.user;
    }

    const profile = await api.get('/api/v1/auth/me');
    setUser(profile);
    return profile;
  }, []);

  const register = useCallback(
    async ({
      username,
      password,
      first_name,
      last_name,
      middle_name = null,
      facility_id = null,
      facility_name = null,
    }) => {
      const payload = {
        username: username.trim().toLowerCase(),
        password,
        first_name: first_name.trim(),
        last_name: last_name.trim(),
        middle_name: middle_name && middle_name.trim() ? middle_name.trim() : null,
        facility_id: facility_id || null,
        facility_name: facility_name && facility_name.trim() ? facility_name.trim() : null,
      };

      return api.post('/api/v1/auth/register', payload, { auth: false });
    },
    []
  );

  const changePassword = useCallback(async ({ current_password, new_password }) => {
    await api.post('/api/v1/auth/change-password', {
      current_password,
      new_password,
    });

    const refreshedProfile = await api.get('/api/v1/auth/me');
    setUser(refreshedProfile);
    return refreshedProfile;
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      register,
      changePassword,
      logout,
    }),
    [token, user, isLoading, login, register, changePassword, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
