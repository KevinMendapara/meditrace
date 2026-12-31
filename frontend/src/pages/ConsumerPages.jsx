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
  Building2,
  Camera,
  CheckCircle2,
  Clock3,
  FileText,
  PhoneCall,
  Pill,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Upload,
} from '../components/meditrace-icons';
import { api } from '../lib/api';
import { STRINGS } from '../lib/i18n';
import { DataTable, Modal, StatCard, StatusPill, VerificationResultCard } from '../components/ui';

const DEFAULT_PURCHASED_MEDS = [
  {
    id: 'pm-1',
    name: 'Cefixime Tablets IP (TAXIM-O 200 TABLETS)',
    batch_number: '24460967',
    manufacture_date: '2024-07-01',
    expiry_date: '2026-06-28',
    used_case: 'Antibiotic listed in CDSCO Spurious Drugs Alert (June 2025, p.1).',
    when_to_take: 'Do not use without pharmacist/doctor verification.',
    precautions: 'Flagged in CDSCO Spurious Drug Alert (Drugs Inspector, Bihar). Verify before use.',
  },
  {
    id: 'pm-2',
    name: 'Dexamethasone Sodium Phosphate Injection I.P.',
    batch_number: 'P24L220',
    manufacture_date: '2024-12-01',
    expiry_date: '2026-11-28',
    used_case: 'Corticosteroid injection listed in CDSCO NSQ Alert (June 2025, CDL Kolkata).',
    when_to_take: 'Administered only under medical supervision.',
    precautions: 'Flagged for Free Dexamethasone, Particulate matter and Description in CDSCO NSQ June 2025.',
  },
  {
    id: 'pm-3',
    name: 'Tranexamic Acid Tablets IP (Trenaxa 500)',
    batch_number: '18242021A',
    manufacture_date: '2024-08-01',
    expiry_date: '2027-07-28',
    used_case: 'Antifibrinolytic tablet listed in CDSCO Revised Alert (May 2025, p.1).',
    when_to_take: 'Only as prescribed by a physician.',
    precautions: 'Flagged in CDSCO Revised Alert (Drugs Inspector, Bihar). Verify batch before dispensing.',
  },
];

const DEFAULT_MEDICAL_REPORTS = [
  { id: 'mr-1', title: 'Complete Blood Count (CBC)', date: '2026-12-10', lab: 'Apex Diagnostics, Pune', status: 'Normal' },
  { id: 'mr-2', title: 'Lipid Profile & Fasting Glucose', date: '2026-11-22', lab: 'Metro Health Lab', status: 'Reviewed' },
];

