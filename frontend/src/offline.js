import Dexie from 'dexie'
export const db = new Dexie('meditrace-offline-v1')
db.version(1).stores({ alerts: 'id,batch_number,product_name,reporting_month', scans: '++id,created_at,batch_number,status', settings: 'key' })
export async function cacheAlerts(rows) { await db.alerts.clear(); await db.alerts.bulkPut(rows); await db.settings.put({ key: 'lastSync', value: new Date().toISOString() }) }
export async function localAlertSearch(batch) { const key = (batch || '').replace(/[^a-z0-9]/gi, '').toUpperCase(); return db.alerts.filter(a => (a.batch_number || '').replace(/[^a-z0-9]/gi, '').toUpperCase() === key).toArray() }
export async function saveScan(scan) { return db.scans.add({ ...scan, created_at: new Date().toISOString() }) }
