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
  ShoppingBag,
  Stethoscope,
  Truck,
  Users,
} from './components/meditrace-icons';
import { api, setToken } from './lib/api';
import { getLocalScans, getSyncMeta, saveLocalScan, saveSyncBundle, verifyOffline } from './lib/offlineDb';
import { speakVerificationAlert } from './lib/i18n';
import { Layout } from './components/Layout';
import { ScannerModal } from './components/ScannerModal';
import { Toast } from './components/ui';
import { LoginPage } from './pages/LoginPage';
import {
  ConsumerBasketPage,
  ConsumerCarePage,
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
  WholesalerPartnersPage,
  WholesalerShipmentsPage,
  WholesalerStockPage,
} from './pages/WholesalerPages';
import {
  ManufacturerLabReportsPage,
  ManufacturerOverview,
  ManufacturerProductsPage,
} from './pages/ManufacturerPages';
import { AdminComplaintReviewPage, AdminOverview, AdminRecallReviewPage } from './pages/AdminPages';

const ROLE_LABELS = {
  consumer: 'Consumer',
  retailer: 'Retailer / Pharmacy',
  wholesaler: 'Wholesaler / Hub',
  manufacturer: 'Manufacturer',
  admin: 'Platform reviewer',
};

const ROLE_MENUS = {
  consumer: [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home },
    { id: 'verify', label: 'Verify medicine', shortLabel: 'Verify', icon: ScanLine },
    { id: 'basket', label: 'Medicine basket', shortLabel: 'Basket', icon: ShoppingBag },
    { id: 'care', label: 'Care & reports', shortLabel: 'Care', icon: Stethoscope },
    { id: 'history', label: 'Scan history', shortLabel: 'History', icon: Clock3 },
    { id: 'complaints', label: 'Report concern', shortLabel: 'Report', icon: FileText },
    { id: 'safety', label: 'Safety guidance', shortLabel: 'Safety', icon: ShieldCheck },
  ],
  retailer: [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home },
    { id: 'quality', label: 'Quality & recalls', shortLabel: 'Recalls', icon: ShieldAlert },
    { id: 'verify', label: 'Batch check', shortLabel: 'Verify', icon: ScanLine },
  ],
  wholesaler: [
    { id: 'overview', label: 'Warehouse dashboard', shortLabel: 'Home', icon: Home },
    { id: 'shipments', label: 'Shipments & handovers', shortLabel: 'Ship', icon: Truck },
    { id: 'rfid', label: 'RFID & simulated scans', shortLabel: 'RFID', icon: Radio },
    { id: 'stock', label: 'Warehouse stock', shortLabel: 'Stock', icon: Boxes },
    { id: 'partners', label: 'Suppliers & retailers', shortLabel: 'Partners', icon: Users },
  ],
  manufacturer: [
    { id: 'overview', label: 'Production overview', shortLabel: 'Home', icon: Home },
    { id: 'products', label: 'Medicines & labour', shortLabel: 'Medicines', icon: Package },
    { id: 'reports', label: 'Gov. lab reports', shortLabel: 'Reports', icon: FileCheck2 },
  ],
  admin: [
    { id: 'overview', label: 'Review workspace', shortLabel: 'Home', icon: Home },
    { id: 'complaints', label: 'Customer reports', shortLabel: 'Reports', icon: FileText },
    { id: 'recalls', label: 'Recall approvals', shortLabel: 'Recalls', icon: ShieldAlert },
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
      const existing = await getSyncMeta();
      setSyncMeta(existing);
      if (!silent) toast('Unable to reach server — using cached offline ledger.', 'warn');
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
        <ConsumerOverview dash={dash} onNavigate={setPage} onOpenScan={() => setScannerOpen(true)} onQuickVerify={handleVerify} />
      )}
      {page === 'basket' && user.role === 'consumer' && (
        <ConsumerBasketPage onQuickVerify={handleVerify} toast={toast} />
      )}
      {page === 'care' && user.role === 'consumer' && <ConsumerCarePage toast={toast} />}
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
      {page === 'overview' && user.role === 'retailer' && <RetailerOverview dash={dash} inventory={inventory} onNavigate={setPage} />}

      {/* WHOLESALER */}
      {page === 'overview' && user.role === 'wholesaler' && <WholesalerOverview dash={dash} shipments={shipments} onNavigate={setPage} />}
      {page === 'overview' && user.role === 'admin' && <AdminOverview dash={dash} onNavigate={setPage} />}
      {page === 'shipments' && <WholesalerShipmentsPage shipments={shipments} batches={batches} partners={partners} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'rfid' && <RfidSimulationPage tags={rfidTags} shipments={shipments} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'stock' && user.role === 'wholesaler' && <WholesalerStockPage batches={batches} />}
      {page === 'partners' && user.role === 'wholesaler' && <WholesalerPartnersPage partners={partners} />}

      {/* SHARED QUALITY & RECALLS */}
      {page === 'quality' && <QualityAndRecallsPage alerts={alerts} recalls={recalls.filter((recall) => recall.status === 'active')} reports={reports} />}

      {/* MANUFACTURER */}
      {page === 'overview' && user.role === 'manufacturer' && <ManufacturerOverview dash={dash} batches={batches} reports={reports} onNavigate={setPage} />}
      {page === 'products' && <ManufacturerProductsPage medicines={medicines} batches={batches} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'reports' && user.role === 'manufacturer' && <ManufacturerLabReportsPage batches={batches} reports={reports} alerts={alerts} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'recalls' && user.role === 'admin' && <AdminRecallReviewPage recalls={recalls} onRefresh={() => loadRoleData(user)} toast={toast} />}
      {page === 'complaints' && user.role === 'admin' && <AdminComplaintReviewPage complaints={complaints} onRefresh={() => loadRoleData(user)} toast={toast} />}

      {scannerOpen && <ScannerModal onClose={() => setScannerOpen(false)} onVerify={handleVerify} />}
      <Toast message={toastState.message} tone={toastState.tone} onClose={() => setToastState({ message: '', tone: 'success' })} />
    </Layout>
  );
}
