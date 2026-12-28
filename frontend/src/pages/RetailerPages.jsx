import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Boxes, Clock3, FileCheck2, Plus, ShieldAlert, ShoppingCart } from 'lucide-react';
import { api } from '../lib/api';
import { DataTable, Modal, StatCard, StatusPill } from '../components/ui';

export function RetailerOverview({ dash, onNavigate }) {
  const stats = dash?.stats || [];
  const icons = [Boxes, Clock3, ShoppingCart];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#087F78]">Retailer Workspace</div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">{dash?.headline || 'Pharmacy Inventory'}</h1>
          <p className="mt-1 text-xs text-slate-500">{dash?.subhead}</p>
        </div>
        <button onClick={() => onNavigate('inventory')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
          <Boxes className="h-4 w-4" /> Manage Inventory
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s, i) => <StatCard key={s.label} label={s.label} value={s.value} delta={s.delta} tone={s.tone} icon={icons[i]} />)}
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-7">
          <h3 className="text-sm font-bold text-[#0F172A]">Monthly Alert &amp; Check Volume</h3>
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
          <h3 className="text-sm font-bold text-[#0F172A]">Stock Highlights</h3>
          <div className="mt-2 divide-y divide-slate-100">
            {(dash?.activity || []).map((a, i) => (
              <div key={i} className="flex items-start justify-between gap-2 py-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-900">{a.title}</div>
                  <div className="text-[11px] text-slate-500">{a.detail}</div>
                </div>
                <StatusPill tone={a.tone === 'danger' ? 'danger' : a.tone === 'warning' ? 'warn' : 'safe'}>{a.time}</StatusPill>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RetailerInventoryPage({ inventory, batches, onRefresh, toast }) {
  const [filter, setFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [qModal, setQModal] = useState(null);
  const [saleModal, setSaleModal] = useState(null);
  const [form, setForm] = useState({ batch_id: '', quantity_on_hand: 20, reorder_level: 15, unit_price: 95, shelf_location: 'A2-R1' });
  const [qForm, setQForm] = useState({ action: 'hold', quantity: 10, reason: '' });
  const [saleQty, setSaleQty] = useState(1);

  const visible = inventory.filter((i) => {
    if (filter === 'low_stock') return i.is_low_stock;
    if (filter === 'held') return i.quarantine_status === 'held';
    if (filter === 'expiring') return i.is_expiring_soon || i.is_expired;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Batch Inventory</h1>
          <p className="mt-1 text-xs text-slate-500">Batch-wise stock tracking, expiry warnings, sales deductions, and quarantine holds.</p>
        </div>
        <button onClick={() => setAddOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
          <Plus className="h-4 w-4" /> Add Stock Batch
        </button>
      </div>

      <DataTable
        data={visible}
        exportName="retailer_inventory.csv"
        searchPlaceholder="Search medicine, batch, manufacturer…"
        toolbarExtra={
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700">
            <option value="">All stock</option>
            <option value="low_stock">Low stock</option>
            <option value="expiring">Expired / expiring ≤ 90d</option>
            <option value="held">Quarantined</option>
          </select>
        }
        columns={[
          { key: 'medicine_name', label: 'Medicine', render: (r) => <div><b className="text-slate-900">{r.medicine_name}</b><div className="text-[11px] text-slate-500">{r.strength} · {r.manufacturer}</div></div> },
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-semibold">{r.batch_number}</span> },
          { key: 'quantity_on_hand', label: 'Qty', render: (r) => <span className={r.is_low_stock ? 'font-bold text-[#D97706]' : 'font-semibold'}>{r.quantity_on_hand} packs</span> },
          { key: 'expiry_date', label: 'Expiry', render: (r) => <span className={r.is_expired ? 'font-bold text-[#DC2626]' : r.is_expiring_soon ? 'font-semibold text-[#D97706]' : ''}>{r.expiry_date}</span> },
          { key: 'quarantine_status', label: 'Status', render: (r) => <StatusPill>{r.quarantine_status === 'held' ? 'HELD' : r.is_expired ? 'EXPIRED' : r.is_low_stock ? 'LOW STOCK' : 'CLEAR'}</StatusPill> },
          {
            key: 'actions',
            label: 'Actions',
            sortable: false,
            noExport: true,
            render: (r) => (
              <div className="flex gap-1.5">
                {r.quarantine_status !== 'held' && !r.is_expired && (
                  <button onClick={() => { setSaleModal(r); setSaleQty(1); }} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium hover:border-[#087F78] hover:text-[#087F78]">
                    Sell
                  </button>
                )}
                <button
                  onClick={() => {
                    setQModal(r);
                    setQForm({ action: r.quarantine_status === 'held' ? 'release' : 'hold', quantity: Math.max(1, r.quantity_on_hand), reason: '' });
                  }}
                  className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                >
                  {r.quarantine_status === 'held' ? 'Release' : 'Quarantine'}
                </button>
              </div>
            ),
          },
        ]}
      />

      {addOpen && (
        <Modal title="Add Batch to Inventory" onClose={() => setAddOpen(false)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.addInventory({ ...form, batch_id: Number(form.batch_id), quantity_on_hand: Number(form.quantity_on_hand), reorder_level: Number(form.reorder_level), unit_price: Number(form.unit_price) });
                toast('Inventory batch added.');
                setAddOpen(false);
                onRefresh();
              } catch (err) {
                toast(err.message, 'error');
              }
            }}
          >
            <label className="block text-xs font-semibold text-slate-700">
              Select Batch *
              <select required value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal">
                <option value="">Choose a batch…</option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.medicine_name} — {b.batch_number} (Exp {b.expiry_date})</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">Quantity<input type="number" min="1" required value={form.quantity_on_hand} onChange={(e) => setForm({ ...form, quantity_on_hand: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
              <label className="block text-xs font-semibold text-slate-700">Reorder Level<input type="number" min="0" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
              <label className="block text-xs font-semibold text-slate-700">Unit Price (₹)<input type="number" min="0" step="0.01" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
              <label className="block text-xs font-semibold text-slate-700">Shelf Location<input value={form.shelf_location} onChange={(e) => setForm({ ...form, shelf_location: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            </div>
            <button className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white hover:bg-[#066660]">Save Stock</button>
          </form>
        </Modal>
      )}

      {qModal && (
        <Modal title={`Quarantine Action: ${qModal.batch_number}`} subtitle={qModal.medicine_name} onClose={() => setQModal(null)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.quarantine(qModal.id, { ...qForm, quantity: Number(qForm.quantity) });
                toast(`Quarantine action '${qForm.action}' recorded.`);
                setQModal(null);
                onRefresh();
              } catch (err) {
                toast(err.message, 'error');
              }
            }}
          >
            <select value={qForm.action} onChange={(e) => setQForm({ ...qForm, action: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs">
              <option value="hold">Place on quarantine hold</option>
              <option value="release">Release back to stock</option>
              <option value="dispose">Dispose / write off</option>
            </select>
            <input type="number" min="1" value={qForm.quantity} onChange={(e) => setQForm({ ...qForm, quantity: e.target.value })} placeholder="Quantity" className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs" />
            <textarea required rows={3} value={qForm.reason} onChange={(e) => setQForm({ ...qForm, reason: e.target.value })} placeholder="Reason for quarantine action (logged in audit trail)…" className="w-full rounded-lg border border-slate-200 p-2.5 text-xs" />
            <button className="h-10 w-full rounded-lg bg-[#DC2626] text-xs font-semibold text-white hover:bg-red-700">Confirm Quarantine Action</button>
          </form>
        </Modal>
      )}

      {saleModal && (
        <Modal title={`Record Sale: ${saleModal.medicine_name}`} subtitle={`Available: ${saleModal.quantity_on_hand} packs · ₹${saleModal.unit_price}/pack`} onClose={() => setSaleModal(null)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.recordSale({ batch_id: saleModal.batch_id, quantity: Number(saleQty), unit_price: saleModal.unit_price || 100 });
                toast('Sale recorded & stock updated.');
                setSaleModal(null);
                onRefresh();
              } catch (err) {
                toast(err.message, 'error');
              }
            }}
          >
            <label className="block text-xs font-semibold text-slate-700">Quantity sold<input type="number" min="1" max={saleModal.quantity_on_hand} value={saleQty} onChange={(e) => setSaleQty(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            <button className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white hover:bg-[#066660]">Complete Sale</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function RetailerTransactionsPage({ transactions }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Purchases &amp; Sales</h1>
      <div>
        <h2 className="mb-2 text-sm font-bold text-slate-800">Retail Sales</h2>
        <DataTable
          data={transactions?.sales || []}
          exportName="retailer_sales.csv"
          columns={[
            { key: 'invoice_no', label: 'Invoice', render: (r) => <span className="font-mono font-semibold">{r.invoice_no}</span> },
            { key: 'medicine_name', label: 'Medicine' },
            { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono">{r.batch_number}</span> },
            { key: 'quantity', label: 'Qty' },
            { key: 'total_amount', label: 'Total', render: (r) => `₹${Number(r.total_amount).toFixed(2)}` },
            { key: 'status', label: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
          ]}
        />
      </div>
      <div>
        <h2 className="mb-2 text-sm font-bold text-slate-800">Supplier Purchases</h2>
        <DataTable
          data={transactions?.purchases || []}
          exportName="retailer_purchases.csv"
          columns={[
            { key: 'invoice_no', label: 'PO Invoice', render: (r) => <span className="font-mono font-semibold">{r.invoice_no}</span> },
            { key: 'wholesaler', label: 'Supplier' },
            { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono">{r.batch_number}</span> },
            { key: 'quantity', label: 'Qty' },
            { key: 'total_amount', label: 'Total', render: (r) => `₹${Number(r.total_amount).toFixed(2)}` },
            { key: 'status', label: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
          ]}
        />
      </div>
    </div>
  );
}

export function QualityAndRecallsPage({ alerts, recalls, reports, quarantineLogs }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Quality Reports, Recalls &amp; CDSCO Alerts</h1>
        <p className="mt-1 text-xs text-slate-500">Review active recalls, CoA SHA-256 integrity records, and published CDSCO quality alerts.</p>
      </div>
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#DC2626]"><ShieldAlert className="h-4 w-4" /> Active Manufacturer Recalls</h2>
        <DataTable
          data={recalls}
          columns={[
            { key: 'recall_code', label: 'Code', render: (r) => <span className="font-mono font-bold text-red-700">{r.recall_code}</span> },
            { key: 'medicine_name', label: 'Medicine' },
            { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono">{r.batch_number}</span> },
            { key: 'severity', label: 'Severity', render: (r) => <StatusPill>{r.severity}</StatusPill> },
            { key: 'reason', label: 'Reason' },
          ]}
        />
      </div>
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><FileCheck2 className="h-4 w-4 text-[#087F78]" /> Lab Quality Reports (SHA-256 Verified)</h2>
        <DataTable
          data={reports}
          columns={[
            { key: 'title', label: 'Report Title' },
            { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono">{r.batch_number}</span> },
            { key: 'test_result', label: 'Result', render: (r) => <StatusPill>{r.test_result}</StatusPill> },
            { key: 'sha256_hash', label: 'SHA-256 Integrity', render: (r) => <code className="text-[10px] text-slate-500">{r.sha256_hash.slice(0, 16)}…</code> },
          ]}
        />
      </div>
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><AlertTriangle className="h-4 w-4 text-[#D97706]" /> Published CDSCO Alerts ({alerts.length})</h2>
        <DataTable
          data={alerts}
          exportName="cdsco_published_alerts.csv"
          columns={[
            { key: 'product_name', label: 'Drug Name', render: (r) => <span className="font-medium text-slate-900">{r.product_name}</span> },
            { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-bold">{r.batch_number}</span> },
            { key: 'alert_type', label: 'Type', render: (r) => <StatusPill tone={r.alert_type === 'SPURIOUS' ? 'danger' : 'warn'}>{r.alert_type}</StatusPill> },
            { key: 'reporting_label', label: 'Month' },
            { key: 'source_file', label: 'PDF Source', render: (r) => <span className="text-[11px] text-slate-500">{r.source_file} p.{r.source_page}</span> },
          ]}
        />
      </div>
      {quarantineLogs && (
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">Quarantine Audit Log</h2>
          <DataTable
            data={quarantineLogs}
            exportName="quarantine_log.csv"
            columns={[
              { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-semibold">{r.batch_number}</span> },
              { key: 'action', label: 'Action', render: (r) => <StatusPill>{r.action}</StatusPill> },
              { key: 'quantity', label: 'Qty' },
              { key: 'reason', label: 'Reason' },
              { key: 'created_at', label: 'Logged At', render: (r) => new Date(r.created_at).toLocaleString() },
            ]}
          />
        </div>
      )}
    </div>
  );
}
