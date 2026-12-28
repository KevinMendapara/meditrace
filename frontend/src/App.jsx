import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Boxes,
  Clock3,
  FileCheck2,
  FileText,
  Home,
  Package,
  QrCode,
  Radio,
  ScanLine,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Users,
} from 'lucide-react';
import { api, setToken } from './lib/api';
import { getLocalScans, getSyncMeta, saveLocalScan, saveSyncBundle, verifyOffline } from './lib/offlineDb';
import { speakVerificationAlert } from './lib/i18n';
import { Layout } from './components/Layout';
import { ScannerModal } from './components/ScannerModal';
import { Toast } from './components/ui';
import { LoginPage } from './pages/LoginPage';
import {
  ConsumerComplaintsPage,
  ConsumerHistoryPage,
  ConsumerOverview,
  ConsumerVerifyPage,
  SafetyGuidancePage,
} from './pages/ConsumerPages';
import {
  QualityAndRecallsPage,
  RetailerInventoryPage,
  RetailerOverview,
  RetailerTransactionsPage,
} from './pages/RetailerPages';
import {
  RfidSimulationPage,
  WholesalerOverview,
  WholesalerShipmentsPage,
} from './pages/WholesalerPages';
import {
  ManufacturerComplaintsPage,
  ManufacturerOverview,
  ManufacturerProductsPage,
  ManufacturerQrPage,
} from './pages/ManufacturerPages';
import {
  AdminAuditAndSyncPage,
  AdminCdscoPage,
  AdminOverview,
  AdminUsersPage,
} from './pages/AdminPages';

const ROLE_LABELS = {
  consumer: 'Consumer',
  retailer: 'Retailer / Pharmacy',
  wholesaler: 'Wholesaler / Hub',
  manufacturer: 'Manufacturer',
  admin: 'Super Admin',
};

