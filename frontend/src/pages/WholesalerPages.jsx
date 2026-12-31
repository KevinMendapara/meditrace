import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Plus, Radio, Truck } from '../components/meditrace-icons';
import { api } from '../lib/api';
import { DataTable, Modal, StatCard, StatusPill } from '../components/ui';

export function WholesalerOverview({ dash, shipments = [], onNavigate }) {
  const icons = [Truck, AlertTriangle, Radio];
  const exceptions = shipments.filter((s) => s.discrepancy_flagged || s.seal_status === 'broken');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{dash?.headline || 'Warehouse Dashboard'}</h1>
          <p className="mt-0.5 text-xs text-slate-500">Shipments, carton tracking, seal status, and quantity discrepancy alerts.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => onNavigate('shipments')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
            <Truck className="h-4 w-4" /> Shipments &amp; Handovers
          </button>
          <button onClick={() => onNavigate('rfid')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Radio className="h-4 w-4 text-[#087F78]" /> RFID Console
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {(dash?.stats || []).map((s, i) => <StatCard key={s.label} label={s.label} value={s.value} delta={s.delta} tone={s.tone} icon={icons[i]} />)}
      </div>

      {exceptions.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50/60 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-[#DC2626]">
            <AlertTriangle className="h-4 w-4" />
            Quantity Discrepancy &amp; Tamper Seal Alerts ({exceptions.length})
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {exceptions.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-red-200 bg-white px-3 py-2 text-xs">
                <div>
                  <div className="font-mono font-bold text-slate-900">{s.shipment_code}</div>
                  <div className="text-[11px] text-slate-500">Observed {s.quantity_received ?? '—'} / Expected {s.quantity_expected} · Seal: {s.seal_status}</div>
                </div>
                <StatusPill tone="danger">{s.seal_status === 'broken' ? 'Seal Broken' : 'Qty Mismatch'}</StatusPill>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-7">
          <h3 className="text-sm font-bold text-[#0F172A]">Shipment Analytics</h3>
          <div className="mt-3 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dash?.chart || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="checks" name="Shipments" fill="#087F78" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-5">
          <h3 className="text-sm font-bold text-[#0F172A]">Recent Handover Records</h3>
          <div className="mt-2 divide-y divide-slate-100">
            {(dash?.activity || []).map((a, i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-900">{a.title}</div>
                  <div className="text-[11px] text-slate-500">{a.detail}</div>
                </div>
                <StatusPill tone={a.tone === 'danger' ? 'danger' : 'info'}>{a.time}</StatusPill>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WholesalerStockPage({ batches = [] }) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Warehouse Stock Quantity</h1>
        <p className="mt-0.5 text-xs text-slate-500">Track available batch quantities, expiry dates, and manufacturing status.</p>
      </div>
      <DataTable
        data={batches}
        exportName="warehouse_stock.csv"
        searchPlaceholder="Search medicine or batch…"
        columns={[
          { key: 'medicine_name', label: 'Medicine', render: (r) => <div><b className="text-slate-900">{r.medicine_name}</b><div className="text-[11px] text-slate-500">{r.strength} · {r.manufacturer}</div></div> },
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-semibold">{r.batch_number}</span> },
          { key: 'quantity_manufactured', label: 'Stock Qty', render: (r) => <span className="font-semibold">{r.quantity_manufactured} units</span> },
          { key: 'expiry_date', label: 'Expiry Date' },
          { key: 'status', label: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
        ]}
      />
    </div>
  );
}

export function WholesalerPartnersPage({ partners }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Suppliers &amp; Retailers</h1>
        <p className="mt-0.5 text-xs text-slate-500">Manage connected pharmaceutical manufacturers and retail pharmacies.</p>
      </div>
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-slate-800">Suppliers (Manufacturers)</h2>
        <DataTable
          data={partners?.manufacturers || []}
          columns={[
            { key: 'legal_name', label: 'Supplier Name', render: (r) => <b className="text-slate-900">{r.legal_name}</b> },
            { key: 'license_no', label: 'License' },
            { key: 'city', label: 'Location', render: (r) => `${r.city}, ${r.state}` },
            { key: 'verification_status', label: 'Status', render: (r) => <StatusPill>{r.verification_status}</StatusPill> },
          ]}
        />
      </div>
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-slate-800">Retailers (Pharmacies)</h2>
        <DataTable
          data={partners?.retailers || []}
          columns={[
            { key: 'legal_name', label: 'Pharmacy Name', render: (r) => <b className="text-slate-900">{r.legal_name}</b> },
            { key: 'license_no', label: 'License' },
            { key: 'city', label: 'Location', render: (r) => `${r.city}, ${r.state}` },
            { key: 'contact_phone', label: 'Contact' },
          ]}
        />
      </div>
    </div>
  );
}

export function WholesalerShipmentsPage({ shipments, batches, partners, onRefresh, toast }) {
  const [createOpen, setCreateOpen] = useState(false);
  const [handover, setHandover] = useState(null);
  const [form, setForm] = useState({ to_retailer_id: '', batch_id: '', cartons_expected: 20, quantity_expected: 200, destination_text: '', notes: '' });
  const [ev, setEv] = useState({ event_type: 'handover', location_text: 'Retailer Receiving Dock', quantity_observed: 200, seal_status: 'intact', source: 'manual', notes: '' });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Shipments &amp; Handovers</h1>
          <p className="mt-1 text-xs text-slate-500">Track cartons, tamper-evident seals, quantity discrepancies, and handover provenance.</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
          <Plus className="h-4 w-4" /> Create Shipment
        </button>
      </div>

      <DataTable
        data={shipments}
        exportName="wholesaler_shipments.csv"
        columns={[
          { key: 'shipment_code', label: 'Manifest', render: (r) => <span className="font-mono font-bold text-slate-900">{r.shipment_code}</span> },
          { key: 'batch_number', label: 'Batch', render: (r) => <div><b className="font-mono">{r.batch_number}</b><div className="text-[11px] text-slate-500">{r.medicine_name}</div></div> },
          { key: 'destination_text', label: 'Route', render: (r) => <span className="text-xs">{r.origin_text} → <b>{r.destination_text}</b></span> },
          { key: 'quantity_expected', label: 'Qty (Obs/Exp)', render: (r) => <span className={r.discrepancy_flagged ? 'font-bold text-[#DC2626]' : ''}>{r.quantity_received ?? '—'} / {r.quantity_expected}</span> },
          { key: 'seal_status', label: 'Seal', render: (r) => <StatusPill>{r.seal_status}</StatusPill> },
          { key: 'status', label: 'State', render: (r) => <StatusPill>{r.status.replace('_', ' ')}</StatusPill> },
          {
            key: 'action',
            label: 'Action',
            noExport: true,
            sortable: false,
            render: (r) => (
              <button
                onClick={() => {
                  setHandover(r);
                  setEv({ event_type: 'handover', location_text: r.destination_text || '', quantity_observed: r.quantity_expected, seal_status: r.seal_status, source: 'manual', notes: '' });
                }}
                className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-semibold hover:border-[#087F78] hover:text-[#087F78]"
              >
                Log Event
              </button>
            ),
          },
        ]}
      />

      {createOpen && (
        <Modal title="Create Outgoing Shipment" onClose={() => setCreateOpen(false)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createShipment({
                  to_retailer_id: form.to_retailer_id ? Number(form.to_retailer_id) : null,
                  batch_id: form.batch_id ? Number(form.batch_id) : null,
                  cartons_expected: Number(form.cartons_expected),
                  quantity_expected: Number(form.quantity_expected),
                  destination_text: form.destination_text || undefined,
                  notes: form.notes || undefined,
                });
                toast('Shipment manifest created.');
                setCreateOpen(false);
                onRefresh();
              } catch (err) {
                toast(err.message, 'error');
              }
            }}
          >
            <label className="block text-xs font-semibold text-slate-700">Retailer<select value={form.to_retailer_id} onChange={(e) => setForm({ ...form, to_retailer_id: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal"><option value="">Select retailer…</option>{(partners?.retailers || []).map((r) => <option key={r.id} value={r.id}>{r.legal_name} ({r.city})</option>)}</select></label>
            <label className="block text-xs font-semibold text-slate-700">Batch<select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal"><option value="">Select batch…</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.medicine_name} — {b.batch_number}</option>)}</select></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">Cartons<input type="number" min="1" value={form.cartons_expected} onChange={(e) => setForm({ ...form, cartons_expected: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
              <label className="block text-xs font-semibold text-slate-700">Total Units<input type="number" min="1" value={form.quantity_expected} onChange={(e) => setForm({ ...form, quantity_expected: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            </div>
            <label className="block text-xs font-semibold text-slate-700">Destination<input value={form.destination_text} onChange={(e) => setForm({ ...form, destination_text: e.target.value })} placeholder="City / Pharmacy" className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            <button className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white">Dispatch Shipment</button>
          </form>
        </Modal>
      )}

      {handover && (
        <Modal title={`Log Handover: ${handover.shipment_code}`} subtitle={`Expected ${handover.quantity_expected} units`} onClose={() => setHandover(null)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await api.logShipmentEvent(handover.id, { ...ev, quantity_observed: Number(ev.quantity_observed) });
                toast(res.discrepancy_flagged ? 'Discrepancy flagged! Shipment moved to exception.' : 'Handover event logged.');
                setHandover(null);
                onRefresh();
              } catch (err) {
                toast(err.message, 'error');
              }
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">Event Type<select value={ev.event_type} onChange={(e) => setEv({ ...ev, event_type: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal"><option value="handover">Handover</option><option value="delivered">Delivered</option><option value="seal_check">Seal Check</option><option value="rfid_scan">Simulated RFID Read</option></select></label>
              <label className="block text-xs font-semibold text-slate-700">Source<select value={ev.source} onChange={(e) => setEv({ ...ev, source: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal"><option value="manual">Manual Record</option><option value="simulated_rfid">Simulated RFID Event</option></select></label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">Observed Qty<input type="number" min="0" value={ev.quantity_observed} onChange={(e) => setEv({ ...ev, quantity_observed: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
              <label className="block text-xs font-semibold text-slate-700">Seal Status<select value={ev.seal_status} onChange={(e) => setEv({ ...ev, seal_status: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal"><option value="intact">Intact</option><option value="broken">Broken (flags alert)</option></select></label>
            </div>
            <label className="block text-xs font-semibold text-slate-700">Location<input value={ev.location_text} onChange={(e) => setEv({ ...ev, location_text: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal" /></label>
            <textarea rows={2} value={ev.notes} onChange={(e) => setEv({ ...ev, notes: e.target.value })} placeholder="Notes…" className="w-full rounded-lg border border-slate-200 p-2.5 text-xs" />
            <button className="h-10 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white">Save Event</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function RfidSimulationPage({ tags, shipments, onRefresh, toast }) {
  const [label, setLabel] = useState('');
  const [uid, setUid] = useState('');
  const [carton, setCarton] = useState('');
  const [scanLoc, setScanLoc] = useState('WH-MUM-01 Dispatch Gate');
  const [shipId, setShipId] = useState('');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Simulated RFID Tag &amp; Gate Console</h1>
        <p className="mt-1 text-xs text-slate-500">All reads below are explicitly marked <StatusPill tone="info">SIMULATED</StatusPill> — architecture is extensible to UHF RFID hardware.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <form
          className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-5"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api.registerRfidTag({ tag_label: label, raw_uid: uid, carton_code: carton || undefined });
              toast('Simulated RFID tag registered (UID hashed with SHA-256).');
              setLabel(''); setUid(''); setCarton('');
              onRefresh();
            } catch (err) {
              toast(err.message, 'error');
            }
          }}
        >
          <h3 className="text-sm font-bold text-[#0F172A]">Register Simulated Tag</h3>
          <input required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Tag label (e.g. MT-RFID-SIM-050)" className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs" />
          <input required value={uid} onChange={(e) => setUid(e.target.value)} placeholder="Raw UID (stored SHA-256 hashed)" className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs" />
          <input value={carton} onChange={(e) => setCarton(e.target.value)} placeholder="Carton code (optional)" className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs" />
          <button className="h-9 w-full rounded-lg bg-[#087F78] text-xs font-semibold text-white">Register Tag (Simulated)</button>
          <div className="border-t border-slate-100 pt-3">
            <label className="text-[11px] font-semibold text-slate-600">Simulated Gate Location</label>
            <input value={scanLoc} onChange={(e) => setScanLoc(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs" />
            <select value={shipId} onChange={(e) => setShipId(e.target.value)} className="mt-2 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs">
              <option value="">Optional: attach event to shipment…</option>
              {shipments.map((s) => <option key={s.id} value={s.id}>{s.shipment_code}</option>)}
            </select>
          </div>
        </form>

        <div className="lg:col-span-7">
          <DataTable
            data={tags}
            columns={[
              { key: 'tag_label', label: 'Tag Label', render: (r) => <span className="font-mono font-semibold">{r.tag_label}</span> },
              { key: 'carton_code', label: 'Carton' },
              { key: 'is_simulated', label: 'Source', render: () => <StatusPill tone="info">SIMULATED</StatusPill> },
              { key: 'last_location', label: 'Last Gate' },
              {
                key: 'scan',
                label: 'Action',
                sortable: false,
                render: (r) => (
                  <button
                    onClick={async () => {
                      try {
                        await api.simulateRfidScan({ tag_label: r.tag_label, location_text: scanLoc, shipment_id: shipId ? Number(shipId) : null });
                        toast(`Simulated scan recorded for ${r.tag_label}`);
                        onRefresh();
                      } catch (err) {
                        toast(err.message, 'error');
                      }
                    }}
                    className="rounded border border-[#087F78] px-2.5 py-1 text-[11px] font-semibold text-[#087F78] hover:bg-[#EEF9F8]"
                  >
                    Simulate Read
                  </button>
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
