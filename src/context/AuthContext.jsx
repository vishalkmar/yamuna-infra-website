import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../lib/api';
import { setSession, clearSession } from '../lib/session';

// Holds the logged-in admin. Sign-in is two steps:
//   login(email, password)  → { method: 'email' | 'totp', challenge }
//   verify(challenge, code) → session (httpOnly cookie + in-memory token)
// On mount /admin/auth/me restores the session from the cookie, if any.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/auth/me');
      setSession('admin', { csrfToken: data.data.csrfToken });
      setAdmin(data.data);
    } catch {
      clearSession('admin');
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadMe(); }, [loadMe]);

  // React to 401s raised by the axios interceptor anywhere in the app.
  useEffect(() => {
    const onUnauth = () => setAdmin(null);
    window.addEventListener('admin-unauthorized', onUnauth);
    return () => window.removeEventListener('admin-unauthorized', onUnauth);
  }, []);

  // Step 1: password. Returns which second factor the server wants.
  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/admin/auth/login', { email, password });
    if (data.data.mfaRequired === false) {
      // No second factor turned on: signed in straight away.
      setSession('admin', { token: data.data.token, csrfToken: data.data.csrfToken });
      await loadMe();
    }
    return data.data; // { mfaRequired, method?, challenge? }
  }, [loadMe]);

  // Step 2: the emailed code or the authenticator-app code.
  const verify = useCallback(async (challenge, code, method) => {
    const { data } = await api.post('/admin/auth/verify', { challenge, code, ...(method ? { method } : {}) });
    setSession('admin', { token: data.data.token, csrfToken: data.data.csrfToken });
    await loadMe();
    return data.data.admin;
  }, [loadMe]);

  const sendEmailCode = useCallback(async challenge => {
    await api.post('/admin/auth/login/email-code', { challenge });
  }, []);

  // Logout ends the session on the server too (the token stops working everywhere).
  const logout = useCallback(async () => {
    try { await api.post('/admin/auth/logout'); } catch (_) { /* already gone */ }
    clearSession('admin');
    setAdmin(null);
  }, []);

  return (
    <AuthContext.Provider value={{ admin, loading, login, verify, sendEmailCode, logout, refresh: loadMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
