import React, { useState } from 'react';
import { useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import { apiError } from '../../lib/api';

// Only same-site paths may be a post-login destination (blocks //evil.com and backslash tricks).
const safeFrom = f => (typeof f === 'string' && f.startsWith('/') && !f.startsWith('//') && !f.includes(String.fromCharCode(92)) ? f : '/dashboard');
const inputCls = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary';

// Two-step admin sign-in: password, then a 6-digit code (emailed to the admin,
// or from their authenticator app when they've turned that on).
export default function Login() {
  const { admin, login, verify, sendEmailCode } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState(null); // { challenge, method }
  const [code, setCode] = useState('');
  const [useEmail, setUseEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  if (admin) return <Navigate to={safeFrom(location.state?.from)} replace />;

  async function onPassword(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await login(email.trim(), password);
      setPassword(''); // don't keep it in memory longer than needed
      if (r.mfaRequired === false) { toast.success('Welcome back!'); navigate(safeFrom(location.state?.from), { replace: true }); return; }
      setStep({ challenge: r.challenge, method: r.method });
      setUseEmail(r.method === 'email');
    } catch (err) {
      toast.error(apiError(err, 'Login failed'));
    } finally {
      setBusy(false);
    }
  }

  async function onCode(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await verify(step.challenge, code.trim(), useEmail ? 'email' : undefined);
      toast.success('Welcome back!');
      navigate(safeFrom(location.state?.from), { replace: true });
    } catch (err) {
      toast.error(apiError(err, 'Verification failed'));
      if (err?.response?.status === 401 && /expired|start again/i.test(apiError(err))) { setStep(null); setCode(''); }
    } finally {
      setBusy(false);
    }
  }

  async function emailInstead() {
    setBusy(true);
    try {
      await sendEmailCode(step.challenge);
      setUseEmail(true);
      setCode('');
      toast.success('A code was sent to your email');
    } catch (err) {
      toast.error(apiError(err, 'Could not send the code'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-slate-100 p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-slate-200 p-7">
        <div className="text-center mb-6">
          <img src="/logo.png" alt="" className="h-16 mx-auto object-contain" onError={e => { e.currentTarget.style.display = 'none'; }} />
          <h1 className="text-xl font-extrabold text-slate-800 mt-2">Shri Yamuna Infra</h1>
          <p className="text-sm text-slate-500">{step ? 'Verify it’s you' : 'Admin Portal — sign in'}</p>
        </div>

        {!step ? (
          <form onSubmit={onPassword} className="space-y-4" autoComplete="on">
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Email</span>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoFocus maxLength={180}
                autoComplete="username" className={inputCls} placeholder="you@company.com" />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Password</span>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required maxLength={200}
                autoComplete="current-password" className={inputCls} placeholder="••••••••" />
            </label>
            <button type="submit" disabled={busy}
              className="w-full bg-brand-primary text-white font-semibold py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition">
              {busy ? 'Checking…' : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={onCode} className="space-y-4">
            <p className="text-sm text-slate-600">
              {useEmail
                ? 'Enter the 6-digit code we sent to your email. It expires in 5 minutes.'
                : 'Enter the 6-digit code from your authenticator app.'}
            </p>
            <input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} autoFocus required
              autoComplete="one-time-code"
              onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className={`${inputCls} text-center text-2xl tracking-[0.5em] font-bold`} placeholder="••••••" />
            <button type="submit" disabled={busy || code.length !== 6}
              className="w-full bg-brand-primary text-white font-semibold py-2.5 rounded-lg hover:opacity-90 disabled:opacity-50 transition">
              {busy ? 'Verifying…' : 'Sign in'}
            </button>
            <div className="flex justify-between text-xs">
              <button type="button" className="text-slate-500 hover:text-slate-700" onClick={() => { setStep(null); setCode(''); }}>← Back</button>
              {step.method === 'totp' && !useEmail && (
                <button type="button" disabled={busy} className="text-brand-primary font-semibold" onClick={emailInstead}>Email me a code instead</button>
              )}
              {useEmail && (
                <button type="button" disabled={busy} className="text-brand-primary font-semibold" onClick={emailInstead}>Resend code</button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
