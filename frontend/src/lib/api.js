const isLocalhost = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
const API_BASE = (import.meta.env.VITE_API_URL || (isLocalhost ? 'http://localhost:8000' : '')).replace(/\/$/, '');

export function getToken() {
  return localStorage.getItem('meditrace_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('meditrace_token', token);
  else localStorage.removeItem('meditrace_token');
}

async function request(path, options = {}) {
  const token = getToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      msg = err.detail || err.message || msg;
    } catch {
      // ignore non-JSON error
    }
    const error = new Error(msg);
    error.status = res.status;
    throw error;
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) return res.json();
  return res.text();
}

export const api = {
  baseUrl: API_BASE,
  health: () => request('/api/health'),
  login: (email, password, role, access_code) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password, role, access_code }) }),
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/me'),
  dashboard: (role) => request(`/api/dashboard/${role}`),
  notifications: () => request('/api/notifications'),
  markRead: (id) => request(`/api/notifications/${id}/read`, { method: 'POST' }),

  // Offline sync & public key
  syncDelta: (sinceVersion = 0) => request(`/api/sync/delta?since_version=${sinceVersion}`),
  publicKey: () => request('/api/public-key'),
  demoSamples: () => request('/api/demo/samples'),
  qrCodes: () => request('/api/qr-codes'),

  // Verification engine
  verify: (payload) => request('/api/verify', { method: 'POST', body: JSON.stringify(payload) }),
  scanHistory: () => request('/api/verify/history'),

  // Shared catalog
  medicines: (q = '') => request(`/api/medicines?q=${encodeURIComponent(q)}`),
  batches: (q = '', status = '') =>
    request(`/api/batches?q=${encodeURIComponent(q)}&status_filter=${encodeURIComponent(status)}`),
  alerts: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/alerts?${qs}`);
  },
  recalls: () => request('/api/recalls'),
  qualityReports: () => request('/api/quality-reports'),
  partners: () => request('/api/partners'),

  // Retailer
  inventory: (q = '', status = '') =>
    request(`/api/retailer/inventory?q=${encodeURIComponent(q)}&status_filter=${encodeURIComponent(status)}`),
  addInventory: (body) =>
    request('/api/retailer/inventory', { method: 'POST', body: JSON.stringify(body) }),
  updateInventory: (id, body) =>
    request(`/api/retailer/inventory/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  quarantine: (id, body) =>
    request(`/api/retailer/inventory/${id}/quarantine`, { method: 'POST', body: JSON.stringify(body) }),
  quarantineLogs: () => request('/api/retailer/quarantine-logs'),
  transactions: () => request('/api/retailer/transactions'),
  recordSale: (body) =>
    request('/api/retailer/sales', { method: 'POST', body: JSON.stringify(body) }),
  recordPurchase: (body) =>
    request('/api/retailer/purchases', { method: 'POST', body: JSON.stringify(body) }),
  exportInventoryCsvUrl: () => `${API_BASE}/api/retailer/inventory/export`,

  // Wholesaler
  shipments: (status = '') =>
    request(`/api/wholesaler/shipments?status_filter=${encodeURIComponent(status)}`),
  createShipment: (body) =>
    request('/api/wholesaler/shipments', { method: 'POST', body: JSON.stringify(body) }),
  logShipmentEvent: (id, body) =>
    request(`/api/wholesaler/shipments/${id}/events`, { method: 'POST', body: JSON.stringify(body) }),
  rfidTags: () => request('/api/wholesaler/rfid-tags'),
  registerRfidTag: (body) =>
    request('/api/wholesaler/rfid-tags', { method: 'POST', body: JSON.stringify(body) }),
  simulateRfidScan: (body) =>
    request('/api/wholesaler/rfid-simulate-scan', { method: 'POST', body: JSON.stringify(body) }),

  // Manufacturer
  createMedicine: (body) =>
    request('/api/manufacturer/medicines', { method: 'POST', body: JSON.stringify(body) }),
  createBatch: (body) =>
    request('/api/manufacturer/batches', { method: 'POST', body: JSON.stringify(body) }),
  issuePackages: (body) =>
    request('/api/manufacturer/packages', { method: 'POST', body: JSON.stringify(body) }),
  listPackages: () => request('/api/manufacturer/packages'),
  uploadQualityReport: (formData) =>
    request('/api/manufacturer/quality-reports', { method: 'POST', body: formData }),
  createRecall: (body) =>
    request('/api/manufacturer/recalls', { method: 'POST', body: JSON.stringify(body) }),
  reviewRecall: (id, approved, review_note = '') =>
    request(`/api/admin/recalls/${id}/review`, { method: 'POST', body: JSON.stringify({ approved, review_note }) }),

  // Complaints
  complaints: () => request('/api/complaints'),
  createComplaint: (formData) =>
    request('/api/complaints', { method: 'POST', body: formData }),
  updateComplaint: (id, body) =>
    request(`/api/complaints/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  // Admin
  adminUsers: () => request('/api/admin/users'),
  adminCreateUser: (body) =>
    request('/api/admin/users', { method: 'POST', body: JSON.stringify(body) }),
  adminUpdateUser: (id, body) =>
    request(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  adminVerifyMfr: (id, status) =>
    request(`/api/admin/manufacturers/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ verification_status: status }),
    }),
  adminReviewAlert: (id, publication_status, revision_note = '') =>
    request(`/api/admin/cdsco/alerts/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ publication_status, revision_note }),
    }),
  adminUploadCdscoPdf: (formData) =>
    request('/api/admin/cdsco/upload-pdf', { method: 'POST', body: formData }),
  adminAuditLogs: () => request('/api/admin/audit-logs'),
  adminAuditVerify: () => request('/api/admin/audit-verify'),
  adminFabricStatus: () => request('/api/admin/fabric/status'),
  adminFabricAnchor: (id) => request(`/api/admin/fabric/anchor/${id}`, { method: 'POST' }),
  adminFabricVerify: (id) => request(`/api/admin/fabric/verify/${id}`),
  adminSuspicious: () => request('/api/admin/suspicious-activity'),
};