function getExpiryBadge(expiryDate) {
  if (!expiryDate) return null;
  const exp = new Date(expiryDate);
  if (Number.isNaN(exp.getTime())) return null;
  const diffDays = Math.ceil((exp - new Date()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: 'Expired', tone: 'danger' };
  if (diffDays <= 60) return { label: 'Expiring Soon', tone: 'warn' };
  return { label: 'Valid', tone: 'safe' };
}

export function ConsumerOverview({ dash, onNavigate, onOpenScan, onQuickVerify }) {
  const stats = dash?.stats || [];
  const icons = [ScanLine, ShieldAlert, FileText];

  const [purchasedMeds, setPurchasedMeds] = useState(() => {
    try {
      const saved = localStorage.getItem('meditrace_consumer_meds');
      return saved ? JSON.parse(saved) : DEFAULT_PURCHASED_MEDS;
    } catch {
      return DEFAULT_PURCHASED_MEDS;
    }
  });
  const [selectedMed, setSelectedMed] = useState(null);
  const [addMedOpen, setAddMedOpen] = useState(false);
  const [medForm, setMedForm] = useState({ name: '', manufacture_date: '', expiry_date: '', batch_number: '' });

  const handleAddMedicine = (e) => {
    e.preventDefault();
    if (!medForm.name.trim() || !medForm.manufacture_date || !medForm.expiry_date) return;
    const newMed = {
      id: `pm-${Date.now()}`,
      name: medForm.name.trim(),
      batch_number: medForm.batch_number.trim() || 'SELF-ADDED',
      manufacture_date: medForm.manufacture_date,
      expiry_date: medForm.expiry_date,
      used_case: 'Added by consumer. Scan QR/OCR or consult your pharmacist for official indication.',
      when_to_take: 'Follow the dosage schedule on your prescription or pack label.',
      precautions: 'Verify expiry date and seal integrity before taking. Keep out of reach of children.',
    };
    const updated = [newMed, ...purchasedMeds];
    setPurchasedMeds(updated);
    localStorage.setItem('meditrace_consumer_meds', JSON.stringify(updated));
    setMedForm({ name: '', manufacture_date: '', expiry_date: '', batch_number: '' });
    setAddMedOpen(false);
  };

  const handleDeleteMed = (id, e) => {
    e.stopPropagation();
    const updated = purchasedMeds.filter((m) => m.id !== id);
    setPurchasedMeds(updated);
    localStorage.setItem('meditrace_consumer_meds', JSON.stringify(updated));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{dash?.headline || 'Welcome back'}</h1>
          <p className="mt-0.5 text-xs text-slate-500">Check a medicine strip, keep track of your prescriptions, and view recent scans.</p>
        </div>
        <button
          onClick={() => onNavigate('care')}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Stethoscope className="h-4 w-4 text-[#087F78]" /> Doctor &amp; Pharmacy Info
        </button>
      </div>

      {/* Quick Scan Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="max-w-lg">
          <h2 className="text-base font-semibold text-slate-900">Check a medicine before you take it</h2>
          <p className="mt-1 text-xs text-slate-500">
            Scan the QR code or take a photo of the label to see expiry details and government recall alerts. Works offline too.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onOpenScan}
            className="inline-flex items-center gap-2 rounded-lg bg-[#087F78] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#066660]"
          >
            <QrCode className="h-4 w-4" /> Scan QR Code
          </button>
          <button
            type="button"
            onClick={onOpenScan}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <Camera className="h-4 w-4 text-[#087F78]" /> Scan Label (OCR)
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s, i) => (
          <StatCard key={s.label} label={s.label} value={s.value} delta={s.delta} tone={s.tone} icon={icons[i] || ScanLine} />
        ))}
      </div>

      {/* Priority 2: My Purchased Medicines + Recent Scans */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">My Purchased Medicines</h3>
              <p className="text-xs text-slate-500">Click any medicine for use case, dosage timing, and precautions.</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('basket')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066660]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Medicine
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {purchasedMeds.map((m) => {
              const badge = getExpiryBadge(m.expiry_date);
              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedMed(m)}
                  className="group relative flex cursor-pointer flex-col items-start rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-[#087F78] hover:bg-[#EEF9F8]/40"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                      <Pill className="h-4 w-4 text-[#087F78]" />
                      {m.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {badge && <StatusPill tone={badge.tone}>{badge.label}</StatusPill>}
                      <button
                        type="button"
                        onClick={(e) => handleDeleteMed(m.id, e)}
                        className="rounded p-1 text-slate-400 opacity-0 transition hover:bg-red-50 hover:text-[#DC2626] group-hover:opacity-100"
                        title="Remove medicine"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2.5 flex w-full items-center justify-between text-[11px] text-slate-500">
                    <span className="font-mono">{m.batch_number}</span>
                    <span>Exp: <b className="text-slate-800">{m.expiry_date}</b></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">Recent Scans</h3>
              <p className="text-xs text-slate-500">Latest checks</p>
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
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-xs text-slate-400">No scans recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Add Medicine Modal */}
      {addMedOpen && (
        <Modal title="Add Purchased Medicine" subtitle="Save a medicine to your dashboard or use the scanner to verify." onClose={() => setAddMedOpen(false)}>
          <form onSubmit={handleAddMedicine} className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              Medicine Name *
              <input required value={medForm.name} onChange={(e) => setMedForm({ ...medForm, name: e.target.value })} placeholder="e.g. Cefarin 200 mg" className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal outline-none focus:border-[#087F78]" />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Batch Number (optional)
              <input value={medForm.batch_number} onChange={(e) => setMedForm({ ...medForm, batch_number: e.target.value })} placeholder="e.g. CF25071" className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs font-normal outline-none focus:border-[#087F78]" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                Manufacturing Date *
                <input type="date" required value={medForm.manufacture_date} onChange={(e) => setMedForm({ ...medForm, manufacture_date: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-normal outline-none focus:border-[#087F78]" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Expiry Date *
                <input type="date" required value={medForm.expiry_date} onChange={(e) => setMedForm({ ...medForm, expiry_date: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-normal outline-none focus:border-[#087F78]" />
              </label>
            </div>
            <button type="submit" className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white hover:bg-[#066660]">
              Save Medicine
            </button>
          </form>
        </Modal>
      )}

      {/* Medicine Details Popup Modal */}
      {selectedMed && (
        <Modal
          title={selectedMed.name}
          subtitle={`Batch: ${selectedMed.batch_number}`}
          onClose={() => setSelectedMed(null)}
        >
          <div className="space-y-4 text-xs text-slate-700">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Manufacturing Date</div>
                <div className="mt-0.5 font-semibold text-slate-900">{selectedMed.manufacture_date}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Expiry Date</div>
                <div className="mt-0.5 font-semibold text-slate-900">{selectedMed.expiry_date}</div>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#087F78]">Use Case</div>
              <p className="mt-1 leading-relaxed text-slate-700">{selectedMed.used_case}</p>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#087F78]">When to Take</div>
              <p className="mt-1 leading-relaxed text-slate-700">{selectedMed.when_to_take}</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#D97706]">Precautions</div>
              <p className="mt-1 leading-relaxed text-amber-950">{selectedMed.precautions}</p>
            </div>
            {selectedMed.batch_number && selectedMed.batch_number !== 'SELF-ADDED' && (
              <button
                type="button"
                onClick={() => {
                  const b = selectedMed.batch_number;
                  const n = selectedMed.name;
                  setSelectedMed(null);
                  onQuickVerify({ batch_number: b, product_name: n, input_method: 'manual' });
                }}
                className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white hover:bg-[#066660]"
              >
                Verify Batch Against CDSCO Ledger
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export function ConsumerBasketPage({ onQuickVerify, toast }) {
  const [meds, setMeds] = useState(() => {
    try {
      const saved = localStorage.getItem('meditrace_consumer_meds');
      return saved ? JSON.parse(saved) : DEFAULT_PURCHASED_MEDS;
    } catch {
      return DEFAULT_PURCHASED_MEDS;
    }
  });
  const [selectedMed, setSelectedMed] = useState(null);
  const [form, setForm] = useState({ name: '', batch_number: '', manufacture_date: '', expiry_date: '' });
  const [catalog, setCatalog] = useState([]);
  const [catalogBatches, setCatalogBatches] = useState([]);
  const [catalogBusy, setCatalogBusy] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [catalogMedicineId, setCatalogMedicineId] = useState('');
  const [catalogBatchId, setCatalogBatchId] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.medicines(), api.batches('', 'active')])
      .then(([medicineRows, batchRows]) => {
        if (cancelled) return;
        setCatalog(Array.isArray(medicineRows) ? medicineRows : []);
        setCatalogBatches(Array.isArray(batchRows) ? batchRows : []);
        setCatalogError('');
      })
      .catch(() => {
        if (!cancelled) setCatalogError('Could not load the medicine catalog. You can still enter stock details manually.');
      })
      .finally(() => { if (!cancelled) setCatalogBusy(false); });
    return () => { cancelled = true; };
  }, []);

  const batchesForMedicine = catalogBatches.filter((batch) => String(batch.medicine_id) === catalogMedicineId);

  const handleCatalogMedicineChange = (medicineId) => {
    const medicine = catalog.find((item) => String(item.id) === medicineId);
    const batches = catalogBatches.filter((batch) => String(batch.medicine_id) === medicineId);
    const batch = batches[0];
    setCatalogMedicineId(medicineId);
    setCatalogBatchId(batch ? String(batch.id) : '');
    setForm((current) => ({
      ...current,
      name: medicine?.name || '',
      batch_number: batch?.batch_number || '',
      manufacture_date: batch?.manufacture_date || '',
      expiry_date: batch?.expiry_date || '',
    }));
  };

  const handleCatalogBatchChange = (batchId) => {
    const batch = batchesForMedicine.find((item) => String(item.id) === batchId);
    setCatalogBatchId(batchId);
    setForm((current) => ({
      ...current,
      batch_number: batch?.batch_number || '',
      manufacture_date: batch?.manufacture_date || '',
      expiry_date: batch?.expiry_date || '',
    }));
  };

  const handleSaveStock = (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.manufacture_date || !form.expiry_date) return;
    const targetName = form.name.trim().toLowerCase();
    const existingIdx = meds.findIndex((m) => m.name.toLowerCase() === targetName);
    let updated;
    if (existingIdx >= 0) {
      updated = meds.map((m, idx) =>
        idx === existingIdx
          ? {
              ...m,
              batch_number: form.batch_number.trim() || m.batch_number,
              manufacture_date: form.manufacture_date,
              expiry_date: form.expiry_date,
              stock_updated: true,
            }
          : m
      );
      toast?.(`Updated "${form.name.trim()}" with new stock dates.`);
    } else {
      const newMed = {
        id: `pm-${Date.now()}`,
        name: form.name.trim(),
        batch_number: form.batch_number.trim() || 'NEW-STOCK',
        manufacture_date: form.manufacture_date,
        expiry_date: form.expiry_date,
        used_case: 'Added to Medicine Basket. Scan QR/OCR or consult your pharmacist for official indication.',
        when_to_take: 'Follow the dosage schedule on your prescription or pack label.',
        precautions: 'Verify expiry date and seal integrity before taking. Keep out of reach of children.',
        stock_updated: true,
      };
      updated = [newMed, ...meds];
      toast?.(`Added "${newMed.name}" to Medicine Basket.`);
    }
    setMeds(updated);
    localStorage.setItem('meditrace_consumer_meds', JSON.stringify(updated));
    setForm({ name: '', batch_number: '', manufacture_date: '', expiry_date: '' });
    setCatalogMedicineId('');
    setCatalogBatchId('');
  };

  const handleDelete = (id, e) => {
    e.stopPropagation();
    const updated = meds.filter((m) => m.id !== id);
    setMeds(updated);
    localStorage.setItem('meditrace_consumer_meds', JSON.stringify(updated));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Medicine Basket</h1>
        <p className="mt-1 text-xs text-slate-500">
          Add new medicines or update manufacturing &amp; expiry dates when new stock arrives.
        </p>
      </div>

      <form onSubmit={handleSaveStock} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <h3 className="text-sm font-bold text-[#0F172A]">Add / Update Medicine Stock</h3>
        <p className="mt-0.5 text-xs text-slate-500">Select a catalog medicine and batch to fill the manufacturing and expiry dates automatically. Or enter a new stock batch manually.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col text-[10px] font-semibold text-slate-500">
            Select Medicine from Catalog
            <select value={catalogMedicineId} onChange={(e) => handleCatalogMedicineChange(e.target.value)} disabled={catalogBusy} className="mt-0.5 h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-normal text-[#0F172A] outline-none focus:border-[#087F78]">
              <option value="">{catalogBusy ? 'Loading medicines…' : 'Choose a medicine (optional)'}</option>
              {catalog.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.name} · {medicine.strength} · {medicine.manufacturer}</option>)}
            </select>
          </label>
          {catalogMedicineId && batchesForMedicine.length > 1 && (
            <label className="flex flex-col text-[10px] font-semibold text-slate-500">
              Select Batch
              <select value={catalogBatchId} onChange={(e) => handleCatalogBatchChange(e.target.value)} className="mt-0.5 h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-normal text-[#0F172A] outline-none focus:border-[#087F78]">
                {batchesForMedicine.map((batch) => <option key={batch.id} value={batch.id}>{batch.batch_number} · Exp {batch.expiry_date}</option>)}
              </select>
            </label>
          )}
        </div>
        {catalogError && <p className="mt-2 text-xs text-amber-700">{catalogError}</p>}
        {catalogMedicineId && batchesForMedicine.length === 0 && !catalogBusy && <p className="mt-2 text-xs text-amber-700">No active catalog batch was found for this medicine. Enter the batch number and dates from the medicine pack.</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Medicine name *"
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#0F172A] outline-none focus:border-[#087F78]"
          />
          <input
            value={form.batch_number}
            onChange={(e) => setForm({ ...form, batch_number: e.target.value })}
            placeholder="Batch no. (optional)"
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-[#0F172A] outline-none focus:border-[#087F78]"
          />
          <label className="flex flex-col text-[10px] font-semibold text-slate-500">
            Mfg Date *
            <input
              type="date"
              required
              value={form.manufacture_date}
              onChange={(e) => setForm({ ...form, manufacture_date: e.target.value })}
              className="mt-0.5 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal text-[#0F172A] outline-none focus:border-[#087F78]"
            />
          </label>
          <label className="flex flex-col text-[10px] font-semibold text-slate-500">
            Expiry Date *
            <input
              type="date"
              required
              value={form.expiry_date}
              onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
              className="mt-0.5 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal text-[#0F172A] outline-none focus:border-[#087F78]"
            />
          </label>
          <button type="submit" className="inline-flex h-10 items-center justify-center gap-1.5 self-end rounded-lg bg-[#087F78] px-4 text-xs font-semibold text-white hover:bg-[#066660]">
            <Plus className="h-4 w-4" /> Save Stock
          </button>
        </div>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {meds.map((m) => {
          const badge = getExpiryBadge(m.expiry_date);
          return (
            <div
              key={m.id}
              onClick={() => setSelectedMed(m)}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-[#087F78]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                  <Pill className="h-4 w-4 text-[#087F78]" />
                  {m.name}
                </span>
                <div className="flex items-center gap-1.5">
                  {badge && <StatusPill tone={badge.tone}>{badge.label}</StatusPill>}
                  <button
                    type="button"
                    onClick={(e) => handleDelete(m.id, e)}
                    className="rounded p-1 text-slate-400 opacity-0 transition hover:bg-red-50 hover:text-[#DC2626] group-hover:opacity-100"
                    title="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                <div><span className="text-slate-400">Mfg:</span> {m.manufacture_date}</div>
                <div><span className="text-slate-400">Exp:</span> <b>{m.expiry_date}</b></div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                <span className="font-mono">{m.batch_number}</span>
                {m.stock_updated && <span className="font-semibold text-[#087F78]">Stock Updated</span>}
              </div>
            </div>
          );
        })}
      </div>

      {selectedMed && (
        <Modal title={selectedMed.name} subtitle={`Batch: ${selectedMed.batch_number}`} onClose={() => setSelectedMed(null)}>
          <div className="space-y-4 text-xs text-slate-700">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Manufacturing Date</div><div className="mt-0.5 font-semibold text-slate-900">{selectedMed.manufacture_date}</div></div>
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Expiry Date</div><div className="mt-0.5 font-semibold text-slate-900">{selectedMed.expiry_date}</div></div>
            </div>
            <div><div className="text-[11px] font-bold uppercase tracking-wider text-[#087F78]">Use Case</div><p className="mt-1 leading-relaxed">{selectedMed.used_case}</p></div>
            <div><div className="text-[11px] font-bold uppercase tracking-wider text-[#087F78]">When to Take</div><p className="mt-1 leading-relaxed">{selectedMed.when_to_take}</p></div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3"><div className="text-[11px] font-bold uppercase tracking-wider text-[#D97706]">Precautions</div><p className="mt-1 leading-relaxed text-amber-950">{selectedMed.precautions}</p></div>
            {selectedMed.batch_number && !['SELF-ADDED', 'NEW-STOCK'].includes(selectedMed.batch_number) && (
              <button
                type="button"
                onClick={() => {
                  const b = selectedMed.batch_number;
                  const n = selectedMed.name;
                  setSelectedMed(null);
                  onQuickVerify({ batch_number: b, product_name: n, input_method: 'manual' });
                }}
                className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white hover:bg-[#066660]"
              >
                Verify Batch Against CDSCO Ledger
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export function ConsumerCarePage({ toast }) {
  const [reports, setReports] = useState(() => {
    try {
      const saved = localStorage.getItem('meditrace_consumer_reports');
      return saved ? JSON.parse(saved) : DEFAULT_MEDICAL_REPORTS;
    } catch {
      return DEFAULT_MEDICAL_REPORTS;
    }
  });
  const [reportTitle, setReportTitle] = useState('');
  const [reportPdf, setReportPdf] = useState(null);

  const handleAddReport = (e) => {
    e.preventDefault();
    if (!reportTitle.trim()) return;
    const saveReport = (pdfDataUrl, fileName) => {
      const updated = [
        {
          id: `mr-${Date.now()}`,
          title: reportTitle.trim(),
          date: new Date().toISOString().slice(0, 10),
          lab: 'Uploaded by Consumer',
          status: 'Shared with Dr & Retailer',
          fileName: fileName || null,
          pdfDataUrl: pdfDataUrl || null,
        },
        ...reports,
      ];
      setReports(updated);
      localStorage.setItem('meditrace_consumer_reports', JSON.stringify(updated));
      setReportTitle('');
      setReportPdf(null);
      toast?.('Medical report PDF saved and shared with Doctor & Retailer.');
    };

    if (reportPdf) {
      const reader = new FileReader();
      reader.onload = () => saveReport(reader.result, reportPdf.name);
      reader.readAsDataURL(reportPdf);
    } else {
      saveReport(null, null);
    }
  };

  const handleDeleteReport = (id) => {
    const updated = reports.filter((r) => r.id !== id);
    setReports(updated);
    localStorage.setItem('meditrace_consumer_reports', JSON.stringify(updated));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Care, Contacts &amp; Medical Reports</h1>
        <p className="mt-1 text-xs text-slate-500">Your doctor, dispensing pharmacy, emergency helplines, and personal medical reports.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#EEF9F8] text-[#087F78]">
              <Stethoscope className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">Dr. Details</h3>
              <p className="text-[11px] text-slate-500">Primary Consulting Physician</p>
            </div>
          </div>
          <div className="mt-3 space-y-1 text-xs text-slate-700">
            <div><span className="text-slate-400">Name:</span> <b>Dr. Ananya Kulkarni (MD)</b></div>
            <div><span className="text-slate-400">Reg. No:</span> MMC-2018-04512</div>
            <div><span className="text-slate-400">Clinic:</span> City Care Clinic, Pune</div>
            <div><span className="text-slate-400">Contact:</span> <a href="tel:+919822011223" className="font-semibold text-[#087F78] hover:underline">+91-98220-11223</a></div>
          </div>
        </div>

        <div className="rounded-xl border border-red-200/80 bg-red-50/30 p-5 shadow-card">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-red-100 text-[#DC2626]">
              <PhoneCall className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">Emergency Service No.</h3>
              <p className="text-[11px] text-slate-500">Tap to dial immediately</p>
            </div>
          </div>
          <div className="mt-3 space-y-1.5 text-xs text-slate-800">
            <div className="flex justify-between"><span>Ambulance / Emergency:</span> <a href="tel:108" className="font-mono font-bold text-[#DC2626] hover:underline">108 / 112</a></div>
            <div className="flex justify-between"><span>National Poison Info:</span> <a href="tel:1800116117" className="font-mono font-bold text-[#DC2626] hover:underline">1800-116-117</a></div>
            <div className="flex justify-between"><span>CDSCO Helpline:</span> <a href="tel:1800111454" className="font-mono font-bold text-[#087F78] hover:underline">1800-11-1454</a></div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-blue-50 text-[#2563EB]">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">Medical Shop Details</h3>
              <p className="text-[11px] text-slate-500">Verified Dispensing Pharmacy</p>
            </div>
          </div>
          <div className="mt-3 space-y-1 text-xs text-slate-700">
            <div><span className="text-slate-400">Shop:</span> <b>CarePoint Pharmacy</b></div>
            <div><span className="text-slate-400">License:</span> DEMO-RET-001</div>
            <div><span className="text-slate-400">Address:</span> 12 MG Road, Pune</div>
            <div><span className="text-slate-400">Phone:</span> <a href="tel:+912240001000" className="font-semibold text-[#087F78] hover:underline">+91-22-4000-1000</a></div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Consumer Medical Reports</h3>
          <p className="text-xs text-slate-500">Upload your medical report PDF so your Doctor and Retailer can review it before dispensing medicine.</p>
        </div>
        <form onSubmit={handleAddReport} className="mb-4 grid gap-2.5 sm:grid-cols-12">
          <input
            required
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            placeholder="Report name (e.g. Thyroid Panel, CBC) *"
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#087F78] sm:col-span-5"
          />
          <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-xs text-slate-600 hover:border-[#087F78] sm:col-span-5">
            <Upload className="h-4 w-4 shrink-0 text-[#087F78]" />
            <span className="truncate">{reportPdf ? reportPdf.name : 'Upload Report PDF (optional)'}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => setReportPdf(e.target.files?.[0] || null)}
            />
          </label>
          <button type="submit" className="h-10 rounded-lg bg-[#087F78] px-4 text-xs font-semibold text-white hover:bg-[#066660] sm:col-span-2">
            Add Report
          </button>
        </form>
        <div className="divide-y divide-slate-100">
          {reports.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{r.title}</div>
                <div className="text-[11px] text-slate-500">
                  {r.lab} · {r.date} {r.fileName ? `· ${r.fileName}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {r.pdfDataUrl && (
                  <a
                    href={r.pdfDataUrl}
                    download={r.fileName || `${r.title}.pdf`}
                    className="rounded-md border border-[#087F78] bg-[#EEF9F8] px-2.5 py-1 text-[11px] font-semibold text-[#087F78] hover:bg-[#D4F0EC]"
                  >
                    View / Download PDF
                  </a>
                )}
                <StatusPill tone="safe">{r.status}</StatusPill>
                <button type="button" onClick={() => handleDeleteReport(r.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]" title="Delete report">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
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
          <p className="mt-1 text-xs text-slate-500">Scan a medicine pack or enter its batch number. Saved records can be checked offline.</p>
        </div>
        <button
          onClick={onSync}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[#087F78] hover:text-[#087F78]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh safety data
        </button>
      </div>

      {/* Main verifier card */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="grid lg:grid-cols-2">
          <div className="flex flex-col justify-center border-b border-slate-200 bg-slate-50 p-5 lg:border-b-0 lg:border-r lg:p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Camera className="h-4 w-4 text-[#087F78]" /> {s.scanQr}
            </div>
            <p className="mt-2 max-w-md text-sm text-slate-600">
              Scan the code on the pack or upload a clear photo of its label.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenScan}
                className="flex h-10 items-center justify-center gap-2 rounded-md bg-[#087F78] px-4 text-sm font-semibold text-white transition hover:bg-[#066660]"
              >
                <ScanLine className="h-4 w-4" /> Scan medicine
              </button>
              <a
                href="/qr-codes/01_valid_manufacturer_record.png"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#087F78]"
              >
                <QrCode className="h-3.5 w-3.5" /> View Printable Test QR Sheet
              </a>
            </div>
          </div>

          <form
            className="space-y-3.5 p-5 lg:p-6"
            onSubmit={(e) => {
              e.preventDefault();
              onVerify({
                batch_number: batch.trim(),
                input_method: 'manual',
              });
            }}
          >
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Enter batch number</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="Batch number printed on the pack"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 font-mono text-sm text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#087F78] focus:ring-2 focus:ring-[#087F78]/15"
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Available product, manufacturer, batch, and expiry details appear with the result.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="h-10 rounded-md bg-[#087F78] px-4 text-sm font-semibold text-white transition hover:bg-[#066660] disabled:opacity-50"
              >
                {busy ? 'Verifying…' : s.checkBatch}
              </button>
              <span className="text-[11px] text-slate-500">
                Coverage: <b>{syncMeta?.alert_count ?? 0}</b> CDSCO alerts ({syncMeta?.coverage_from || '—'} → {syncMeta?.coverage_to || '—'})
              </span>
            </div>

            {samples && (
              <details className="border-t border-slate-100 pt-3">
                <summary className="cursor-pointer text-xs font-medium text-slate-600">Demo verification examples</summary>
                <div className="mt-2 flex flex-wrap gap-1.5">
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
              </details>
            )}
          </form>
        </div>
      </section>

      {/* Result Card */}
      <VerificationResultCard
        result={result}
        lang={lang}
        onReportConcern={onReportConcern}
        onSaveMedicine={(res) => {
          try {
            const saved = JSON.parse(localStorage.getItem('meditrace_consumer_meds') || 'null') || DEFAULT_PURCHASED_MEDS;
            const mfr = res.manufacturer_record;
            const item = {
              id: `pm-${Date.now()}`,
              name: res.product?.product_name || mfr?.name || 'Verified Medicine',
              batch_number: res.product?.batch_number || mfr?.batch_number || 'SCANNED',
              manufacture_date: mfr?.manufacture_date || '—',
              expiry_date: res.product?.expiry_date || mfr?.expiry_date || '—',
              used_case: mfr?.official_info_summary || 'Saved from verification scan.',
              when_to_take: 'Follow the dosage schedule on your prescription or pack label.',
              precautions: mfr?.warnings || mfr?.contraindications || 'Verify seal integrity before use.',
            };
            localStorage.setItem('meditrace_consumer_meds', JSON.stringify([item, ...saved]));
            alert(`Saved "${item.name}" to My Purchased Medicines!`);
          } catch {
            // ignore
          }
        }}
      />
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
