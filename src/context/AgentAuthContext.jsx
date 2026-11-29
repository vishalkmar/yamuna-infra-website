import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import agentApi from '../lib/agentApi';
import { setSession, clearSession } from '../lib/session';

// Holds the logged-in agent + login/logout. Mirrors AuthContext (admin) but for
// the agent auth domain (own token + /agent/auth/* endpoints). On mount, if a
// token exists it validates via /agent/auth/me so a refresh keeps the session.
const AgentAuthContext = createContext(null);

export function AgentAuthProvider({ children }) {
  const [agent, setAgent] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    try {
      const { data } = await agentApi.get('/agent/auth/me');
      setSession('agent', { csrfToken: data.data.csrfToken });
      setAgent(data.data);
    } catch {
      clearSession('agent');
      setAgent(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadMe(); }, [loadMe]);

  useEffect(() => {
    const onUnauth = () => setAgent(null);
    window.addEventListener('agent-unauthorized', onUnauth);
    return () => window.removeEventListener('agent-unauthorized', onUnauth);
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await agentApi.post('/agent/auth/login', { email, password });
    setSession('agent', { token: data.data.token, csrfToken: data.data.csrfToken });
    // login returns a slim agent; pull the full profile for the layout/menu.
    await loadMe();
    return data.data.agent;
  }, [loadMe]);

  const logout = useCallback(async () => {
    try { await agentApi.post('/agent/auth/logout'); } catch (_) { /* already gone */ }
    clearSession('agent');
    setAgent(null);
  }, []);

  return (
    <AgentAuthContext.Provider value={{ agent, loading, login, logout, refresh: loadMe }}>
      {children}
    </AgentAuthContext.Provider>
  );
}

export function useAgentAuth() {
  const ctx = useContext(AgentAuthContext);
  if (!ctx) throw new Error('useAgentAuth must be used within <AgentAuthProvider>');
  return ctx;
}
