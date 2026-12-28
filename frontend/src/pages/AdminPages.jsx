import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, FileCheck2, RefreshCw, Shield, ShieldAlert, Upload, Users } from 'lucide-react';
import { api } from '../lib/api';
import { DataTable, StatCard, StatusPill } from '../components/ui';

export function AdminOverview({ dash, onNavigate }) {
  const icons = [FileCheck2, Users, ShieldAlert];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#087F78]">Super Admin Workspace</div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">{dash?.headline || 'Platform Governance'}</h1>
          <p className="mt-1 text-xs text-slate-500">{dash?.subhead}</p>
        </div>
        <button onClick={() => onNavigate('cdsco')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
          <FileCheck2 className="h-4 w-4" /> Review Staged CDSCO Alerts
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {(dash?.stats || []).map((s, i) => <StatCard key={s.label} label={s.label} value={s.value} delta={s.delta} tone={s.tone} icon={icons[i]} />)}
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-7">
          <h3 className="text-sm font-bold text-[#0F172A]">CDSCO Alerts by State / Lab</h3>
          <p className="text-xs text-slate-500">Hotspot distribution across extracted government reports</p>
          <div className="mt-3 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dash?.by_state || []} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="state" width={95} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="count" name="Flagged Batches" fill="#087F78" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-5">
          <h3 className="text-sm font-bold text-[#0F172A]">Latest Audit Events</h3>
          <div className="mt-2 divide-y divide-slate-100">
            {(dash?.activity || []).map((a, i) => (
              <div key={i} className="flex items-start justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[11px] font-bold text-slate-900">{a.title}</div>
                  <div className="truncate text-[11px] text-slate-500">{a.detail}</div>
                </div>
                <span className="shrink-0 text-[10px] text-slate-400">{a.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminCdscoPage({ alerts, onRefresh, toast }) {
  const [filter, setFilter] = useState('staged');
  const [uploading, setUploading] = useState(false);

  const visible = filter === 'all' ? alerts : alerts.filter((a) => a.publication_status === filter);

  const handleUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.adminUploadCdscoPdf(fd);
      toast(`Extracted ${res.extracted_rows} rows (${res.newly_staged} newly staged for review) from ${res.file}.`);
      setFilter('staged');
      onRefresh();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">CDSCO PDF Ingestion &amp; Review</h1>
          <p className="mt-1 text-xs text-slate-500">Upload government NSQ/Spurious PDFs, review extracted fields, and approve before publishing to offline clients.</p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]">
          <Upload className="h-4 w-4" />
          {uploading ? 'Extracting PDF…' : 'Upload CDSCO PDF'}
          <input type="file" accept="application/pdf,.pdf" className="hidden" disabled={uploading} onChange={(e) => handleUpload(e.target.files?.[0])} />
        </label>
      </div>

      <DataTable
        data={visible}
        exportName="cdsco_alerts_ledger.csv"
        searchPlaceholder="Search batch, product, manufacturer, PDF…"
        toolbarExtra={
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs">
            <option value="staged">Staged (pending review)</option>
            <option value="approved">Approved (published)</option>
            <option value="rejected">Rejected</option>
            <option value="all">All records ({alerts.length})</option>
          </select>
        }
        columns={[
          { key: 'product_name', label: 'Drug Name', render: (r) => <div className="max-w-[220px]"><b className="line-clamp-1 text-slate-900">{r.product_name}</b><div className="truncate text-[10px] text-slate-400">{r.source_file} p.{r.source_page}</div></div> },
          { key: 'batch_number', label: 'Batch', render: (r) => <span className="font-mono font-bold">{r.batch_number}</span> },
          { key: 'alert_type', label: 'Type', render: (r) => <StatusPill tone={r.alert_type === 'SPURIOUS' ? 'danger' : 'warn'}>{r.alert_type}</StatusPill> },
          { key: 'reporting_label', label: 'Month' },
          { key: 'publication_status', label: 'Review', render: (r) => <StatusPill>{r.publication_status}</StatusPill> },
          {
            key: 'action',
            label: 'Decision',
            noExport: true,
            sortable: false,
            render: (r) => (
              <div className="flex gap-1.5">
                {r.publication_status !== 'approved' && (
                  <button
                    onClick={async () => {
                      await api.adminReviewAlert(r.id, 'approved');
                      toast(`Published batch ${r.batch_number} to alert ledger.`);
                      onRefresh();
                    }}
                    className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    Approve
                  </button>
                )}
                {r.publication_status !== 'rejected' && (
                  <button
                    onClick={async () => {
                      await api.adminReviewAlert(r.id, 'rejected');
                      toast(`Rejected record ${r.batch_number}.`);
                      onRefresh();
                    }}
                    className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                  >
                    Reject
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

export function AdminUsersPage({ users, partners, onRefresh, toast }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Users, Roles &amp; Manufacturer Verification</h1>

      <div>
        <h2 className="mb-2 text-sm font-bold text-slate-800">Manufacturers</h2>
        <DataTable
          data={partners?.manufacturers || []}
          columns={[
            { key: 'legal_name', label: 'Company', render: (r) => <b className="text-slate-900">{r.legal_name}</b> },
            { key: 'license_no', label: 'License' },
            { key: 'city', label: 'Location', render: (r) => `${r.city}, ${r.state}` },
            { key: 'verification_status', label: 'Status', render: (r) => <StatusPill>{r.verification_status}</StatusPill> },
            {
              key: 'verify',
              label: 'Action',
              sortable: false,
              render: (r) => (
                <button
                  onClick={async () => {
                    const next = r.verification_status === 'verified' ? 'suspended' : 'verified';
                    await api.adminVerifyMfr(r.id, next);
                    toast(`Manufacturer marked ${next}.`);
                    onRefresh();
                  }}
                  className="rounded border border-[#087F78] px-2.5 py-1 text-[11px] font-semibold text-[#087F78] hover:bg-[#EEF9F8]"
                >
                  {r.verification_status === 'verified' ? 'Suspend' : 'Verify'}
                </button>
              ),
            },
          ]}
        />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-bold text-slate-800">User Directory ({users.length})</h2>
        <DataTable
          data={users}
          columns={[
            { key: 'full_name', label: 'Name', render: (r) => <b className="text-slate-900">{r.full_name}</b> },
            { key: 'email', label: 'Email' },
            { key: 'role', label: 'Role', render: (r) => <StatusPill tone="info">{r.role}</StatusPill> },
            { key: 'status', label: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
          ]}
        />
      </div>
    </div>
  );
}

export function AdminAuditAndSyncPage({ auditLogs, suspicious, syncMeta, onSync, toast }) {
  const [chainResult, setChainResult] = useState(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Audit Chain, Sync &amp; Suspicious Activity</h1>
          <p className="mt-1 text-xs text-slate-500">Tamper-evident SHA-256 hash-chained audit logs (extensible to Hyperledger Fabric).</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onSync} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#087F78]">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Offline Bundle
          </button>
          <button
            onClick={async () => {
              const res = await api.adminAuditVerify();
              setChainResult(res);
              toast(res.valid ? `Audit chain intact (${res.checked} entries verified).` : 'Audit chain integrity FAILED!', res.valid ? 'success' : 'error');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066660]"
          >
            <Shield className="h-4 w-4" /> Verify Hash Chain
          </button>
        </div>
      </div>

      {chainResult && (
        <div className={`flex items-center gap-3 rounded-xl border p-4 text-xs ${chainResult.valid ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <div>
            <b>{chainResult.valid ? 'Tamper-Evident Chain VALID' : 'Chain Integrity Broken'}</b> — Checked {chainResult.checked} / {chainResult.total} records. Head digest: <code className="text-[10px]">{chainResult.head_hash?.slice(0, 24)}…</code>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Offline Alert Count" value={syncMeta?.alert_count ?? 0} delta={`Version ${syncMeta?.version_tag || '—'}`} icon={RefreshCw} />
        <StatCard label="Coverage Window" value={`${syncMeta?.coverage_from || '—'}`} delta={`to ${syncMeta?.coverage_to || '—'}`} icon={FileCheck2} tone="blue" />
        <StatCard label="Flagged Scans" value={suspicious?.flagged_scans?.length ?? 0} delta={`${suspicious?.shipment_exceptions?.length ?? 0} shipment exceptions`} icon={ShieldAlert} tone="amber" />
      </div>

      <DataTable
        data={auditLogs}
        exportName="meditrace_audit_logs.csv"
        columns={[
          { key: 'action', label: 'Action', render: (r) => <span className="font-mono text-[11px] font-bold text-slate-900">{r.action}</span> },
          { key: 'actor_email', label: 'Actor', render: (r) => r.actor_email || 'system' },
          { key: 'actor_role', label: 'Role', render: (r) => <StatusPill tone="info">{r.actor_role || 'system'}</StatusPill> },
          { key: 'resource_type', label: 'Resource', render: (r) => `${r.resource_type}:${r.resource_id || ''}` },
          { key: 'event_hash', label: 'SHA-256 Digest', render: (r) => <code className="text-[10px] text-slate-500">{r.event_hash}</code> },
          { key: 'occurred_at', label: 'Time', render: (r) => new Date(r.occurred_at).toLocaleString() },
        ]}
      />
    </div>
  );
}
