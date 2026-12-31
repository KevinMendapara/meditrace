import React from 'react';

// Original MediTrace icon family: medicine labels, package marks and clinical instruments.
// Design review workflow informed by unslop by Damir Sokolovsky: https://github.com/heydamir/unslop (CC BY 4.0).

const glyphs = {
  Activity: () => <><path d="M3 12h4l2.2-5.2L13 18l2.3-6H21" /><path d="M4 5v2M20 17v2" /></>,
  AlertTriangle: () => <><path d="M10.3 4.7 3.8 17.1A1.3 1.3 0 0 0 5 19h14a1.3 1.3 0 0 0 1.2-1.9L13.7 4.7a1.9 1.9 0 0 0-3.4 0Z" /><path d="M12 9v4M12 16.2v.1" /></>,
  ArrowRight: () => <><path d="M4 12h15M13 6l6 6-6 6" /></>,
  Bell: () => <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /><path d="M5 5 4 6M19 5l1 1" /></>,
  Boxes: () => <><path d="m12 3 8 4-8 4-8-4 8-4Z" /><path d="M4 7v9l8 5 8-5V7M12 11v10M8 5l8 4" /></>,
  Building2: () => <><path d="M4 21V5l8-2v18M12 8h8v13M2 21h20" /><path d="M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2" /></>,
  Camera: () => <><path d="M4 7h3l1.5-2h7L17 7h3v12H4V7Z" /><circle cx="12" cy="13" r="3.5" /><path d="M6 9h1" /></>,
  CheckCircle2: () => <><circle cx="12" cy="12" r="9" /><path d="m7.5 12.2 3 3L17 8.8" /><path d="M12 3v2" /></>,
  ChevronDown: () => <path d="m6 9 6 6 6-6" />,
  ChevronRight: () => <path d="m9 5 7 7-7 7" />,
  ChevronUp: () => <path d="m6 15 6-6 6 6" />,
  Clock3: () => <><circle cx="12" cy="12" r="9" /><path d="M12 7v5h4M4 5 3 6M20 5l1 1" /></>,
  CloudOff: () => <><path d="M7 18h10a4 4 0 0 0 1.2-7.8A6.5 6.5 0 0 0 6 8.5" /><path d="M3 3 21 21M5 12a4 4 0 0 0 2 6" /></>,
  Download: () => <><path d="M12 3v12M7 10l5 5 5-5M4 17v4h16v-4" /></>,
  ExternalLink: () => <><path d="M13 4h7v7M20 4l-9 9" /><path d="M17 13v6H4V6h6" /></>,
  FileCheck2: () => <><path d="M6 3h8l4 4v14H6V3Z" /><path d="M14 3v5h5M9 14l2 2 4-4" /><path d="M9 9h2" /></>,
  FileText: () => <><path d="M6 3h8l4 4v14H6V3Z" /><path d="M14 3v5h5M9 12h6M9 16h6" /></>,
  Globe: () => <><circle cx="12" cy="12" r="9" /><path d="M3.5 12h17M12 3c2.4 2.5 3.4 5.5 3.4 9S14.4 18.5 12 21M12 3c-2.4 2.5-3.4 5.5-3.4 9s1 6.5 3.4 9" /></>,
  HeartPulse: () => <><path d="M20.5 8.3c0 5.2-8.5 11-8.5 11s-8.5-5.8-8.5-11A4.4 4.4 0 0 1 12 6a4.4 4.4 0 0 1 8.5 2.3Z" /><path d="M5.5 11h3l1.4-2.2 2.2 5 1.7-2.8h4" /></>,
  Home: () => <><path d="m3 10 9-7 9 7v10H3V10Z" /><path d="M9 20v-6h6v6M7 10h.1M17 10h.1" /></>,
  Info: () => <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.1" /></>,
  Loader2: () => <><path d="M12 3a9 9 0 1 1-8.1 5" /><path d="M12 3v3M3.9 8 6.5 9" /></>,
  LogOut: () => <><path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10" /></>,
  Menu: () => <><path d="M4 6h16M4 12h16M4 18h16" /><path d="M2 6h.1M2 12h.1M2 18h.1" /></>,
  Package: () => <><path d="m12 3 8 4v10l-8 4-8-4V7l8-4Z" /><path d="M4 7l8 4 8-4M12 11v10M8 5l8 4" /></>,
  PanelLeftClose: () => <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 9l-3 3 3 3" /></>,
  PanelLeftOpen: () => <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M12 9l3 3-3 3" /></>,
  PhoneCall: () => <><path d="M6 3h4l2 5-2.5 1.7a14 14 0 0 0 4.8 4.8L16 12l5 2v4a2 2 0 0 1-2 2C10.7 20 4 13.3 4 5a2 2 0 0 1 2-2Z" /><path d="M15 4a5 5 0 0 1 5 5" /></>,
  Pill: () => <><path d="M7 4a5 5 0 0 1 7 0l6 6a5 5 0 0 1-7 7l-6-6a5 5 0 0 1 0-7Z" /><path d="m9 14 5-5" /><path d="M6 6h.1M18 18h.1" /></>,
  Plus: () => <><path d="M12 5v14M5 12h14" /><path d="M3 3h2M19 3h2" /></>,
  Printer: () => <><path d="M7 8V3h10v5M6 17H4V9h16v8h-2" /><path d="M7 14h10v7H7v-7ZM17 11h.1" /></>,
  QrCode: () => <><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" /><path d="M14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2h-2z" /><path d="M6 6h2v2H6zM16 6h2v2h-2zM6 16h2v2H6z" /></>,
  Radio: () => <><circle cx="12" cy="13" r="2" /><path d="M7 8a7 7 0 0 0 0 10M17 8a7 7 0 0 1 0 10M4 5a11 11 0 0 0 0 16M20 5a11 11 0 0 1 0 16" /><path d="M12 3v4" /></>,
  RefreshCw: () => <><path d="M20 7V3l-3 3a8 8 0 0 0-13 5M4 17v4l3-3a8 8 0 0 0 13-5" /><path d="M20 3v4h-4M4 21v-4h4" /></>,
  ScanLine: () => <><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M5 12h14" /><path d="M8 10v4M16 10v4" /></>,
  Search: () => <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5M10.5 7v7M7 10.5h7" /></>,
  Shield: () => <><path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Z" /><path d="M8 9h8M8 12h8M8 15h5" /></>,
  ShieldAlert: () => <><path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Z" /><path d="M12 8v5M12 16h.1" /></>,
  ShieldCheck: () => <><path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Z" /><path d="m8 12 2.5 2.5L16 9" /></>,
  ShoppingBag: () => <><path d="M5 8h14l1 13H4L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2M8 12h.1M16 12h.1" /></>,
  ShoppingCart: () => <><path d="M3 4h2l2.2 11H18l2-8H6" /><circle cx="9" cy="19" r="1.5" /><circle cx="17" cy="19" r="1.5" /><path d="M8 10h9" /></>,
  Stethoscope: () => <><path d="M6 4v5a4 4 0 0 0 8 0V4M4 4h4M12 4h4" /><path d="M10 13v1a5 5 0 0 0 10 0v-2" /><circle cx="20" cy="10" r="2" /><path d="M6 2v2M14 2v2" /></>,
  Trash2: () => <><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6" /></>,
  Truck: () => <><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7" /><circle cx="7" cy="18" r="2" /><circle cx="18" cy="18" r="2" /><path d="M16 10v4h5" /></>,
  Upload: () => <><path d="M12 16V4M7 9l5-5 5 5M4 16v5h16v-5" /></>,
  Users: () => <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2H3ZM16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1h-3" /></>,
  Volume2: () => <><path d="M4 10v4h4l5 4V6l-5 4H4Z" /><path d="M17 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12" /></>,
  Wifi: () => <><path d="M3 9a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0M9 15a4.5 4.5 0 0 1 6 0" /><path d="M12 19h.1" /></>,
  WifiOff: () => <><path d="M3 9a14 14 0 0 1 18 0M6 12a9 9 0 0 1 7-2M9 15a4.5 4.5 0 0 1 3-1" /><path d="M3 3 21 21M12 19h.1" /></>,
  X: () => <><path d="m6 6 12 12M18 6 6 18" /><path d="M3 3h2M19 3h2" /></>,
};

