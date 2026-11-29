import axios from 'axios';
import { attachSession, clearSession } from './session';

// Shared backend. In dev, Vite proxies /api → :4000.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 20000,
  withCredentials: true,
});

// Session: httpOnly cookie (sent by the browser) + in-memory token fallback +
// CSRF header on writes. Nothing is read from or written to localStorage.
api.interceptors.request.use(attachSession('admin'));

// On an expired/invalid session, clear it and let the app redirect to /login
// (AuthContext listens for this event). Other errors pass through so callers
// can show a toast with the server message.
api.interceptors.response.use(
  res => res,
  err => {
    const url = String(err.config?.url || '');
    if (err.response?.status === 401 && !/\/admin\/auth\/(login|verify)/.test(url)) {
      clearSession('admin');
      window.dispatchEvent(new Event('admin-unauthorized'));
    }
    return Promise.reject(err);
  },
);

// Pull a human-readable message out of an axios error.
export function apiError(err, fallback = 'Something went wrong') {
  return err?.response?.data?.message || err?.message || fallback;
}

export default api;
