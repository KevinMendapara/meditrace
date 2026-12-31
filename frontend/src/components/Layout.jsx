import React, { useState } from 'react';
import {
  Bell,
  ChevronRight,
  CloudOff,
  Globe,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  ShieldCheck,
  Wifi,
  X,
} from './meditrace-icons';
import { LANGUAGES } from '../lib/i18n';

export function Layout({
  user,
  roleLabel,
  menuItems,
  activePage,
  onNavigate,
  onLogout,
  online,
  syncMeta,
  lang,
  onChangeLang,
  notifications = [],
  onMarkRead,
  onOpenQuickScan,
  children,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const initials = (user?.full_name || 'MT')
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#344054]">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-slate-200 bg-white text-slate-700 transition-all duration-200 md:flex ${
          collapsed ? 'w-[74px]' : 'w-[252px]'
        }`}
      >
        {/* Brand */}
        <div className={`flex h-16 items-center border-b border-slate-100 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          {!collapsed && (
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#087F78] text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="leading-tight">
                <div className="text-base font-bold tracking-tight text-slate-900">MediTrace</div>
                <div className="text-[11px] font-medium text-slate-500">
                  Medicine traceability
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Role badge */}
        {!collapsed && (
          <div className="mx-3 my-3 flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#EEF9F8] text-[11px] font-bold text-[#087F78]">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-900">{roleLabel}</div>
              <div className="truncate text-[11px] text-slate-500">{user?.email}</div>
            </div>
          </div>
        )}

        {/* Nav menu */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={collapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[#EEF9F8] text-[#087F78] font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className="h-[17px] w-[17px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && item.badge ? (
                  <span className="ml-auto rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Bottom offline status & sign out */}
        <div className="border-t border-slate-100 p-3">
          {!collapsed && (
            <div className="mb-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 text-[11px]">
              <div className="flex items-center gap-2 font-semibold text-slate-800">
                {online ? <Wifi className="h-3.5 w-3.5 text-emerald-600" /> : <CloudOff className="h-3.5 w-3.5 text-amber-600" />}
                {online ? 'Ledger synced' : 'Offline mode'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {syncMeta?.alert_count ?? 0} alerts · {syncMeta?.coverage_from || '—'} → {syncMeta?.coverage_to || '—'}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-red-50 hover:text-[#DC2626] ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileDrawer && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileDrawer(false)} />
          <aside className="relative z-10 flex w-64 flex-col bg-[#1D2939] text-white">
            <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-2 font-bold">
                <ShieldCheck className="h-5 w-5 text-emerald-300" />
                MediTrace
              </div>
              <button onClick={() => setMobileDrawer(false)} className="p-1 text-teal-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-1 p-3">
              {menuItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileDrawer(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium ${
                      activePage === item.id ? 'bg-[#0F766E] text-white' : 'text-teal-100/80'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <button onClick={onLogout} className="m-3 flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2.5 text-xs font-medium">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className={`flex min-h-screen flex-col transition-all duration-200 ${collapsed ? 'md:pl-[74px]' : 'md:pl-[252px]'}`}>
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E4E7EC] bg-white px-4 md:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawer(true)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="hidden sm:inline">{roleLabel}</span>
              <ChevronRight className="hidden h-3.5 w-3.5 sm:inline" />
              <span className="font-semibold text-[#0F172A]">
                {menuItems.find((m) => m.id === activePage)?.label || activePage}
              </span>
            </div>
          </div>

          <div className="relative flex items-center gap-2.5">
            {/* Offline status pill */}
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                online
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {online ? 'Connected' : 'Working offline'}
            </span>

            {/* Language Selector */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs">
              <Globe className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={lang}
                onChange={(e) => onChangeLang(e.target.value)}
                className="bg-transparent text-[11px] font-medium text-slate-700 outline-none"
                aria-label="Language"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Notification Bell */}
            <button
              type="button"
              onClick={() => {
                setBellOpen((b) => !b);
                setProfileOpen(false);
              }}
              className="relative grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-[#087F78] hover:text-[#087F78]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#DC2626]" />
              )}
            </button>

            {/* User Profile Button */}
            <button
              type="button"
              onClick={() => {
                setProfileOpen((p) => !p);
                setBellOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-slate-300"
            >
              <span className="grid h-6 w-6 place-items-center rounded-full bg-[#EEF9F8] text-[10px] font-bold text-[#087F78]">
                {initials}
              </span>
              <span className="hidden max-w-[110px] truncate lg:inline">{user?.full_name?.split(' ')[0]}</span>
            </button>

            {/* Notifications Dropdown */}
            {bellOpen && (
              <div className="absolute right-10 top-12 z-50 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-soft">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <span className="text-xs font-bold text-slate-900">Notifications ({unreadCount} unread)</span>
                  <button onClick={() => setBellOpen(false)} className="text-xs text-slate-400 hover:text-slate-600">
                    Close
                  </button>
                </div>
                <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                  {notifications.length ? (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => onMarkRead?.(n.id)}
                        className={`cursor-pointer px-4 py-3 text-xs transition hover:bg-slate-50 ${!n.is_read ? 'bg-[#EEF9F8]/50' : ''}`}
                      >
                        <div className="font-semibold text-slate-900">{n.title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-600">{n.body}</div>
                      </div>
                    ))
                  ) : (
                    <div className="px-4 py-6 text-center text-xs text-slate-400">No notifications</div>
                  )}
                </div>
              </div>
            )}

            {/* Profile Popover */}
            {profileOpen && (
              <div className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-soft">
                <div className="border-b border-slate-100 pb-2.5">
                  <div className="text-xs font-bold text-slate-900">{user?.full_name}</div>
                  <div className="text-[11px] text-slate-500">{user?.email}</div>
                  <div className="mt-1 inline-block rounded bg-[#EEF9F8] px-1.5 py-0.5 text-[10px] font-semibold text-[#087F78]">
                    {roleLabel}
                  </div>
                </div>
                <button
                  onClick={onLogout}
                  className="mt-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 pb-24 md:px-8 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation with Large Center Scan Button */}
      <nav className="no-print pb-safe fixed inset-x-0 bottom-0 z-40 flex h-[64px] items-center justify-around border-t border-[#E4E7EC] bg-white px-2 md:hidden">
        {menuItems.slice(0, 2).map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-1 px-2 py-1 text-[10px] font-medium ${active ? 'text-[#087F78]' : 'text-slate-500'}`}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-[66px] truncate">{item.shortLabel || item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenQuickScan}
          className="grid h-10 w-10 place-items-center rounded-lg bg-[#087F78] text-white transition active:scale-95"
          aria-label="Scan medicine"
        >
          <ScanLine className="h-6 w-6" />
        </button>
        {menuItems.slice(2, 4).map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-1 px-2 py-1 text-[10px] font-medium ${active ? 'text-[#087F78]' : 'text-slate-500'}`}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-[66px] truncate">{item.shortLabel || item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
