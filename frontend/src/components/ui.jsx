import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Info,
  Search,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  X,
} from './meditrace-icons';
import { speakVerificationAlert } from '../lib/i18n';

export function StatusPill({ children, tone }) {
  const txt = String(children || '').toUpperCase();
  let cls = 'bg-slate-100 text-slate-700 border-slate-200';
  if (
    tone === 'safe' ||
    ['MANUFACTURER RECORD VERIFIED', 'VERIFIED', 'APPROVED', 'ACTIVE', 'CLEAR', 'PASS', 'DELIVERED', 'RESOLVED', 'INTACT', 'COMPLETED', 'IN STOCK'].some((k) => txt.includes(k))
  ) {
    cls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (
    tone === 'danger' ||
    ['SUSPICIOUS', 'MATCH', 'EXPIRED', 'SPURIOUS', 'RECALLED', 'CRITICAL', 'BROKEN', 'EXCEPTION', 'FAIL', 'REJECTED', 'HELD', 'SUSPENDED', 'DISPOSED'].some((k) => txt === k || (txt.includes(k) && !txt.includes('NOT LISTED') && !txt.includes('NEAR MATCH')))
  ) {
    cls = 'bg-red-50 text-red-700 border-red-200';
  } else if (
    tone === 'warn' ||
    ['NEAR MATCH', 'LOW STOCK', 'WARNING', 'PENDING', 'STAGED', 'TRIAGE', 'INVESTIGATING', 'MEDIUM', 'UNABLE TO VERIFY', 'UNREADABLE', 'HIGH'].some((k) => txt.includes(k))
  ) {
    cls = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (
    tone === 'info' ||
    ['NOT LISTED', 'SIMULATED', 'IN TRANSIT', 'DEMO', 'RECEIVED', 'CREATED', 'ISSUED', 'INFO', 'LOW'].some((k) => txt.includes(k))
  ) {
    cls = 'bg-blue-50 text-blue-700 border-blue-200';
  }

  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {children}
    </span>
  );
}

export function StatCard({ label, value, delta, icon: Icon, tone = 'teal' }) {
  const iconMap = {
    teal: 'bg-slate-100 text-slate-600',
    amber: 'bg-amber-50 text-amber-700',
    blue: 'bg-slate-100 text-slate-600',
    red: 'bg-red-50 text-red-700',
  };
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {Icon && (
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md ${iconMap[tone] || iconMap.teal}`}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-1.5 text-[22px] font-semibold tracking-tight text-[#101828]">{value}</div>
      {delta && <div className="mt-1 text-xs text-slate-500">{delta}</div>}
    </div>
  );
}

export function Modal({ title, subtitle, onClose, children, maxWidth = 'max-w-lg' }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={`animate-fade-up flex max-h-[92vh] w-full ${maxWidth} flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg`}>
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Info, title, description, action }) {
  return (
      <div className="flex flex-col items-center justify-center border-y border-slate-200 bg-white px-6 py-8 text-center">
      <div className="grid h-9 w-9 place-items-center rounded-md bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-800">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Toast({ message, tone = 'success', onClose }) {
  if (!message) return null;
  const bg = tone === 'error' ? 'bg-[#DC2626]' : tone === 'warn' ? 'bg-[#D97706]' : 'bg-[#102D32]';
  return (
    <div className={`animate-fade-up fixed bottom-20 right-4 z-[60] flex max-w-sm items-center gap-2.5 rounded-xl ${bg} px-4 py-3 text-xs font-medium text-white shadow-soft md:bottom-6 md:right-6`}>
      {tone === 'error' ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />}
      <span className="leading-snug">{message}</span>
      <button onClick={onClose} className="ml-1 opacity-75 hover:opacity-100">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function DataTable({
  columns,
  data,
  searchPlaceholder = 'Search records…',
  emptyText = 'No matching records found.',
  toolbarExtra,
  exportName,
  pageSize = 12,
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = q
      ? data.filter((item) =>
          columns.some((col) => {
            const val = col.sortValue ? col.sortValue(item) : item[col.key];
            return String(val ?? '').toLowerCase().includes(q);
          })
        )
      : [...data];

    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      rows.sort((a, b) => {
        const av = col?.sortValue ? col.sortValue(a) : a[sortKey];
        const bv = col?.sortValue ? col.sortValue(b) : b[sortKey];
        if (av == null) return 1;
        if (bv == null) return -1;
        const cmp = typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv));
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return rows;
  }, [data, query, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-card">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 p-4">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-800 outline-none transition focus:border-[#087F78] focus:bg-white focus:ring-2 focus:ring-[#087F78]/15"
          />
        </div>
        {toolbarExtra}
        {exportName && (
          <button
            type="button"
            onClick={() => {
              const exportCols = columns.filter((c) => !c.noExport);
              downloadCsv(
                exportName,
                exportCols.map((c) => c.label),
                filtered.map((row) => exportCols.map((c) => (c.sortValue ? c.sortValue(row) : row[c.key])))
              );
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-[#087F78] hover:text-[#087F78]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {columns.map((col) => (
                <th
                  key={col.key}
                  onClick={() => col.sortable !== false && toggleSort(col.key)}
                  className={`px-4 py-3 ${col.sortable !== false ? 'cursor-pointer select-none hover:text-slate-800' : ''}`}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label}
                    {sortKey === col.key && (sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.length ? (
              pageRows.map((row, idx) => (
                <tr key={row.id ?? row.record_uid ?? idx} className="transition hover:bg-slate-50/70">
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3 text-slate-700 align-middle">
                      {col.render ? col.render(row) : row[col.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-xs text-slate-400">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {filtered.length > pageSize && (
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
          <span>
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={safePage <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-md border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="px-2 font-medium text-slate-700">
              {safePage} / {totalPages}
            </span>
            <button
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function VerificationResultCard({ result, lang = 'en', onReportConcern, onSaveMedicine }) {
  if (!result) return null;
  const isGood = result.status === 'MANUFACTURER RECORD VERIFIED';
  const isBad = result.status === 'SUSPICIOUS PACKAGE' || result.status === 'EXPIRED' || result.alert_status === 'MATCH';
  const borderClass = isGood
    ? 'border-emerald-200 bg-emerald-50/40'
    : isBad
    ? 'border-red-200 bg-red-50/40'
    : 'border-amber-200 bg-amber-50/40';
  const iconWrap = isGood
    ? 'bg-emerald-100 text-emerald-700'
    : isBad
    ? 'bg-red-100 text-[#DC2626]'
    : 'bg-amber-100 text-[#D97706]';

  const mfr = result.manufacturer_record;
  const alert = result.matched_alert;

  return (
    <section className={`animate-fade-up rounded-2xl border p-5 shadow-card ${borderClass}`}>
      <div className="flex flex-wrap items-start gap-3.5">
        <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${iconWrap}`}>
          {isGood ? <ShieldCheck className="h-6 w-6" /> : isBad ? <ShieldAlert className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Verification Status</span>
            {result.offline_mode && <StatusPill tone="warn">OFFLINE CACHE</StatusPill>}
          </div>
          <h3 className="mt-1 text-lg font-bold text-[#0F172A]">{result.status}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusPill>{result.status}</StatusPill>
            {result.alert_status && (
              <StatusPill tone={result.alert_status === 'MATCH' ? 'danger' : result.alert_status === 'NEAR MATCH' ? 'warn' : 'info'}>
                {result.alert_status === 'MATCH' ? 'Matched an alert' : result.alert_status === 'NEAR MATCH' ? 'Possible alert match' : result.alert_status === 'NOT LISTED' ? 'Not found in available alert data' : 'Alert data could not be checked'}
              </StatusPill>
            )}
            {result.expiry_status === 'expired' && <StatusPill tone="danger">Expired</StatusPill>}
          </div>
        </div>
        <button
          type="button"
          onClick={() => speakVerificationAlert(result, lang)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#087F78] hover:text-[#087F78]"
        >
          <Volume2 className="h-4 w-4 text-[#087F78]" />
          Play audio
        </button>
      </div>

      <p className="mt-3 rounded-lg border border-slate-200 bg-white/75 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
        This check only compares available records and alerts. It cannot prove a medicine is safe or replace regulatory oversight.
      </p>

      {/* Product / Batch Summary */}
      {result.product && (
        <div className="mt-4 grid grid-cols-2 gap-3 border-y border-slate-200 py-3.5 sm:grid-cols-5">
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">Batch Number</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900">{result.product.batch_number || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">Product</div>
            <div className="mt-0.5 text-xs font-semibold text-slate-800">{result.product.product_name || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">Manufacturer</div>
            <div className="mt-0.5 text-xs font-medium text-slate-800">{mfr?.manufacturer || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">Manufactured</div>
            <div className="mt-0.5 text-xs font-medium text-slate-800">{mfr?.manufacture_date || result.product.manufacture_date || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">Expiry Date</div>
            <div className="mt-0.5 text-xs font-medium text-slate-800">{result.product.expiry_date || mfr?.expiry_date || '—'}</div>
          </div>
        </div>
      )}

      {(typeof result.latency_ms === 'number' || result.signature_valid != null || result.product?.serial_number) && (
        <details className="mt-3 text-xs text-slate-500">
          <summary className="cursor-pointer font-medium">Technical verification details</summary>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-l-2 border-slate-200 pl-3">
            {result.signature_valid != null && <span>Package signature: {result.signature_valid ? 'valid' : 'invalid'}</span>}
            {result.product?.serial_number && <span>Package serial: <code className="font-mono">{result.product.serial_number}</code></span>}
            {typeof result.latency_ms === 'number' && <span>Check time: {result.latency_ms} ms</span>}
          </div>
        </details>
      )}

      {/* Separate Findings */}
      <div className="mt-4 space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Detailed Findings</div>
        {(result.findings || []).map((f, i) => (
          <div key={i} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#087F78]" />
            <span>{f}</span>
          </div>
        ))}
      </div>

      {/* Matched CDSCO Alert Details */}
      {alert && (
        <div className="mt-4 rounded-xl border border-red-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#DC2626]">
              CDSCO {alert.alert_type} Alert ({alert.reporting_label || alert.reporting_month})
            </span>
            {alert.source_url && (
              <a
                href={alert.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
              >
                Source PDF <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <div className="mt-2 grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
            <div><span className="text-slate-400">Drug:</span> <b>{alert.product_name}</b></div>
            <div><span className="text-slate-400">Batch:</span> <b className="font-mono">{alert.batch_number}</b></div>
            <div><span className="text-slate-400">Manufacturer:</span> {alert.manufacturer || 'Under Investigation'}</div>
            <div><span className="text-slate-400">Reported by:</span> {alert.reported_by || 'CDSCO'}</div>
            <div className="sm:col-span-2"><span className="text-slate-400">Failure Reason:</span> {alert.reason_for_failure || 'See source PDF'}</div>
            <div className="sm:col-span-2 text-[11px] text-slate-500">
              Source: <code>{alert.source_file}</code> · Page {alert.source_page ?? '—'}
              {alert.edit_distance > 0 && ` · Levenshtein edit distance: ${alert.edit_distance}`}
            </div>
          </div>
        </div>
      )}

      {/* Supplied Manufacturer Info (only when verified from registry) */}
      {mfr && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[#0F172A]">Supplied Manufacturer Record Information</h4>
          </div>
          <div className="mt-2 grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
            <div><span className="text-slate-400">Product:</span> {mfr.name} ({mfr.strength})</div>
            <div><span className="text-slate-400">Manufacturer:</span> {mfr.manufacturer}</div>
            {mfr.storage_instructions && <div className="sm:col-span-2"><span className="text-slate-400">Storage:</span> {mfr.storage_instructions}</div>}
            {mfr.contraindications && <div className="sm:col-span-2"><span className="text-slate-400">Contraindications:</span> {mfr.contraindications}</div>}
            {mfr.warnings && <div className="sm:col-span-2"><span className="text-slate-400">Warnings:</span> {mfr.warnings}</div>}
          </div>
        </div>
      )}

      {/* Mandatory NOT LISTED disclaimer */}
      {result.disclaimer && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-100/70 p-3.5 text-xs font-medium text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <span>{result.disclaimer}</span>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-[11px] text-slate-500">
        <span>{result.message || 'QR verification alone does not prove physical medicine authenticity or safety.'}</span>
        <div className="flex items-center gap-3">
          {onSaveMedicine && result.product?.product_name && (
            <button
              type="button"
              onClick={() => onSaveMedicine(result)}
              className="font-semibold text-[#087F78] hover:underline"
            >
              + Save to My Medicines
            </button>
          )}
          {onReportConcern && (
            <button
              type="button"
              onClick={() => onReportConcern(result.product)}
              className="font-semibold text-[#DC2626] hover:underline"
            >
              Report a concern →
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
