import React, { useState } from 'react';
import { ArrowRight, Building2, HeartPulse, ShieldCheck, ShoppingBag, Truck, WifiOff } from '../components/meditrace-icons';
import { api, setToken } from '../lib/api';

const PARTNER_ROLES = [
  { id: 'retailer', label: 'Retailer / Pharmacy', icon: ShoppingBag },
  { id: 'wholesaler', label: 'Wholesaler / Distributor', icon: Truck },
  { id: 'manufacturer', label: 'Manufacturer', icon: Building2 },
];

export function LoginPage({ onLogin, onEnterOfflineGuest }) {
  const [role, setRole] = useState('consumer');
  const [partnerAccess, setPartnerAccess] = useState(false);
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const openPartnerAccess = () => { setPartnerAccess(true); setRole('retailer'); setMode('login'); setError(''); };
  const returnToCustomer = () => { setPartnerAccess(false); setRole('consumer'); setMode('login'); setAccessCode(''); setError(''); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = mode === 'register'
        ? await api.register({ email, password, full_name: fullName, role, ...(partnerAccess ? { access_code: accessCode } : {}) })
        : await api.login(email, password, role, partnerAccess ? accessCode : undefined);
      setToken(res.access_token);
      localStorage.setItem('meditrace_user', JSON.stringify(res.user));
      onLogin(res.user);
    } catch (err) {
      setError(err.message || 'Could not continue. Check your details and try again.');
    } finally { setBusy(false); }
  };

  const title = partnerAccess ? (PARTNER_ROLES.find((item) => item.id === role)?.label || 'Partner workspace') : 'Customer workspace';

  return (
    <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-2">
      <section className="relative flex flex-col justify-between bg-[#17243A] px-8 py-8 text-white lg:px-12 lg:py-10">
        <div className="relative z-10 flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-[#2456A6]"><ShieldCheck className="h-5 w-5 text-white" /></div>
          <div><div className="text-lg font-bold tracking-tight">MediTrace</div><div className="text-xs text-slate-300">Medicine safety &amp; traceability</div></div>
        </div>
        <div className="relative z-10 my-12 max-w-md lg:my-0">
          <span className="inline-flex items-center border-l-2 border-blue-400 pl-2.5 text-xs font-medium text-blue-200">Trusted medicine checks for every customer</span>
          <h1 className="mt-4 max-w-lg text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">Check a medicine batch before you use it.</h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-300">Scan a package or enter its batch details to check them against the available medicine alert records.</p>
          <div className="mt-6 max-w-lg divide-y divide-white/10 border-y border-white/10 text-sm text-slate-200">
            <div className="flex items-center gap-3 py-3"><ShieldCheck className="h-4 w-4 shrink-0 text-blue-300" /><span>Review batch information and available safety alerts.</span></div>
            <div className="flex items-center gap-3 py-3"><WifiOff className="h-4 w-4 shrink-0 text-blue-300" /><span>Use saved verification data when a connection is unavailable.</span></div>
          </div>
        </div>
        <div className="relative z-10 text-xs text-slate-400">A batch not found in the alert records is not proof that a medicine is safe.</div>
      </section>

      <section className="flex items-center justify-center bg-[#F5F7FA] px-6 py-12 lg:px-14">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:p-7">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF0FA] text-[#2456A6]">{partnerAccess ? <Building2 className="h-5 w-5" /> : <HeartPulse className="h-5 w-5" />}</div>
          <div className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#2456A6]">{mode === 'register' ? 'Create your account' : 'Welcome to MediTrace'}</div>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#142033]">{mode === 'register' ? 'Register' : 'Sign in'} · {title}</h2>
          <p className="mt-1 text-xs text-slate-500">{partnerAccess ? 'Enter the workspace code issued for your organization.' : 'Sign in or create an account to verify medicine batches.'}</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {partnerAccess && <>
              <div><label htmlFor="partner-role" className="mb-1.5 block text-xs font-semibold text-slate-700">Partner domain</label>
                <select id="partner-role" value={role} onChange={(e) => setRole(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-[#2456A6] focus:ring-2 focus:ring-[#2456A6]/15">
                  {PARTNER_ROLES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </div>
              <div><label htmlFor="access-code" className="mb-1.5 block text-xs font-semibold text-slate-700">Unique workspace code</label>
                <input id="access-code" type="password" autoComplete="off" required value={accessCode} onChange={(e) => setAccessCode(e.target.value)} placeholder="Enter the code issued for this domain" className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-[#2456A6] focus:ring-2 focus:ring-[#2456A6]/15" />
              </div>
            </>}
            {mode === 'register' && <div><label htmlFor="full-name" className="mb-1.5 block text-xs font-semibold text-slate-700">Full name</label><input id="full-name" type="text" autoComplete="name" required minLength={2} value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-[#2456A6] focus:ring-2 focus:ring-[#2456A6]/15" /></div>}
            <div><label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-slate-700">Email address</label><input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-[#2456A6] focus:ring-2 focus:ring-[#2456A6]/15" /></div>
            <div><label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-slate-700">Password</label><input id="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={mode === 'register' ? 6 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-[#2456A6] focus:ring-2 focus:ring-[#2456A6]/15" /></div>
            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
            <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2456A6] text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4588] disabled:opacity-60">{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : partnerAccess ? 'Enter partner workspace' : 'Continue as customer'}<ArrowRight className="h-4 w-4" /></button>
          </form>

          <div className="mt-4 text-center text-xs text-slate-600">{mode === 'register' ? 'Already registered?' : 'New to MediTrace?'}{' '}
            <button type="button" onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); setError(''); }} className="font-semibold text-[#2456A6] hover:underline">{mode === 'register' ? 'Sign in' : 'Create an account'}</button>
          </div>
          <button type="button" onClick={onEnterOfflineGuest} className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 transition hover:border-[#2456A6] hover:text-[#2456A6]"><WifiOff className="h-3.5 w-3.5" />Open Offline Customer Scanner</button>
          <div className="mt-5 border-t border-slate-100 pt-4 text-center">
            {partnerAccess ? <button type="button" onClick={returnToCustomer} className="text-xs font-medium text-slate-500 hover:text-[#2456A6]"><HeartPulse className="mr-1 inline h-3.5 w-3.5" />Back to customer sign in</button> : <button type="button" onClick={openPartnerAccess} className="text-xs font-medium text-slate-500 hover:text-[#2456A6]">Supply-chain partner? Enter your workspace code</button>}
          </div>
        </div>
      </section>
    </div>
  );
}
