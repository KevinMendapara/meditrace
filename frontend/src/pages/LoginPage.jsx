import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  HeartPulse,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Truck,
  WifiOff,
} from 'lucide-react';
import { api, setToken } from '../lib/api';

const ROLE_OPTIONS = [
  { id: 'consumer', label: 'Consumer', email: 'consumer@meditrace.demo', icon: HeartPulse },
  { id: 'retailer', label: 'Retailer', email: 'retailer@meditrace.demo', icon: ShoppingBag },
  { id: 'wholesaler', label: 'Wholesaler', email: 'wholesaler@meditrace.demo', icon: Truck },
  { id: 'manufacturer', label: 'Manufacturer', email: 'manufacturer@meditrace.demo', icon: Building2 },
  { id: 'admin', label: 'Super Admin', email: 'admin@meditrace.demo', icon: Shield },
];

export function LoginPage({ onLogin, onEnterOfflineGuest }) {
  const [role, setRole] = useState('consumer');
  const [email, setEmail] = useState('consumer@meditrace.demo');
  const [password, setPassword] = useState('demo123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const pickRole = (opt) => {
    setRole(opt.id);
    setEmail(opt.email);
    setPassword('demo123');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.login(email, password, role);
      setToken(res.access_token);
      localStorage.setItem('meditrace_user', JSON.stringify(res.user));
      onLogin(res.user);
    } catch (err) {
      const demoMatch = ROLE_OPTIONS.find((o) => o.email.toLowerCase() === email.trim().toLowerCase() && o.id === role);
      if (demoMatch && password === 'demo123' && !err.status) {
        const offlineUser = {
          id: 0,
          full_name: `${demoMatch.label} (Static Demo)`,
          email: demoMatch.email,
          role: demoMatch.id,
          offlineGuest: true,
        };
        localStorage.setItem('meditrace_user', JSON.stringify(offlineUser));
        onLogin(offlineUser);
        return;
      }
      setError(err.message || 'Could not sign in. Check backend server or try offline mode.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-2">
      {/* Left brand hero */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-[#102D32] px-8 py-10 text-white lg:px-14 lg:py-14">
        <div className="pointer-events-none absolute -bottom-32 -right-32 h-[420px] w-[420px] rounded-full border border-white/10 shadow-[0_0_0_48px_rgba(255,255,255,0.03),0_0_0_96px_rgba(255,255,255,0.02)]" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#087F78] shadow-sm">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">MediTrace</div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-200/75">
              Supply Chain Verification
            </div>
          </div>
        </div>

        <div className="relative z-10 my-12 max-w-md lg:my-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-400/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-teal-200">
            INCURSION 2027 · TRACK FH-2 HEALTH
          </span>
          <h1 className="mt-5 text-3xl font-extrabold leading-[1.15] tracking-tight text-white sm:text-5xl">
            Last-mile recall &amp; batch trust, even offline.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-teal-100/80">
            Verify strips against extracted CDSCO NSQ &amp; spurious drug alert PDFs, Ed25519-signed package identifiers, and end-to-end supply chain records.
          </p>
          <div className="mt-7 space-y-2.5 text-xs text-teal-100/90">
            <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>QR verification alone never proves physical medicine authenticity or safety.</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <WifiOff className="h-4 w-4 shrink-0 text-teal-300" />
              <span>Airplane-mode batch verification powered by IndexedDB &amp; local Tesseract OCR.</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-[11px] text-teal-200/60">
          Team Legion of Latveria · Demo accounts &amp; fictional supply chain seed clearly labelled.
        </div>
      </section>

      {/* Right login form */}
      <section className="flex items-center justify-center bg-[#F5F7FA] px-6 py-12 lg:bg-white lg:px-14">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-card lg:border-0 lg:p-0 lg:shadow-none">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#087F78]">Welcome back</div>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A]">Sign in to MediTrace</h2>
          <p className="mt-1 text-xs text-slate-500">Select a workspace role to load its dashboard and demo credentials.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-700">Workspace Role</label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ROLE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = role === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => pickRole(opt)}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                        active
                          ? 'border-[#087F78] bg-[#EEF9F8] text-[#087F78]'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-[#087F78] focus:ring-2 focus:ring-[#087F78]/15"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-[#087F78] focus:ring-2 focus:ring-[#087F78]/15"
              />
              <div className="mt-1.5 text-[11px] text-slate-500">
                Demo password for all seeded roles: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-800">demo123</code>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#087F78] text-sm font-semibold text-white shadow-sm transition hover:bg-[#066660] disabled:opacity-60"
            >
              {busy ? 'Signing in…' : 'Continue to Workspace'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <button
            type="button"
            onClick={onEnterOfflineGuest}
            className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 transition hover:border-[#087F78] hover:text-[#087F78]"
          >
            <WifiOff className="h-3.5 w-3.5" />
            Open Offline Consumer Scanner (No Login)
          </button>
        </div>
      </section>
    </div>
  );
}
