import React, { useEffect, useState } from 'react';
import api, { apiError } from '../lib/api';
import { useToast } from './Toast';

// Two-step verification settings for the signed-in admin.
// Sign-in always needs a second factor: an emailed code by default, or an
// authenticator app (Google Authenticator, Microsoft Authenticator, Authy…)
// once turned on. Turning the app ON or OFF first needs a code sent to the
// admin's own email, so nobody else can change it.
const box = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-center tracking-[0.4em] font-bold';
const digits = v => v.replace(/\D/g, '').slice(0, 6);

export default function TwoStepModal({ open, onClose, admin, onChanged }) {
  const toast = useToast();
  const [stage, setStage] = useState('idle'); // idle | emailSent | scan | disableSent
  const [emailCode, setEmailCode] = useState('');
  const [appCode, setAppCode] = useState('');
  const [setup, setSetup] = useState(null); // { secret, otpauthUrl }
  const [busy, setBusy] = useState(false);
  const enabled = Boolean(admin?.totpEnabled);

  useEffect(() => { if (!open) { setStage('idle'); setEmailCode(''); setAppCode(''); setSetup(null); } }, [open]);
  if (!open) return null;

  const run = async fn => { setBusy(true); try { await fn(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); } };

  const sendCode = purpose => run(async () => {
    await api.post('/admin/auth/mfa/email-code', { purpose });
    toast.success('A code was sent to your email');
    setStage(purpose === 'totp-enable' ? 'emailSent' : 'disableSent');
  });
  const startSetup = () => run(async () => {
    const { data } = await api.post('/admin/auth/mfa/totp/setup', { emailCode });
    setSetup(data.data); setStage('scan'); setEmailCode('');
  });
  const confirm = () => run(async () => {
    await api.post('/admin/auth/mfa/totp/confirm', { code: appCode });
    toast.success('Authenticator app turned on');
    onChanged?.(); onClose();
  });
  const disable = () => run(async () => {
    await api.post('/admin/auth/mfa/totp/disable', { emailCode, code: appCode });
    toast.success('Authenticator app turned off — sign-in codes will come by email');
    onChanged?.(); onClose();
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6 space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-bold text-slate-800">🔐 Two-step verification</h2>
            <p className="text-xs text-slate-500 mt-1">
              Status: {enabled ? <b className="text-emerald-600">Authenticator app</b> : <b className="text-slate-700">Email code</b>} · codes go to {admin?.email}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        {!enabled && stage === 'idle' && (
          <>
            <p className="text-sm text-slate-600">Use an authenticator app instead of email codes. We’ll first send a code to your email to confirm it’s you.</p>
            <button disabled={busy} onClick={() => sendCode('totp-enable')} className="w-full bg-brand-primary text-white font-semibold py-2 rounded-lg disabled:opacity-50">Turn on authenticator app</button>
          </>
        )}

        {stage === 'emailSent' && (
          <>
            <p className="text-sm text-slate-600">Enter the 6-digit code sent to your email.</p>
            <input className={box} inputMode="numeric" value={emailCode} onChange={e => setEmailCode(digits(e.target.value))} autoFocus />
            <button disabled={busy || emailCode.length !== 6} onClick={startSetup} className="w-full bg-brand-primary text-white font-semibold py-2 rounded-lg disabled:opacity-50">Continue</button>
          </>
        )}

        {stage === 'scan' && setup && (
          <>
            <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
              <li>Open your authenticator app → <b>Add account</b> → <b>Enter a setup key</b>.</li>
              <li>Account: <b>Yamuna Infra Admin</b>, key type <b>Time based</b>.</li>
              <li>Key:</li>
            </ol>
            <div className="font-mono text-sm bg-slate-100 rounded-lg p-3 break-all select-all text-center">
              {setup.secret.match(/.{1,4}/g).join(' ')}
            </div>
            <a href={setup.otpauthUrl} className="block text-center text-xs text-brand-primary">Open in authenticator app (on this device)</a>
            <p className="text-sm text-slate-600">Then enter the 6-digit code the app shows:</p>
            <input className={box} inputMode="numeric" value={appCode} onChange={e => setAppCode(digits(e.target.value))} />
            <button disabled={busy || appCode.length !== 6} onClick={confirm} className="w-full bg-emerald-600 text-white font-semibold py-2 rounded-lg disabled:opacity-50">Turn on</button>
          </>
        )}

        {enabled && stage === 'idle' && (
          <>
            <p className="text-sm text-slate-600">Turning the app off means sign-in codes come by email again. You’ll need a code from your email <b>and</b> one from the app.</p>
            <button disabled={busy} onClick={() => sendCode('totp-disable')} className="w-full bg-rose-600 text-white font-semibold py-2 rounded-lg disabled:opacity-50">Turn off authenticator app</button>
          </>
        )}

        {stage === 'disableSent' && (
          <>
            <label className="block text-sm text-slate-600">Code from your email
              <input className={`${box} mt-1`} inputMode="numeric" value={emailCode} onChange={e => setEmailCode(digits(e.target.value))} autoFocus />
            </label>
            <label className="block text-sm text-slate-600">Code from your authenticator app
              <input className={`${box} mt-1`} inputMode="numeric" value={appCode} onChange={e => setAppCode(digits(e.target.value))} />
            </label>
            <button disabled={busy || emailCode.length !== 6 || appCode.length !== 6} onClick={disable} className="w-full bg-rose-600 text-white font-semibold py-2 rounded-lg disabled:opacity-50">Turn off</button>
          </>
        )}
      </div>
    </div>
  );
}
