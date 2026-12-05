'use client';

import React, { useState } from 'react';
import {
  LayoutDashboard,
  FlaskConical,
  Calculator,
  Boxes,
  Factory,
  ClipboardCheck,
  ShoppingBag,
  Receipt,
  ScanBarcode,
  Users,
  BookOpen,
  BarChart3,
  GraduationCap,
  Crown,
  RefreshCw,
  DownloadCloud,
  Sliders,
  Wifi,
  WifiOff,
  LogOut,
  Search,
  Palette,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Building2,
  MoreHorizontal,
  Sparkles,
} from 'lucide-react';
import { LUXURY_THEMES } from '@bravo/core/client';
import { useApp, type NavSectionId } from './AppContext';

interface NavItem {
  id: NavSectionId;
  labelKey: string;
  icon: React.ReactNode;
  group: 'core' | 'trade' | 'platform';
  accent?: string;
  superAdminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelKey: 'dashboard', icon: <LayoutDashboard className="h-[18px] w-[18px]" />, group: 'core' },
  { id: 'formulations', labelKey: 'formulations', icon: <FlaskConical className="h-[18px] w-[18px]" />, group: 'core', accent: 'var(--dept-cosmetics)' },
  { id: 'costing', labelKey: 'costing', icon: <Calculator className="h-[18px] w-[18px]" />, group: 'core', accent: 'var(--dept-perfumes)' },
  { id: 'inventory', labelKey: 'inventory', icon: <Boxes className="h-[18px] w-[18px]" />, group: 'core', accent: 'var(--dept-inventory)' },
  { id: 'manufacturing', labelKey: 'manufacturing', icon: <Factory className="h-[18px] w-[18px]" />, group: 'core', accent: 'var(--dept-manufacturing)' },
  { id: 'qc', labelKey: 'qc', icon: <ClipboardCheck className="h-[18px] w-[18px]" />, group: 'core', accent: 'var(--dept-detergents)' },

  { id: 'purchasing', labelKey: 'purchasing', icon: <ShoppingBag className="h-[18px] w-[18px]" />, group: 'trade' },
  { id: 'sales', labelKey: 'sales', icon: <Receipt className="h-[18px] w-[18px]" />, group: 'trade' },
  { id: 'pos', labelKey: 'pos', icon: <ScanBarcode className="h-[18px] w-[18px]" />, group: 'trade' },
  { id: 'partners', labelKey: 'partners', icon: <Users className="h-[18px] w-[18px]" />, group: 'trade' },
  { id: 'accounting', labelKey: 'accounting', icon: <BookOpen className="h-[18px] w-[18px]" />, group: 'trade', accent: 'var(--dept-accounting)' },
  { id: 'reports', labelKey: 'reports', icon: <BarChart3 className="h-[18px] w-[18px]" />, group: 'trade' },
  { id: 'courses', labelKey: 'courses', icon: <GraduationCap className="h-[18px] w-[18px]" />, group: 'trade' },

  { id: 'control_plane', labelKey: 'controlPlane', icon: <Crown className="h-[18px] w-[18px]" />, group: 'platform', superAdminOnly: true },
  { id: 'sync_center', labelKey: 'syncCenter', icon: <RefreshCw className="h-[18px] w-[18px]" />, group: 'platform' },
  { id: 'update_center', labelKey: 'updateCenter', icon: <DownloadCloud className="h-[18px] w-[18px]" />, group: 'platform', superAdminOnly: true },
  { id: 'settings', labelKey: 'settings', icon: <Sliders className="h-[18px] w-[18px]" />, group: 'platform' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    license,
    availableTenants,
    activeSection,
    setActiveSection,
    locale,
    setLocale,
    numeralStyle,
    setNumeralStyle,
    visual,
    setTheme,
    tr,
    isOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    syncNow,
    syncing,
    logoutUser,
    switchTenant,
    globalSearch,
    setGlobalSearch,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((i) => !i.superAdminOnly || user?.isSuperAdmin);
  const pendingCount = offlineQueue.filter((q) => q.status === 'pending' || q.status === 'failed').length;
  const conflictCount = offlineQueue.filter((q) => q.status === 'conflict').length;

  const groups: { key: 'core' | 'trade' | 'platform'; label: string }[] = [
    { key: 'core', label: tr('groupCore') },
    { key: 'trade', label: tr('groupTrade') },
    { key: 'platform', label: tr('groupPlatform') },
  ];

  const mobileTabs: NavSectionId[] = ['dashboard', 'formulations', 'inventory', 'pos'];

  const renderNavButtons = (compact: boolean, closeOnClick = false) => (
    <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
      {groups.map((grp) => {
        const items = visibleNav.filter((i) => i.group === grp.key);
        if (items.length === 0) return null;
        return (
          <div key={grp.key} className="space-y-1">
            {!compact && (
              <div className="px-2.5 pb-1 text-[10px] font-extrabold uppercase tracking-widest opacity-60" style={{ color: 'var(--text-muted)' }}>
                {grp.label}
              </div>
            )}
            {items.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={compact ? tr(item.labelKey) : undefined}
                  onClick={() => {
                    setActiveSection(item.id);
                    if (closeOnClick) setDrawerOpen(false);
                  }}
                  className={`bravo-btn w-full flex items-center ${compact ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'} rounded-xl text-[13px] font-bold transition relative`}
                  style={{
                    background: active
                      ? `color-mix(in srgb, ${item.accent || 'var(--accent)'} 18%, transparent)`
                      : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                    border: active
                      ? `1px solid color-mix(in srgb, ${item.accent || 'var(--accent)'} 45%, transparent)`
                      : '1px solid transparent',
                  }}
                >
                  <span style={{ color: active ? (item.accent || 'var(--accent)') : undefined }} className="shrink-0">
                    {item.icon}
                  </span>
                  {!compact && <span className="truncate flex-1 text-start">{tr(item.labelKey)}</span>}
                  {!compact && item.id === 'sync_center' && (pendingCount > 0 || conflictCount > 0) && (
                    <span className={`font-num rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${conflictCount > 0 ? 'bg-rose-500 text-white' : 'bg-amber-400 text-black'}`}>
                      {pendingCount + conflictCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );

  const containerMaxClass =
    visual.maxWidth === '1440' ? 'max-w-[1440px]' : visual.maxWidth === '1920' ? 'max-w-[1920px]' : 'max-w-[2560px]';

  return (
    <div className="min-h-screen bravo-ambient flex">
      {/* Desktop Full Sidebar (>=1024px) & Tablet Compact Rail (600px–1023px) */}
      <aside
        className={`hidden sm:flex flex-col shrink-0 sticky top-0 h-screen border-e transition-all duration-200 z-30 no-print ${
          collapsed ? 'w-[72px]' : 'w-[72px] lg:w-[264px]'
        }`}
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Brand mark */}
        <div className="h-16 flex items-center justify-between px-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => setActiveSection('dashboard')}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
              style={{
                background: 'color-mix(in srgb, var(--accent) 16%, transparent)',
                borderColor: 'var(--border-strong)',
                color: 'var(--accent)',
              }}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div className={`${collapsed ? 'hidden' : 'hidden lg:block'} text-start min-w-0`}>
              <div className="text-sm font-extrabold tracking-tight truncate">BRAVO ERP</div>
              <div className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'var(--accent)' }}>
                2027 ENTERPRISE
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden lg:flex rounded-lg p-1.5 hover:bg-white/10"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Toggle sidebar"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="lg:hidden rounded-lg p-1.5 hover:bg-white/10"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Expand tablet menu"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        {/* Desktop Expanded vs Tablet Compact */}
        <div className="hidden lg:flex flex-col flex-1 min-h-0">{renderNavButtons(collapsed)}</div>
        <div className="flex lg:hidden flex-col flex-1 min-h-0">{renderNavButtons(true)}</div>

        {/* Footer License Pill + User */}
        <div className="p-2.5 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
          {!collapsed && license && (
            <div className="hidden lg:flex items-center justify-between rounded-xl px-2.5 py-2 text-[11px] border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              <span className="flex items-center gap-1.5 font-bold text-emerald-400 truncate">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                {tr(license.saleType)}
              </span>
              <span className="font-num font-bold" style={{ color: 'var(--text-muted)' }}>
                {license.verification.daysUntilGraceExpiry} {tr('days')}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 px-1">
            <div
              className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center text-xs font-extrabold"
              style={{ background: 'color-mix(in srgb, var(--accent) 22%, transparent)', color: 'var(--accent)' }}
            >
              {(user?.fullName || 'U').slice(0, 2)}
            </div>
            {!collapsed && (
              <div className="hidden lg:block min-w-0 flex-1">
                <div className="text-xs font-bold truncate">{user?.fullName}</div>
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {user?.roleCode} · {user?.tenantSlug}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={logoutUser}
              title={tr('logout')}
              className={`${collapsed ? 'hidden' : 'hidden lg:flex'} rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15`}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Executive Top Bar */}
        <header
          className="sticky top-0 z-20 h-14 sm:h-16 flex items-center justify-between gap-2 px-3 sm:px-5 border-b backdrop-blur-md no-print"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="sm:hidden rounded-lg p-2 hover:bg-white/10"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="sm:hidden flex items-center gap-1.5 font-extrabold text-sm truncate">
              <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate">BRAVO 2027</span>
            </div>

            {/* Tenant Switcher for Super Admin / Tenant badge for normal users */}
            {user?.isSuperAdmin && availableTenants.length > 0 ? (
              <div className="hidden md:flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <Building2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <select
                  value={user.tenantSlug}
                  onChange={(e) => void switchTenant(e.target.value)}
                  className="bg-transparent text-xs font-bold outline-none max-w-[200px] truncate cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                  aria-label="Active Tenant Database"
                >
                  {availableTenants.map((t) => (
                    <option key={t.slug} value={t.slug} style={{ background: '#10141f', color: '#fff' }}>
                      DB: {t.slug} ({t.company_name.slice(0, 24)})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold truncate max-w-[220px]" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <Building2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="truncate">{user?.companyName}</span>
              </div>
            )}

            {/* Quick Search */}
            <div className="hidden xl:flex items-center gap-2 rounded-xl border px-3 py-1.5 w-64" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={tr('search')}
                className="bg-transparent text-xs outline-none w-full"
              />
            </div>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Live Online / Offline Simulator & Auto-Sync Control */}
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              className={`bravo-btn inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                isOnline
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                  : 'border-amber-500/50 bg-amber-500/15 text-amber-300'
              }`}
              title={locale === 'ar' ? 'انقر لتبديل/محاكاة وضع Offline' : 'Click to toggle Offline mode simulation'}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isOnline ? tr('online') : tr('offline')}</span>
            </button>

            {pendingCount > 0 && isOnline && (
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={syncing}
                className="bravo-btn bravo-btn-primary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span className="font-num">{pendingCount}</span>
              </button>
            )}

            {/* Numeral Toggle (123 / ١٢٣) */}
            <button
              type="button"
              onClick={() => setNumeralStyle(numeralStyle === 'western' ? 'arabic_indic' : 'western')}
              className="hidden md:inline-flex bravo-btn rounded-xl border px-2 py-1.5 text-[11px] font-bold"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              title="Toggle 123 / ١٢٣ numerals"
            >
              {numeralStyle === 'western' ? '123' : '١٢٣'}
            </button>

            {/* Language Cycle (AR / EN / FR) */}
            <button
              type="button"
              onClick={() => setLocale(locale === 'ar' ? 'en' : locale === 'en' ? 'fr' : 'ar')}
              className="bravo-btn rounded-xl border px-2 py-1.5 text-[11px] font-extrabold uppercase"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              title="Switch Language (AR / EN / FR)"
            >
              {locale}
            </button>

            {/* Luxury Theme Picker Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((v) => !v)}
                className="bravo-btn rounded-xl border p-1.5 sm:px-2.5 sm:py-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                aria-label="Theme Picker"
              >
                <Palette className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              </button>
              {themeMenuOpen && (
                <div
                  className="absolute top-11 end-0 z-50 w-56 rounded-2xl border p-2.5 shadow-2xl space-y-1.5"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    {locale === 'ar' ? 'الثيمات الفاخرة (6)' : 'Luxury Themes (6)'}
                  </div>
                  {LUXURY_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => {
                        setTheme(th.id);
                        setThemeMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-bold transition hover:bg-white/5"
                      style={{
                        border: visual.theme === th.id ? '1px solid var(--accent)' : '1px solid transparent',
                      }}
                    >
                      <span>{locale === 'ar' ? th.nameAr : locale === 'fr' ? th.nameFr : th.nameEn}</span>
                      <span className="flex items-center gap-1">
                        {th.previewSwatches.map((hex, i) => (
                          <span key={i} className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ background: hex }} />
                        ))}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active Offline Banner */}
        {!isOnline && (
          <div className="bg-amber-500/15 border-b border-amber-500/35 px-4 py-2 text-xs font-bold text-amber-200 flex flex-wrap items-center justify-between gap-2 no-print">
            <span className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
              {locale === 'ar'
                ? `وضع العمل دون إنترنت (Offline) مُفعّل — تُعرض البيانات المخبّأة محليًا وتُحفظ العمليات الجديدة في قائمة المزامنة (مهلة الترخيص: ${license?.verification.daysUntilGraceExpiry ?? 15} يوم).`
                : `Offline Mode active — reading local cached data and queuing new operations (License grace: ${license?.verification.daysUntilGraceExpiry ?? 15} days).`}
            </span>
            <button
              type="button"
              onClick={() => setSimulatedOffline(false)}
              className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-black"
            >
              {locale === 'ar' ? 'استعادة الاتصال والمزامنة' : 'Reconnect & Auto-Sync'}
            </button>
          </div>
        )}

        {/* Active Page Canvas */}
        <main className={`flex-1 w-full mx-auto ${containerMaxClass} px-3 sm:px-5 lg:px-7 py-5 pb-24 sm:pb-8`}>
          <div key={activeSection} className="bravo-page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (<600px — Mobile First!) */}
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t backdrop-blur-xl grid grid-cols-5 items-center px-1 no-print"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--border-subtle)' }}
      >
        {mobileTabs.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-bold min-w-0"
              style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              {item.icon}
              <span className="truncate max-w-full px-0.5">{tr(item.labelKey)}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-bold"
          style={{ color: drawerOpen ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          <MoreHorizontal className="h-[18px] w-[18px]" />
          <span>{tr('more')}</span>
        </button>
      </nav>

      {/* Mobile / Tablet Slide-Out Full Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex no-print" onClick={() => setDrawerOpen(false)}>
          <div
            className="w-[290px] max-w-[85vw] h-full flex flex-col border-e"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 flex items-center justify-between px-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span>BRAVO ERP 2027</span>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            {user?.isSuperAdmin && availableTenants.length > 0 && (
              <div className="p-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <select
                  value={user.tenantSlug}
                  onChange={(e) => {
                    void switchTenant(e.target.value);
                    setDrawerOpen(false);
                  }}
                  className="bravo-input w-full px-2.5 py-2 text-xs font-bold"
                >
                  {availableTenants.map((t) => (
                    <option key={t.slug} value={t.slug}>
                      DB: {t.slug} — {t.company_name.slice(0, 20)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {renderNavButtons(false, true)}
            <div className="p-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs truncate">
                <div className="font-bold truncate">{user?.fullName}</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{user?.email}</div>
              </div>
              <button
                type="button"
                onClick={logoutUser}
                className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/15"
                title={tr('logout')}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
