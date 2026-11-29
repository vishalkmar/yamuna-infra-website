// In-memory session for the admin and agent portals.
//
// Nothing about the session is written to localStorage / sessionStorage:
//  • the real session lives in an httpOnly cookie set by the API (JS can't read it)
//  • the token returned at login is kept only in this module's memory, as a
//    fallback for browsers that block the cookie — it disappears on reload
//  • the CSRF token (from login and /me) is sent on every state-changing call
const state = {
  admin: { token: null, csrf: null },
  agent: { token: null, csrf: null },
};

export function setSession(kind, { token, csrfToken } = {}) {
  if (token !== undefined) state[kind].token = token || null;
  if (csrfToken !== undefined) state[kind].csrf = csrfToken || null;
}
export function clearSession(kind) {
  state[kind] = { token: null, csrf: null };
}
export function getSession(kind) {
  return state[kind];
}

// One-time cleanup of tokens older builds stored in localStorage.
try {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('agent_token');
} catch (_) { /* storage blocked */ }

const UNSAFE = new Set(['post', 'put', 'patch', 'delete']);

// Axios request interceptor factory for either portal.
export function attachSession(kind) {
  return config => {
    const s = state[kind];
    config.withCredentials = true;
    if (s.token) config.headers.Authorization = `Bearer ${s.token}`;
    if (s.csrf && UNSAFE.has(String(config.method || 'get').toLowerCase())) config.headers['X-CSRF-Token'] = s.csrf;
    return config;
  };
}