function makeIcon(name) {
  function MediTraceIcon({ size = 24, strokeWidth = 1.7, ...props }) {
    const Shape = glyphs[name];
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        <Shape />
      </svg>
    );
  }
  MediTraceIcon.displayName = `MediTrace${name}`;
  return MediTraceIcon;
}

export const Activity = makeIcon('Activity');
export const AlertTriangle = makeIcon('AlertTriangle');
export const ArrowRight = makeIcon('ArrowRight');
export const Bell = makeIcon('Bell');
export const Boxes = makeIcon('Boxes');
export const Building2 = makeIcon('Building2');
export const Camera = makeIcon('Camera');
export const CheckCircle2 = makeIcon('CheckCircle2');
export const ChevronDown = makeIcon('ChevronDown');
export const ChevronRight = makeIcon('ChevronRight');
export const ChevronUp = makeIcon('ChevronUp');
export const Clock3 = makeIcon('Clock3');
export const CloudOff = makeIcon('CloudOff');
export const Download = makeIcon('Download');
export const ExternalLink = makeIcon('ExternalLink');
export const FileCheck2 = makeIcon('FileCheck2');
export const FileText = makeIcon('FileText');
export const Globe = makeIcon('Globe');
export const HeartPulse = makeIcon('HeartPulse');
export const Home = makeIcon('Home');
export const Info = makeIcon('Info');
export const Loader2 = makeIcon('Loader2');
export const LogOut = makeIcon('LogOut');
export const Menu = makeIcon('Menu');
export const Package = makeIcon('Package');
export const PanelLeftClose = makeIcon('PanelLeftClose');
export const PanelLeftOpen = makeIcon('PanelLeftOpen');
export const PhoneCall = makeIcon('PhoneCall');
export const Pill = makeIcon('Pill');
export const Plus = makeIcon('Plus');
export const Printer = makeIcon('Printer');
export const QrCode = makeIcon('QrCode');
export const Radio = makeIcon('Radio');
export const RefreshCw = makeIcon('RefreshCw');
export const ScanLine = makeIcon('ScanLine');
export const Search = makeIcon('Search');
export const Shield = makeIcon('Shield');
export const ShieldAlert = makeIcon('ShieldAlert');
export const ShieldCheck = makeIcon('ShieldCheck');
export const ShoppingBag = makeIcon('ShoppingBag');
export const ShoppingCart = makeIcon('ShoppingCart');
export const Stethoscope = makeIcon('Stethoscope');
export const Trash2 = makeIcon('Trash2');
export const Truck = makeIcon('Truck');
export const Upload = makeIcon('Upload');
export const Users = makeIcon('Users');
export const Volume2 = makeIcon('Volume2');
export const Wifi = makeIcon('Wifi');
export const WifiOff = makeIcon('WifiOff');
export const X = makeIcon('X');

