import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { apiError } from '../../lib/api';
import { useToast } from '../../components/Toast';
import { fmtDateTime } from '../../lib/format';
import { onActivity, eventMeta } from '../../lib/live';

// Command center — the whole system at a glance, in the same order as the
// sidebar: money first, what needs attention, then every module with its key
// numbers and a direct link.
const inr = v => '₹' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
function compact(v) {
  const x = Number(v || 0);
  if (x >= 1e7) return `₹${(x / 1e7).toFixed(2)} Cr`;
  if (x >= 1e5) return `₹${(x / 1e5).toFixed(2)} L`;
  if (x >= 1e3) return `₹${(x / 1e3).toFixed(1)}K`;
  return inr(x);
}
const shortDate = d => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—');
function greeting() {
  const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function Alert({ tone, icon, label, value, onClick }) {
  const tones = {
    red: 'bg-rose-50 border-rose-200 text-rose-700', amber: 'bg-amber-50 border-amber-200 text-amber-800',
    blue: 'bg-sky-50 border-sky-200 text-sky-800', green: 'bg-emerald-50 border-emerald-200 text-emerald-700', slate: 'bg-slate-50 border-slate-200 text-slate-500',
  };
  return (
    <button onClick={onClick} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition hover:shadow-md hover:-translate-y-0.5 ${tones[tone]}`}>
      <span className="text-2xl">{icon}</span>
      <span className="min-w-0">
        <span className="block text-lg font-extrabold leading-tight">{value}</span>
        <span className="block text-xs font-semibold opacity-80 leading-snug">{label}</span>
      </span>
    </button>
  );
}

function Module({ n, icon, title, accent, stats, to, onOpen, extra }) {
  return (
    <button onClick={() => onOpen(to)} className="group text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-brand-primary/50 hover:shadow-lg transition flex flex-col">
      <div className="flex items-center gap-3">
        <span className={`w-11 h-11 rounded-xl grid place-items-center text-xl ${accent}`}>{icon}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-[10px] font-bold text-slate-400 tracking-wider">{String(n).padStart(2, '0')}</span>
          <span className="block font-bold text-slate-800 truncate">{title}</span>
        </span>
        <span className="text-slate-300 group-hover:text-brand-primary transition text-lg">→</span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2 mt-4">
        {stats.map(([label, value, tone]) => (
          <div key={label}>
            <div className={`text-lg font-extrabold leading-tight ${tone === 'red' ? 'text-rose-600' : tone === 'green' ? 'text-emerald-600' : tone === 'amber' ? 'text-amber-600' : 'text-slate-800'}`}>{value}</div>
            <div className="text-[11px] text-slate-500">{label}</div>
          </div>
        ))}
      </div>
      {extra}
    </button>
  );
}

function fromOverview(o) {
  const z = { scheduled: 0, collected: 0, outstanding: 0, collectionPct: 0, collectedThisMonth: 0, paymentsThisMonth: 0, overdueAmount: 0, overdueCount: 0, overdueResidents: 0, due7Amount: 0, due7Count: 0 };
  return {
    partial: true,
    residents: { total: o.residents || 0, active: o.activeResidents || 0, new30: o.newResidents || 0, kycPending: o.kycPending || 0 },
    property: { properties: 0, owners: 0, installments: 0, paidInstallments: 0 }, money: z,
    dockets: { docs: 0, withDocket: 0, owners: 0, missing: 0 }, site: { projects: 0, posts30: 0, media: 0 },
    support: { unread: 0, chats: 0, today: 0 }, sos: { open: o.openSos || 0, last30: 0 }, ai: { questions7: 0, users7: 0, sources: 0 },
    comms: { today: 0, emails30: 0, failed30: 0 },
    services: { providers: o.providers || 0, doctors: o.doctors || 0, categories: 0, appCollected30: o.revenue || 0, appPaid30: 0, appFailed30: 0, bookings30: [], bookingsTotal30: (o.ordersInRange || 0) + (o.ridesInRange || 0) },
    upcoming: [], latestPaid: [], activity: [],
  };
}

export default function Dashboard() {
  const navigate = useNavigate();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [feed, setFeed] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let data;
      try {
        ({ data } = await api.get('/admin/stats/command-center', { timeout: 60000 }));
      } catch (e) {
        if (e?.response?.status !== 404) throw e;
        // Backend not updated yet → build what we can from the older endpoint.
        const o = (await api.get('/admin/stats/overview', { params: { range: '30d' } })).data.data;
        data = { data: fromOverview(o) };
      }
      setD(data.data); setFeed(data.data.activity || []);
    } catch (e) { toast.error(apiError(e, 'Could not load dashboard')); } finally { setLoading(false); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  // live activity
  useEffect(() => onActivity(r => setFeed(prev => [{ id: r.id, event: r.event, title: r.title, amount: r.amount, createdAt: r.createdAt, userId: r.userId, userName: r.userName }, ...prev.filter(x => x.id !== r.id)].slice(0, 8))), []);

  if (loading && !d) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-44 rounded-2xl bg-slate-200" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">{[...Array(6)].map((_, i) => <div key={i} className="h-16 rounded-xl bg-slate-200" />)}</div>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{[...Array(6)].map((_, i) => <div key={i} className="h-36 rounded-2xl bg-slate-200" />)}</div>
      </div>
    );
  }
  if (!d) return <div className="text-slate-400">No data.</div>;
  const m = d.money;
  const go = to => navigate(to);
  const docketPct = d.dockets.owners ? Math.round((d.dockets.withDocket / d.dockets.owners) * 100) : 0;

  return (
    <div className="space-y-6">
      {d.partial && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Showing basic numbers only — deploy the latest backend to see the full command center (money, dues, dockets, chat, AI…).
        </div>
      )}
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl text-white p-6 md:p-7 shadow-lg"
        style={{ background: 'linear-gradient(135deg, #0F2557 0%, #1E3A78 55%, #2B4D93 100%)' }}>
        <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-white/5" />
        <div className="absolute right-24 -bottom-24 w-64 h-64 rounded-full bg-amber-300/10" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-sm text-blue-200">{greeting()} 🙏 · {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
            <h2 className="text-2xl md:text-3xl font-extrabold mt-1">Shri Yamuna Infra — Command Center</h2>
            <div className="text-blue-200 text-sm mt-1">{d.residents.total} residents · {d.property.properties} properties · {d.services.bookingsTotal30} service bookings in 30 days</div>
          </div>
          <button onClick={load} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-sm font-semibold">↻ Refresh</button>
        </div>
        <div className="relative grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          {[
            ['Collected (all time)', compact(m.collected), 'text-emerald-300'],
            ['Outstanding', compact(m.outstanding), 'text-white'],
            ['Collected this month', compact(m.collectedThisMonth), 'text-amber-200', `${m.paymentsThisMonth} payments`],
            ['Overdue', compact(m.overdueAmount), 'text-rose-300', `${m.overdueCount} installments · ${m.overdueResidents} residents`],
          ].map(([label, value, color, sub]) => (
            <div key={label} className="rounded-xl bg-white/10 backdrop-blur px-4 py-3">
              <div className="text-xs text-blue-200">{label}</div>
              <div className={`text-2xl font-extrabold mt-0.5 ${color}`}>{value}</div>
              {sub && <div className="text-[11px] text-blue-200 mt-0.5">{sub}</div>}
            </div>
          ))}
        </div>
        <div className="relative mt-5">
          <div className="flex justify-between text-xs text-blue-200 mb-1.5">
            <span>Collection progress · {compact(m.collected)} of {compact(m.scheduled)}</span>
            <span className="font-bold text-white">{m.collectionPct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300" style={{ width: `${Math.min(100, m.collectionPct)}%` }} />
          </div>
        </div>
      </section>

      {/* Needs attention */}
      <section>
        <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">Needs attention</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <Alert tone={m.overdueResidents ? 'red' : 'green'} icon="⚠️" value={m.overdueResidents} label="Residents overdue" onClick={() => go('/payment-plan/dashboard')} />
          <Alert tone={m.due7Count ? 'amber' : 'slate'} icon="⏰" value={`${m.due7Count} · ${compact(m.due7Amount)}`} label="Due in next 7 days" onClick={() => go('/payment-plan/dashboard')} />
          <Alert tone={d.support.unread ? 'blue' : 'slate'} icon="💬" value={d.support.unread} label={`Unread chat (${d.support.chats} residents)`} onClick={() => go('/support-chat')} />
          <Alert tone={d.sos.open ? 'red' : 'green'} icon="🆘" value={d.sos.open} label="Open SOS" onClick={() => go('/sos')} />
          <Alert tone={d.dockets.missing ? 'amber' : 'green'} icon="📘" value={d.dockets.missing} label="Owners without docket" onClick={() => go('/dockets')} />
          <Alert tone={d.comms.failed30 ? 'red' : 'slate'} icon="✉️" value={d.comms.failed30} label="Emails failed (30 d)" onClick={() => go('/communications')} />
        </div>
      </section>

      {/* Modules (sidebar order) */}
      <section>
        <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">Modules</h3>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          <Module n={2} icon="👥" accent="bg-indigo-50" title="Users & Residents" to="/users" onOpen={go}
            stats={[['Residents', d.residents.total], ['Active', d.residents.active, 'green'], ['New (30 d)', d.residents.new30], ['KYC pending', d.residents.kycPending, d.residents.kycPending ? 'amber' : '']]} />
          <Module n={3} icon="🏘️" accent="bg-emerald-50" title="Property & Bookings" to="/payment-plan/bookings" onOpen={go}
            stats={[['Properties', d.property.properties], ['Owners', d.property.owners], ['Agreement value', compact(m.scheduled)], ['Installments paid', `${d.property.paidInstallments}/${d.property.installments}`]]} />
          <Module n={4} icon="💳" accent="bg-sky-50" title="Payments & Transactions" to="/payment-plan/dashboard" onOpen={go}
            stats={[['Collected', compact(m.collected), 'green'], ['Outstanding', compact(m.outstanding)], ['This month', compact(m.collectedThisMonth), 'green'], ['Overdue', compact(m.overdueAmount), m.overdueAmount ? 'red' : '']]} />
          <Module n={5} icon="📘" accent="bg-blue-50" title="Booking Dockets" to="/dockets" onOpen={go}
            stats={[['Documents', d.dockets.docs], ['Coverage', `${docketPct}%`, docketPct >= 90 ? 'green' : 'amber'], ['With docket', d.dockets.withDocket], ['Missing', d.dockets.missing, d.dockets.missing ? 'amber' : '']]}
            extra={<div className="h-1.5 rounded-full bg-slate-100 mt-3 overflow-hidden"><div className="h-full bg-blue-500" style={{ width: `${docketPct}%` }} /></div>} />
          <Module n={6} icon="🗺️" accent="bg-amber-50" title="Site Overview" to="/site" onOpen={go}
            stats={[['Projects', d.site.projects], ['Posts (30 d)', d.site.posts30], ['Photos & videos', d.site.media], ['', '']]} />
          <Module n={7} icon="💬" accent="bg-teal-50" title="Chat Support" to="/support-chat" onOpen={go}
            stats={[['Unread messages', d.support.unread, d.support.unread ? 'red' : ''], ['Waiting residents', d.support.chats], ['Messages today', d.support.today], ['', '']]} />
          <Module n={8} icon="🤖" accent="bg-violet-50" title="AI & RAG System" to="/ai" onOpen={go}
            stats={[['Questions (7 d)', d.ai.questions7], ['Residents using it', d.ai.users7], ['Knowledge sources', d.ai.sources], ['', '']]} />
          <Module n={9} icon="📣" accent="bg-rose-50" title="Broadcast & Notifications" to="/communications" onOpen={go}
            stats={[['Sent today', d.comms.today], ['Emails (30 d)', d.comms.emails30, 'green'], ['Email failures', d.comms.failed30, d.comms.failed30 ? 'red' : ''], ['', '']]} />
          <Module n={10} icon="🛎️" accent="bg-orange-50" title="Services" to="/services/dashboard" onOpen={go}
            stats={[['Bookings (30 d)', d.services.bookingsTotal30], ['App payments (30 d)', compact(d.services.appCollected30), 'green'], ['Providers', d.services.providers], ['Doctors', d.services.doctors]]}
            extra={d.services.bookings30.some(b => b.count) ? (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {d.services.bookings30.filter(b => b.count).map(b => <span key={b.label} className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{b.label} {b.count}</span>)}
              </div>
            ) : null} />
        </div>
      </section>

      {/* Lists */}
      <section className="grid lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-slate-800">⏰ Due in next 7 days</h3>
            <button onClick={() => go('/payment-plan/dashboard')} className="text-xs font-semibold text-brand-primary hover:underline">All →</button>
          </div>
          {d.upcoming.length === 0 ? <p className="text-sm text-slate-400 py-4">Nothing due this week.</p> : (
            <ul className="divide-y divide-slate-100">
              {d.upcoming.map(u => (
                <li key={u.id} className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 -mx-2 px-2 rounded-lg" onClick={() => go(`/users/${u.userId}?tab=payments`)}>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-800 truncate">{u.name || `#${u.userId}`}</span>
                    <span className="block text-xs text-slate-500 truncate">{u.label} · {[u.project, u.flatNo].filter(Boolean).join(' ')}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-sm font-bold text-slate-800">{inr(u.amount)}</span>
                    <span className="block text-[11px] text-amber-600 font-semibold">{shortDate(u.dueDate)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-slate-800">✅ Latest payments received</h3>
            <button onClick={() => go('/payment-plan/dashboard')} className="text-xs font-semibold text-brand-primary hover:underline">All →</button>
          </div>
          {d.latestPaid.length === 0 ? <p className="text-sm text-slate-400 py-4">No payments yet.</p> : (
            <ul className="divide-y divide-slate-100">
              {d.latestPaid.map(p => (
                <li key={p.id} className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 -mx-2 px-2 rounded-lg" onClick={() => go(`/users/${p.userId}?tab=history`)}>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-800 truncate">{p.name || `#${p.userId}`}</span>
                    <span className="block text-xs text-slate-500 truncate">{p.label} · {p.source === 'online' ? 'App (online)' : 'Office'}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-sm font-bold text-emerald-600">{inr(p.amount)}</span>
                    <span className="block text-[11px] text-slate-400">{shortDate(p.paidAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-slate-800 flex items-center gap-2">⚡ Live activity <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /></h3>
            <button onClick={() => go('/communications')} className="text-xs font-semibold text-brand-primary hover:underline">All →</button>
          </div>
          {feed.length === 0 ? <p className="text-sm text-slate-400 py-4">Nothing yet.</p> : (
            <ul className="divide-y divide-slate-100">
              {feed.map(a => {
                const em = eventMeta(a.event);
                return (
                  <li key={a.id} className="py-2.5 flex items-start gap-2 cursor-pointer hover:bg-slate-50 -mx-2 px-2 rounded-lg" onClick={() => go(a.userId ? `/users/${a.userId}?tab=comms` : '/communications')}>
                    <span className="text-lg">{em.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-800 truncate">{a.title}</span>
                      <span className="block text-xs text-slate-500 truncate">{a.userName || 'All residents'}{a.amount != null ? ` · ${inr(a.amount)}` : ''} · {fmtDateTime(a.createdAt)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
