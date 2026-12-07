'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MoreHorizontal,
  Check,
  ChevronDown,
} from 'lucide-react';
import { LUXURY_THEMES, WORLD_CURRENCIES, normalizeDigitsToWestern } from '@bravo/core/client';
import { useApp, type NavSectionId } from './AppContext';
import { BravoLogo, BravoSelect, CurrencyBadge } from './ui';
import { Icon3D } from './Icons3D';
import { WORLD_LIST, WORLD_MAP, getWorldShort, getWorldTitle } from '@/lib/worlds';
import { NUM_FONT_PRESETS, UI_FONT_PRESETS } from '@/lib/typography';
import { SECTION_THEMES, getSectionTheme } from '@/lib/section-themes';
import {
  formatUsdPegLabel,
  getCurrencyCoinLabel,
  getCurrencyName,
  getCurrencyRegion,
  getCurrencyVisual,
} from '@/lib/currency-meta';

interface NavItem {
  id: NavSectionId;
  labelKey: string;
  keywords: string;
  icon: React.ReactNode;
  group: 'core' | 'trade' | 'platform';
  accent?: string;
  superAdminOnly?: boolean;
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
  { id: 'courses', labelKey: 'courses', keywords: 'academy books training دورات كتب أكاديمية', icon: <Icon3D name="courses" size="md" />, group: 'trade', accent: '#f59e0b' },

  { id: 'control_plane', labelKey: 'controlPlane', keywords: 'saas tenant license seats admin شركات تراخيص مالك المنصة', icon: <Icon3D name="control_plane" size="md" />, group: 'platform', superAdminOnly: true, accent: 'var(--accent)' },
  { id: 'sync_center', labelKey: 'syncCenter', keywords: 'offline queue conflict مزامنة اوفلاين', icon: <Icon3D name="sync_center" size="md" />, group: 'platform' },
  { id: 'update_center', labelKey: 'updateCenter', keywords: 'release rollout migration version تحديثات إصدارات', icon: <Icon3D name="update_center" size="md" />, group: 'platform', superAdminOnly: true },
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
    uiFont,
    setUiFont,
    numFont,
    setNumFont,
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
    setSectionTheming,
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
  const [studioTab, setStudioTab] = useState<'colors' | 'fonts' | 'numbers'>('colors');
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
  const currentItem = visibleNav.find((n) => n.id === activeSection) || visibleNav[0];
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

