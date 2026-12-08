'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
} from 'lucide-react';
import { LUXURY_THEMES, WORLD_CURRENCIES, normalizeDigitsToWestern } from '@bravo/core/client';
import { useApp, type NavSectionId } from './AppContext';
import { BravoLogo, BravoSelect, CurrencyBadge } from './ui';
import { Icon3D } from './Icons3D';
import { WORLD_LIST, WORLD_MAP, getWorldShort, getWorldTitle } from '@/lib/worlds';
import { getSectionTheme } from '@/lib/section-themes';
import { prefetchSectionChunk } from '@/lib/view-loaders';
import { UI_FONT_PRESETS } from '@/lib/typography';
import {
  formatUsdPegLabel,
  getCurrencyCoinLabel,
  getCurrencyName,
  getCurrencyRegion,
  getCurrencyVisual,
} from '@/lib/currency-meta';

const DocumentPrintModal = dynamic(() => import('./DocumentPrintModal'), { ssr: false });

interface NavItem {
  id: NavSectionId;
  labelKey: string;
  keywords: string;
  icon: React.ReactNode;
  group: 'core' | 'trade' | 'platform';
  accent?: string;
  superAdminOnly?: boolean;
  /** Accessible via ⌘K & Control Plane button without duplicating a sidebar row */
  hiddenInSidebar?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelKey: 'dashboard', keywords: 'home kpi overview لوحة القيادة الرئيسية', icon: <Icon3D name="dashboard" size="md" />, group: 'core' },
  { id: 'formulations', labelKey: 'formulations', keywords: 'formula recipe perfumes cosmetics detergents تركيبات عطور تجميل منظفات', icon: <Icon3D name="formulations" size="md" />, group: 'core', accent: 'var(--dept-cosmetics)' },
  { id: 'costing', labelKey: 'costing', keywords: 'price calculator margin تكاليف تسعير حاسبة', icon: <Icon3D name="costing" size="md" />, group: 'core', accent: 'var(--dept-perfumes)' },
  { id: 'inventory', labelKey: 'inventory', keywords: 'stock raw material warehouse batch fifo fefo مخزون خامات مستودع', icon: <Icon3D name="inventory" size="md" />, group: 'core', accent: 'var(--dept-inventory)' },
  { id: 'manufacturing', labelKey: 'manufacturing', keywords: 'production mo factory work order تصنيع إنتاج أوامر', icon: <Icon3D name="manufacturing" size="md" />, group: 'core', accent: 'var(--dept-manufacturing)' },
  { id: 'qc', labelKey: 'qc', keywords: 'quality inspection lab quarantine جودة فحص معمل', icon: <Icon3D name="qc" size="md" />, group: 'core', accent: 'var(--dept-detergents)' },

  { id: 'purchasing', labelKey: 'purchasing', keywords: 'po rfq supplier buy مشتريات موردين طلب شراء', icon: <Icon3D name="purchasing" size="md" />, group: 'trade' },
  { id: 'sales', labelKey: 'sales', keywords: 'invoice order return vat مبيعات فواتير', icon: <Icon3D name="sales" size="md" />, group: 'trade' },
  { id: 'pos', labelKey: 'pos', keywords: 'cashier checkout barcode shift نقطة البيع كاشير', icon: <Icon3D name="pos" size="md" />, group: 'trade', accent: '#10b981' },
  { id: 'partners', labelKey: 'partners', keywords: 'customer supplier statement عملاء موردين كشف حساب', icon: <Icon3D name="partners" size="md" />, group: 'trade' },
  { id: 'accounting', labelKey: 'accounting', keywords: 'journal ledger trial balance pnl bs محاسبة قيود ميزانية أرباح', icon: <Icon3D name="accounting" size="md" />, group: 'trade', accent: 'var(--dept-accounting)' },
  { id: 'reports', labelKey: 'reports', keywords: 'analytics export excel csv pdf تقارير تحليلات تصدير', icon: <Icon3D name="reports" size="md" />, group: 'trade' },

  { id: 'courses', labelKey: 'courses', keywords: 'academy books training دورات كتب أكاديمية', icon: <Icon3D name="courses" size="md" />, group: 'platform', accent: '#f59e0b' },
  { id: 'sync_center', labelKey: 'syncCenter', keywords: 'offline queue conflict مزامنة اوفلاين', icon: <Icon3D name="sync_center" size="md" />, group: 'platform' },
  { id: 'control_plane', labelKey: 'controlPlane', keywords: 'saas tenant license seats admin شركات تراخيص مالك المنصة تحديثات إصدارات', icon: <Icon3D name="control_plane" size="md" />, group: 'platform', superAdminOnly: true, accent: 'var(--accent)' },
  { id: 'update_center', labelKey: 'updateCenter', keywords: 'release rollout migration version تحديثات إصدارات', icon: <Icon3D name="update_center" size="md" />, group: 'platform', superAdminOnly: true, hiddenInSidebar: true },
  { id: 'settings', labelKey: 'settings', keywords: 'theme users rbac backup fx audit إعدادات ثيمات مستخدمين نسخ', icon: <Icon3D name="settings" size="md" />, group: 'platform' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    license,
    availableTenants,
    activeSection,
    setActiveSection,
    activeWorld,
    enterWorld,
    exitToWorldSelector,
    locale,
    setLocale,
    numeralStyle,
    effectiveNumeralStyle,
    numeralFormatOpts,
    setNumeralStyle,
    fmtNum,
    fontScale,
    setFontScale,
    textClarity,
    setTextClarity,
    activeCurrency,
    setActiveCurrency,
    currencyDisplayLocale,
    usdRates,
    fxMeta,
    fxSyncing,
    setAutoSyncFx,
    refreshFxRates,
    openSettingsTab,
    sectionTheming,
    visual,
    setTheme,
    uiFont,
    setUiFont,
    tr,
    isOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    syncNow,
    syncing,
    realtimeStatus,
    realtimePeers,
    realtimePendingRefresh,
    applyRealtimeRefresh,
    logoutUser,
    switchTenant,
    globalSearch,
    setGlobalSearch,
    activePrintBundle,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<'core' | 'trade' | 'platform', boolean>>({
    core: true,
    trade: true,
    platform: false,
  });
  const [worldMenuOpen, setWorldMenuOpen] = useState(false);
  const [currMenuOpen, setCurrMenuOpen] = useState(false);
  const [currQuery, setCurrQuery] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdIdx, setCmdIdx] = useState(0);
  const themeRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const currRef = useRef<HTMLDivElement>(null);
  const worldCfg = activeWorld ? WORLD_MAP[activeWorld] : null;
  const activeSecTheme = getSectionTheme(activeSection, activeWorld);

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((i) => !i.superAdminOnly || user?.isSuperAdmin),
    [user?.isSuperAdmin]
  );
  const pendingCount = offlineQueue.filter((q) => q.status === 'pending' || q.status === 'failed').length;
  const conflictCount = offlineQueue.filter((q) => q.status === 'conflict').length;

  // Ctrl+K / ⌘K Command Palette & outside-click theme menu close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery('');
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setThemeMenuOpen(false);
        setWorldMenuOpen(false);
        setCurrMenuOpen(false);
        setDrawerOpen(false);
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
      if (worldRef.current && !worldRef.current.contains(e.target as Node)) {
        setWorldMenuOpen(false);
      }
      if (currRef.current && !currRef.current.contains(e.target as Node)) {
        setCurrMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return visibleNav;
    return visibleNav.filter(
      (item) => tr(item.labelKey).toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)
    );
  }, [cmdQuery, visibleNav, tr]);

  const groups: { key: 'core' | 'trade' | 'platform'; label: string }[] = [
    { key: 'core', label: tr('groupCore') },
    { key: 'trade', label: tr('groupTrade') },
    { key: 'platform', label: tr('groupPlatform') },
  ];

  const mobileTabs: Array<{
    id: NavSectionId;
    iconName: 'dashboard' | 'formulations' | 'inventory' | 'pos';
    label: { ar: string; en: string; fr: string };
  }> = [
    { id: 'dashboard', iconName: 'dashboard', label: { ar: 'الرئيسية', en: 'Home', fr: 'Accueil' } },
    { id: 'formulations', iconName: 'formulations', label: { ar: 'التركيبات', en: 'Formulas', fr: 'Formules' } },
    { id: 'inventory', iconName: 'inventory', label: { ar: 'المخازن', en: 'Stock', fr: 'Stock' } },
    { id: 'pos', iconName: 'pos', label: { ar: 'الكاشير', en: 'POS', fr: 'Caisse' } },
  ];
  const isMoreSectionActive = !mobileTabs.some((t) => t.id === activeSection);
  const graceDays = license?.verification.daysUntilGraceExpiry ?? 15;
  const roleLabelMap: Record<string, { ar: string; en: string }> = {
    super_admin: { ar: 'مالك المنصة', en: 'Platform Owner' },
    company_admin: { ar: 'مدير الشركة', en: 'Company Admin' },
    accountant: { ar: 'محاسب مالي', en: 'Accountant' },
    warehouse_keeper: { ar: 'أمين مستودع', en: 'Warehouse Keeper' },
    production_manager: { ar: 'مدير الإنتاج', en: 'Production Manager' },
    purchasing_manager: { ar: 'مدير المشتريات', en: 'Purchasing Manager' },
    sales_manager: { ar: 'مدير المبيعات', en: 'Sales Manager' },
    cashier: { ar: 'كاشير نقطة البيع', en: 'POS Cashier' },
    employee: { ar: 'موظف', en: 'Employee' },
  };
  const activeRoleText = user?.roleCode
    ? locale === 'ar'
      ? roleLabelMap[user.roleCode]?.ar || user.roleCode
      : roleLabelMap[user.roleCode]?.en || user.roleCode
    : '';
  const cleanUserName = (user?.fullName || '').split('—')[0].trim();

  const renderNavButtons = (compact: boolean, scope: string, closeOnClick = false) => (
    <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
      {groups.map((grp) => {
        const items = visibleNav.filter((i) => i.group === grp.key && !i.hiddenInSidebar);
        if (items.length === 0) return null;
        const hasActive = items.some((i) => i.id === activeSection) || (grp.key === 'platform' && activeSection === 'update_center');
        const isOpen = compact || hasActive || openGroups[grp.key];
        return (
          <div key={grp.key} className="space-y-0.5">
            {!compact ? (
              <button
                type="button"
                onClick={() => setOpenGroups((prev) => ({ ...prev, [grp.key]: !prev[grp.key] }))}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold transition-colors cursor-pointer"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: hasActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <span className="truncate">{grp.label}</span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className="font-num text-[10px] font-bold">{items.length}</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform duration-200 ${isOpen ? 'rotate-0' : '-rotate-90 rtl:rotate-90'}`}
                  />
                </span>
              </button>
            ) : (
              <div className="mx-auto mb-2 h-px w-6" style={{ background: 'var(--border-subtle)' }} />
            )}
            {isOpen && items.map((item) => {
              const active = activeSection === item.id || (item.id === 'control_plane' && activeSection === 'update_center');
              const secT = getSectionTheme(item.id, activeWorld);
              const accent = sectionTheming ? secT.accent : 'var(--accent)';
              return (
                <button
                  key={item.id}
                  type="button"
                  title={compact ? tr(item.labelKey) : undefined}
                  onPointerEnter={() => prefetchSectionChunk(item.id)}
                  onFocus={() => prefetchSectionChunk(item.id)}
                  onClick={() => {
                    setActiveSection(item.id);
                    if (closeOnClick) setDrawerOpen(false);
                  }}
                  className={`group relative w-full flex items-center ${
                    compact ? 'justify-center px-0 py-1.5' : 'gap-2.5 px-2.5 py-1.5'
                  } rounded-xl border text-[13px] font-bold transition-[background-color,border-color,color,transform] duration-150 cursor-pointer`}
                  style={{
                    background: active ? undefined : 'var(--bg-elevated)',
                    borderColor: active ? 'transparent' : 'var(--border-subtle)',
                    color: active ? '#ffffff' : 'var(--text-primary)',
                    ['--nav-item-accent' as string]: accent,
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId={`nav-pill-${scope}`}
                      transition={{ type: 'spring', stiffness: 560, damping: 38, mass: 0.65 }}
                      className="absolute inset-0 rounded-xl border border-white/25"
                      style={{
                        background: sectionTheming
                          ? secT.gradient
                          : `linear-gradient(135deg, ${accent} 0%, color-mix(in srgb, ${accent} 68%, #020617) 100%)`,
                        boxShadow: sectionTheming
                          ? `0 8px 18px -10px ${secT.glow}, inset 0 1px 0 rgba(255,255,255,0.28)`
                          : `0 8px 18px -10px color-mix(in srgb, ${accent} 68%, transparent), inset 0 1px 0 rgba(255,255,255,0.24)`,
                      }}
                    />
                  )}
                  {!active && (
                    <span className="bravo-nav-hover-tint absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                  <span
                    className="bravo-icon-tile-3d relative z-10 h-8 w-8 rounded-lg transition-transform duration-200 group-hover:scale-105"
                    style={
                      active
                        ? {
                            background: 'color-mix(in srgb, var(--accent-deep) 82%, #020617)',
                            borderColor: 'rgba(255,255,255,0.38)',
                            color: '#ffffff',
                          }
                        : {
                            background: sectionTheming
                              ? `color-mix(in srgb, ${secT.accent} 18%, var(--bg-surface))`
                              : 'var(--surface-pill)',
                            borderColor: sectionTheming
                              ? `color-mix(in srgb, ${secT.accent} 44%, var(--border-subtle))`
                              : 'var(--border-subtle)',
                          }
                    }
                  >
                    {item.icon}
                  </span>
                  {!compact && (
                    <span
                      className={`relative z-10 truncate flex-1 text-start transition-colors ${
                        active ? 'text-white font-extrabold' : 'group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tr(item.labelKey)}
                    </span>
                  )}
                  {!compact && !active && sectionTheming && (
                    <span
                      aria-hidden="true"
                      className="relative z-10 h-2.5 w-2.5 shrink-0 rounded-full border border-white/40 shadow-xs"
                      style={{ background: secT.gradient }}
                    />
                  )}
                  {!compact && item.id === 'sync_center' && (pendingCount > 0 || conflictCount > 0) && (
                    <span
                      className={`relative z-10 font-num rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                        conflictCount > 0 ? 'bg-rose-500 text-white' : 'bg-amber-400 text-black'
                      }`}
                    >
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
    visual.maxWidth === '1440' ? 'max-w-[1440px]' : visual.maxWidth === '1920' ? 'max-w-[1920px]' : 'max-w-[1680px]';
  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeSection);

  return (
    <div className="min-h-[100dvh] bravo-ambient flex overflow-x-clip">
      {/* Desktop Luxury Sidebar (>=1024px) & Clean Tablet Icon Rail (640px–1023px) */}
      <aside
        className={`bravo-shell-sidebar hidden sm:flex flex-col shrink-0 sticky top-0 h-[100dvh] border-e transform-gpu transition-[width] duration-200 ease-out z-30 no-print ${
          collapsed ? 'w-[80px]' : 'w-[80px] lg:w-[254px] xl:w-[264px]'
        }`}
        style={{
          background: sectionTheming
            ? `linear-gradient(180deg, color-mix(in srgb, ${activeSecTheme.accent} 6%, var(--bg-glass-strong)) 0%, var(--bg-glass-strong) 48%, color-mix(in srgb, ${activeSecTheme.deep} 5%, var(--bg-glass-strong)) 100%)`
            : 'var(--bg-glass-strong)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Active Section Luminous Side Edge Accent */}
        {sectionTheming && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 end-0 w-[2px] opacity-85"
            style={{ background: activeSecTheme.gradient }}
          />
        )}
        {/* Brand Identity Header — centered cleanly on tablet rail & collapsed desktop so zero overflow */}
        <div
          className={`flex items-center border-b shrink-0 ${
            collapsed
              ? 'flex-col justify-center gap-1.5 py-2.5 px-2'
              : 'justify-center lg:justify-between h-14 px-2 lg:px-3.5'
          }`}
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setActiveSection('dashboard')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
            aria-label="BRAVO ERP"
          >
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/25 transition-transform duration-150 group-hover:scale-105 shadow-sm"
              style={{
                background: 'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 64%, #020617) 100%)',
              }}
            >
              <BravoLogo className="h-5 w-5" />
            </div>
            <div className={`${collapsed ? 'hidden' : 'hidden lg:block'} text-start min-w-0`}>
              <div className="text-[14.5px] font-extrabold tracking-tight truncate leading-tight">
                BRAVO <span className="bravo-text-gradient">ERP</span>
              </div>
              <div
                className="text-[9.5px] font-bold tracking-[0.2em] uppercase mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                ATELIER · 2027
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className={`hidden lg:inline-flex bravo-btn bravo-btn-ghost items-center justify-center gap-1 rounded-xl text-[10px] font-extrabold shrink-0 cursor-pointer ${
              collapsed ? 'w-full px-1.5 py-1' : 'h-8 px-2'
            }`}
            aria-label={collapsed ? (locale === 'ar' ? 'توسيع القائمة' : 'Expand') : (locale === 'ar' ? 'طي القائمة' : 'Collapse')}
            title={collapsed ? (locale === 'ar' ? 'توسيع القائمة' : 'Expand sidebar') : (locale === 'ar' ? 'طي القائمة' : 'Collapse sidebar')}
          >
            {collapsed ? <Icon3D name="sidebar_expand" size="xs" glow={false} /> : <Icon3D name="sidebar_collapse" size="xs" glow={false} />}
            <span>{collapsed ? (locale === 'ar' ? 'توسيع' : 'Open') : (locale === 'ar' ? 'طي' : 'Hide')}</span>
          </button>
        </div>

        {/* Navigation Links (single department switcher lives in top bar to avoid duplication) */}
        <div className="hidden lg:flex flex-col flex-1 min-h-0">{renderNavButtons(collapsed, 'desktop')}</div>
        <div className="flex lg:hidden flex-col flex-1 min-h-0">{renderNavButtons(true, 'tablet')}</div>

        {/* Sidebar Footer: Clean User Chip (license status lives in Dashboard & Settings) */}
        <div className="p-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div
            className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5 px-2.5 py-2'} rounded-2xl transition-colors`}
            style={collapsed ? undefined : { background: 'var(--surface-pill)' }}
          >
            <div
              className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center text-xs font-extrabold border border-white/20 text-white shadow-xs"
              style={{
                background: 'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 66%, #020617) 100%)',
              }}
            >
              {(cleanUserName || 'U').slice(0, 2).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="hidden lg:block min-w-0 flex-1">
                <div className="text-xs font-extrabold truncate">{cleanUserName}</div>
                <div className="text-[10.5px] font-medium truncate" style={{ color: 'var(--text-muted)' }}>
                  {activeRoleText}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={logoutUser}
              title={tr('logout')}
              className={`${collapsed ? 'hidden' : 'hidden lg:inline-flex'} bravo-btn items-center gap-1 rounded-xl border px-2 py-1.5 text-[10.5px] font-extrabold text-white shrink-0 hover:brightness-110 transition-all cursor-pointer`}
              style={{
                background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)',
                borderColor: '#9f1239',
                color: '#ffffff',
              }}
            >
              <Icon3D name="logout" className="h-3.5 w-3.5" glow={false} />
              <span>{locale === 'ar' ? 'خروج' : tr('logout')}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Executive Responsive Top Bar — zero overflow from 360px phones to 4K monitors */}
        <header
          className="bravo-shell-topbar sticky top-0 z-40 border-b transform-gpu no-print pt-[env(safe-area-inset-top)]"
          style={{
            background: 'var(--bg-glass-strong)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {sectionTheming && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] opacity-80"
              style={{ background: activeSecTheme.gradient }}
            />
          )}
          <div className="h-14 w-full flex items-center justify-between gap-1.5 sm:gap-2.5 lg:gap-3 px-2.5 sm:px-4 lg:px-6">
          {/* Start: Drawer trigger (< lg) + Active Department Switcher + Breadcrumb (xl+) + Company (md+) */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden bravo-btn bravo-btn-ghost rounded-xl h-8 sm:h-9 px-2 sm:px-2.5 inline-flex items-center gap-1 text-[11px] font-extrabold shrink-0 whitespace-nowrap"
              aria-label={locale === 'ar' ? 'فتح القائمة' : 'Open menu'}
            >
              <Icon3D name="menu" size="xs" glow={false} />
              <span>{locale === 'ar' ? 'القائمة' : 'Menu'}</span>
            </button>

            {/* Active World Instant Switcher — clean short label below xl so it never truncates to 2 chars */}
            {worldCfg && (
              <div ref={worldRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCurrMenuOpen(false);
                    setThemeMenuOpen(false);
                    setWorldMenuOpen((v) => !v);
                  }}
                  className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1.5 sm:gap-2 rounded-xl h-8 sm:h-9 px-2.5 sm:px-3 text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: worldMenuOpen
                      ? worldCfg.hex
                      : `color-mix(in srgb, ${worldCfg.hex} 50%, var(--border-subtle))`,
                    color: 'var(--text-primary)',
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ background: worldCfg.hex }}
                  />
                  <Icon3D name={worldCfg.icon} size="xs" className="hidden min-[390px]:inline-block shrink-0" glow={false} />
                  <span className="xl:hidden whitespace-nowrap">
                    {getWorldShort(worldCfg.id, locale)}
                  </span>
                  <span className="hidden xl:inline truncate max-w-[180px]">
                    {getWorldTitle(worldCfg.id, locale)}
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 opacity-70 shrink-0 transition-transform duration-150 ${
                      worldMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {worldMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                      className="bravo-popover fixed inset-x-3 top-[calc(3.75rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:start-0 sm:top-full sm:mt-2 sm:w-72 max-h-[calc(100dvh-5.5rem)] overflow-y-auto p-2.5 z-[70] space-y-1.5"
                    >
                      <div
                        className="flex items-center justify-between px-2 py-1 border-b"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <span className="text-[10.5px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                          {locale === 'ar' ? 'الأقسام الرئيسية' : 'Main Departments'}
                        </span>
                        <span
                          className="font-num rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold text-white"
                          style={{ background: worldCfg.gradient }}
                        >
                          3
                        </span>
                      </div>
                      {WORLD_LIST.map((w) => {
                        const isCur = w.id === worldCfg.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => {
                              setWorldMenuOpen(false);
                              if (!isCur) enterWorld(w.id, activeSection);
                            }}
                            className={`w-full flex items-center gap-2.5 rounded-xl border px-2.5 py-2.5 text-start transition-all cursor-pointer ${
                              isCur ? 'text-white border-white/25' : 'border-transparent hover:bg-[var(--surface-hover)] hover:border-[var(--border-subtle)]'
                            }`}
                            style={
                              isCur
                                ? {
                                    background: w.gradient,
                                    boxShadow: `inset 0 1px 0 rgba(255,255,255,0.26), 0 10px 22px -12px ${w.glow}`,
                                  }
                                : undefined
                            }
                          >
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                              style={
                                isCur
                                  ? { background: '#0f172a', borderColor: 'rgba(255,255,255,0.4)' }
                                  : { background: w.gradient, borderColor: 'rgba(255,255,255,0.28)' }
                              }
                            >
                              <Icon3D name={w.icon} className="h-5 w-5" glow={false} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-extrabold truncate" style={{ color: isCur ? '#ffffff' : 'var(--text-primary)' }}>
                                {getWorldTitle(w.id, locale)}
                              </div>
                              <div className="text-[10px] font-num mt-0.5" style={{ color: isCur ? 'rgba(255,255,255,0.88)' : 'var(--text-muted)' }}>
                                {locale === 'ar' ? `${w.nameAr} · ${w.costCenter}` : `${w.nameEn} · ${w.costCenter}`}
                              </div>
                            </div>
                            {isCur && (
                              <span className="bravo-option-check">
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                      <div className="pt-1.5 mt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setWorldMenuOpen(false);
                            exitToWorldSelector();
                          }}
                          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-white/20 px-3 py-2 text-[11px] font-extrabold text-white transition-all hover:brightness-110 cursor-pointer shadow-sm"
                          style={{
                            background: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
                          }}
                        >
                          <Icon3D name="grid" className="h-3.5 w-3.5" glow={false} />
                          <span>{locale === 'ar' ? 'عرض الأقسام الرئيسية الثلاثة' : 'View All Departments'}</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Active Section Breadcrumb Chip (xl+ widescreen desktop) */}
            {activeNavItem && (
              <div className="hidden xl:flex items-center gap-2 min-w-0">
                <span className="h-4 w-px shrink-0" style={{ background: 'var(--border-subtle)' }} />
                <span
                  className="inline-flex items-center gap-1.5 rounded-xl border h-9 px-2.5 text-[11.5px] font-extrabold truncate max-w-[190px]"
                  style={{
                    background: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ background: sectionTheming ? activeSecTheme.accent : 'var(--accent)' }}
                  />
                  <span className="truncate">{tr(activeNavItem.labelKey)}</span>
                </span>
              </div>
            )}

            {/* Tenant Database Switcher (SuperAdmin only — inside Drawer on < md) */}
            {user?.isSuperAdmin && availableTenants.length > 1 && (
              <>
                <span className="hidden md:block h-4 w-px shrink-0" style={{ background: 'var(--border-subtle)' }} />
                <div className="hidden md:block min-w-0 shrink max-w-[180px] lg:max-w-[210px]">
                  <BravoSelect
                    variant="ghost"
                    value={user.tenantSlug}
                    onValueChange={(slug) => void switchTenant(slug)}
                    prefixIcon={<Icon3D name="building" className="h-3.5 w-3.5" glow={false} />}
                    className="h-9 px-2.5 text-xs font-bold w-full"
                    menuMinWidth={240}
                    aria-label="Active Company"
                    options={availableTenants.map((t) => ({
                      value: t.slug,
                      label: t.company_name,
                      hint: t.slug,
                    }))}
                  />
                </div>
              </>
            )}
          </div>

          {/* End: Progressive Responsive Utility Controls (360px: Search+Theme; 430px+: +Currency; sm+: +Lang; md+: +Live) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Offline / Pending Sync Badge — shown ONLY when offline or syncing is needed */}
            {!isOnline && (
              <button
                type="button"
                onClick={() => setSimulatedOffline(false)}
                className="bravo-btn hidden sm:inline-flex items-center gap-1.5 rounded-xl border h-9 px-2.5 text-[11px] font-extrabold text-white cursor-pointer whitespace-nowrap"
                style={{
                  background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
                  borderColor: '#92400e',
                  color: '#ffffff',
                }}
                title={locale === 'ar' ? 'انقر للعودة للاتصال' : 'Return online'}
              >
                <span className="h-2 w-2 rounded-full bg-white" />
                <span>{tr('offline')}</span>
              </button>
            )}

            {pendingCount > 0 && isOnline && (
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={syncing}
                className="bravo-btn bravo-btn-primary hidden sm:inline-flex items-center gap-1.5 rounded-xl h-9 px-2.5 text-[11px] font-extrabold whitespace-nowrap"
                title={locale === 'ar' ? 'مزامنة العمليات المعلقة' : 'Sync pending items'}
              >
                <Icon3D name="refresh" size="xs" glow={false} className={syncing ? 'animate-spin' : ''} />
                <span>{locale === 'ar' ? 'مزامنة' : 'Sync'}</span>
                <span className="font-num">({pendingCount})</span>
              </button>
            )}

            {realtimePendingRefresh && isOnline && (
              <button
                type="button"
                onClick={applyRealtimeRefresh}
                className="bravo-btn hidden sm:inline-flex items-center gap-1.5 rounded-xl border h-9 px-2.5 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
                title={locale === 'ar' ? 'يوجد تحديث جديد من موظف آخر — اضغط لتحديث الجدول' : 'New live update available'}
              >
                <span className="h-2 w-2 rounded-full bg-white" />
                <span>{locale === 'ar' ? 'تحديث لحظي' : 'Live update'}</span>
              </button>
            )}

            {isOnline && realtimeStatus === 'connected' && !realtimePendingRefresh && (
              <button
                type="button"
                onClick={() => openSettingsTab('network')}
                className="bravo-btn hidden lg:inline-flex items-center gap-1.5 rounded-xl border h-9 px-2.5 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                style={{ background: '#047857', borderColor: '#065f46', color: '#ffffff' }}
                title={locale === 'ar' ? 'البث اللحظي والشبكة المحلية والتراخيص الأوفلاين' : 'Live LAN hub & offline settings'}
              >
                <span className="h-2 w-2 rounded-full bg-white" />
                <span>{locale === 'ar' ? 'مباشر' : 'Live'}</span>
                <span className="font-num">({realtimePeers})</span>
              </button>
            )}

            {/* Compact Quick Search (⌘K) */}
            <button
              type="button"
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery('');
              }}
              className="bravo-btn bravo-btn-ghost rounded-xl h-8 sm:h-9 px-2 sm:px-2.5 inline-flex items-center gap-1 sm:gap-1.5 text-[11px] font-extrabold whitespace-nowrap"
              aria-label={locale === 'ar' ? 'بحث سريع' : 'Quick search'}
              title={locale === 'ar' ? 'بحث سريع (Ctrl+K)' : 'Quick search (⌘K)'}
            >
              <Icon3D name="search" size="xs" glow={false} />
              <span>{locale === 'ar' ? 'بحث' : 'Search'}</span>
              <kbd
                className="hidden xl:inline font-num text-[9.5px] opacity-75 rounded border px-1 py-0.5"
                style={{ borderColor: 'var(--border-subtle)' }}
                dir="ltr"
              >
                ⌘K
              </kbd>
            </button>

            {/* Compact Currency Switcher — button visible from 430px+ (popover always mounts cleanly when triggered from Drawer on 360px phones) */}
            <div ref={currRef} className="relative">
              {(() => {
                const vis = getCurrencyVisual(activeCurrency);
                const curRate = activeCurrency === 'USD' ? 1 : usdRates[activeCurrency] || 1;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setWorldMenuOpen(false);
                      setThemeMenuOpen(false);
                      setCurrQuery('');
                      setCurrMenuOpen((v) => !v);
                    }}
                    className="bravo-btn bravo-btn-ghost hidden min-[430px]:inline-flex items-center gap-1.5 rounded-xl h-8 sm:h-9 px-2 sm:px-2.5 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                    style={{
                      borderColor: currMenuOpen ? 'var(--accent)' : undefined,
                      color: 'var(--text-primary)',
                    }}
                    title={
                      locale === 'ar'
                        ? `${getCurrencyName(activeCurrency, locale)} · ${formatUsdPegLabel(activeCurrency, curRate, currencyDisplayLocale, effectiveNumeralStyle, numeralFormatOpts)}`
                        : `${getCurrencyName(activeCurrency, locale)} (${activeCurrency})`
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ background: vis.gradient[0] }}
                    />
                    <span className={currencyDisplayLocale === 'en' ? 'font-num tracking-wide' : ''}>
                      {currencyDisplayLocale === 'en' ? activeCurrency : getCurrencyCoinLabel(activeCurrency, currencyDisplayLocale)}
                    </span>
                    <ChevronDown
                      className={`h-3 w-3 opacity-60 transition-transform duration-150 ${currMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                );
              })()}

              <AnimatePresence>
                {currMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    className="bravo-popover fixed inset-x-3 top-[calc(3.75rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:top-full sm:mt-2 sm:end-0 z-[70] sm:w-[378px] max-h-[calc(100dvh-5.5rem)] overflow-y-auto p-3.5 space-y-3"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="bravo-currency-badge bravo-currency-gleam inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-sm font-black"
                          style={{
                            background: 'linear-gradient(135deg, #10b981 0%, #047857 55%, #064e3b 100%)',
                            borderColor: 'rgba(110, 231, 183, 0.72)',
                            ['--curr-glow' as string]: 'rgba(16, 185, 129, 0.56)',
                          }}
                        >
                          <span className="relative z-10 text-[9.5px] font-black">
                            {locale === 'ar' ? 'دولار' : locale === 'fr' ? '$ US' : '$'}
                          </span>
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate flex items-center gap-1">
                            <Icon3D name="sparkles" size="xs" glow={false} />
                            <span>
                              {locale === 'ar'
                                ? 'عملة البرنامج (مربوطة بالدولار)'
                                : locale === 'fr'
                                  ? 'Devise globale (indexée sur le dollar)'
                                  : 'Global Currency (USD Peg)'}
                            </span>
                          </div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {fxMeta.isLive
                              ? locale === 'ar'
                                ? `أسعار حيّة · ${fxMeta.source}`
                                : locale === 'fr'
                                  ? `En direct · ${fxMeta.source}`
                                  : `Live · ${fxMeta.source}`
                              : fxMeta.source === 'manual_usd_peg'
                                ? locale === 'ar'
                                  ? 'مُحدَّثة يدويًا · مرجع الدولار'
                                  : locale === 'fr'
                                    ? 'Taux manuel · référence dollar'
                                    : 'Manual USD peg'
                                : locale === 'ar'
                                  ? 'محفوظة محليًا · مرجع الدولار'
                                  : locale === 'fr'
                                    ? 'Enregistrée · référence dollar'
                                    : 'Saved USD peg'}
                            {fxMeta.updatedAt ? ` · ${fxMeta.updatedAt.slice(11, 16)}` : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCurrMenuOpen(false)}
                        className="bravo-modal-close text-[10.5px]"
                        aria-label={locale === 'ar' ? 'إغلاق قائمة العملات' : 'Close currency menu'}
                      >
                        <Icon3D name="close" size="xs" glow={false} />
                        <span>{locale === 'ar' ? 'إغلاق' : 'Close'}</span>
                      </button>
                    </div>

                    {/* USD Live Anchor Action Bar */}
                    <div
                      className="rounded-xl border p-2.5 flex items-center justify-between gap-2"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setAutoSyncFx(!fxMeta.autoSync)}
                        className="bravo-btn inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer"
                        style={
                          fxMeta.autoSync
                            ? {
                                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                                borderColor: '#065f46',
                                color: '#ffffff',
                              }
                            : {
                                background: 'var(--bg-surface)',
                                borderColor: 'var(--border-medium)',
                                color: 'var(--text-primary)',
                              }
                        }
                      >
                        <span
                          className={
                            fxMeta.autoSync
                              ? 'bravo-currency-live-dot'
                              : 'h-2 w-2 rounded-full bg-slate-500'
                          }
                        />
                        <span>
                          {fxMeta.autoSync
                            ? locale === 'ar'
                              ? 'تحديث تلقائي: مُفعّل'
                              : locale === 'fr'
                                ? 'Synchro auto : active'
                                : 'Auto-sync: ON'
                            : locale === 'ar'
                              ? 'تحديث تلقائي: موقوف'
                              : locale === 'fr'
                                ? 'Synchro auto : inactive'
                                : 'Auto-sync: OFF'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={fxSyncing || !isOnline}
                        onClick={() => void refreshFxRates()}
                        className="bravo-btn bravo-btn-primary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold disabled:opacity-50"
                      >
                        <Icon3D name="refresh" size="xs" glow={false} className={fxSyncing ? 'animate-spin' : ''} />
                        <span>
                          {fxSyncing
                            ? locale === 'ar'
                              ? 'جارٍ التحديث...'
                              : locale === 'fr'
                                ? 'Mise à jour...'
                                : 'Syncing...'
                            : locale === 'ar'
                              ? 'تحديث الآن'
                              : locale === 'fr'
                                ? 'Actualiser'
                                : 'Sync USD'}
                        </span>
                      </button>
                    </div>

                    {/* Search input */}
                    <div className="relative">
                      <Icon3D
                        name="search"
                        size="xs"
                        glow={false}
                        className="absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                      />
                      <input
                        type="text"
                        value={currQuery}
                        onChange={(e) => setCurrQuery(e.target.value)}
                        placeholder={
                          locale === 'ar'
                            ? 'ابحث عن عملة (دولار، جنيه، ريال، يورو...)'
                            : locale === 'fr'
                              ? 'Rechercher une devise (euro, dollar, livre...)'
                              : 'Search currency (USD, EGP, SAR, EUR...)'
                        }
                        className="bravo-input w-full ps-8 pe-3 py-1.5 text-xs"
                      />
                    </div>

                    {/* 14 Gleaming Currency Cards */}
                    <div className="bravo-menu-scroll max-h-[280px] overflow-y-auto space-y-1.5 pe-0.5">
                      {WORLD_CURRENCIES.filter((c) => {
                        const q = normalizeDigitsToWestern(currQuery).trim().toLowerCase();
                        if (!q) return true;
                        const v = getCurrencyVisual(c.code);
                        const perUsdStr = String(c.code === 'USD' ? 1 : usdRates[c.code] || c.defaultRateToUsd);
                        return (
                          c.code.toLowerCase().includes(q) ||
                          c.nameAr.toLowerCase().includes(q) ||
                          c.nameEn.toLowerCase().includes(q) ||
                          c.nameFr.toLowerCase().includes(q) ||
                          c.symbol.toLowerCase().includes(q) ||
                          v.shortAr.toLowerCase().includes(q) ||
                          v.shortFr.toLowerCase().includes(q) ||
                          perUsdStr.includes(q)
                        );
                      }).map((c) => {
                        const isCur = c.code === activeCurrency;
                        const vis = getCurrencyVisual(c.code);
                        const perUsd = c.code === 'USD' ? 1 : usdRates[c.code] || Number(c.defaultRateToUsd) || 1;
                        return (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => {
                              setActiveCurrency(c.code);
                              setCurrMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-start transition-colors duration-150 cursor-pointer ${
                              isCur ? 'bravo-currency-badge bravo-currency-gleam' : 'hover:bg-[var(--surface-hover)]'
                            }`}
                            style={
                              isCur
                                ? {
                                    background: `linear-gradient(135deg, ${vis.gradient[0]} 0%, ${vis.gradient[1]} 52%, ${vis.gradient[2]} 100%)`,
                                    borderColor: '#ffffff',
                                    ['--curr-glow' as string]: vis.glow,
                                  }
                                : {
                                    background: 'var(--bg-elevated)',
                                    borderColor: 'var(--border-subtle)',
                                  }
                            }
                          >
                            <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                              <span
                                className="bravo-currency-coin h-8 min-w-8 px-1.5 text-[10px] shrink-0"
                                style={
                                  !isCur
                                    ? {
                                        background: `linear-gradient(135deg, ${vis.gradient[0]} 0%, ${vis.gradient[1]} 60%, ${vis.gradient[2]} 100%)`,
                                        borderColor: vis.border,
                                      }
                                    : undefined
                                }
                              >
                                {getCurrencyCoinLabel(c.code, currencyDisplayLocale)}
                              </span>
                              <span className="min-w-0">
                                <span className="flex items-center gap-1.5 text-xs font-extrabold truncate">
                                  <span className="truncate">{getCurrencyName(c.code, currencyDisplayLocale)}</span>
                                  {c.code === 'USD' && (
                                    <span
                                      className="rounded-full border px-1.5 py-[1px] text-[9px] font-black text-white"
                                      style={{
                                        background: isCur ? 'rgba(0,0,0,0.32)' : '#047857',
                                        borderColor: isCur ? 'rgba(255,255,255,0.45)' : '#065f46',
                                      }}
                                    >
                                      {locale === 'ar' ? 'المرجع' : locale === 'fr' ? 'Référence' : 'Anchor'}
                                    </span>
                                  )}
                                </span>
                                <span
                                  className="block text-[10px] font-bold"
                                  style={{ color: isCur ? 'rgba(255,255,255,0.9)' : 'var(--text-muted)' }}
                                >
                                  {currencyDisplayLocale === 'en'
                                    ? `${c.code} · ${getCurrencyRegion(c.code, currencyDisplayLocale)}`
                                    : getCurrencyRegion(c.code, currencyDisplayLocale)}
                                </span>
                              </span>
                            </span>
                            <span className="relative z-10 flex items-center gap-1.5 shrink-0">
                              <span
                                className="font-num rounded-lg border px-2 py-0.5 text-[10px] font-black"
                                style={
                                  isCur
                                    ? { background: '#0f172a', borderColor: 'rgba(255,255,255,0.45)', color: '#ffffff' }
                                    : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                                }
                              >
                                {formatUsdPegLabel(c.code, perUsd, currencyDisplayLocale, effectiveNumeralStyle, numeralFormatOpts)}
                              </span>
                              {isCur && (
                                <span className="bravo-option-check">
                                  <Check className="h-3 w-3 stroke-[3]" />
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Footer quick jump to Settings → FX Studio */}
                    <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                      <CurrencyBadge code={activeCurrency} size="xs" gleam showCoin={false} locale={currencyDisplayLocale} />
                      <button
                        type="button"
                        onClick={() => {
                          setCurrMenuOpen(false);
                          openSettingsTab('fx');
                        }}
                        className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer"
                      >
                        <span>
                          {locale === 'ar'
                            ? 'إدارة وتعديل أسعار الدولار'
                            : locale === 'fr'
                              ? 'Gérer les taux de change'
                              : 'Manage USD rates'}
                        </span>
                        <Icon3D name="arrow_go" size="xs" glow={false} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Language Switcher — shown on sm+ (also 1-tap inside Mobile Drawer on < sm) */}
            <button
              type="button"
              onClick={() => setLocale(locale === 'ar' ? 'en' : locale === 'en' ? 'fr' : 'ar')}
              className="bravo-btn bravo-btn-ghost hidden sm:inline-flex items-center justify-center rounded-xl h-9 px-2.5 text-[11px] font-extrabold whitespace-nowrap"
              title="AR / EN / FR"
            >
              {locale === 'ar' ? 'عربي' : locale === 'en' ? 'English' : 'Français'}
            </button>

            {/* Compact Quick Appearance & Status Popover */}
            <div ref={themeRef} className="relative flex items-center">
              <button
                type="button"
                onClick={() => {
                  setWorldMenuOpen(false);
                  setCurrMenuOpen(false);
                  setThemeMenuOpen((v) => !v);
                }}
                className="bravo-btn bravo-btn-ghost rounded-xl h-8 sm:h-9 px-2 sm:px-2.5 inline-flex items-center gap-1 sm:gap-1.5 text-[11px] font-extrabold whitespace-nowrap"
                style={{
                  borderColor: themeMenuOpen ? 'var(--accent)' : undefined,
                }}
                aria-label={locale === 'ar' ? 'المظهر والخطوط' : 'Quick Appearance'}
                title={locale === 'ar' ? 'المظهر والخطوط' : 'Quick Appearance'}
              >
                <Icon3D name="palette" size="xs" glow={false} />
                <span>{locale === 'ar' ? 'المظهر' : locale === 'fr' ? 'Thème' : 'Theme'}</span>
              </button>
              <AnimatePresence>
                {themeMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    className="bravo-popover fixed inset-x-3 top-[calc(3.75rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:top-full sm:mt-2 sm:end-0 z-[70] sm:w-[292px] max-h-[calc(100dvh-5.5rem)] overflow-y-auto p-3 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">
                        {locale === 'ar' ? 'المظهر السريع' : 'Quick Appearance'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setThemeMenuOpen(false)}
                        className="bravo-modal-close text-[10px]"
                        aria-label={locale === 'ar' ? 'إغلاق المظهر' : 'Close appearance menu'}
                      >
                        <Icon3D name="close" size="xs" glow={false} />
                        <span>{locale === 'ar' ? 'إغلاق' : 'Close'}</span>
                      </button>
                    </div>

                    {/* Quick Day / Night Switcher */}
                    <div
                      className="grid grid-cols-2 gap-1.5 rounded-xl border p-1"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setTheme('light_professional')}
                        className="rounded-lg border py-1.5 text-[11px] font-extrabold transition-all cursor-pointer"
                        style={
                          visual.theme === 'light_professional'
                            ? {
                                background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                                borderColor: 'var(--accent-deep)',
                                color: '#ffffff',
                              }
                            : {
                                background: 'var(--bg-surface)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }
                        }
                      >
                        {locale === 'ar' ? 'الوضع النهاري' : 'Day Mode'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (visual.theme === 'light_professional') setTheme('dark_luxury');
                        }}
                        className="rounded-lg border py-1.5 text-[11px] font-extrabold transition-all cursor-pointer"
                        style={
                          visual.theme !== 'light_professional'
                            ? {
                                background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                                borderColor: 'var(--accent-deep)',
                                color: '#ffffff',
                              }
                            : {
                                background: 'var(--bg-surface)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }
                        }
                      >
                        {locale === 'ar' ? 'الوضع الليلي' : 'Night Mode'}
                      </button>
                    </div>

                    {/* 6 Base Themes */}
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'ar' ? 'السمة' : 'Theme'}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {LUXURY_THEMES.map((th) => {
                          const active = visual.theme === th.id;
                          return (
                            <button
                              key={th.id}
                              type="button"
                              onClick={() => setTheme(th.id)}
                              className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-all cursor-pointer"
                              style={{
                                background: active
                                  ? 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)'
                                  : 'var(--bg-elevated)',
                                borderColor: active ? 'var(--accent-deep)' : 'var(--border-medium)',
                                color: active ? '#ffffff' : 'var(--text-primary)',
                              }}
                            >
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-full border"
                                style={{
                                  background:
                                    th.id === 'light_professional'
                                      ? 'linear-gradient(135deg, #ffffff 45%, #1d4ed8 100%)'
                                      : `linear-gradient(135deg, ${th.accent}, ${th.bgBase})`,
                                  borderColor: active ? 'rgba(255,255,255,0.65)' : 'var(--border-medium)',
                                }}
                              />
                              <span className="truncate flex-1 text-start">
                                {locale === 'ar' ? th.nameAr : th.nameEn}
                              </span>
                              {active && <Check className="h-3 w-3 shrink-0 text-white stroke-[3]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Quick UI Font Family Switcher */}
                    <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'ar' ? 'خط الواجهة' : 'Interface Font'}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {UI_FONT_PRESETS.map((fp) => {
                          const active = uiFont === fp.id;
                          return (
                            <button
                              key={fp.id}
                              type="button"
                              onClick={() => setUiFont(fp.id)}
                              className="rounded-lg border px-2 py-1 text-[10.5px] font-bold truncate text-start transition-colors cursor-pointer"
                              style={{
                                fontFamily: fp.cssFamily,
                                background: active
                                  ? 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)'
                                  : 'var(--bg-elevated)',
                                borderColor: active ? 'var(--accent-deep)' : 'var(--border-subtle)',
                                color: active ? '#ffffff' : 'var(--text-primary)',
                              }}
                            >
                              {locale === 'ar' ? fp.nameAr : fp.nameEn}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Quick Font Scale & Clarity */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="inline-flex items-center gap-1 rounded-xl border p-0.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}>
                        <button
                          type="button"
                          onClick={() => setFontScale(Math.max(85, fontScale - 5))}
                          className="h-6 px-1.5 rounded-lg border text-[10px] font-extrabold cursor-pointer"
                          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-medium)', color: 'var(--text-primary)' }}
                          title={locale === 'ar' ? 'تصغير الخط' : 'Smaller text'}
                        >
                          {locale === 'ar' ? 'تصغير -' : 'A-'}
                        </button>
                        <span className="font-num px-1 text-[10.5px] font-extrabold" style={{ color: 'var(--text-primary)' }}>{fmtNum(fontScale, 0)}%</span>
                        <button
                          type="button"
                          onClick={() => setFontScale(Math.min(135, fontScale + 5))}
                          className="h-6 px-1.5 rounded-lg border text-[10px] font-extrabold cursor-pointer"
                          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-medium)', color: 'var(--text-primary)' }}
                          title={locale === 'ar' ? 'تكبير الخط' : 'Larger text'}
                        >
                          {locale === 'ar' ? 'تكبير +' : 'A+'}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTextClarity(textClarity === 'high' ? 'standard' : 'high')}
                        className="rounded-xl border px-2 py-1 text-[10px] font-extrabold cursor-pointer shrink-0"
                        style={{
                          background:
                            textClarity === 'high'
                              ? 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)'
                              : 'var(--bg-surface)',
                          borderColor: textClarity === 'high' ? 'var(--accent-deep)' : 'var(--border-medium)',
                          color: textClarity === 'high' ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        {locale === 'ar' ? (textClarity === 'high' ? 'وضوح عالٍ ✓' : 'وضوح عادي') : textClarity === 'high' ? 'High ✓' : 'Standard'}
                      </button>
                    </div>

                    {/* Quick Numeral Script Toggle */}
                    <div className="grid grid-cols-3 gap-1 rounded-xl border p-1 text-[10.5px] font-extrabold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      {([
                        { id: 'auto', label: locale === 'ar' ? 'تلقائي' : 'Auto' },
                        { id: 'arabic_indic', label: '١٢٣ عربي' },
                        { id: 'western', label: '123 رقم' },
                      ] as const).map((opt) => {
                        const active = numeralStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setNumeralStyle(opt.id)}
                            className="rounded-lg border py-1 transition-all cursor-pointer"
                            style={
                              active
                                ? { background: 'var(--accent)', borderColor: 'var(--accent-deep)', color: '#ffffff' }
                                : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                            }
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Connection Status & Offline Simulation Toggle */}
                    <button
                      type="button"
                      onClick={() => setSimulatedOffline(!simulatedOffline)}
                      className="bravo-btn bravo-btn-ghost w-full flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[10.5px] font-extrabold cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                        <span>{isOnline ? tr('online') : tr('offline')}</span>
                      </span>
                      <span className="text-[10px]">
                        {locale === 'ar' ? (isOnline ? 'تجربة أوفلاين' : 'عودة للاتصال') : isOnline ? 'Simulate offline' : 'Go online'}
                      </span>
                    </button>

                    {/* Single jump to full Settings */}
                    <button
                      type="button"
                      onClick={() => {
                        setThemeMenuOpen(false);
                        openSettingsTab('engines');
                      }}
                      className="bravo-btn bravo-btn-primary w-full rounded-xl py-1.5 text-[11px] font-extrabold cursor-pointer"
                    >
                      {locale === 'ar' ? 'جميع إعدادات المظهر والخطوط ←' : 'All Appearance & Font Settings →'}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          </div>
        </header>

        {/* Active Offline Notification Strip */}
        <AnimatePresence>
          {!isOnline && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-b border-amber-400/50 no-print text-white"
              style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #92400e 100%)' }}
            >
              <div className="px-4 sm:px-8 py-2.5 text-xs font-extrabold text-white flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Icon3D name="offline" className="h-4 w-4" glow={false} />
                  {locale === 'ar'
                    ? `وضع Offline نشط — تُعرض البيانات المخبّأة وتُحفظ التعديلات في قائمة المزامنة (مهلة الترخيص: ${graceDays} يوم).`
                    : `Offline Mode active — reading local cache & queuing operations (${graceDays}d license grace).`}
                </span>
                <button
                  type="button"
                  onClick={() => setSimulatedOffline(false)}
                  className="bravo-btn rounded-lg bg-white px-3 py-1 text-[11px] font-extrabold text-amber-950 shadow-xs"
                >
                  {locale === 'ar' ? 'استعادة الاتصال' : 'Reconnect'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Workspace Canvas — 0ms instant switch (pure GPU .bravo-page-enter) + mobile safe-area clearance */}
        <main
          className={`flex-1 w-full min-w-0 mx-auto ${containerMaxClass} px-3 sm:px-5 lg:px-7 xl:px-8 py-4 sm:py-6 lg:py-7 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-10`}
        >
          <div className="min-w-0">{children}</div>
        </main>
      </div>

      {/* Mobile Executive Bottom Navigation Dock (<640px) — full untruncated labels, cohesive 3D icons, solid opaque pills, safe-area aware */}
      <nav
        aria-label={locale === 'ar' ? 'التنقل السريع' : 'Quick navigation'}
        className="sm:hidden fixed inset-x-2 bottom-[max(0.45rem,env(safe-area-inset-bottom))] z-30 min-h-[68px] py-1.5 px-1.5 rounded-2xl border transform-gpu grid grid-cols-5 items-stretch gap-1 overflow-hidden shadow-2xl no-print"
        style={{
          background: 'var(--bg-glass-strong)',
          borderColor: 'var(--border-medium)',
          boxShadow: '0 14px 36px -10px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--border-subtle)',
        }}
      >
        {/* Subtle luminous top section-accent hairline matching top header */}
        {sectionTheming && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-90"
            style={{ background: activeSecTheme.gradient }}
          />
        )}
        {mobileTabs.map((tab) => {
          const item = NAV_ITEMS.find((n) => n.id === tab.id)!;
          const active = activeSection === tab.id;
          const secT = getSectionTheme(tab.id, activeWorld);
          const fullTitle = tr(item.labelKey);
          const dockLabel = tab.label[locale] ?? tab.label.ar;
          return (
            <button
              key={tab.id}
              type="button"
              title={fullTitle}
              aria-label={fullTitle}
              aria-current={active ? 'page' : undefined}
              onPointerEnter={() => prefetchSectionChunk(tab.id)}
              onFocus={() => prefetchSectionChunk(tab.id)}
              onClick={() => setActiveSection(tab.id)}
              className="relative min-h-[54px] px-0.5 py-1.5 flex flex-col items-center justify-center gap-1 rounded-xl border cursor-pointer transition-transform duration-150 active:scale-[0.96]"
              style={
                active
                  ? {
                      color: '#ffffff',
                      borderColor: 'rgba(255,255,255,0.32)',
                      background: sectionTheming ? secT.deep : 'var(--accent-deep)',
                    }
                  : {
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }
              }
            >
              {active && (
                <motion.span
                  layoutId="mobile-dock-pill"
                  transition={{ type: 'spring', stiffness: 560, damping: 38, mass: 0.65 }}
                  className="absolute inset-0 rounded-xl border border-white/30"
                  style={{
                    background: sectionTheming
                      ? secT.gradient
                      : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                    boxShadow: sectionTheming
                      ? `0 6px 16px -6px ${secT.glow}, inset 0 1px 0 rgba(255,255,255,0.38)`
                      : '0 6px 16px -6px color-mix(in srgb, var(--accent) 75%, transparent)',
                  }}
                />
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="relative z-10 h-[3px] w-5 rounded-full bg-white/95 -mt-0.5"
                />
              )}
              <span className="relative z-10 flex items-center justify-center">
                <Icon3D name={tab.iconName} size="sm" glow={false} />
              </span>
              <span
                className={`relative z-10 w-full text-center whitespace-normal break-words leading-[1.15] tracking-normal text-[10.5px] min-[390px]:text-[11px] font-extrabold px-0.5 ${
                  active ? 'text-white' : ''
                }`}
              >
                {dockLabel}
              </span>
              {!active && sectionTheming && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 end-1.5 h-1.5 w-1.5 rounded-full"
                  style={{ background: secT.accent }}
                />
              )}
            </button>
          );
        })}
        <button
          type="button"
          title={locale === 'ar' ? 'جميع الأقسام والأدوات' : 'All modules & tools'}
          aria-label={tr('more')}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
          className="relative min-h-[54px] px-0.5 py-1.5 flex flex-col items-center justify-center gap-1 rounded-xl border cursor-pointer transition-transform duration-150 active:scale-[0.96]"
          style={
            drawerOpen || isMoreSectionActive
              ? {
                  background: sectionTheming
                    ? activeSecTheme.gradient
                    : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                  borderColor: 'rgba(255,255,255,0.32)',
                  color: '#ffffff',
                  boxShadow: sectionTheming
                    ? `0 6px 16px -6px ${activeSecTheme.glow}, inset 0 1px 0 rgba(255,255,255,0.38)`
                    : '0 6px 16px -6px color-mix(in srgb, var(--accent) 75%, transparent)',
                }
              : {
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }
          }
        >
          {(drawerOpen || isMoreSectionActive) && (
            <span
              aria-hidden="true"
              className="relative z-10 h-[3px] w-5 rounded-full bg-white/95 -mt-0.5"
            />
          )}
          <span className="relative z-10 flex items-center justify-center">
            <Icon3D name="grid" size="sm" glow={false} />
          </span>
          <span
            className={`relative z-10 w-full text-center whitespace-normal break-words leading-[1.15] text-[10.5px] min-[390px]:text-[11px] font-extrabold px-0.5 ${
              drawerOpen || isMoreSectionActive ? 'text-white' : ''
            }`}
          >
            {tr('more')}
          </span>
          {!drawerOpen && !isMoreSectionActive && (pendingCount > 0 || realtimePendingRefresh) && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 end-1.5 h-2 w-2 rounded-full border border-white"
              style={{ background: pendingCount > 0 ? '#f59e0b' : '#10b981' }}
            />
          )}
        </button>
      </nav>

      {/* Animated Slide-Out Drawer (Mobile & Tablet) */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="bravo-modal-backdrop fixed inset-0 z-[85] flex no-print"
            onClick={() => setDrawerOpen(false)}
          >
            <motion.div
              initial={{ x: locale === 'ar' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: locale === 'ar' ? '100%' : '-100%' }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="bravo-modal-panel relative w-[312px] max-w-[88vw] h-[100dvh] flex flex-col border-0 border-e pt-[env(safe-area-inset-top)] rounded-none"
              style={{ borderColor: 'var(--border-medium)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] z-10"
                style={{ background: 'linear-gradient(90deg, var(--accent-deep), var(--accent-bright), var(--accent-deep))' }}
              />
              <div
                className="h-14 flex items-center justify-between px-4 border-b"
                style={{
                  borderColor: 'var(--border-medium)',
                  background: 'linear-gradient(180deg, var(--bg-elevated-2) 0%, var(--bg-elevated) 100%)',
                }}
              >
                <div className="flex items-center gap-2.5 font-extrabold text-sm">
                  <span
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/25"
                    style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))' }}
                  >
                    <BravoLogo className="h-5 w-5" />
                  </span>
                  <span>BRAVO <span className="bravo-text-gradient">ERP 2027</span></span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="bravo-modal-close"
                  aria-label={locale === 'ar' ? 'إغلاق القائمة' : 'Close drawer'}
                >
                  <Icon3D name="close" size="xs" glow={false} />
                  <span>{locale === 'ar' ? 'إغلاق' : 'Close'}</span>
                </button>
              </div>
              {worldCfg && (
                <div className="p-3 border-b space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold" style={{ color: 'var(--text-muted)' }}>
                    <span>{locale === 'ar' ? 'القسم الرئيسي' : 'Department'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        exitToWorldSelector();
                      }}
                      className="bravo-btn bravo-btn-ghost rounded-lg px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                    >
                      {locale === 'ar' ? 'كل الأقسام' : 'All Departments'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {WORLD_LIST.map((w) => {
                      const isCur = w.id === worldCfg.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            setDrawerOpen(false);
                            if (!isCur) enterWorld(w.id, activeSection);
                          }}
                          className="flex flex-col items-center gap-1 rounded-xl border p-2 text-[9.5px] font-extrabold cursor-pointer transition hover:brightness-110"
                          style={{
                            background: isCur ? w.gradient : 'var(--bg-elevated)',
                            borderColor: isCur ? 'rgba(255,255,255,0.28)' : 'var(--border-subtle)',
                            color: isCur ? '#ffffff' : 'var(--text-secondary)',
                          }}
                        >
                          <Icon3D name={w.icon} className="h-5 w-5" glow={false} />
                          <span className="truncate max-w-full">{getWorldShort(w.id, locale)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* Compact Mobile/Tablet Quick Controls: Currency · Language · Live/Sync Status */}
              <div className="px-3 py-2.5 border-b space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setWorldMenuOpen(false);
                      setThemeMenuOpen(false);
                      setCurrQuery('');
                      setCurrMenuOpen(true);
                    }}
                    className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-2 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ background: getCurrencyVisual(activeCurrency).gradient[0] }}
                    />
                    <span className="truncate">
                      {currencyDisplayLocale === 'en' ? activeCurrency : getCurrencyCoinLabel(activeCurrency, currencyDisplayLocale)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocale(locale === 'ar' ? 'en' : locale === 'en' ? 'fr' : 'ar')}
                    className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-2 text-[11px] font-extrabold inline-flex items-center justify-center cursor-pointer"
                  >
                    {locale === 'ar' ? 'عربي' : locale === 'en' ? 'English' : 'Français'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setWorldMenuOpen(false);
                      setCurrMenuOpen(false);
                      setThemeMenuOpen(true);
                    }}
                    className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-2 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Icon3D name="palette" size="xs" glow={false} />
                    <span>{locale === 'ar' ? 'المظهر' : 'Theme'}</span>
                  </button>
                </div>

                {!isOnline ? (
                  <button
                    type="button"
                    onClick={() => setSimulatedOffline(false)}
                    className="bravo-btn w-full rounded-xl h-9 px-3 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 border cursor-pointer"
                    style={{ background: '#b45309', borderColor: '#92400e', color: '#ffffff' }}
                  >
                    <span className="h-2 w-2 rounded-full bg-white" />
                    <span>{locale === 'ar' ? 'وضع أوفلاين — اضغط للعودة للاتصال' : 'Offline — tap to go online'}</span>
                  </button>
                ) : pendingCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      void syncNow();
                    }}
                    disabled={syncing}
                    className="bravo-btn bravo-btn-primary w-full rounded-xl h-9 px-3 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Icon3D name="refresh" size="xs" glow={false} className={syncing ? 'animate-spin' : ''} />
                    <span>{locale === 'ar' ? `مزامنة المعلّق (${pendingCount})` : `Sync pending (${pendingCount})`}</span>
                  </button>
                ) : realtimePendingRefresh ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      applyRealtimeRefresh();
                    }}
                    className="bravo-btn w-full rounded-xl h-9 px-3 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 border cursor-pointer"
                    style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
                  >
                    <span className="h-2 w-2 rounded-full bg-white" />
                    <span>{locale === 'ar' ? 'تحديث لحظي جديد — اضغط للتطبيق' : 'Apply live update'}</span>
                  </button>
                ) : realtimeStatus === 'connected' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      openSettingsTab('network');
                    }}
                    className="bravo-btn w-full rounded-xl h-8 px-3 text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1.5 border cursor-pointer"
                    style={{ background: '#047857', borderColor: '#065f46', color: '#ffffff' }}
                  >
                    <span className="h-2 w-2 rounded-full bg-white" />
                    <span>
                      {locale === 'ar' ? `بث لحظي مباشر (${realtimePeers}) · الشبكة و QR` : `Live (${realtimePeers}) · Network & QR`}
                    </span>
                  </button>
                ) : null}
              </div>

              {user?.isSuperAdmin && availableTenants.length > 0 && (
                <div className="p-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <BravoSelect
                    value={user.tenantSlug}
                    onValueChange={(slug) => {
                      void switchTenant(slug);
                      setDrawerOpen(false);
                    }}
                    prefixIcon={<Icon3D name="building" className="h-4 w-4" glow={false} />}
                    className="w-full px-3 py-2 text-xs font-bold"
                    options={availableTenants.map((t) => ({
                      value: t.slug,
                      label: t.company_name,
                      hint: t.slug,
                    }))}
                  />
                </div>
              )}
              {renderNavButtons(false, 'drawer', true)}
              <div
                className="p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t flex items-center justify-between gap-2 shrink-0"
                style={{
                  borderColor: 'var(--border-medium)',
                  background: 'var(--bg-elevated)',
                }}
              >
                <div className="text-xs truncate">
                  <div className="font-extrabold truncate">{user?.fullName}</div>
                  <div className="text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                    {user?.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logoutUser}
                  className="bravo-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold text-white border hover:brightness-110 cursor-pointer shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)',
                    borderColor: '#881337',
                    color: '#ffffff',
                  }}
                  title={tr('logout')}
                >
                  <Icon3D name="logout" className="h-3.5 w-3.5" glow={false} />
                  <span>{tr('logout')}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spotlight Command Palette (⌘K / Ctrl+K) */}
      <AnimatePresence>
        {cmdOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="bravo-modal-backdrop fixed inset-0 z-[95] flex items-start justify-center pt-[6vh] sm:pt-[9vh] px-3 sm:px-4 no-print"
            onClick={() => setCmdOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -18, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 440, damping: 32 }}
              role="dialog"
              aria-modal="true"
              aria-label="Command Palette"
              className="bravo-modal-panel w-full max-w-xl max-h-[84dvh] flex flex-col rounded-[22px] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[4px] z-20"
                style={{ background: 'linear-gradient(90deg, var(--accent-deep), var(--accent), var(--accent-bright), var(--accent), var(--accent-deep))' }}
              />
              <div className="bravo-modal-header flex items-center gap-3 px-4 py-3.5">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/20 text-white"
                  style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))' }}
                >
                  <Icon3D name="search" className="h-4 w-4" glow={false} />
                </span>
                <input
                  autoFocus
                  type="text"
                  value={cmdQuery}
                  onChange={(e) => {
                    setCmdQuery(e.target.value);
                    setGlobalSearch(e.target.value);
                    setCmdIdx(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setCmdIdx((i) => (cmdMatches.length === 0 ? 0 : (i + 1) % cmdMatches.length));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setCmdIdx((i) => (cmdMatches.length === 0 ? 0 : (i - 1 + cmdMatches.length) % cmdMatches.length));
                    } else if (e.key === 'Enter' && cmdMatches[cmdIdx]) {
                      e.preventDefault();
                      setActiveSection(cmdMatches[cmdIdx].id);
                      setCmdOpen(false);
                    }
                  }}
                  placeholder={locale === 'ar' ? 'اكتب اسم القسم أو كود الصنف / التركيبة...' : 'Type a module name, SKU, or formula...'}
                  className="flex-1 bg-transparent text-sm outline-none font-bold"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setCmdQuery('');
                      setGlobalSearch('');
                      setCmdIdx(0);
                    }}
                    className="bravo-btn bravo-btn-ghost text-[11px] font-extrabold px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    مسح البحث
                  </button>
                )}
                <kbd
                  className="font-num text-[10px] font-bold px-2 py-0.5 rounded-lg border"
                  style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  ESC
                </kbd>
              </div>
              <div className="px-4 py-1.5 flex items-center justify-between text-[10.5px] font-extrabold border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <span>{locale === 'ar' ? 'الأقسام والوحدات' : 'Modules & Navigation'}</span>
                <span className="font-num">{cmdMatches.length}</span>
              </div>
              <div className="bravo-menu-scroll max-h-[50vh] overflow-y-auto p-2 space-y-1">
                {cmdMatches.map((item, idx) => {
                  const isHi = idx === cmdIdx;
                  const isCur = item.id === activeSection;
                  const secT = getSectionTheme(item.id, activeWorld);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => {
                        setCmdIdx(idx);
                        prefetchSectionChunk(item.id);
                      }}
                      onClick={() => {
                        setActiveSection(item.id);
                        setCmdOpen(false);
                      }}
                      className={`bravo-option px-3 py-2.5 ${isHi ? 'bravo-option-active' : ''}`}
                      style={
                        isHi && sectionTheming
                          ? {
                              background: secT.gradient,
                              borderColor: 'rgba(255,255,255,0.28)',
                              boxShadow: `0 10px 22px -12px ${secT.glow}, inset 0 1px 0 rgba(255,255,255,0.28)`,
                            }
                          : undefined
                      }
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-xl shrink-0 border border-white/25 text-white shadow-sm"
                          style={{
                            background: isHi
                              ? 'rgba(0,0,0,0.22)'
                              : sectionTheming
                                ? secT.gradient
                                : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                            boxShadow: !isHi && sectionTheming ? `0 6px 14px -8px ${secT.glow}` : undefined,
                          }}
                        >
                          {item.icon}
                        </span>
                        <span className="min-w-0 flex flex-col text-start">
                          <span className="truncate font-extrabold text-xs">{tr(item.labelKey)}</span>
                          {sectionTheming && (
                            <span
                              className="text-[9.5px] font-semibold truncate"
                              style={{ color: isHi ? 'rgba(255,255,255,0.85)' : 'var(--text-muted)' }}
                            >
                              {locale === 'ar' ? secT.toneNameAr : secT.toneNameEn}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-2 shrink-0">
                        {isCur && (
                          <span
                            className="rounded-full px-2 py-0.5 text-[9.5px] font-extrabold border"
                            style={
                              isHi
                                ? { background: '#0f172a', borderColor: 'rgba(255,255,255,0.45)', color: '#ffffff' }
                                : { background: 'var(--surface-pill)', borderColor: 'var(--border-medium)', color: 'var(--accent-bright)' }
                            }
                          >
                            {locale === 'ar' ? 'الحالي' : 'Active'}
                          </span>
                        )}
                        <Icon3D name="arrow_go" size="xs" glow={false} className={isHi ? '' : 'opacity-70'} />
                      </span>
                    </button>
                  );
                })}
                {cmdMatches.length === 0 && (
                  <div className="py-10 text-center text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    {locale === 'ar'
                      ? `تم تطبيق البحث العام "${cmdQuery}" داخل الجداول`
                      : `Global filter "${cmdQuery}" applied to active view`}
                  </div>
                )}
              </div>
              <div
                className="px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold"
                style={{ borderColor: 'var(--border-medium)', background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
              >
                <div className="flex items-center gap-2">
                  <kbd className="font-num rounded-md border px-1.5 py-0.5 text-[9.5px]" style={{ borderColor: 'var(--border-subtle)' }}>↑↓</kbd>
                  <span>{locale === 'ar' ? 'للتنقل' : 'Navigate'}</span>
                  <kbd className="font-num rounded-md border px-1.5 py-0.5 text-[9.5px]" style={{ borderColor: 'var(--border-subtle)' }}>Enter</kbd>
                  <span>{locale === 'ar' ? 'للفتح' : 'Open'}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {LUXURY_THEMES.map((th) => {
                    const active = visual.theme === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        title={th.nameAr}
                        onClick={() => setTheme(th.id)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-extrabold cursor-pointer transition-all"
                        style={{
                          background: active ? 'var(--accent)' : 'var(--bg-surface)',
                          borderColor: active ? 'var(--accent-deep)' : 'var(--border-medium)',
                          color: active ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border shrink-0"
                          style={{
                            background: th.id === 'light_professional' ? '#ffffff' : th.accent,
                            borderColor: active ? 'rgba(255,255,255,0.75)' : 'var(--border-medium)',
                          }}
                        />
                        <span>{locale === 'ar' ? th.nameAr : th.nameEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Lazy-Loaded Isolated Print, Invoice, Thermal Receipt, PDF & Excel Studio */}
      {activePrintBundle && <DocumentPrintModal />}
    </div>
  );
}
