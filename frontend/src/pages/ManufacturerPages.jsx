import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileCheck2, Package, Plus, Printer, QrCode, ShieldAlert, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { DataTable, Modal, StatCard, StatusPill } from '../components/ui';

export function ManufacturerOverview({ dash, onNavigate }) {
  const icons = [Package, FileCheck2, ShieldAlert];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#087F78]">Manufacturer Workspace</div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">{dash?.headline || 'Manufacturer Portal'}</h1>
          <p className="mt-1 text-xs text-slate-500">{dash?.subhead}</p>
        </div>
        <button onClick={() => onNavigate('qr')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
          <QrCode className="h-4 w-4" /> Issue Signed QR Codes
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {(dash?.stats || []).map((s, i) => <StatCard key={s.label} label={s.label} value={s.value} delta={s.delta} tone={s.tone} icon={icons[i]} />)}
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-7">
          <h3 className="text-sm font-bold text-[#0F172A]">Monthly Alert Signals</h3>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dash?.chart || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="alerts" name="CDSCO Alerts" fill="#087F78" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-5">
          <h3 className="text-sm font-bold text-[#0F172A]">Recent Complaints</h3>
          <div className="mt-2 divide-y divide-slate-100">
            {(dash?.activity || []).map((a, i) => (
              <div key={i} className="flex items-start justify-between gap-2 py-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-900">{a.title}</div>
                  <div className="text-[11px] text-slate-500">{a.detail}</div>
                </div>
                <span className="text-[10px] text-slate-400">{a.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ManufacturerProductsPage({ medicines, batches, onRefresh, toast }) {
  const [medOpen, setMedOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(null);
  const [recallOpen, setRecallOpen] = useState(null);

  const [medForm, setMedForm] = useState({ product_code: '', name: '', generic_name: '', strength: '500 mg', dosage_form: 'Tablet', category: 'General', storage_instructions: 'Store below 25°C in dry place.', warnings: '' });
  const [bForm, setBForm] = useState({ medicine_id: '', batch_number: '', manufacture_date: '2026-01-15', expiry_date: '2028-01-15', quantity_manufactured: 1000 });
  const [rForm, setRForm] = useState({ title: '', issued_by: 'QA Lab', test_result: 'pass', summary: '', file: null });
  const [recForm, setRecForm] = useState({ reason: '', severity: 'critical' });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Medicines &amp; Batches</h1>
          <p className="mt-1 text-xs text-slate-500">Register medicines, manufacture batches, attach SHA-256 lab reports, or initiate recalls.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setMedOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#087F78] hover:text-[#087F78]">
            <Plus className="h-4 w-4" /> Register Medicine
          </button>
          <button onClick={() => setBatchOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
            <Plus className="h-4 w-4" /> Create Batch
          </button>
        </div>
      </div>

      <DataTable
        data={batches}
        exportName="manufacturer_batches.csv"
        searchPlaceholder="Search batch number or medicine…"
        columns={[
          { key: 'medicine_name', label: 'Medicine', render: (r) => <div><b className="text-slate-900">{r.medicine_name}</b><div className="text-[11px] text-slate-500">{r.strength} · {r.manufacturer}</div></div> },
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-semibold">{r.batch_number}</span> },
          { key: 'expiry_date', label: 'Expiry' },
          { key: 'quantity_manufactured', label: 'Units' },
          { key: 'package_count', label: 'QRs' },
          { key: 'status', label: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
          {
            key: 'actions',
            label: 'Actions',
            noExport: true,
            sortable: false,
            render: (r) => (
              <div className="flex gap-1.5">
                <button onClick={() => { setReportOpen(r); setRForm({ title: `CoA — ${r.batch_number}`, issued_by: 'QA Lab', test_result: 'pass', summary: '', file: null }); }} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium hover:border-[#087F78]">
                  Upload CoA
                </button>
                {r.status !== 'recalled' && (
                  <button onClick={() => { setRecallOpen(r); setRecForm({ reason: '', severity: 'critical' }); }} className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100">
                    Recall
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      {medOpen && (
        <Modal title="Register New Medicine" onClose={() => setMedOpen(false)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            try { await api.createMedicine(medForm); toast('Medicine registered.'); setMedOpen(false); onRefresh(); } catch (err) { toast(err.message, 'error'); }
          }}>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-700">Product Code *<input required value={medForm.product_code} onChange={(e) => setMedForm({ ...medForm, product_code: e.target.value })} placeholder="MED-099" className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
              <label className="text-xs font-semibold text-slate-700">Strength *<input required value={medForm.strength} onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            </div>
            <label className="block text-xs font-semibold text-slate-700">Brand Name *<input required value={medForm.name} onChange={(e) => setMedForm({ ...medForm, name: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            <label className="block text-xs font-semibold text-slate-700">Storage Instructions<input value={medForm.storage_instructions} onChange={(e) => setMedForm({ ...medForm, storage_instructions: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            <label className="block text-xs font-semibold text-slate-700">Warnings (official supplied info)<textarea rows={2} value={medForm.warnings} onChange={(e) => setMedForm({ ...medForm, warnings: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-xs font-normal" /></label>
            <button className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white">Register Medicine</button>
          </form>
        </Modal>
      )}

      {batchOpen && (
        <Modal title="Create Manufacturing Batch" onClose={() => setBatchOpen(false)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            try { await api.createBatch({ ...bForm, medicine_id: Number(bForm.medicine_id), quantity_manufactured: Number(bForm.quantity_manufactured) }); toast('Batch created.'); setBatchOpen(false); onRefresh(); } catch (err) { toast(err.message, 'error'); }
          }}>
            <label className="block text-xs font-semibold text-slate-700">Medicine *<select required value={bForm.medicine_id} onChange={(e) => setBForm({ ...bForm, medicine_id: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal"><option value="">Choose medicine…</option>{medicines.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.strength})</option>)}</select></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-700">Batch Number *<input required value={bForm.batch_number} onChange={(e) => setBForm({ ...bForm, batch_number: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs font-normal" /></label>
              <label className="text-xs font-semibold text-slate-700">Qty Manufactured<input type="number" min="1" required value={bForm.quantity_manufactured} onChange={(e) => setBForm({ ...bForm, quantity_manufactured: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
              <label className="text-xs font-semibold text-slate-700">Manufacture Date<input type="date" required value={bForm.manufacture_date} onChange={(e) => setBForm({ ...bForm, manufacture_date: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
              <label className="text-xs font-semibold text-slate-700">Expiry Date<input type="date" required value={bForm.expiry_date} onChange={(e) => setBForm({ ...bForm, expiry_date: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            </div>
            <button className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white">Create Batch</button>
          </form>
        </Modal>
      )}

      {reportOpen && (
        <Modal title={`Upload Lab Report: ${reportOpen.batch_number}`} subtitle="SHA-256 integrity hash is computed server-side." onClose={() => setReportOpen(null)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            if (!rForm.file) return toast('Attach a PDF or image file', 'error');
            const fd = new FormData();
            fd.append('batch_id', reportOpen.id);
            fd.append('title', rForm.title);
            fd.append('issued_by', rForm.issued_by);
            fd.append('test_result', rForm.test_result);
            fd.append('summary', rForm.summary);
            fd.append('file', rForm.file);
            try { await api.uploadQualityReport(fd); toast('Quality report uploaded & hashed with SHA-256.'); setReportOpen(null); onRefresh(); } catch (err) { toast(err.message, 'error'); }
          }}>
            <input required value={rForm.title} onChange={(e) => setRForm({ ...rForm, title: e.target.value })} placeholder="Report Title" className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs" />
            <div className="grid grid-cols-2 gap-3">
              <input required value={rForm.issued_by} onChange={(e) => setRForm({ ...rForm, issued_by: e.target.value })} placeholder="Lab Name" className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs" />
              <select value={rForm.test_result} onChange={(e) => setRForm({ ...rForm, test_result: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"><option value="pass">Pass</option><option value="fail">Fail</option><option value="pending">Pending</option></select>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600"><Upload className="h-4 w-4 text-[#087F78]" />{rForm.file ? rForm.file.name : 'Choose PDF or image report'}<input type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => setRForm({ ...rForm, file: e.target.files?.[0] || null })} /></label>
            <button className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white">Upload &amp; Compute SHA-256</button>
          </form>
        </Modal>
      )}

      {recallOpen && (
        <Modal title={`Initiate Recall: ${recallOpen.batch_number}`} subtitle="All packages in this batch will be marked recalled and holding retailers notified." onClose={() => setRecallOpen(null)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            try { await api.createRecall({ batch_id: recallOpen.id, ...recForm }); toast('Batch recall initiated.'); setRecallOpen(null); onRefresh(); } catch (err) { toast(err.message, 'error'); }
          }}>
            <select value={recForm.severity} onChange={(e) => setRecForm({ ...recForm, severity: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"><option value="critical">Critical</option><option value="warning">Warning</option><option value="info">Advisory</option></select>
            <textarea required rows={3} value={recForm.reason} onChange={(e) => setRecForm({ ...recForm, reason: e.target.value })} placeholder="Reason for recall…" className="w-full rounded-lg border border-slate-200 p-2.5 text-xs" />
            <button className="h-10 w-full rounded-lg bg-[#DC2626] text-xs font-semibold text-white hover:bg-red-700">Issue Recall</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function ManufacturerQrPage({ batches, toast }) {
  const [batchId, setBatchId] = useState('');
  const [count, setCount] = useState(1);
  const [issued, setIssued] = useState([]);
  const [images, setImages] = useState({});

  useEffect(() => {
    issued.forEach(async (item) => {
      if (!images[item.serial_number]) {
        const dataUrl = await QRCode.toDataURL(item.qr_payload, { width: 220, margin: 1 });
        setImages((prev) => ({ ...prev, [item.serial_number]: dataUrl }));
      }
    });
  }, [issued, images]);

  const generate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.issuePackages({ batch_id: Number(batchId), count: Number(count) });
      setIssued(res.issued);
      toast(`Generated ${res.issued.length} Ed25519-signed package QR code(s).`);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Ed25519 Package QR Generator</h1>
          <p className="mt-1 text-xs text-slate-500">Issue digitally signed unique package serials. Private signing key stays strictly server-side.</p>
        </div>
        <button onClick={() => window.print()} className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#087F78]">
          <Printer className="h-4 w-4" /> Print QR Sheet
        </button>
      </div>

      <form onSubmit={generate} className="no-print flex flex-wrap items-end gap-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <label className="min-w-[240px] flex-1 text-xs font-semibold text-slate-700">
          Batch *
          <select required value={batchId} onChange={(e) => setBatchId(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-normal">
            <option value="">Choose batch…</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.medicine_name} — {b.batch_number} (Exp {b.expiry_date})</option>)}
          </select>
        </label>
        <label className="w-28 text-xs font-semibold text-slate-700">
          Quantity
          <input type="number" min="1" max="10" value={count} onChange={(e) => setCount(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" />
        </label>
        <button className="h-10 rounded-lg bg-[#087F78] px-5 text-xs font-semibold text-white hover:bg-[#066660]">
          Generate Signed QR
        </button>
      </form>

      {issued.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {issued.map((pkg) => (
            <div key={pkg.serial_number} className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4 text-center shadow-card">
              {images[pkg.serial_number] && <img src={images[pkg.serial_number]} alt={pkg.serial_number} className="h-44 w-44 rounded-lg border border-slate-100 p-1" />}
              <div className="mt-2 font-mono text-xs font-bold text-slate-900">{pkg.serial_number}</div>
              <div className="text-[11px] text-slate-500">{pkg.product_name} · Batch {pkg.batch_number}</div>
              <div className="mt-1 text-[10px] text-slate-400">Signed key: {pkg.key_id}</div>
              <div className="no-print mt-3 flex gap-2">
                <a href={images[pkg.serial_number]} download={`${pkg.serial_number}.png`} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#087F78]">
                  <Download className="h-3 w-3" /> PNG
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
        <b>Pre-generated Hackathon Test QR Pack:</b> Ready-to-print QR codes for valid, tampered, expired, recalled, duplicate, and real CDSCO failing batches are stored in <code>qr-codes/index.html</code>.
      </div>
    </div>
  );
}

export function ManufacturerComplaintsPage({ complaints, onRefresh, toast }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Consumer Complaints Queue</h1>
      <DataTable
        data={complaints}
        columns={[
          { key: 'complaint_code', label: 'ID', render: (r) => <span className="font-mono font-semibold">{r.complaint_code}</span> },
          { key: 'product_name', label: 'Product' },
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono">{r.batch_number}</span> },
          { key: 'severity', label: 'Severity', render: (r) => <StatusPill>{r.severity}</StatusPill> },
          { key: 'status', label: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
          {
            key: 'update',
            label: 'Update Status',
            sortable: false,
            render: (r) => (
              <select
                value={r.status}
                onChange={async (e) => {
                  try {
                    await api.updateComplaint(r.id, { status: e.target.value });
                    toast(`Updated ${r.complaint_code} to ${e.target.value}`);
                    onRefresh();
                  } catch (err) {
                    toast(err.message, 'error');
                  }
                }}
                className="h-8 rounded border border-slate-200 bg-white px-2 text-[11px]"
              >
                <option value="received">received</option>
                <option value="triage">triage</option>
                <option value="investigating">investigating</option>
                <option value="resolved">resolved</option>
                <option value="closed">closed</option>
              </select>
            ),
          },
        ]}
      />
    </div>
  );
}
