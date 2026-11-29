import axios from 'axios';
import { attachSession, clearSession } from './session';

// Agent-portal axios instance — a separate auth domain from the admin `api`.
// httpOnly cookie session + in-memory token fallback + CSRF header; nothing in
// localStorage. Own 401 event so admin + agent sessions never collide.
const agentApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 20000,
  withCredentials: true,
});

agentApi.interceptors.request.use(attachSession('agent'));

agentApi.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && !/\/agent\/auth\/login/.test(String(err.config?.url || ''))) {
      clearSession('agent');
      window.dispatchEvent(new Event('agent-unauthorized'));
    }
    return Promise.reject(err);
  },
);

// Re-export the shared message helper so agent pages don't import from two files.
export { apiError } from './api';

export default agentApi;
