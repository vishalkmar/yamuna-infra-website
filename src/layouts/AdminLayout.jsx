import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import ModuleTabs, { moduleOf } from '../components/ModuleTabs';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import api, { apiError } from '../lib/api';
import FormModal, { Field, inputClass } from '../components/FormModal';
import SosAlertWatcher from '../components/SosAlertWatcher';
import ChatAlertWatcher, { useChatUnread } from '../components/ChatAlertWatcher';
import LiveBell from '../components/LiveBell';
import TwoStepModal from '../components/TwoStepModal';
import { setSession } from '../lib/session';

// Sidebar — most important modules first (in this order), then the
// Services group, then everything else. Groups open as a dropdown and stay
// open while one of their pages is active. `roles` (optional) restricts
// visibility; absent = visible to all admin roles.
const L = (path, label, icon, extra = {}) => ({ path, label, icon, ...extra });
export const NAV = [
  L('/dashboard', 'Dashboard', '📊'),
  L('/users', 'Users & Residents', '👥'),
  L('/payment-plan/bookings', 'Property & Bookings', '🏘️'),
  L('/payment-plan/dashboard', 'Payments & Transactions', '💳', { match: '/payment-plan' }),
  L('/dockets', 'Booking Dockets', '📘'),
  L('/site', 'Site Overview', '🗺️'),
  L('/support-chat', 'Chat Support', '💬', { badge: 'chat' }),
  L('/ai', 'AI & RAG System', '🤖'),
  { group: 'broadcast', label: 'Broadcast & Notifications', icon: '📣', children: [
    L('/notifications', 'Broadcast Notifications', '🔔'),
    L('/communications', 'Communications & Vouchers', '📨'),
  ] },
  { group: 'services', label: 'Services', icon: '🛎️', children: [
    L('/services/dashboard', 'Services & Providers', '🧹', { match: '/services' }),
    L('/food/dashboard', 'Food Ordering', '🍽️', { match: '/food' }),
    L('/healthcare/dashboard', 'Doctors & Healthcare', '🩺', { match: '/healthcare' }),
    L('/mobility/dashboard', 'Mobility Aids', '🦽', { match: '/mobility' }),
    L('/wellness/dashboard', 'Wellness & Spiritual', '🧘', { match: '/wellness' }),
    L('/temples/dashboard', 'Temple Directory', '🛕', { match: '/temples' }),
    L('/transport/dashboard', 'Transport (Cabs)', '🚕', { match: '/transport' }),
    L('/amenities/dashboard', 'Amenities & Clubhouse', '🎯', { match: '/amenities' }),
    L('/community', 'Community & Visitors', '📢'),
    L('/rewards', 'Rewards & Projects', '🎁'),
  ] },
  { divider: 'More' },
  L('/construction', 'Construction System', '🏗️'),
  L('/sos', 'SOS & Emergency', '🆘'),
  L('/agents/inventory', 'Inventory', '🏢'),
  { group: 'ams', label: 'Agents (AMS)', icon: '🤝', children: [
    L('/agents/dashboard', 'AMS Overview', '📊'),
    L('/agents', 'Agents (CRM)', '🤝'),
    L('/agents/leads', 'Leads / CRM', '📇'),
    L('/agents/pipeline', 'Pipeline', '🧭'),
    L('/agents/visits', 'Site Visits', '📅'),
    L('/agents/bookings', 'Agent Bookings', '🧾'),
    L('/agents/commission', 'Commission', '💰', { roles: ['superadmin', 'manager'] }),
    L('/agents/payouts', 'Payouts', '🏦', { roles: ['superadmin', 'manager'] }),
    L('/agents/targets', 'Targets', '🎯', { roles: ['superadmin', 'manager'] }),
    L('/agents/leaderboard', 'Leaderboard', '🏆'),
    L('/agents/analytics', 'Agent Analytics', '📈', { roles: ['superadmin', 'manager'] }),
    L('/agents/notify', 'Agent Broadcasts', '📣'),
    L('/agents/collateral', 'Collateral', '📁'),
    L('/agents/training', 'Training', '🎓'),
    L('/agents/news', 'Agent News', '📰'),
    L('/agents/support', 'Agent Support', '🎫'),
    L('/agents/templates', 'Msg Templates', '💬'),
    L('/agents/bi', 'BI Dashboard', '📉', { roles: ['superadmin', 'manager'] }),
    L('/agents/settings', 'AMS Settings', '⚙️', { roles: ['superadmin', 'manager'] }),
  ] },
  L('/media', 'Media Library', '🖼️'),
  L('/settings', 'App Settings', '⚙️'),
  L('/audit', 'Audit & Admins', '🛡️', { roles: ['superadmin'] }),
];
// Flat list of every page (used for placeholder routes in App.jsx).
export const MODULES = NAV.flatMap(n => (n.children ? n.children : n.path ? [n] : []));

