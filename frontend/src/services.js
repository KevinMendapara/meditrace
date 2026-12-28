import demo from './mockData.json'
const API = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'
const getToken = () => localStorage.getItem('meditrace-token')
async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`
  const res = await fetch(`${API}${path}`, { ...options, headers })
  if (!res.ok) { const body = await res.json().catch(() => ({})); throw new Error(body.detail || `Request failed (${res.status})`) }
  return res.json()
}
export const api = {
  async login({ email, password, role }) { return request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password, role }) }) },
  dashboard: role => request(`/dashboard/${role}`),
  medicines: q => request(`/medicines?q=${encodeURIComponent(q || '')}`),
  verify: data => request('/verify', { method: 'POST', body: JSON.stringify(data) }),
  issuePackage: data => request('/manufacturer/packages', { method: 'POST', body: JSON.stringify(data) }),
  adminAlerts: () => request('/admin/alerts'),
  demo: () => demo
}
export { API }
