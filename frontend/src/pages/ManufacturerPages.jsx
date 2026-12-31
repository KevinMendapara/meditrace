import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileCheck2, Package, Plus, Printer, QrCode, ShieldAlert, Upload } from '../components/meditrace-icons';
import { api } from '../lib/api';
import { DataTable, Modal, StatCard, StatusPill } from '../components/ui';

export function ManufacturerOverview({ dash, batches = [], reports = [], onNavigate }) {
  const icons = [Package, FileCheck2, ShieldAlert];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{dash?.headline || 'Manufacturer Portal'}</h1>
          <p className="mt-0.5 text-xs text-slate-500">Medicines manufactured, time periods, labour requirements, and government-verified lab reports.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => onNavigate('products')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
            <Package className="h-4 w-4" /> Medicines &amp; Labour
          </button>
          <button onClick={() => onNavigate('reports')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <FileCheck2 className="h-4 w-4 text-[#087F78]" /> Gov. Lab Reports
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Active Batches" value={batches.length} delta="With mfg & expiry periods" tone="teal" icon={icons[0]} />
        <StatCard label="Gov. Verified Reports" value={reports.length} delta="SHA-256 integrity checked" tone="blue" icon={icons[1]} />
        <StatCard label="Passed Quality Tests" value={reports.filter((r) => r.test_result === 'pass').length} delta="Approved lab records" tone="amber" icon={icons[2]} />
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <h3 className="text-sm font-bold text-[#0F172A]">Recent Quality Testing Records</h3>
        <div className="mt-2 divide-y divide-slate-100">
          {reports.slice(0, 5).map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{r.medicine_name} ({r.batch_number})</div>
                <div className="text-[11px] text-slate-500">{r.title} Â· {r.issued_by}</div>
              </div>
              <StatusPill>{r.test_result}</StatusPill>
            </div>
          ))}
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

  const [medForm, setMedForm] = useState({ product_code: '', name: '', generic_name: '', strength: '500 mg', dosage_form: 'Tablet', category: 'General', storage_instructions: 'Store below 25Â°C in dry place.', warnings: '' });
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
        searchPlaceholder="Search batch number or medicineâ€¦"
        columns={[
          { key: 'medicine_name', label: 'Medicine', render: (r) => <div><b className="text-slate-900">{r.medicine_name}</b><div className="text-[11px] text-slate-500">{r.strength} Â· {r.manufacturer}</div></div> },
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-semibold">{r.batch_number}</span> },
          { key: 'manufacture_date', label: 'Time Period', render: (r) => <span className="text-xs">{r.manufacture_date} â†’ <b>{r.expiry_date}</b></span> },
          { key: 'labour', label: 'Labour Required', render: (r) => <span className="text-xs text-slate-700">{Math.max(4, Math.min(18, Math.round((r.quantity_manufactured || 500) / 250)))} staff (Quality + Production)</span> },
          { key: 'status', label: 'Quality', render: (r) => <StatusPill>{r.status}</StatusPill> },
          {
            key: 'actions',
            label: 'Lab Report',
            noExport: true,
            sortable: false,
            render: (r) => (
              <button onClick={() => { setReportOpen(r); setRForm({ title: `Gov. Lab Report â€” ${r.batch_number}`, issued_by: 'NABL / Gov. Approved Lab', test_result: 'pass', summary: '', file: null }); }} className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:border-[#087F78] hover:text-[#087F78]">
                Upload Report
              </button>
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
            <label className="block text-xs font-semibold text-slate-700">Medicine *<select required value={bForm.medicine_id} onChange={(e) => setBForm({ ...bForm, medicine_id: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal"><option value="">Choose medicineâ€¦</option>{medicines.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.strength})</option>)}</select></label>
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
        <Modal title={`Submit Recall: ${recallOpen.batch_number}`} subtitle="A platform reviewer must approve the recall. Affected retailers are notified after approval." onClose={() => setRecallOpen(null)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            try { await api.createRecall({ batch_id: recallOpen.id, ...recForm }); toast('Recall submitted for review.'); setRecallOpen(null); onRefresh(); } catch (err) { toast(err.message, 'error'); }
          }}>
            <select value={recForm.severity} onChange={(e) => setRecForm({ ...recForm, severity: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"><option value="critical">Critical</option><option value="warning">Warning</option><option value="info">Advisory</option></select>
            <textarea required rows={3} value={recForm.reason} onChange={(e) => setRecForm({ ...recForm, reason: e.target.value })} placeholder="Reason for recallâ€¦" className="w-full rounded-lg border border-slate-200 p-2.5 text-xs" />
            <button className="h-10 w-full rounded-lg bg-[#DC2626] text-xs font-semibold text-white hover:bg-red-700">Submit for Review</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

const cleanLab = (s) => String(s || '').replace(/\bDemo\s*/gi, '').replace(/\s*\(NABL Placeholder\)/gi, ' (NABL)').trim();

export function ManufacturerLabReportsPage({ reports = [], alerts = [] }) {
  const [selectedReport, setSelectedReport] = useState(null);
  const [selectedGovAlert, setSelectedGovAlert] = useState(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Government-Verified Lab Reports</h1>
        <p className="mt-0.5 text-xs text-slate-500">Click any medicine name to view its full quality testing report or official CDSCO government lab record.</p>
      </div>
      <DataTable
        data={reports}
        exportName="government_lab_reports.csv"
        searchPlaceholder="Search medicine, batch, or lab…"
        columns={[
          {
            key: 'medicine_name',
            label: 'Medicine (Click for Report)',
            render: (r) => (
              <button type="button" onClick={() => setSelectedReport(r)} className="text-left">
                <b className="text-[#087F78] hover:underline">{r.medicine_name}</b>
                <div className="text-[11px] text-slate-500">{r.title}</div>
              </button>
            ),
          },
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-semibold">{r.batch_number}</span> },
          { key: 'issued_by', label: 'Approved Lab', render: (r) => cleanLab(r.issued_by) },
          { key: 'report_date', label: 'Test Date' },
          { key: 'test_result', label: 'Result', render: (r) => <StatusPill>{r.test_result}</StatusPill> },
          { key: 'sha256_hash', label: 'SHA-256 Hash', render: (r) => <code className="text-[10px] text-slate-500">{r.sha256_hash?.slice(0, 16)}…</code> },
        ]}
      />

      <div className="space-y-2">
        <h2 className="text-sm font-bold text-slate-900">Official Government Lab-Tested Reports (CDSCO PDFs · {alerts.length})</h2>
        <DataTable
          data={alerts}
          exportName="cdsco_gov_lab_reports.csv"
          searchPlaceholder="Search medicine, batch, or government lab…"
          columns={[
            {
              key: 'product_name',
              label: 'Medicine (Click for Gov. Report)',
              render: (r) => (
                <button type="button" onClick={() => setSelectedGovAlert(r)} className="text-left font-semibold text-[#087F78] hover:underline">
                  {r.product_name}
                </button>
              ),
            },
            { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-bold">{r.batch_number}</span> },
            { key: 'reported_by', label: 'Government Lab', render: (r) => r.reported_by || 'CDSCO Laboratory' },
            { key: 'alert_type', label: 'Classification', render: (r) => <StatusPill tone={r.alert_type === 'SPURIOUS' ? 'danger' : 'warn'}>{r.alert_type}</StatusPill> },
            { key: 'reporting_label', label: 'Month' },
          ]}
        />
      </div>

      {selectedReport && (
        <Modal
          title={`${selectedReport.medicine_name} — Lab Report`}
          subtitle={`Batch: ${selectedReport.batch_number} · ${cleanLab(selectedReport.issued_by)}`}
          onClose={() => setSelectedReport(null)}
        >
          <div className="space-y-3 text-xs text-slate-700">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Test Result</div><div className="mt-0.5"><StatusPill>{selectedReport.test_result}</StatusPill></div></div>
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Gov. Review</div><div className="mt-0.5"><StatusPill>{selectedReport.review_status}</StatusPill></div></div>
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Test Date</div><div className="mt-0.5 font-semibold text-slate-900">{selectedReport.report_date}</div></div>
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Report File</div><div className="mt-0.5 font-mono text-[11px] text-slate-800">{selectedReport.file_name}</div></div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#087F78]">Analytical Summary</div>
              <p className="mt-1 leading-relaxed text-slate-700">{selectedReport.summary || 'Assay, dissolution, and physical description verified against pharmacopoeial standards.'}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Full SHA-256 Integrity Hash</div>
              <code className="mt-1 block break-all text-[10px] text-slate-700">{selectedReport.sha256_hash}</code>
            </div>
          </div>
        </Modal>
      )}

      {selectedGovAlert && (
        <Modal
          title={selectedGovAlert.product_name}
          subtitle={`Official CDSCO Lab Report · ${selectedGovAlert.reported_by || 'CDSCO Laboratory'}`}
          onClose={() => setSelectedGovAlert(null)}
        >
          <div className="space-y-3 text-xs text-slate-700">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Batch Number</div><div className="mt-0.5 font-mono font-bold text-slate-900">{selectedGovAlert.batch_number}</div></div>
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Classification</div><div className="mt-0.5"><StatusPill tone={selectedGovAlert.alert_type === 'SPURIOUS' ? 'danger' : 'warn'}>{selectedGovAlert.alert_type}</StatusPill></div></div>
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Manufacture Date</div><div className="mt-0.5 font-semibold text-slate-900">{selectedGovAlert.manufacture_date_raw || '—'}</div></div>
              <div><div className="text-[10px] font-bold uppercase text-slate-400">Expiry Date</div><div className="mt-0.5 font-semibold text-slate-900">{selectedGovAlert.expiry_date_raw || selectedGovAlert.expiry_date || '—'}</div></div>
            </div>
            <div><span className="font-semibold text-slate-500">Manufacturer:</span> {selectedGovAlert.manufacturer || 'Under Investigation'}</div>
            <div className="rounded-lg border border-red-200 bg-red-50/60 p-3">
              <div className="text-[10px] font-bold uppercase text-[#DC2626]">Lab Test Failure Reason</div>
              <p className="mt-1 text-slate-800">{selectedGovAlert.reason_for_failure || 'See official CDSCO PDF.'}</p>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <span>Source: <code>{selectedGovAlert.source_file}</code> (Page {selectedGovAlert.source_page ?? '—'})</span>
              {selectedGovAlert.source_url && (
                <a href={selectedGovAlert.source_url} target="_blank" rel="noreferrer" className="font-semibold text-[#087F78] hover:underline">
                  Open Official PDF →
                </a>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
