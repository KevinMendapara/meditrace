import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock3,
  FileText,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import { STRINGS } from '../lib/i18n';
import { DataTable, Modal, StatCard, StatusPill, VerificationResultCard } from '../components/ui';

export function ConsumerOverview({ dash, syncMeta, onNavigate, onOpenScan, onQuickVerify }) {
  const stats = dash?.stats || [];
  const chart = dash?.chart || [];
  const icons = [ScanLine, ShieldAlert, FileText];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#087F78]">Consumer Workspace</div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">{dash?.headline || 'Verify your medicine'}</h1>
          <p className="mt-1 text-xs text-slate-500">{dash?.subhead || 'Scan QR codes, medicine strips with OCR, or search batch numbers offline.'}</p>
        </div>
        <button
          onClick={onOpenScan}
          className="inline-flex items-center gap-2 rounded-lg bg-[#087F78] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#066660]"
        >
          <ScanLine className="h-4 w-4" /> Verify a medicine
        </button>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s, i) => (
          <StatCard key={s.label} label={s.label} value={s.value} delta={s.delta} tone={s.tone} icon={icons[i] || ScanLine} />
        ))}
      </div>

      {/* Quick Demo Tests */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Quick Hackathon Test Checks</h3>
            <p className="text-xs text-slate-500">One-click checks across valid, expired, recalled, and real June 2025 CDSCO alert batches.</p>
          </div>
          <StatusPill tone="info">Offline Ready · {syncMeta?.alert_count ?? 0} alerts</StatusPill>
        </div>
        <div className="mt-3.5 flex flex-wrap gap-2">
          <button onClick={() => onQuickVerify({ batch_number: 'CF25071', input_method: 'manual' })} className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
            Valid Batch (CF25071)
          </button>
          <button onClick={() => onQuickVerify({ batch_number: 'CF24001-EXP', input_method: 'manual' })} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100">
            Expired (CF24001-EXP)
          </button>
          <button onClick={() => onQuickVerify({ batch_number: '24460967', product_name: 'Cefixime Tablets IP', input_method: 'manual' })} className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100">
            CDSCO Spurious (24460967)
          </button>
          <button onClick={() => onQuickVerify({ batch_number: 'P24L22O', product_name: 'Dexamethasone', input_method: 'ocr' })} className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100">
            OCR Typo O↔0 (P24L22O)
          </button>
          <button onClick={() => onQuickVerify({ batch_number: 'P24L221', product_name: 'Dexamethasone', input_method: 'manual' })} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100">
            Near Match (P24L221)
          </button>
          <button onClick={() => onQuickVerify({ batch_number: 'ZZ998877', input_method: 'manual' })} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">
            Not Listed Disclaimer
          </button>
        </div>
      </div>

      {/* Chart + Recent Activity */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">CDSCO Alert Coverage Trend</h3>
              <p className="text-xs text-slate-500">Extracted NSQ &amp; spurious alerts loaded by month</p>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart}>
                <defs>
                  <linearGradient id="mtTeal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#087F78" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#087F78" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E2E8F0', fontSize: 12 }} />
                <Area type="monotone" dataKey="alerts" name="CDSCO Alerts" stroke="#087F78" strokeWidth={2.5} fill="url(#mtTeal)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">Recent Scans</h3>
              <p className="text-xs text-slate-500">Your latest checks</p>
            </div>
            <button onClick={() => onNavigate('history')} className="text-xs font-semibold text-[#087F78] hover:underline">
              View all →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {(dash?.activity || []).length ? (
              dash.activity.map((a, i) => (
                <div key={i} className="flex items-start gap-3 py-3">
                  <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${a.tone === 'danger' ? 'bg-red-50 text-[#DC2626]' : 'bg-emerald-50 text-emerald-700'}`}>
                    {a.tone === 'danger' ? <ShieldAlert className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-slate-900">{a.title}</div>
                    <div className="text-[11px] text-slate-500">{a.detail}</div>
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-400">{a.time}</span>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-xs text-slate-400">No scans recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Safety reminder */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950">
        <AlertTriangle className="h-5 w-5 shrink-0 text-[#D97706]" />
        <div className="flex-1">
          <b>Important verification boundary:</b> A matching QR code or manufacturer record does not prove the physical medicine inside a pack is authentic or safe. Always check seals and consult a qualified pharmacist or doctor.
        </div>
        <button onClick={() => onNavigate('safety')} className="font-semibold text-[#087F78] hover:underline">
          Read guidance →
        </button>
      </div>
    </div>
  );
}

export function ConsumerVerifyPage({ result, busy, lang, syncMeta, onVerify, onOpenScan, onSync, onReportConcern }) {
  const [batch, setBatch] = useState('');
  const [productName, setProductName] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [samples, setSamples] = useState(null);
  const s = STRINGS[lang] || STRINGS.en;

  useEffect(() => {
    api.demoSamples().then(setSamples).catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">{s.verifyMedicine}</h1>
          <p className="mt-1 text-xs text-slate-500">
            Works online and in airplane mode using IndexedDB + locally bundled Tesseract.js OCR.
          </p>
        </div>
        <button
          onClick={onSync}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[#087F78] hover:text-[#087F78]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Sync offline DB
        </button>
      </div>

      {/* Main verifier card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-xl bg-[#102D32] p-5 text-white lg:col-span-5">
            <div>
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#087F78]">
                <Camera className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-bold">{s.scanQr}</h2>
              <p className="mt-1 text-xs leading-relaxed text-teal-100/75">
                Use your camera for QR/GS1 scanning, or upload a photo of a strip/carton for offline OCR text recognition.
              </p>
            </div>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={onOpenScan}
                className="flex h-11 items-center justify-center gap-2 rounded-lg bg-[#087F78] text-xs font-semibold text-white transition hover:bg-[#066660]"
              >
                <ScanLine className="h-4 w-4" /> Open Camera / OCR Scanner
              </button>
              <a
                href="/qr-codes/01_valid_manufacturer_record.png"
                target="_blank"
                rel="noreferrer"
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/20 text-xs font-medium text-teal-100 hover:bg-white/10"
              >
                <QrCode className="h-3.5 w-3.5" /> View Printable Test QR Sheet
              </a>
            </div>
          </div>

          <form
            className="space-y-3.5 lg:col-span-7"
            onSubmit={(e) => {
              e.preventDefault();
              onVerify({
                batch_number: batch.trim(),
                product_name: productName.trim() || undefined,
                manufacturer: manufacturer.trim() || undefined,
                input_method: 'manual',
              });
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Batch Number *</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder={s.enterBatch}
                  className="h-11 w-full rounded-lg border border-slate-200 pl-9 pr-3 font-mono text-sm outline-none focus:border-[#087F78] focus:ring-2 focus:ring-[#087F78]/15"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Product Name (optional)</label>
                <input
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Improves closed-set matching"
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:border-[#087F78]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Manufacturer (optional)</label>
                <input
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  placeholder="e.g. Northstar Remedies"
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:border-[#087F78]"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="h-10 rounded-lg bg-[#087F78] px-6 text-xs font-semibold text-white transition hover:bg-[#066660] disabled:opacity-50"
              >
                {busy ? 'Verifying…' : s.checkBatch}
              </button>
              <span className="text-[11px] text-slate-500">
                Coverage: <b>{syncMeta?.alert_count ?? 0}</b> CDSCO alerts ({syncMeta?.coverage_from || '—'} → {syncMeta?.coverage_to || '—'})
              </span>
            </div>

            {samples && (
              <div className="border-t border-slate-100 pt-3">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Demo Scenarios (Online Signed QR &amp; Offline)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => onVerify({ qr_payload: samples.valid.qr_payload, input_method: 'qr' })} className="rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100">
                    Valid Signed QR
                  </button>
                  <button type="button" onClick={() => onVerify({ qr_payload: samples.tampered.qr_payload, input_method: 'qr' })} className="rounded-md bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100">
                    Tampered QR
                  </button>
                  <button type="button" onClick={() => onVerify({ qr_payload: samples.expired.qr_payload, input_method: 'qr' })} className="rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100">
                    Expired Pack
                  </button>
                  <button type="button" onClick={() => onVerify({ qr_payload: samples.recalled.qr_payload, input_method: 'qr' })} className="rounded-md bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100">
                    Recalled Batch
                  </button>
                  {samples.listed_alerts?.[0] && (
                    <button type="button" onClick={() => onVerify({ batch_number: samples.listed_alerts[0].batch_number, product_name: samples.listed_alerts[0].product_name, input_method: 'manual' })} className="rounded-md bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100">
                      Listed Alert ({samples.listed_alerts[0].batch_number})
                    </button>
                  )}
                </div>
              </div>
            )}
          </form>
        </div>
      </section>

      {/* Result Card */}
      <VerificationResultCard result={result} lang={lang} onReportConcern={onReportConcern} />
    </div>
  );
}

export function ConsumerHistoryPage({ history }) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Scan History</h1>
        <p className="mt-1 text-xs text-slate-500">Verification records stored locally in IndexedDB and synced with the server when online.</p>
      </div>
      <DataTable
        data={history}
        exportName="meditrace_scan_history.csv"
        searchPlaceholder="Search batch number or status…"
        columns={[
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-semibold text-slate-900">{r.batch_number || 'Unreadable'}</span> },
          { key: 'product_name', label: 'Product', render: (r) => r.product_name || '—' },
          { key: 'input_method', label: 'Method', render: (r) => <span className="uppercase text-[10px] font-bold text-slate-500">{r.input_method || 'manual'}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
          { key: 'alert_status', label: 'Alert Ledger', render: (r) => r.alert_status ? <StatusPill tone={r.alert_status === 'MATCH' ? 'danger' : r.alert_status === 'NEAR MATCH' ? 'warn' : 'info'}>{r.alert_status}</StatusPill> : '—' },
          { key: 'latency_ms', label: 'Time (ms)', render: (r) => (r.latency_ms != null ? `${r.latency_ms} ms` : '—') },
          { key: 'scanned_at', label: 'Checked At', render: (r) => new Date(r.scanned_at).toLocaleString() },
        ]}
      />
    </div>
  );
}

export function ConsumerComplaintsPage({ complaints, prefill, onCreated, toast }) {
  const [open, setOpen] = useState(Boolean(prefill));
  const [productName, setProductName] = useState(prefill?.product_name || '');
  const [batchNumber, setBatchNumber] = useState(prefill?.batch_number || '');
  const [category, setCategory] = useState('packaging_defect');
  const [severity, setSeverity] = useState('medium');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('product_name', productName);
      fd.append('batch_number', batchNumber);
      fd.append('category', category);
      fd.append('severity', severity);
      fd.append('description', description);
      if (image) fd.append('image', image);
      await api.createComplaint(fd);
      toast('Complaint registered and assigned for review.');
      setOpen(false);
      setDescription('');
      setImage(null);
      onCreated();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Complaints &amp; Concerns</h1>
          <p className="mt-1 text-xs text-slate-500">Report suspected counterfeit, damaged packaging, or smudged batch labels with photo evidence.</p>
        </div>
        <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
          <Plus className="h-4 w-4" /> Register Complaint
        </button>
      </div>

      <DataTable
        data={complaints}
        searchPlaceholder="Search complaints…"
        columns={[
          { key: 'complaint_code', label: 'ID', render: (r) => <span className="font-mono font-semibold text-slate-900">{r.complaint_code}</span> },
          { key: 'product_name', label: 'Product' },
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono">{r.batch_number}</span> },
          { key: 'severity', label: 'Severity', render: (r) => <StatusPill>{r.severity}</StatusPill> },
          { key: 'status', label: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
          { key: 'description', label: 'Summary', render: (r) => <span className="line-clamp-1 max-w-xs">{r.description}</span> },
        ]}
      />

      {open && (
        <Modal title="Register Medicine Complaint" subtitle="Do not include sensitive personal health information." onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Product Name *
                <input required value={productName} onChange={(e) => setProductName(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal outline-none focus:border-[#087F78]" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Batch Number *
                <input required value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs font-normal outline-none focus:border-[#087F78]" />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Category
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal">
                  <option value="packaging_defect">Packaging defect</option>
                  <option value="suspected_counterfeit">Suspected counterfeit</option>
                  <option value="suspected_quality">Discoloration / quality issue</option>
                  <option value="label_issue">Smudged / missing batch label</option>
                  <option value="seal_broken">Broken tamper seal</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Severity
                <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal">
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              Description *
              <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs font-normal outline-none focus:border-[#087F78]" />
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-600 hover:border-[#087F78]">
              <Upload className="h-4 w-4 text-[#087F78]" />
              {image ? image.name : 'Attach photo evidence (PNG/JPG/WEBP, max 10 MB)'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setImage(e.target.files?.[0] || null)} />
            </label>
            <button disabled={busy} className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white hover:bg-[#066660] disabled:opacity-50">
              {busy ? 'Submitting…' : 'Submit Complaint'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function SafetyGuidancePage() {
  const items = [
    { icon: ShieldCheck, title: 'What a verification check confirms', body: 'Compares extracted QR/OCR batch identifiers against digitally signed manufacturer records, expiry dates, and the synced CDSCO NSQ & spurious alert ledger.' },
    { icon: AlertTriangle, title: 'What a check CANNOT prove', body: 'A valid QR code alone does NOT prove the physical medicine inside the blister or bottle is authentic, uncontaminated, or safe. Cloned labels can carry copied codes.' },
    { icon: Clock3, title: 'Understanding NOT LISTED', body: 'NOT LISTED strictly means the batch was not found in the available alert database. CDSCO lists are periodic and incomplete; never treat NOT LISTED as "safe" or "approved".' },
    { icon: CheckCircle2, title: 'When a batch is flagged', body: 'Stop dispensing or consuming immediately. Quarantine the physical pack, preserve the invoice, submit a complaint with photo evidence, and report to the local Drugs Inspector.' },
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Safety Guidance &amp; Verification Limits</h1>
        <p className="mt-1 text-xs text-slate-500">Transparent explanation of MediTrace results and mandatory public health disclaimers.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((it) => {
          const Icon = it.icon;
          return (
            <div key={it.title} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF9F8] text-[#087F78]">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-[#0F172A]">{it.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{it.body}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