const ROLE_MENUS = {
  consumer: [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home },
    { id: 'verify', label: 'Verify medicine', shortLabel: 'Verify', icon: ScanLine },
    { id: 'history', label: 'Scan history', shortLabel: 'History', icon: Clock3 },
    { id: 'complaints', label: 'Report concern', shortLabel: 'Report', icon: FileText },
    { id: 'safety', label: 'Safety guidance', shortLabel: 'Safety', icon: ShieldCheck },
  ],
  retailer: [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home },
    { id: 'inventory', label: 'Inventory', shortLabel: 'Stock', icon: Boxes },
    { id: 'transactions', label: 'Purchases & sales', shortLabel: 'Sales', icon: Activity },
    { id: 'quality', label: 'Quality & recalls', shortLabel: 'Recalls', icon: ShieldAlert },
    { id: 'verify', label: 'Batch check', shortLabel: 'Verify', icon: ScanLine },
  ],
  wholesaler: [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home },
    { id: 'shipments', label: 'Shipments', shortLabel: 'Ship', icon: Truck },
    { id: 'rfid', label: 'RFID simulation', shortLabel: 'RFID', icon: Radio },
    { id: 'quality', label: 'Recall watch', shortLabel: 'Recalls', icon: ShieldAlert },
    { id: 'verify', label: 'Batch check', shortLabel: 'Verify', icon: ScanLine },
  ],
  manufacturer: [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home },
    { id: 'products', label: 'Products & batches', shortLabel: 'Batches', icon: Package },
    { id: 'qr', label: 'Package QR codes', shortLabel: 'QR Codes', icon: QrCode },
    { id: 'complaints', label: 'Complaints', shortLabel: 'Issues', icon: FileText },
    { id: 'quality', label: 'Recalls & reports', shortLabel: 'Quality', icon: ShieldAlert },
  ],
  admin: [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home },
    { id: 'cdsco', label: 'CDSCO PDF review', shortLabel: 'CDSCO', icon: FileCheck2 },
    { id: 'users', label: 'Users & mfrs', shortLabel: 'Users', icon: Users },
    { id: 'audit', label: 'Audit & sync', shortLabel: 'Audit', icon: Shield },
    { id: 'verify', label: 'Test verifier', shortLabel: 'Verify', icon: ScanLine },
  ],
};

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('meditrace_user'));
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState('overview');
  const [online, setOnline] = useState(navigator.onLine);
  const [lang, setLang] = useState('en');
  const [toastState, setToastState] = useState({ message: '', tone: 'success' });
  const [scannerOpen, setScannerOpen] = useState(false);

  // Shared live state
  const [syncMeta, setSyncMeta] = useState(null);
  const [dash, setDash] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [complaintPrefill, setComplaintPrefill] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [batches, setBatches] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [recalls, setRecalls] = useState([]);
  const [reports, setReports] = useState([]);
  const [partners, setPartners] = useState(null);

  // Role-specific live state
  const [inventory, setInventory] = useState([]);
  const [quarantineLogs, setQuarantineLogs] = useState([]);
  const [transactions, setTransactions] = useState(null);
  const [shipments, setShipments] = useState([]);
  const [rfidTags, setRfidTags] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [suspicious, setSuspicious] = useState(null);

  const toast = useCallback((message, tone = 'success') => {
    setToastState({ message, tone });
  }, []);

  useEffect(() => {
    if (!toastState.message) return;
    const t = setTimeout(() => setToastState({ message: '', tone: 'success' }), 3500);
    return () => clearTimeout(t);
  }, [toastState]);

  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
    };
  }, []);

  const syncOfflineDataset = useCallback(async (silent = false) => {
    try {
      const bundle = await api.syncDelta(0);
      await saveSyncBundle(bundle);
      const meta = await getSyncMeta();
      setSyncMeta(meta);
      if (!silent) toast(`Offline DB synced: ${bundle.alert_count} CDSCO alerts (${bundle.coverage_from} → ${bundle.coverage_to}).`);
    } catch {
      let meta = await getSyncMeta();
      if (!meta || !meta.alert_count) {
        try {
          const seedRes = await fetch('/offline-seed.json');
          if (seedRes.ok) {
            const seedBundle = await seedRes.json();
            await saveSyncBundle(seedBundle);
            meta = await getSyncMeta();
          }
        } catch {
          // ignore if offline-seed.json unavailable
        }
      }
      setSyncMeta(meta);
      if (!silent) toast('Using bundled offline CDSCO ledger in IndexedDB.', 'warn');
    }
  }, [toast]);

  const loadRoleData = useCallback(async (activeUser) => {
    if (!activeUser) return;
    const existingMeta = await getSyncMeta();
    setSyncMeta(existingMeta);
    const localHist = await getLocalScans(50).catch(() => []);
    setHistory(localHist);

    if (activeUser.offlineGuest) {
      return;
    }

    try {
      const [d, notifs] = await Promise.all([
        api.dashboard(activeUser.role),
        api.notifications().catch(() => []),
      ]);
      setDash(d);
      setNotifications(notifs);
    } catch {
      // Offline fallback gracefully keeps UI working
    }

    // Load common data opportunistically
    api.alerts({ status_filter: activeUser.role === 'admin' ? 'all' : 'approved', limit: 600 }).then(setAlerts).catch(() => {});
    api.recalls().then(setRecalls).catch(() => {});
    api.qualityReports().then(setReports).catch(() => {});
    api.complaints().then(setComplaints).catch(() => {});
    api.partners().then(setPartners).catch(() => {});
    api.medicines().then(setMedicines).catch(() => {});
    api.batches().then(setBatches).catch(() => {});

    if (activeUser.role === 'consumer') {
      api.scanHistory().then((rows) => { if (rows?.length) setHistory(rows); }).catch(() => {});
    }
    if (activeUser.role === 'retailer') {
      api.inventory().then(setInventory).catch(() => {});
      api.transactions().then(setTransactions).catch(() => {});
      api.quarantineLogs().then(setQuarantineLogs).catch(() => {});
    }
    if (activeUser.role === 'wholesaler') {
      api.shipments().then(setShipments).catch(() => {});
      api.rfidTags().then(setRfidTags).catch(() => {});
    }
    if (activeUser.role === 'admin') {
      api.adminUsers().then(setAdminUsers).catch(() => {});
      api.adminAuditLogs().then(setAuditLogs).catch(() => {});
      api.adminSuspicious().then(setSuspicious).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    syncOfflineDataset(true);
    loadRoleData(user);
  }, [user, syncOfflineDataset, loadRoleData]);

  const handleVerify = async (payload) => {
    setVerifyBusy(true);
    setScannerOpen(false);
    setPage('verify');
    try {
      let result;
      if (online && !user?.offlineGuest) {
        try {
          result = await api.verify(payload);
        } catch {
          result = await verifyOffline(payload);
        }
      } else {
        result = await verifyOffline(payload);
      }
      setVerifyResult(result);
      await saveLocalScan(result, payload.input_method || 'manual').catch(() => {});
      const localHist = await getLocalScans(50).catch(() => []);
      setHistory(localHist);
      if (result.alert_status === 'MATCH' || result.status === 'EXPIRED') {
        speakVerificationAlert(result, lang);
      }
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    localStorage.removeItem('meditrace_user');
    setUser(null);
    setDash(null);
    setVerifyResult(null);
    setPage('overview');
  };

  if (!user) {
    return (
      <>
        <LoginPage
          onLogin={(u) => {
            setUser(u);
            setPage('overview');
          }}
          onEnterOfflineGuest={() => {
            setUser({
              id: 0,
              full_name: 'Offline Guest',
              email: 'offline@local.device',
              role: 'consumer',
              offlineGuest: true,
            });
            setPage('verify');
          }}
        />
        <Toast message={toastState.message} tone={toastState.tone} onClose={() => setToastState({ message: '', tone: 'success' })} />
      </>
    );
  }

  const menuItems = ROLE_MENUS[user.role] || ROLE_MENUS.consumer;
  const roleLabel = ROLE_LABELS[user.role] || 'User';

  return (
    <Layout
      user={user}
      roleLabel={roleLabel}
      menuItems={menuItems}
      activePage={page}
      onNavigate={setPage}
      onLogout={handleLogout}
      online={online && !user.offlineGuest}
      syncMeta={syncMeta}
      lang={lang}
      onChangeLang={setLang}
      notifications={notifications}
      onMarkRead={async (id) => {
        await api.markRead(id).catch(() => {});
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      }}
      onOpenQuickScan={() => setScannerOpen(true)}
    >
      {/* CONSUMER */}
      {page === 'overview' && user.role === 'consumer' && (
        <ConsumerOverview dash={dash} syncMeta={syncMeta} onNavigate={setPage} onOpenScan={() => setScannerOpen(true)} onQuickVerify={handleVerify} />
      )}
      {page === 'verify' && (
        <ConsumerVerifyPage
          result={verifyResult}
          busy={verifyBusy}
          lang={lang}
          syncMeta={syncMeta}
          onVerify={handleVerify}
          onOpenScan={() => setScannerOpen(true)}
          onSync={() => syncOfflineDataset(false)}
          onReportConcern={(prod) => {
            setComplaintPrefill(prod);
            setPage('complaints');
          }}
        />
      )}
      {page === 'history' && <ConsumerHistoryPage history={history} />}
      {page === 'complaints' && user.role === 'consumer' && (
        <ConsumerComplaintsPage
          complaints={complaints}
          prefill={complaintPrefill}
          onCreated={() => {
            setComplaintPrefill(null);
            loadRoleData(user);
          }}
          toast={toast}
        />
      )}
      {page === 'safety' && <SafetyGuidancePage />}

      {/* RETAILER */}
      {page === 'overview' && user.role === 'retailer' && <RetailerOverview dash={dash} onNavigate={setPage} />}
      {page === 'inventory' && <RetailerInventoryPage inventory={inventory} batches={batches} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'transactions' && <RetailerTransactionsPage transactions={transactions} />}

      {/* WHOLESALER */}
      {page === 'overview' && user.role === 'wholesaler' && <WholesalerOverview dash={dash} onNavigate={setPage} />}
      {page === 'shipments' && <WholesalerShipmentsPage shipments={shipments} batches={batches} partners={partners} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'rfid' && <RfidSimulationPage tags={rfidTags} shipments={shipments} onRefresh={() => loadRoleData(user)} toast={toast} />}

      {/* SHARED QUALITY & RECALLS */}
      {page === 'quality' && <QualityAndRecallsPage alerts={alerts} recalls={recalls} reports={reports} quarantineLogs={user.role === 'retailer' ? quarantineLogs : null} />}

      {/* MANUFACTURER */}
      {page === 'overview' && user.role === 'manufacturer' && <ManufacturerOverview dash={dash} onNavigate={setPage} />}
      {page === 'products' && <ManufacturerProductsPage medicines={medicines} batches={batches} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'qr' && <ManufacturerQrPage batches={batches} toast={toast} />}
      {page === 'complaints' && user.role === 'manufacturer' && <ManufacturerComplaintsPage complaints={complaints} onRefresh={() => loadRoleData(user)} toast={toast} />}

      {/* ADMIN */}
      {page === 'overview' && user.role === 'admin' && <AdminOverview dash={dash} onNavigate={setPage} />}
      {page === 'cdsco' && <AdminCdscoPage alerts={alerts} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'users' && <AdminUsersPage users={adminUsers} partners={partners} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'audit' && <AdminAuditAndSyncPage auditLogs={auditLogs} suspicious={suspicious} syncMeta={syncMeta} onSync={() => syncOfflineDataset(false)} toast={toast} />}

      {scannerOpen && <ScannerModal onClose={() => setScannerOpen(false)} onVerify={handleVerify} />}
      <Toast message={toastState.message} tone={toastState.tone} onClose={() => setToastState({ message: '', tone: 'success' })} />
    </Layout>
  );
}
