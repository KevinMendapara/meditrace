/**
 * Offline-first IndexedDB storage (Dexie.js) + client-side verification engine.
 *
 * Syncs approved CDSCO alerts, demo registry batches, and Ed25519 public key
 * from `/api/sync/delta`. Works completely in airplane mode after first sync!
 */

import Dexie from 'dexie';

export const NOT_LISTED_DISCLAIMER =
  'This batch was not found in the available alert database. This does not establish that the medicine is safe or approved.';
export const QR_LIMIT_NOTICE =
  'QR verification alone does not prove physical medicine authenticity or safety.';

export const offlineDb = new Dexie('meditrace_offline_v1');

offlineDb.version(1).stores({
  alerts: 'record_uid, batch_number_norm, reporting_month, alert_type',
  batches: 'id, batch_number_norm, batch_number',
  scans: '++id, batch_number, status, alert_status, scanned_at',
  meta: 'key',
});

export function normalizeBatchOcr(value) {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/S/g, '5');
}

function normalizeBatchStrict(value) {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenSimilarity(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.85;
  const stop = new Set(['ip', 'bp', 'usp', 'tablets', 'tablet', 'injection', 'inj', 'capsules', 'capsule', 'syrup', 'mg', 'ml', 'ltd', 'pvt']);
  const ta = new Set(na.split(' ').filter((t) => !stop.has(t)));
  const tb = new Set(nb.split(' ').filter((t) => !stop.has(t)));
  const inter = [...ta].filter((x) => tb.has(x)).length;
  const union = new Set([...ta, ...tb]).size;
  return union ? inter / union : 0;
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (a.length > b.length) [a, b] = [b, a];
  let row = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    const next = [j];
    for (let i = 1; i <= a.length; i++) {
      next.push(Math.min(next[i - 1] + 1, row[i] + 1, row[i - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[a.length];
}

export function extractFieldsFromOcrText(text) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  const patterns = [
    /(?:BATCH\s*(?:NO\.?|NUMBER|#)?|B\.?\s*NO\.?|LOT\s*(?:NO\.?)?|BN)[\s:./#-]*([A-Z0-9][A-Z0-9\-/]{2,18})/i,
    /\b([A-Z]{1,4}\d{3,}[A-Z0-9\-]{0,8})\b/,
    /\b(\d{6,10}[A-Z]?)\b/,
  ];
  let batch_number = null;
  for (const pat of patterns) {
    const m = cleaned.match(pat);
    if (m && m[1]?.length >= 3) {
      batch_number = m[1].replace(/[-/.]+$/, '');
      break;
    }
  }
  const expMatch = cleaned.match(/(?:EXP\.?(?:IRY)?(?:\s*DATE)?|USE\s*BEFORE)[\s:./#-]*([A-Z]{3,9}[\s\-/]*20\d{2}|[A-Z]{3,9}[\s\-/]*\d{2}|\d{1,2}[-/]\d{2,4})/i);
  return { batch_number, expiry_date: expMatch ? expMatch[1].trim() : null };
}

export function decodeQrPayload(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  if (text.startsWith('MEDTRACE2:')) {
    try {
      const [bodyPart] = text.slice(10).split('.');
      const b64 = bodyPart.replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const jsonStr = atob(padded);
      return { ...JSON.parse(jsonStr), _signedEnvelope: true };
    } catch {
      return { _corruptedEnvelope: true };
    }
  }
  if (text.startsWith('{')) {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
  // GS1 AI string fallback
  if (text.includes('(10)')) {
    const b = text.match(/\(10\)([^\(\s]+)/);
    const e = text.match(/\(17\)(\d{6})/);
    const s = text.match(/\(21\)([^\(\s]+)/);
    return {
      batch_number: b ? b[1] : undefined,
      expiry_date: e ? `20${e[1].slice(0, 2)}-${e[1].slice(2, 4)}-${e[1].slice(4, 6) === '00' ? '28' : e[1].slice(4, 6)}` : undefined,
      serial_number: s ? s[1] : undefined,
    };
  }
  return { batch_number: text };
}

export async function saveSyncBundle(bundle) {
  await offlineDb.transaction('rw', offlineDb.alerts, offlineDb.batches, offlineDb.meta, async () => {
    await offlineDb.alerts.clear();
    if (bundle.alerts?.length) await offlineDb.alerts.bulkPut(bundle.alerts);
    await offlineDb.batches.clear();
    if (bundle.batches?.length) await offlineDb.batches.bulkPut(bundle.batches);
    await offlineDb.meta.put({
      key: 'sync_info',
      version_tag: bundle.version_tag,
      synced_at: bundle.synced_at || new Date().toISOString(),
      coverage_from: bundle.coverage_from,
      coverage_to: bundle.coverage_to,
      alert_count: bundle.alert_count ?? bundle.alerts?.length ?? 0,
      batch_count: bundle.batches?.length ?? 0,
      public_key: bundle.public_key || null,
    });
  });
}

export async function getSyncMeta() {
  return (await offlineDb.meta.get('sync_info')) || null;
}

export async function saveLocalScan(result, inputMethod = 'manual') {
  return offlineDb.scans.add({
    batch_number: result?.product?.batch_number || '',
    product_name: result?.product?.product_name || '',
    serial_number: result?.product?.serial_number || '',
    status: result?.status || 'UNABLE TO VERIFY',
    alert_status: result?.alert_status || null,
    input_method: inputMethod,
    latency_ms: result?.latency_ms ?? null,
    offline: Boolean(result?.offline_mode),
    scanned_at: new Date().toISOString(),
  });
}

export async function getLocalScans(limit = 50) {
  const all = await offlineDb.scans.orderBy('id').reverse().limit(limit).toArray();
  return all;
}

/**
 * Run complete batch & alert verification locally inside IndexedDB (no internet required).
 */
export async function verifyOffline(input) {
  const t0 = performance.now();
  let parsed = null;
  if (input.qr_payload) {
    parsed = decodeQrPayload(input.qr_payload);
    if (parsed?._corruptedEnvelope) {
      return {
        status: 'SUSPICIOUS PACKAGE',
        alert_status: 'NOT LISTED',
        message: QR_LIMIT_NOTICE,
        findings: ['Offline mode: Signed QR payload container is corrupted or tampered with.'],
        disclaimer: NOT_LISTED_DISCLAIMER,
        rescan_required: false,
        offline_mode: true,
        latency_ms: Number((performance.now() - t0).toFixed(2)),
        product: null,
      };
    }
  }

  let batchRaw = parsed?.batch_number || input.batch_number || '';
  let expRaw = parsed?.expiry_date || input.expiry_date || '';
  const prodName = parsed?.product_name || input.product_name || '';
  const mfrName = parsed?.manufacturer || input.manufacturer || '';
  const serial = parsed?.serial_number || input.serial_number || '';

  if (input.ocr_text && !batchRaw) {
    const ext = extractFieldsFromOcrText(input.ocr_text);
    batchRaw = ext.batch_number || '';
    expRaw = expRaw || ext.expiry_date || '';
  }

  if (!batchRaw && !prodName && !serial) {
    return {
      status: 'UNABLE TO VERIFY',
      alert_status: 'UNREADABLE',
      message: 'No readable batch number was extracted. Please rescan or enter the batch number manually.',
      findings: ['Unreadable scans are never marked NOT LISTED.'],
      disclaimer: null,
      rescan_required: true,
      offline_mode: true,
      latency_ms: Number((performance.now() - t0).toFixed(2)),
      product: null,
    };
  }

  const bNormOcr = normalizeBatchOcr(batchRaw);
  const bNormStrict = normalizeBatchStrict(batchRaw);
  const alerts = await offlineDb.alerts.toArray();
  const batches = await offlineDb.batches.toArray();

  const regBatch = batches.find((b) => b.batch_number_norm === bNormOcr) || null;
  const findings = [];

  if (parsed?._signedEnvelope) {
    findings.push('Signed QR envelope decoded offline. Connect online to cryptographically verify Ed25519 signature against server registry.');
  }
  if (regBatch) {
    findings.push(`Cached manufacturer record found: ${regBatch.product_name} ${regBatch.strength} (${regBatch.manufacturer}).`);
    if (regBatch.recall) {
      findings.push(`ACTIVE RECALL (${regBatch.recall.recall_code}): ${regBatch.recall.reason}`);
    }
  } else {
    findings.push('No matching manufacturer record in the offline cached registry.');
  }

  // Exact + fuzzy CDSCO alert matching
  let exact = null;
  let nearList = [];
  for (const a of alerts) {
    if (!a.batch_number_norm || !bNormOcr) continue;
    const aStrict = normalizeBatchStrict(a.batch_number);
    if (aStrict === bNormStrict || a.batch_number_norm === bNormOcr) {
      exact = a;
      break;
    }
    const maxLen = Math.max(a.batch_number_norm.length, bNormOcr.length);
    if (maxLen < 4) continue;
    const maxDist = maxLen <= 6 ? 1 : 2;
    if (Math.abs(a.batch_number_norm.length - bNormOcr.length) > maxDist) continue;
    const d = levenshtein(a.batch_number_norm, bNormOcr);
    if (d <= maxDist) {
      const pSim = prodName ? tokenSimilarity(prodName, a.product_name) : 0.5;
      if (d === 2 && prodName && pSim < 0.35) continue;
      nearList.push({ alert: a, distance: d, score: 0.65 * (1 - d / maxLen) + 0.35 * pSim });
    }
  }
  nearList.sort((x, y) => y.score - x.score);

  let alert_status = 'NOT LISTED';
  let matched_alert = null;
  if (exact) {
    alert_status = 'MATCH';
    matched_alert = { ...exact, edit_distance: 0, confidence_score: 1 };
    findings.push(`OFFLINE CDSCO MATCH: ${exact.product_name} | Batch ${exact.batch_number} (${exact.alert_type}, ${exact.reporting_label}) — Source: ${exact.source_file} p.${exact.source_page}.`);
  } else if (nearList.length) {
    alert_status = 'NEAR MATCH';
    const top = nearList[0];
    matched_alert = { ...top.alert, edit_distance: top.distance, confidence_score: Number(top.score.toFixed(3)) };
    findings.push(`OFFLINE NEAR MATCH (distance ${top.distance}): ${top.alert.product_name} batch '${top.alert.batch_number}'. Inspect physical label carefully.`);
  } else {
    findings.push(`Batch '${batchRaw}' was not found in the ${alerts.length} offline cached CDSCO alert records.`);
  }

  // Expiry check
  const effectiveExp = expRaw || regBatch?.expiry_date || '';
  let expired = false;
  let expiry_status = 'unknown';
  if (effectiveExp) {
    const dt = new Date(effectiveExp);
    if (!Number.isNaN(dt.getTime())) {
      expired = dt < new Date();
      expiry_status = expired ? 'expired' : 'valid';
      findings.push(expired ? `EXPIRED: Expiry date (${effectiveExp}) has passed.` : `Expiry date (${effectiveExp}) is in the future.`);
    }
  }

  let status = 'UNABLE TO VERIFY';
  if (alert_status === 'MATCH' || alert_status === 'NEAR MATCH' || regBatch?.recall) {
    status = 'SUSPICIOUS PACKAGE';
  } else if (expired) {
    status = 'EXPIRED';
  } else if (regBatch) {
    status = 'MANUFACTURER RECORD VERIFIED';
  }

  return {
    status,
    alert_status,
    expiry_status,
    message: QR_LIMIT_NOTICE,
    findings,
    disclaimer: alert_status === 'NOT LISTED' ? NOT_LISTED_DISCLAIMER : null,
    rescan_required: false,
    offline_mode: true,
    latency_ms: Number((performance.now() - t0).toFixed(2)),
    ledger_count: alerts.length,
    product: {
      product_name: prodName || regBatch?.product_name || null,
      manufacturer: mfrName || regBatch?.manufacturer || null,
      batch_number: batchRaw || null,
      serial_number: serial || null,
      expiry_date: effectiveExp || null,
    },
    manufacturer_record: regBatch
      ? {
          name: regBatch.product_name,
          strength: regBatch.strength,
          manufacturer: regBatch.manufacturer,
          manufacturer_status: regBatch.manufacturer_status,
          batch_number: regBatch.batch_number,
          manufacture_date: regBatch.manufacture_date,
          expiry_date: regBatch.expiry_date,
          storage_instructions: regBatch.storage_instructions,
          official_info_summary: regBatch.official_info_summary,
          contraindications: regBatch.contraindications,
          warnings: regBatch.warnings,
          is_demo: regBatch.is_demo,
        }
      : null,
    matched_alert,
    near_matches: nearList.slice(0, 3).map((x) => ({ ...x.alert, edit_distance: x.distance })),
  };
}