  const mobileTabs: NavSectionId[] = ['dashboard', 'formulations', 'inventory', 'pos'];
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
    <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
      {groups.map((grp) => {
        const items = visibleNav.filter((i) => i.group === grp.key);
        if (items.length === 0) return null;
        return (
          <div key={grp.key} className="space-y-1">
            {!compact ? (
              <div
                className="px-3 pb-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em]"
                style={{ color: 'color-mix(in srgb, var(--text-muted) 72%, transparent)' }}
              >
                {grp.label}
              </div>
            ) : (
              <div className="mx-auto mb-2 h-px w-6" style={{ background: 'var(--border-subtle)' }} />
            )}
            {items.map((item) => {
              const active = activeSection === item.id;
              const secT = getSectionTheme(item.id, activeWorld);
              const accent = sectionTheming ? secT.accent : 'var(--accent)';
              return (
                <button
                  key={item.id}
                  type="button"
                  title={compact ? tr(item.labelKey) : undefined}
                  onClick={() => {
                    setActiveSection(item.id);
                    if (closeOnClick) setDrawerOpen(false);
                  }}
                  className={`group relative w-full flex items-center ${
                    compact ? 'justify-center px-0 py-1.5' : 'gap-2.5 px-2.5 py-2'
                  } rounded-xl text-[13px] font-bold transition-all cursor-pointer`}
                  style={{
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                    ['--nav-item-accent' as string]: accent,
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId={`nav-pill-${scope}`}
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl border border-white/28"
                      style={{
                        background: sectionTheming
                          ? secT.gradient
                          : `linear-gradient(135deg, ${accent} 0%, color-mix(in srgb, ${accent} 68%, #020617) 100%)`,
                        boxShadow: sectionTheming
                          ? `0 12px 26px -10px ${secT.glow}, inset 0 1px 0 rgba(255,255,255,0.34)`
                          : `0 10px 24px -10px color-mix(in srgb, ${accent} 78%, transparent), inset 0 1px 0 rgba(255,255,255,0.28)`,
                      }}
                    />
                  )}
                  {!active && (
                    <span className="bravo-nav-hover-tint absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                  <span
                    className={`bravo-icon-tile-3d relative z-10 rounded-xl transition-transform duration-200 group-hover:scale-105 ${
                      compact ? 'h-9 w-9' : 'h-9 w-9'
                    }`}
                    style={
                      active
                        ? {
                            background: 'rgba(0,0,0,0.22)',
                            borderColor: 'rgba(255,255,255,0.3)',
                            color: '#ffffff',
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)',
                          }
                        : sectionTheming
                          ? {
                              background: secT.gradient,
                              borderColor: 'rgba(255,255,255,0.22)',
                              color: '#ffffff',
                              boxShadow: `0 6px 14px -8px ${secT.glow}, inset 0 1px 0 rgba(255,255,255,0.28)`,
                            }
                          : {
                              background: 'var(--surface-pill)',
                              borderColor: 'var(--border-subtle)',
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
                  {!compact && active && !(item.id === 'sync_center' && (pendingCount > 0 || conflictCount > 0)) && (
                    <span
                      aria-hidden="true"
                      className="relative z-10 h-2 w-2 shrink-0 rounded-full bg-white"
                      style={{ boxShadow: '0 0 8px rgba(255,255,255,0.85)' }}
                    />
                  )}
                  {!compact && !active && sectionTheming && !(item.id === 'sync_center' && (pendingCount > 0 || conflictCount > 0)) && (
                    <span
                      aria-hidden="true"
                      className="relative z-10 h-1.5 w-1.5 shrink-0 rounded-full opacity-55 group-hover:opacity-100 group-hover:scale-125 transition-all"
                      style={{ background: secT.bright }}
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
    visual.maxWidth === '1440' ? 'max-w-[1440px]' : visual.maxWidth === '1920' ? 'max-w-[1920px]' : 'max-w-[2560px]';

  return (
    <div className="min-h-screen bravo-ambient flex">
      {/* Desktop Luxury Frosted Sidebar (>=1024px) & Tablet Icon Rail (640px–1023px) */}
      <aside
        className={`bravo-shell-sidebar hidden sm:flex flex-col shrink-0 sticky top-0 h-screen border-e backdrop-blur-2xl transition-[width] duration-300 ease-out z-30 no-print ${
          collapsed ? 'w-[78px]' : 'w-[78px] lg:w-[276px]'
        }`}
        style={{
          background: sectionTheming
            ? `linear-gradient(180deg, color-mix(in srgb, ${activeSecTheme.accent} 13%, var(--bg-glass-strong)) 0%, var(--bg-glass-strong) 42%, color-mix(in srgb, ${activeSecTheme.deep} 14%, var(--bg-glass-strong)) 100%)`
            : 'var(--bg-glass-strong)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Active Section Luminous Side Edge Accent */}
        {sectionTheming && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 end-0 w-[2px] opacity-80"
            style={{ background: activeSecTheme.gradient }}
          />
        )}
        {/* Brand Identity Header */}
        <div
          className="h-[68px] flex items-center justify-between px-3.5 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setActiveSection('dashboard')}
            className="flex items-center gap-3 min-w-0 cursor-pointer group"
          >
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 transition-transform duration-300 group-hover:scale-105 shadow-sm"
              style={{
                background: 'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 64%, #020617) 100%)',
              }}
            >
              <BravoLogo className="h-6 w-6" />
            </div>
            <div className={`${collapsed ? 'hidden' : 'hidden lg:block'} text-start min-w-0`}>
              <div className="text-[15px] font-extrabold tracking-tight truncate leading-tight">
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
            className="hidden lg:flex rounded-xl p-1.5 transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            aria-label="Toggle sidebar"
          >
            {collapsed ? <Icon3D name="sidebar_expand" size="sm" glow={false} /> : <Icon3D name="sidebar_collapse" size="sm" glow={false} />}
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="lg:hidden rounded-xl p-1.5 transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Expand tablet menu"
          >
            <Icon3D name="menu" size="sm" glow={false} />
          </button>
        </div>

        {/* Active Industrial World Card — Solid Full-Color Gradient */}
        {worldCfg && (
          <div className="px-3 pt-3 pb-1">
            {collapsed ? (
              <button
                type="button"
                onClick={exitToWorldSelector}
                title={locale === 'ar' ? `${worldCfg.worldTitleAr} — العودة للأقسام الرئيسية` : `${worldCfg.worldTitleEn} — Main Departments`}
                className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 transition-transform hover:scale-105 cursor-pointer shadow-sm"
                style={{
                  background: worldCfg.gradient,
                }}
              >
                <Icon3D name={worldCfg.icon} className="h-6 w-6" glow={false} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={exitToWorldSelector}
                  title={locale === 'ar' ? 'العودة للأقسام الرئيسية' : 'Back to Departments'}
                  className="lg:hidden mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 cursor-pointer shadow-sm"
                  style={{
                    background: worldCfg.gradient,
                  }}
                >
                  <Icon3D name={worldCfg.icon} className="h-6 w-6" glow={false} />
                </button>
                <div
                  className="hidden lg:flex items-center justify-between gap-2 rounded-2xl border border-white/20 px-3 py-2.5 text-white shadow-sm"
                  style={{
                    background: worldCfg.gradient,
                    boxShadow: '0 10px 22px -14px rgba(2, 6, 23, 0.68), inset 0 1px 0 rgba(255,255,255,0.22)',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-black/20">
                      <Icon3D name={worldCfg.icon} className="h-5 w-5" glow={false} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate leading-tight text-white">
                        {getWorldTitle(worldCfg.id, locale)}
                      </div>
                      <div className="text-[10px] font-semibold truncate mt-0.5 text-white/85">
                        {locale === 'ar' ? worldCfg.nameAr : worldCfg.nameEn}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={exitToWorldSelector}
                    title={locale === 'ar' ? 'العودة للأقسام الرئيسية' : 'Back to Departments'}
                    className="shrink-0 rounded-xl border border-white/30 bg-black/20 px-2.5 py-1 text-[10px] font-extrabold text-white transition-colors hover:bg-black/35 cursor-pointer whitespace-nowrap"
                  >
                    {locale === 'ar' ? 'تبديل' : 'Switch'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Navigation Links */}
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
              className={`${collapsed ? 'hidden' : 'hidden lg:flex'} rounded-xl p-1.5 text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer`}
            >
              <Icon3D name="logout" className="h-4 w-4" glow={false} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Glass Executive Top Bar */}
        <header
          className="bravo-shell-topbar sticky top-0 z-40 h-16 sm:h-[68px] flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 border-b backdrop-blur-2xl no-print"
          style={{
            background: sectionTheming
              ? `linear-gradient(90deg, color-mix(in srgb, ${activeSecTheme.accent} 12%, var(--bg-surface)) 0%, color-mix(in srgb, var(--bg-surface) 84%, transparent) 55%, color-mix(in srgb, ${activeSecTheme.deep} 12%, var(--bg-surface)) 100%)`
              : 'color-mix(in srgb, var(--bg-surface) 80%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Active Section Luminous Top Bar */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] z-10"
            style={{
              background: sectionTheming
                ? `linear-gradient(90deg, ${activeSecTheme.deep} 0%, ${activeSecTheme.bright} 50%, ${activeSecTheme.deep} 100%)`
                : 'linear-gradient(90deg, var(--accent-deep) 0%, var(--accent-bright) 50%, var(--accent-deep) 100%)',
            }}
          />
          {/* Start: Menu trigger + Breadcrumb / Tenant Switcher */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="sm:hidden bravo-btn bravo-btn-ghost rounded-xl p-2"
              aria-label="Open menu"
            >
              <Icon3D name="menu" size="md" glow={false} />
            </button>

            <div className="sm:hidden flex items-center gap-2 font-extrabold text-sm truncate">
              <BravoLogo className="h-6 w-6 shrink-0" />
              <span className="truncate">BRAVO <span className="bravo-text-gradient">2027</span></span>
            </div>

            {/* Active World Instant Switcher Pill */}
            {worldCfg && (
              <div ref={worldRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setThemeMenuOpen(false);
                    setWorldMenuOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 h-9 px-3 text-xs font-extrabold text-white transition-all hover:brightness-110 cursor-pointer shadow-xs"
                  style={{
                    background: worldCfg.gradient,
                  }}
                >
                  <Icon3D name={worldCfg.icon} className="h-4 w-4 shrink-0" glow={false} />
                  <span className="truncate max-w-[115px] sm:max-w-[155px]">
                    {getWorldTitle(worldCfg.id, locale)}
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 opacity-85 shrink-0 transition-transform duration-200 ${
                      worldMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {worldMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 5, scale: 0.96 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                      className="bravo-popover absolute start-0 top-full mt-2 w-72 max-w-[calc(100vw-1rem)] p-2.5 z-[60] space-y-1.5"
                      style={{ position: 'absolute' }}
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
                                  ? { background: 'rgba(0,0,0,0.2)', borderColor: 'rgba(255,255,255,0.28)' }
                                  : { background: w.gradient, borderColor: 'rgba(255,255,255,0.2)' }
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
                              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-white">
                                <Check className="h-3 w-3 stroke-[2.8]" />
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

            {/* Desktop Current Section Breadcrumb */}
            <div className="hidden lg:flex items-center gap-2 min-w-0">
              {worldCfg && <span className="text-xs opacity-35 select-none">/</span>}
              {sectionTheming ? (
                <span
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-2.5 py-1 text-[12.5px] font-extrabold text-white truncate max-w-[240px]"
                  style={{
                    background: activeSecTheme.gradient,
                    boxShadow: `0 6px 18px -10px ${activeSecTheme.glow}, inset 0 1px 0 rgba(255,255,255,0.28)`,
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0 bg-white"
                    style={{ boxShadow: '0 0 6px rgba(255,255,255,0.9)' }}
                  />
                  <span className="truncate">{tr(currentItem?.labelKey || 'dashboard')}</span>
                  <span className="hidden 2xl:inline text-[9.5px] font-bold opacity-85 border-s border-white/25 ps-1.5 shrink-0">
                    {locale === 'ar' ? activeSecTheme.toneNameAr : activeSecTheme.toneNameEn}
                  </span>
                </span>
              ) : (
                <span className="text-[13.5px] font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                  {tr(currentItem?.labelKey || 'dashboard')}
                </span>
              )}
            </div>

            {/* Tenant Database Switcher — Luxury Custom Dropdown */}
            {user?.isSuperAdmin && availableTenants.length > 1 && (
              <>
                <span className="hidden md:block h-4 w-px shrink-0" style={{ background: 'var(--border-medium)' }} />
                <div className="hidden md:block shrink-0">
                  <BravoSelect
                    variant="ghost"
                    value={user.tenantSlug}
                    onValueChange={(slug) => void switchTenant(slug)}
                    prefixIcon={<Icon3D name="building" className="h-4 w-4" glow={false} />}
                    className="h-9 px-2.5 text-xs font-bold max-w-[205px]"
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

          {/* Center: Compact Command Palette Trigger (⌘K) */}
          <button
            type="button"
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery('');
            }}
            className="hidden xl:flex items-center justify-between gap-3 rounded-xl border h-9 px-3.5 w-60 text-xs transition-all cursor-pointer"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-medium)',
              color: 'var(--text-muted)',
            }}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Icon3D name="search" className="h-4 w-4" glow={false} />
              <span className="truncate">
                {locale === 'ar' ? 'بحث سريع...' : 'Quick search...'}
              </span>
            </span>
            <kbd
              className="font-num inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-bold shrink-0"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <Icon3D name="command" size="xs" glow={false} />K
            </kbd>
          </button>

          {/* End: Calm Uniform-Height Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery('');
              }}
              className="xl:hidden bravo-btn bravo-btn-ghost rounded-xl h-9 w-9 flex items-center justify-center"
              aria-label="Quick command"
            >
              <Icon3D name="search" className="h-4 w-4" glow={false} />
            </button>

            {/* Solid Full-Color Connectivity Toggle */}
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              className="bravo-btn inline-flex items-center gap-1.5 rounded-xl border border-white/20 h-9 px-3 text-[11px] font-extrabold text-white shadow-xs"
              style={{
                background: isOnline
                  ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                  : 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
              }}
              title={locale === 'ar' ? 'انقر لتجربة وضع العمل دون إنترنت' : 'Toggle Offline simulation'}
            >
              <span className="h-2 w-2 rounded-full bg-white" />
              <span className="hidden sm:inline">{isOnline ? tr('online') : tr('offline')}</span>
            </button>

            {pendingCount > 0 && isOnline && (
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={syncing}
                className="bravo-btn bravo-btn-primary inline-flex items-center gap-1.5 rounded-xl h-9 px-3 text-[11px]"
              >
                <Icon3D name="refresh" size="sm" glow={false} className={syncing ? 'animate-spin' : ''} />
                <span className="font-num">{pendingCount}</span>
              </button>
            )}

            {/* Gleaming Global Currency Switcher (USD-Anchored Auto-FX) */}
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
                    className="bravo-currency-badge bravo-currency-gleam inline-flex items-center gap-1.5 rounded-xl border h-9 px-2.5 sm:px-3 text-[11px] font-extrabold cursor-pointer"
                    style={{
                      background: `linear-gradient(135deg, ${vis.gradient[0]} 0%, ${vis.gradient[1]} 52%, ${vis.gradient[2]} 100%)`,
                      borderColor: currMenuOpen ? '#ffffff' : vis.border,
                      ['--curr-glow' as string]: vis.glow,
                    }}
                    title={
                      locale === 'ar'
                        ? `العملة النشطة: ${getCurrencyName(activeCurrency, locale)} · مربوطة بالدولار الأمريكي (اضغط للتغيير)`
                        : locale === 'fr'
                          ? `Devise active : ${getCurrencyName(activeCurrency, locale)} · indexée sur le dollar`
                          : `Active Currency: ${getCurrencyName(activeCurrency, locale)} (${activeCurrency})`
                    }
                  >
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <span
                        className={
                          fxMeta.isLive
                            ? 'bravo-currency-live-dot'
                            : 'inline-block h-1.5 w-1.5 rounded-full bg-amber-200 shrink-0'
                        }
                      />
                      <span className="bravo-currency-coin h-5 min-w-5 px-1.5 text-[9px] inline-flex">
                        {getCurrencyCoinLabel(activeCurrency, currencyDisplayLocale)}
                      </span>
                      {(currencyDisplayLocale === 'en' || getCurrencyName(activeCurrency, currencyDisplayLocale) !== getCurrencyCoinLabel(activeCurrency, currencyDisplayLocale)) && (
                        <span className={currencyDisplayLocale === 'en' ? 'font-num font-black tracking-wide' : 'hidden sm:inline font-black'}>
                          {currencyDisplayLocale === 'en' ? activeCurrency : getCurrencyName(activeCurrency, currencyDisplayLocale)}
                        </span>
                      )}
                      <span className="hidden lg:inline-flex font-num rounded-md bg-black/28 border border-white/25 px-1.5 py-[1px] text-[9.5px] font-black text-white/95">
                        {formatUsdPegLabel(activeCurrency, curRate, currencyDisplayLocale, effectiveNumeralStyle, numeralFormatOpts)}
                      </span>
                      <ChevronDown
                        className={`h-3 w-3 opacity-90 transition-transform duration-200 ${currMenuOpen ? 'rotate-180' : ''}`}
                      />
                    </span>
                  </button>
                );
              })()}

              <AnimatePresence>
                {currMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                    className="bravo-popover absolute top-full mt-2 end-0 z-[65] w-[330px] sm:w-[378px] max-w-[calc(100vw-1rem)] p-3.5 space-y-3"
                    style={{ position: 'absolute' }}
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
                        className="bravo-modal-close h-7 w-7 rounded-lg"
                        aria-label="Close currency menu"
                      >
                        <Icon3D name="close" size="xs" glow={false} />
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
                        className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold cursor-pointer"
                        style={{ color: fxMeta.autoSync ? '#34d399' : 'var(--text-muted)' }}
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
                                    <span className="rounded-full bg-emerald-500/25 border border-emerald-300/50 px-1.5 py-[1px] text-[9px] font-black text-emerald-100">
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
                                    ? { background: 'rgba(0,0,0,0.28)', borderColor: 'rgba(255,255,255,0.35)', color: '#ffffff' }
                                    : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                                }
                              >
                                {formatUsdPegLabel(c.code, perUsd, currencyDisplayLocale, effectiveNumeralStyle, numeralFormatOpts)}
                              </span>
                              {isCur && (
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/25 text-white">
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
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold cursor-pointer hover:underline"
                        style={{ color: 'var(--accent-bright)' }}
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

            {/* Language Switcher */}
            <button
              type="button"
              onClick={() => setLocale(locale === 'ar' ? 'en' : locale === 'en' ? 'fr' : 'ar')}
              className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-2.5 text-[11px] font-extrabold uppercase"
              title="AR / EN / FR"
            >
              {locale}
            </button>

            {/* Solid Appearance & Typography Studio Popover */}
            <div ref={themeRef} className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setWorldMenuOpen(false);
                  setCurrMenuOpen(false);
                  if (themeMenuOpen && (studioTab === 'fonts' || studioTab === 'numbers')) {
                    setThemeMenuOpen(false);
                  } else {
                    setStudioTab('fonts');
                    setThemeMenuOpen(true);
                  }
                }}
                className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold"
                style={{
                  borderColor: themeMenuOpen && studioTab !== 'colors' ? 'var(--accent)' : undefined,
                  color: themeMenuOpen && studioTab !== 'colors' ? 'var(--accent-bright)' : 'var(--text-primary)',
                }}
                title={locale === 'ar' ? 'تغيير الخطوط والأرقام' : 'Fonts & Numerals'}
              >
                <Icon3D name="type_font" size="sm" glow={false} />
                <span className="hidden sm:inline">{locale === 'ar' ? 'الخطوط' : 'Fonts'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorldMenuOpen(false);
                  setCurrMenuOpen(false);
                  if (themeMenuOpen && studioTab === 'colors') {
                    setThemeMenuOpen(false);
                  } else {
                    setStudioTab('colors');
                    setThemeMenuOpen(true);
                  }
                }}
                className="bravo-btn bravo-btn-ghost rounded-xl h-9 w-9 inline-flex items-center justify-center"
                style={{
                  borderColor: themeMenuOpen && studioTab === 'colors' ? 'var(--accent)' : undefined,
                }}
                aria-label="Theme Picker"
                title={locale === 'ar' ? 'الألوان والثيمات' : 'Color Themes'}
              >
                <Icon3D name="palette" size="md" glow={false} />
              </button>
              <AnimatePresence>
                {themeMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                    className="bravo-popover absolute top-full mt-2 end-0 z-[60] w-[320px] sm:w-[354px] max-w-[calc(100vw-1rem)] p-3.5 space-y-3"
                    style={{ position: 'absolute' }}
                  >
                    {/* Studio Popover Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/25 text-white shadow-sm"
                          style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))' }}
                        >
                          <Icon3D name="palette" className="h-4 w-4" glow={false} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">
                            {locale === 'ar' ? 'استوديو المظهر والخطوط' : 'Appearance & Type Studio'}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {locale === 'ar' ? 'معاينة فورية بدون إنترنت' : 'Instant offline live preview'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setThemeMenuOpen(false)}
                        className="bravo-modal-close h-7 w-7 rounded-lg"
                        aria-label="Close appearance menu"
                      >
                        <Icon3D name="close" size="xs" glow={false} />
                      </button>
                    </div>

                    {/* Studio Tabs: Colors / Fonts / Numbers */}
                    <div
                      className="grid grid-cols-3 gap-1 rounded-xl border p-1 text-[11px] font-extrabold"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      {([
                        { id: 'colors', ar: 'الألوان (6)', en: 'Themes' },
                        { id: 'fonts', ar: 'الخطوط (6)', en: 'Fonts' },
                        { id: 'numbers', ar: 'الأرقام (7)', en: 'Numbers' },
                      ] as const).map((tb) => {
                        const active = studioTab === tb.id;
                        return (
                          <button
                            key={tb.id}
                            type="button"
                            onClick={() => setStudioTab(tb.id)}
                            className="rounded-lg py-1.5 px-2 transition-all cursor-pointer whitespace-nowrap border"
                            style={
                              active
                                ? {
                                    background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                                    color: '#ffffff',
                                    borderColor: 'rgba(255,255,255,0.25)',
                                    boxShadow: '0 6px 14px -8px color-mix(in srgb, var(--accent) 85%, transparent)',
                                  }
                                : {
                                    background: 'transparent',
                                    color: 'var(--text-muted)',
                                    borderColor: 'transparent',
                                  }
                            }
                          >
                            {locale === 'ar' ? tb.ar : tb.en}
                          </button>
                        );
                      })}
                    </div>

                    {/* Tab 1: Per-Section 17 Color Engine + Solid Base Themes */}
                    {studioTab === 'colors' && (
                      <div className="bravo-menu-scroll space-y-2 max-h-[370px] overflow-y-auto pe-0.5">
                        {/* Per-Section Signature Color Toggle Card */}
                        <button
                          type="button"
                          onClick={() => setSectionTheming(!sectionTheming)}
                          className="w-full rounded-xl border p-2.5 text-start transition-all cursor-pointer space-y-2"
                          style={
                            sectionTheming
                              ? {
                                  background: activeSecTheme.gradient,
                                  borderColor: 'rgba(255,255,255,0.32)',
                                  color: '#ffffff',
                                  boxShadow: `0 10px 24px -12px ${activeSecTheme.glow}, inset 0 1px 0 rgba(255,255,255,0.28)`,
                                }
                              : {
                                  background: 'var(--bg-elevated)',
                                  borderColor: 'var(--border-medium)',
                                  color: 'var(--text-primary)',
                                }
                          }
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-extrabold leading-tight truncate">
                                {locale === 'ar' ? 'لون وخلفية مخصصة لكل قسم' : 'Dedicated Color per Section'}
                              </div>
                              <div
                                className="text-[9.5px] font-semibold mt-0.5 truncate"
                                style={{ color: sectionTheming ? 'rgba(255,255,255,0.88)' : 'var(--text-muted)' }}
                              >
                                {sectionTheming
                                  ? locale === 'ar'
                                    ? `الحالي: ${activeSecTheme.toneNameAr} · 17 هوية لونية`
                                    : `Active: ${activeSecTheme.toneNameEn} · 17 palettes`
                                  : locale === 'ar'
                                    ? 'مُعطّل — يستخدم لون الثيم الموحد بالأسفل'
                                    : 'Off — using single global theme below'}
                              </div>
                            </div>
                            <span
                              className="shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[9.5px] font-extrabold border"
                              style={
                                sectionTheming
                                  ? { background: 'rgba(0,0,0,0.22)', borderColor: 'rgba(255,255,255,0.35)', color: '#ffffff' }
                                  : { background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }
                              }
                            >
                              {sectionTheming ? (locale === 'ar' ? 'مُفعّل' : 'ON') : locale === 'ar' ? 'مُعطّل' : 'OFF'}
                            </span>
                          </div>
                          {/* 17-Gemstone Spectrum Bar */}
                          <div className="flex gap-0.5 h-2 rounded-full overflow-hidden p-[1px] bg-black/25">
                            {(Object.keys(SECTION_THEMES) as NavSectionId[]).map((sid) => {
                              const st = getSectionTheme(sid, activeWorld);
                              return (
                                <span
                                  key={sid}
                                  className="flex-1 h-full rounded-[2px] transition-all"
                                  style={{
                                    background: st.accent,
                                    opacity: sid === activeSection ? 1 : 0.78,
                                    transform: sid === activeSection ? 'scaleY(1.25)' : undefined,
                                  }}
                                  title={locale === 'ar' ? st.toneNameAr : st.toneNameEn}
                                />
                              );
                            })}
                          </div>
                        </button>

                        <div className="px-1 pt-0.5 text-[9.5px] font-extrabold uppercase tracking-wider flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
                          <span>{locale === 'ar' ? 'الثيم الأساسي (ليلي / نهاري)' : 'Base Mode (Dark / Light)'}</span>
                          {sectionTheming && (
                            <span className="text-[9px] font-bold opacity-80">
                              {visual.theme === 'light_professional'
                                ? locale === 'ar' ? '17 خلفية نهارية' : '17 light rooms'
                                : locale === 'ar' ? '17 خلفية ليلية' : '17 dark rooms'}
                            </span>
                          )}
                        </div>

                        {LUXURY_THEMES.map((th) => {
                          const active = visual.theme === th.id;
                          return (
                            <button
                              key={th.id}
                              type="button"
                              onClick={() => setTheme(th.id)}
                              className={`bravo-option py-2.5 px-3 ${active ? 'bravo-option-active' : ''}`}
                              style={
                                !active
                                  ? { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                                  : undefined
                              }
                            >
                              <span className="inline-flex items-center gap-2 truncate">
                                <span
                                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                                  style={
                                    active
                                      ? { background: 'rgba(255,255,255,0.22)', borderColor: 'rgba(255,255,255,0.35)' }
                                      : { background: th.previewSwatches[1], borderColor: 'rgba(255,255,255,0.25)' }
                                  }
                                >
                                  {active && <Check className="h-3 w-3 text-white stroke-[3]" />}
                                </span>
                                <span className="truncate font-extrabold">
                                  {locale === 'ar' ? th.nameAr : locale === 'fr' ? th.nameFr : th.nameEn}
                                </span>
                              </span>
                              <span
                                className="h-5 w-14 rounded-lg border shrink-0 shadow-inner"
                                style={{
                                  background: `linear-gradient(135deg, ${th.previewSwatches[0]} 0%, ${th.previewSwatches[1]} 52%, ${th.previewSwatches[2]} 100%)`,
                                  borderColor: active ? 'rgba(255,255,255,0.45)' : 'var(--border-medium)',
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Tab 2: Arabic & UI Font Families + Global Font Size + Text Clarity */}
                    {studioTab === 'fonts' && (
                      <div className="bravo-menu-scroll space-y-2 max-h-[380px] overflow-y-auto pe-0.5">
                        {/* Quick Global Font Size & Clarity Card */}
                        <div
                          className="rounded-xl border p-2.5 space-y-2"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold">
                              {locale === 'ar' ? 'حجم الخط للبرنامج كله' : 'Global Font Size'}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setFontScale(fontScale - 5)}
                                disabled={fontScale <= 85}
                                className="rounded-md border px-2 py-0.5 text-[11px] font-extrabold cursor-pointer disabled:opacity-40"
                                style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                              >
                                A−
                              </button>
                              <button
                                type="button"
                                onClick={() => setFontScale(100)}
                                className="font-num rounded-md border px-2 py-0.5 text-[11px] font-black cursor-pointer"
                                style={{
                                  background: 'color-mix(in srgb, var(--accent) 20%, var(--bg-base))',
                                  borderColor: 'var(--accent)',
                                  color: 'var(--accent-bright)',
                                }}
                                title={locale === 'ar' ? 'اضغط لإرجاعه إلى 100%' : 'Reset to 100%'}
                              >
                                {fontScale}%
                              </button>
                              <button
                                type="button"
                                onClick={() => setFontScale(fontScale + 5)}
                                disabled={fontScale >= 135}
                                className="rounded-md border px-2 py-0.5 text-[11px] font-extrabold cursor-pointer disabled:opacity-40"
                                style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                              >
                                A+
                              </button>
                            </div>
                          </div>
                          <input
                            type="range"
                            min={85}
                            max={135}
                            step={5}
                            value={fontScale}
                            onChange={(e) => setFontScale(Number(e.target.value))}
                            className="w-full cursor-pointer"
                            style={{ accentColor: 'var(--accent)' }}
                          />
                          <button
                            type="button"
                            onClick={() => setTextClarity(textClarity === 'high' ? 'standard' : 'high')}
                            className="w-full flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer transition-all"
                            style={
                              textClarity === 'high'
                                ? { background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))', borderColor: 'rgba(255,255,255,0.28)', color: '#ffffff' }
                                : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                            }
                          >
                            <span>{locale === 'ar' ? 'توضيح النصوص العالي' : 'High Text Clarity'}</span>
                            <span className="text-[10px]">
                              {textClarity === 'high' ? (locale === 'ar' ? 'مُفعّل ✓' : 'ON ✓') : locale === 'ar' ? 'قياسي' : 'STD'}
                            </span>
                          </button>
                        </div>

                        {UI_FONT_PRESETS.map((fp) => {
                          const active = uiFont === fp.id;
                          return (
                            <button
                              key={fp.id}
                              type="button"
                              onClick={() => setUiFont(fp.id)}
                              className={`w-full text-start rounded-xl px-3 py-2.5 transition-all cursor-pointer border space-y-1 ${
                                active ? 'bravo-option-active' : 'hover:bg-[var(--surface-hover)]'
                              }`}
                              style={{
                                fontFamily: fp.cssFamily,
                                ...(!active
                                  ? { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                                  : {}),
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                                  {active && (
                                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/25 text-white">
                                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                                    </span>
                                  )}
                                  <span>{locale === 'ar' ? fp.nameAr : fp.nameEn}</span>
                                </span>
                                <span
                                  className="rounded-full border px-2 py-0.5 text-[9.5px] font-bold"
                                  style={
                                    active
                                      ? { background: 'rgba(0,0,0,0.22)', borderColor: 'rgba(255,255,255,0.28)', color: '#ffffff' }
                                      : { background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }
                                  }
                                >
                                  {locale === 'ar' ? fp.tagAr : fp.tagEn}
                                </span>
                              </div>
                              <div
                                className="text-[11.5px] truncate"
                                style={{ color: active ? 'rgba(255,255,255,0.9)' : 'var(--text-secondary)' }}
                              >
                                {locale === 'ar' ? `${fp.sampleAr} · جدول المكونات والأوزان` : 'Balanced Industrial Formulation Sheet'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Tab 3: Number Fonts + Script (123 / ١٢٣) */}
                    {studioTab === 'numbers' && (
                      <div className="space-y-2">
                        <div
                          className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="text-[11px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                            {locale === 'ar' ? 'نظام الأرقام' : locale === 'fr' ? 'Chiffres' : 'Digit Script'}
                          </span>
                          <div
                            className="inline-flex rounded-lg border p-0.5 text-[10.5px] font-extrabold"
                            style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                            data-numeral-raw="true"
                          >
                            <button
                              type="button"
                              onClick={() => setNumeralStyle('auto')}
                              className="rounded-md px-2 py-1 cursor-pointer transition-all"
                              style={
                                numeralStyle === 'auto'
                                  ? { background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))', color: '#ffffff' }
                                  : { background: 'transparent', color: 'var(--text-muted)' }
                              }
                              title={locale === 'ar' ? 'تلقائي: عربي ١٢٣ / إنجليزي وفرنسي 123' : 'Auto: AR ١٢٣ / EN-FR 123'}
                            >
                              {locale === 'ar' ? 'تلقائي' : 'Auto'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setNumeralStyle('western')}
                              className="rounded-md px-2 py-1 cursor-pointer transition-all"
                              style={
                                numeralStyle === 'western'
                                  ? { background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))', color: '#ffffff' }
                                  : { background: 'transparent', color: 'var(--text-muted)' }
                              }
                            >
                              123
                            </button>
                            <button
                              type="button"
                              onClick={() => setNumeralStyle('arabic_indic')}
                              className="rounded-md px-2 py-1 cursor-pointer transition-all"
                              style={
                                numeralStyle === 'arabic_indic'
                                  ? { background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))', color: '#ffffff' }
                                  : { background: 'transparent', color: 'var(--text-muted)' }
                              }
                            >
                              ١٢٣
                            </button>
                          </div>
                        </div>

                        <div className="bravo-menu-scroll space-y-1.5 max-h-[290px] overflow-y-auto pe-0.5">
                          {NUM_FONT_PRESETS.map((np) => {
                            const active = numFont === np.id;
                            return (
                              <button
                                key={np.id}
                                type="button"
                                onClick={() => setNumFont(np.id)}
                                className={`w-full text-start rounded-xl px-3 py-2 transition-all cursor-pointer border space-y-1 ${
                                  active ? 'bravo-option-active' : 'hover:bg-[var(--surface-hover)]'
                                }`}
                                style={
                                  !active
                                    ? { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                                    : undefined
                                }
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold">
                                    {active && (
                                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/25 text-white">
                                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                                      </span>
                                    )}
                                    <span>{locale === 'ar' ? np.nameAr : np.nameEn}</span>
                                  </span>
                                  <span
                                    className="text-[9.5px] font-bold"
                                    style={{ color: active ? 'rgba(255,255,255,0.85)' : 'var(--text-muted)' }}
                                  >
                                    {locale === 'ar' ? np.tagAr : np.tagEn}
                                  </span>
                                </div>
                                <div
                                  className="text-[13px] font-extrabold flex items-center justify-between gap-2"
                                  dir="ltr"
                                  style={{
                                    fontFamily: np.cssFamily,
                                    letterSpacing: np.letterSpacing,
                                    fontVariantNumeric: 'tabular-nums lining-nums',
                                    color: active ? '#ffffff' : 'var(--text-secondary)',
                                  }}
                                >
                                  <span>{fmtNum(72500, 1)}</span>
                                  <span>{fmtNum(198.13, 2)}</span>
                                  <span>{fmtNum(100, 2)}%</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div
                      className="pt-2 border-t flex items-center justify-between gap-2 text-[10px] font-extrabold"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setThemeMenuOpen(false);
                          openSettingsTab('engines');
                        }}
                        className="text-amber-400 hover:underline cursor-pointer"
                      >
                        {locale === 'ar' ? 'إعدادات الأرقام العربية ←' : 'Numeral Studio →'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setThemeMenuOpen(false);
                          openSettingsTab('units');
                        }}
                        className="text-emerald-400 hover:underline cursor-pointer"
                      >
                        {locale === 'ar' ? 'الوحدات والعبوات والكراتين ←' : 'Units & Cartons →'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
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

        {/* Main Workspace Canvas with Silky Page Transition */}
        <main className={`flex-1 w-full mx-auto ${containerMaxClass} px-4 sm:px-6 lg:px-8 py-6 sm:py-7 pb-24 sm:pb-10`}>
          {visual.pageTransitions ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: Math.max(0.14, visual.durationMs / 1000), ease: [0.22, 1, 0.36, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          ) : (
            <div>{children}</div>
          )}
        </main>
      </div>

      {/* Mobile Floating Bottom Dock (<640px) */}
      <nav
        className="sm:hidden fixed bottom-3 inset-x-3 z-30 h-16 rounded-2xl border backdrop-blur-2xl grid grid-cols-5 items-center px-1.5 shadow-2xl no-print"
        style={{
          background: 'var(--bg-glass-strong)',
          borderColor: 'var(--border-medium)',
        }}
      >
        {mobileTabs.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const active = activeSection === id;
          const secT = getSectionTheme(id, activeWorld);
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold min-w-0 rounded-xl cursor-pointer"
              style={{ color: active ? '#ffffff' : 'var(--text-muted)' }}
            >
              {active && (
                <motion.span
                  layoutId="mobile-dock-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="absolute inset-0.5 rounded-xl border border-white/25"
                  style={{
                    background: sectionTheming
                      ? secT.gradient
                      : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                    boxShadow: sectionTheming
                      ? `0 8px 18px -8px ${secT.glow}, inset 0 1px 0 rgba(255,255,255,0.3)`
                      : '0 8px 18px -8px color-mix(in srgb, var(--accent) 75%, transparent)',
                  }}
                />
              )}
              <span className="relative z-10">{item.icon}</span>
              <span className={`relative z-10 truncate max-w-full px-0.5 ${active ? 'font-extrabold text-white' : ''}`}>
                {tr(item.labelKey)}
              </span>
              {!active && sectionTheming && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 end-2 h-1.5 w-1.5 rounded-full opacity-80"
                  style={{ background: secT.accent }}
                />
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold cursor-pointer"
          style={{ color: drawerOpen ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          <MoreHorizontal className="h-5 w-5" />
          <span>{tr('more')}</span>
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
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="bravo-modal-panel relative w-[308px] max-w-[88vw] h-full flex flex-col border-0 border-e"
              style={{ borderColor: 'var(--border-medium)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] z-10"
                style={{ background: 'linear-gradient(90deg, var(--accent-deep), var(--accent-bright), var(--accent-deep))' }}
              />
              <div
                className="h-16 flex items-center justify-between px-4 border-b"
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
                  aria-label="Close drawer"
                >
                  <Icon3D name="close" size="sm" glow={false} />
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
                      className="font-extrabold underline cursor-pointer"
                      style={{ color: worldCfg.hexBright }}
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
                className="p-3.5 border-t flex items-center justify-between gap-2"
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
                  className="bravo-btn rounded-xl p-2 text-white border border-white/20 hover:brightness-110 cursor-pointer"
                  style={{ background: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' }}
                  title={tr('logout')}
                >
                  <Icon3D name="logout" className="h-4 w-4" glow={false} />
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
            className="bravo-modal-backdrop fixed inset-0 z-[95] flex items-start justify-center pt-[9vh] px-4 no-print"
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
              className="bravo-modal-panel w-full max-w-xl rounded-[22px] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] z-10"
                style={{ background: 'linear-gradient(90deg, var(--accent-deep), var(--accent-bright), var(--accent-deep))' }}
              />
              <div
                className="flex items-center gap-3 px-4 py-3.5 border-b"
                style={{
                  borderColor: 'var(--border-medium)',
                  background: 'linear-gradient(180deg, var(--bg-elevated-2) 0%, var(--bg-elevated) 100%)',
                }}
              >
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
                    className="text-[11px] font-extrabold px-2.5 py-1 rounded-lg border cursor-pointer hover:brightness-110"
                    style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    مسح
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
                      onMouseEnter={() => setCmdIdx(idx)}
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
                                ? { background: 'rgba(255,255,255,0.2)', borderColor: 'rgba(255,255,255,0.3)', color: '#fff' }
                                : { background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--accent-bright)' }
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
                <div className="flex items-center gap-1.5">
                  {LUXURY_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      title={th.nameAr}
                      onClick={() => setTheme(th.id)}
                      className="h-4 w-4 rounded-full border-2 cursor-pointer transition-transform hover:scale-125 shadow-sm"
                      style={{
                        background: `linear-gradient(135deg, ${th.previewSwatches[0]}, ${th.previewSwatches[1]})`,
                        borderColor: visual.theme === th.id ? '#ffffff' : 'rgba(255,255,255,0.2)',
                      }}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