const allowed = role => m => !m.roles || m.roles.includes(role);

function Sidebar({ role }) {
  const chatUnread = useChatUnread();
  const { pathname } = useLocation();
  const currentModule = moduleOf(pathname);
  const can = allowed(role);
  const links = MODULES.filter(can);
  const isActive = m => (m.match
    ? currentModule === m.match && !links.some(o => o !== m && o.path === pathname)
    : pathname === m.path || (m.path !== '/agents' && pathname.startsWith(`${m.path}/`)));
  const [open, setOpen] = useState(() => {
    try { return JSON.parse(localStorage.getItem('nav_open') || '{}'); } catch (_) { return {}; }
  });
  const toggle = g => setOpen(o => { const n = { ...o, [g]: !o[g] }; localStorage.setItem('nav_open', JSON.stringify(n)); return n; });

  const Item = ({ m, child }) => (
    <NavLink
      to={m.path}
      className={() => `flex items-center gap-3 ${child ? 'pl-9 pr-3 py-2 text-[13px]' : 'px-3 py-2.5 text-sm'} rounded-lg mb-0.5 transition ${
        isActive(m) ? 'bg-brand-primary text-white font-semibold shadow-sm' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}
    >
      <span className="w-5 text-center shrink-0">{m.icon}</span>
      <span className="flex-1 truncate">{m.label}</span>
      {m.badge === 'chat' && chatUnread > 0 && <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[11px] font-bold grid place-items-center">{chatUnread}</span>}
    </NavLink>
  );

  return (
    <aside className="w-64 shrink-0 bg-brand-dark text-slate-200 h-screen sticky top-0 overflow-y-auto">
      <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
        <img src="/logo.png" alt="" className="w-10 h-10 rounded-lg object-contain bg-white/90 p-0.5" onError={e => { e.currentTarget.style.display = 'none'; }} />
        <div>
          <div className="text-lg font-extrabold text-white leading-tight">Shri Yamuna Infra</div>
          <div className="text-xs text-slate-400">Admin Portal</div>
        </div>
      </div>
      <nav className="p-2 pb-8">
        {NAV.map((n, i) => {
          if (n.divider) return <div key={`d${i}`} className="mt-4 mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">{n.divider}</div>;
          if (!n.children) return can(n) ? <Item key={n.path} m={n} /> : null;
          const kids = n.children.filter(can);
          if (!kids.length) return null;
          const activeKid = kids.some(isActive);
          const expanded = open[n.group] ?? activeKid;
          return (
            <div key={n.group} className="mb-0.5">
              <button type="button" onClick={() => toggle(n.group)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${activeKid ? 'text-white font-semibold bg-white/5' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}>
                <span className="w-5 text-center shrink-0">{n.icon}</span>
                <span className="flex-1 text-left truncate">{n.label}</span>
                <span className={`text-[10px] text-slate-400 transition-transform ${expanded ? 'rotate-90' : ''}`}>▶</span>
              </button>
              {expanded && <div className="mt-0.5">{kids.map(m => <Item key={m.path} m={m} child />)}</div>}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

function ChangePasswordModal({ open, onClose }) {
  const toast = useToast();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (newPassword !== confirm) { toast.error('New passwords do not match'); return; }
    if (newPassword.length < 10) { toast.error('New password must be at least 10 characters'); return; }
    setBusy(true);
    try {
      const { data } = await api.post('/admin/auth/change-password', { currentPassword, newPassword });
      // The old session ended; the response carries the new one.
      setSession('admin', { token: data.data.token, csrfToken: data.data.csrfToken });
      toast.success('Password changed — other devices were signed out');
      setCurrent(''); setNew(''); setConfirm('');
      onClose();
    } catch (e) {
      toast.error(apiError(e, 'Could not change password'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormModal open={open} title="Change password" onClose={onClose} onSubmit={submit} submitting={busy} submitLabel="Update password">
      <Field label="Current password" required>
        <input type="password" className={inputClass} value={currentPassword} onChange={e => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" hint="At least 10 characters" required>
        <input type="password" className={inputClass} value={newPassword} onChange={e => setNew(e.target.value)} />
      </Field>
      <Field label="Confirm new password" required>
        <input type="password" className={inputClass} value={confirm} onChange={e => setConfirm(e.target.value)} />
      </Field>
    </FormModal>
  );
}

function Topbar({ admin, onLogout }) {
  const { refresh } = useAuth();
  const [menu, setMenu] = useState(false);
  const [pwd, setPwd] = useState(false);
  const [mfa, setMfa] = useState(false);
  const initial = (admin?.name || admin?.email || 'A').charAt(0).toUpperCase();
  return (
    <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 sticky top-0 z-20">
      <h1 className="font-bold text-slate-700">Admin Portal</h1>
      <div className="flex items-center gap-2">
      <LiveBell />
      <div className="relative">
        <button onClick={() => setMenu(v => !v)} className="flex items-center gap-2 text-sm">
          <span className="text-slate-600 hidden sm:block">{admin?.name}</span>
          <span className="text-[11px] uppercase tracking-wide bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded hidden sm:block">{admin?.role}</span>
          <span className="w-8 h-8 rounded-full bg-brand-primary text-white grid place-items-center font-semibold">{initial}</span>
        </button>
        {menu && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
            <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-lg border border-slate-200 py-1 z-20 text-sm">
              <div className="px-4 py-2 border-b border-slate-100">
                <div className="font-semibold text-slate-700 truncate">{admin?.name}</div>
                <div className="text-slate-400 truncate">{admin?.email}</div>
              </div>
              <button onClick={() => { setMenu(false); setPwd(true); }} className="w-full text-left px-4 py-2 hover:bg-slate-50">🔑 Change password</button>
              <button onClick={() => { setMenu(false); setMfa(true); }} className="w-full text-left px-4 py-2 hover:bg-slate-50">🔐 Two-step verification</button>
              <button onClick={onLogout} className="w-full text-left px-4 py-2 hover:bg-slate-50 text-rose-600">↩ Logout</button>
            </div>
          </>
        )}
      </div>
      </div>
      <ChangePasswordModal open={pwd} onClose={() => setPwd(false)} />
      <TwoStepModal open={mfa} onClose={() => setMfa(false)} admin={admin} onChanged={refresh} />
    </header>
  );
}

export default function AdminLayout() {
  const { admin, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  async function onLogout() {
    await logout();
    toast.info('Logged out');
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar role={admin?.role} />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar admin={admin} onLogout={onLogout} />
        <main className="p-6 flex-1">
          <ModuleTabs />
          <Outlet />
        </main>
      </div>
      {/* Reception SOS watcher — shows a blinking danger popup on any page. */}
      <SosAlertWatcher />
      <ChatAlertWatcher />
    </div>
  );
}
