'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  RefreshCw,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  MoreHorizontal,
  Command,
  Check,
  ArrowUpLeft,
  ChevronDown,
  Type,
} from 'lucide-react';
import { LUXURY_THEMES } from '@bravo/core/client';
import { useApp, type NavSectionId } from './AppContext';
import { BravoLogo } from './ui';
import { Icon3D } from './Icons3D';
import { WORLD_LIST, WORLD_MAP, getWorldShort, getWorldTitle } from '@/lib/worlds';
import { NUM_FONT_PRESETS, UI_FONT_PRESETS } from '@/lib/typography';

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
  { id: 'dashboard', labelKey: 'dashboard', keywords: 'home kpi overview لوحة القيادة الرئيسية', icon: <Icon3D name="dashboard" className="h-[22px] w-[22px]" />, group: 'core' },
  { id: 'formulations', labelKey: 'formulations', keywords: 'formula recipe perfumes cosmetics detergents تركيبات عطور تجميل منظفات', icon: <Icon3D name="formulations" className="h-[22px] w-[22px]" />, group: 'core', accent: 'var(--dept-cosmetics)' },
  { id: 'costing', labelKey: 'costing', keywords: 'price calculator margin تكاليف تسعير حاسبة', icon: <Icon3D name="costing" className="h-[22px] w-[22px]" />, group: 'core', accent: 'var(--dept-perfumes)' },
  { id: 'inventory', labelKey: 'inventory', keywords: 'stock raw material warehouse batch fifo fefo مخزون خامات مستودع', icon: <Icon3D name="inventory" className="h-[22px] w-[22px]" />, group: 'core', accent: 'var(--dept-inventory)' },
  { id: 'manufacturing', labelKey: 'manufacturing', keywords: 'production mo factory work order تصنيع إنتاج أوامر', icon: <Icon3D name="manufacturing" className="h-[22px] w-[22px]" />, group: 'core', accent: 'var(--dept-manufacturing)' },
  { id: 'qc', labelKey: 'qc', keywords: 'quality inspection lab quarantine جودة فحص معمل', icon: <Icon3D name="qc" className="h-[22px] w-[22px]" />, group: 'core', accent: 'var(--dept-detergents)' },

  { id: 'purchasing', labelKey: 'purchasing', keywords: 'po rfq supplier buy مشتريات موردين طلب شراء', icon: <Icon3D name="purchasing" className="h-[22px] w-[22px]" />, group: 'trade' },
  { id: 'sales', labelKey: 'sales', keywords: 'invoice order return vat مبيعات فواتير', icon: <Icon3D name="sales" className="h-[22px] w-[22px]" />, group: 'trade' },
  { id: 'pos', labelKey: 'pos', keywords: 'cashier checkout barcode shift نقطة البيع كاشير', icon: <Icon3D name="pos" className="h-[22px] w-[22px]" />, group: 'trade', accent: '#10b981' },
  { id: 'partners', labelKey: 'partners', keywords: 'customer supplier statement عملاء موردين كشف حساب', icon: <Icon3D name="partners" className="h-[22px] w-[22px]" />, group: 'trade' },
  { id: 'accounting', labelKey: 'accounting', keywords: 'journal ledger trial balance pnl bs محاسبة قيود ميزانية أرباح', icon: <Icon3D name="accounting" className="h-[22px] w-[22px]" />, group: 'trade', accent: 'var(--dept-accounting)' },
  { id: 'reports', labelKey: 'reports', keywords: 'analytics export excel csv pdf تقارير تحليلات تصدير', icon: <Icon3D name="reports" className="h-[22px] w-[22px]" />, group: 'trade' },
  { id: 'courses', labelKey: 'courses', keywords: 'academy books training دورات كتب أكاديمية', icon: <Icon3D name="courses" className="h-[22px] w-[22px]" />, group: 'trade', accent: '#f59e0b' },

  { id: 'control_plane', labelKey: 'controlPlane', keywords: 'saas tenant license seats admin شركات تراخيص مالك المنصة', icon: <Icon3D name="control_plane" className="h-[22px] w-[22px]" />, group: 'platform', superAdminOnly: true, accent: 'var(--accent)' },
  { id: 'sync_center', labelKey: 'syncCenter', keywords: 'offline queue conflict مزامنة اوفلاين', icon: <Icon3D name="sync_center" className="h-[22px] w-[22px]" />, group: 'platform' },
  { id: 'update_center', labelKey: 'updateCenter', keywords: 'release rollout migration version تحديثات إصدارات', icon: <Icon3D name="update_center" className="h-[22px] w-[22px]" />, group: 'platform', superAdminOnly: true },
  { id: 'settings', labelKey: 'settings', keywords: 'theme users rbac backup fx audit إعدادات ثيمات مستخدمين نسخ', icon: <Icon3D name="settings" className="h-[22px] w-[22px]" />, group: 'platform' },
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
    setNumeralStyle,
    uiFont,
    setUiFont,
    numFont,
    setNumFont,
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
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const themeRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const worldCfg = activeWorld ? WORLD_MAP[activeWorld] : null;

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
        setDrawerOpen(false);
      }
    };
    const onPointer = (e: MouseEvent) => {
      if (themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
      if (worldRef.current && !worldRef.current.contains(e.target as Node)) {
        setWorldMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointer);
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
              const accent = worldCfg ? 'var(--accent)' : item.accent || 'var(--accent)';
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
                    compact ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'
                  } rounded-xl text-[13px] font-bold transition-colors cursor-pointer`}
                  style={{
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId={`nav-pill-${scope}`}
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl border"
                      style={{
                        background: `linear-gradient(90deg, color-mix(in srgb, ${accent} 18%, transparent), color-mix(in srgb, ${accent} 5%, transparent))`,
                        borderColor: `color-mix(in srgb, ${accent} 32%, transparent)`,
                        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 20px -12px color-mix(in srgb, ${accent} 70%, transparent)`,
                      }}
                    />
                  )}
                  {active && !compact && (
                    <motion.span
                      layoutId={`nav-bar-${scope}`}
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute start-0 top-2 bottom-2 w-[3px] rounded-full"
                      style={{ background: accent, boxShadow: `0 0 10px ${accent}` }}
                    />
                  )}
                  {!active && (
                    <span
                      className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ background: 'var(--surface-hover)' }}
                    />
                  )}
                  <span
                    className="relative z-10 shrink-0 transition-transform duration-200 group-hover:scale-110"
                    style={{ color: active ? accent : undefined }}
                  >
                    {item.icon}
                  </span>
                  {!compact && (
                    <span className="relative z-10 truncate flex-1 text-start group-hover:text-[var(--text-primary)] transition-colors">
                      {tr(item.labelKey)}
                    </span>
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
      {/* Desktop Solid Sidebar (>=1024px) & Tablet Icon Rail (640px–1023px) */}
      <aside
        className={`hidden sm:flex flex-col shrink-0 sticky top-0 h-screen border-e transition-[width] duration-300 ease-out z-30 no-print ${
          collapsed ? 'w-[78px]' : 'w-[78px] lg:w-[276px]'
        }`}
        style={{
          background: 'var(--bg-glass-strong)',
          borderColor: 'var(--border-subtle)',
        }}
      >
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
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-300 group-hover:scale-105"
              style={{
                background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 18%, var(--bg-elevated)), var(--bg-surface))',
                borderColor: 'var(--border-strong)',
                boxShadow: '0 8px 22px -12px color-mix(in srgb, var(--accent) 75%, transparent)',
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
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="lg:hidden rounded-xl p-1.5 transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Expand tablet menu"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        {/* Active Industrial World Card & Quick Switch */}
        {worldCfg && (
          <div className="px-3 pt-3 pb-1">
            {collapsed ? (
              <button
                type="button"
                onClick={exitToWorldSelector}
                title={locale === 'ar' ? `${worldCfg.worldTitleAr} — العودة للشاشات الثلاث` : `${worldCfg.worldTitleEn} — All 3 Worlds`}
                className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border transition-transform hover:scale-105 cursor-pointer"
                style={{
                  background: `color-mix(in srgb, ${worldCfg.hex} 18%, var(--bg-elevated))`,
                  borderColor: `color-mix(in srgb, ${worldCfg.hex} 50%, transparent)`,
                  boxShadow: `0 8px 20px -10px ${worldCfg.glow}`,
                }}
              >
                <Icon3D name={worldCfg.icon} className="h-6 w-6" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={exitToWorldSelector}
                  title={locale === 'ar' ? 'العودة للشاشات الثلاث' : 'Back to 3 Worlds'}
                  className="lg:hidden mx-auto flex h-11 w-11 items-center justify-center rounded-xl border cursor-pointer"
                  style={{
                    background: `color-mix(in srgb, ${worldCfg.hex} 18%, var(--bg-elevated))`,
                    borderColor: `color-mix(in srgb, ${worldCfg.hex} 50%, transparent)`,
                  }}
                >
                  <Icon3D name={worldCfg.icon} className="h-6 w-6" />
                </button>
                <div
                  className="hidden lg:flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5"
                  style={{
                    background: `linear-gradient(135deg, color-mix(in srgb, ${worldCfg.hex} 13%, var(--bg-elevated)), var(--bg-surface))`,
                    borderColor: `color-mix(in srgb, ${worldCfg.hex} 34%, var(--border-subtle))`,
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                      style={{
                        background: `color-mix(in srgb, ${worldCfg.hex} 18%, var(--bg-surface))`,
                        borderColor: `color-mix(in srgb, ${worldCfg.hex} 40%, transparent)`,
                      }}
                    >
                      <Icon3D name={worldCfg.icon} className="h-5 w-5" glow={false} />
                    </span>
                    <div className="min-w-0">
                      <div
                        className="text-xs font-extrabold truncate leading-tight"
                        style={{ color: `color-mix(in srgb, ${worldCfg.hexBright} 86%, var(--text-primary))` }}
                      >
                        {getWorldTitle(worldCfg.id, locale)}
                      </div>
                      <div className="text-[10px] font-medium truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'ar' ? `بيانات ${worldCfg.shortAr} فقط` : `${worldCfg.shortEn} only`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={exitToWorldSelector}
                    title={locale === 'ar' ? 'العودة للشاشات الثلاث' : 'Back to 3 Worlds'}
                    className="shrink-0 rounded-xl border px-2 py-1 text-[10px] font-bold transition-colors hover:brightness-115 cursor-pointer whitespace-nowrap"
                    style={{
                      background: 'var(--surface-pill)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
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
              className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center text-xs font-extrabold border"
              style={{
                background: 'color-mix(in srgb, var(--accent) 18%, var(--bg-elevated))',
                borderColor: 'color-mix(in srgb, var(--accent) 36%, transparent)',
                color: 'var(--accent-bright)',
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
          className="sticky top-0 z-20 h-16 sm:h-[68px] flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 border-b no-print"
          style={{
            background: 'color-mix(in srgb, var(--bg-surface) 78%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Start: Menu trigger + Breadcrumb / Tenant Switcher */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="sm:hidden bravo-btn bravo-btn-ghost rounded-xl p-2"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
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
                  onClick={() => setWorldMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-xl border h-9 px-3 text-xs font-extrabold transition-all cursor-pointer"
                  style={{
                    background: `color-mix(in srgb, ${worldCfg.hex} 14%, var(--bg-elevated))`,
                    borderColor: `color-mix(in srgb, ${worldCfg.hex} 42%, transparent)`,
                    color: `color-mix(in srgb, ${worldCfg.hexBright} 88%, var(--text-primary))`,
                  }}
                >
                  <Icon3D name={worldCfg.icon} className="h-4 w-4 shrink-0" glow={false} />
                  <span className="truncate max-w-[115px] sm:max-w-[155px]">
                    {getWorldTitle(worldCfg.id, locale)}
                  </span>
                  <ChevronDown className="h-3 w-3 opacity-70 shrink-0" />
                </button>
                <AnimatePresence>
                  {worldMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16 }}
                      className="absolute start-0 mt-2 w-64 rounded-2xl border p-2 shadow-2xl backdrop-blur-2xl z-50 space-y-1"
                      style={{ background: 'var(--bg-glass-strong)', borderColor: 'var(--border-medium)' }}
                    >
                      <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'ar' ? 'تبديل العالم الصناعي' : 'Switch Industrial World'}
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
                            className="w-full flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-start transition-all cursor-pointer"
                            style={{
                              background: isCur ? `color-mix(in srgb, ${w.hex} 16%, var(--bg-elevated))` : 'transparent',
                              borderColor: isCur ? `color-mix(in srgb, ${w.hex} 45%, transparent)` : 'transparent',
                            }}
                          >
                            <Icon3D name={w.icon} className="h-6 w-6 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-extrabold truncate" style={{ color: isCur ? w.hexBright : 'var(--text-primary)' }}>
                                {getWorldTitle(w.id, locale)}
                              </div>
                              <div className="text-[9.5px] font-num" style={{ color: 'var(--text-muted)' }}>
                                {locale === 'ar' ? `${w.shortAr} فقط · ${w.costCenter}` : `${w.shortEn} only · ${w.costCenter}`}
                              </div>
                            </div>
                            {isCur && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: w.hex }} />}
                          </button>
                        );
                      })}
                      <div className="pt-1 mt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setWorldMenuOpen(false);
                            exitToWorldSelector();
                          }}
                          className="w-full flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-extrabold transition-colors hover:brightness-110 cursor-pointer"
                          style={{
                            background: 'var(--surface-pill)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <Icon3D name="grid" className="h-3.5 w-3.5" glow={false} />
                          <span>{locale === 'ar' ? 'عرض الشاشات الثلاث الرئيسية' : 'Open 3-World Gateway'}</span>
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
              <span className="text-[13.5px] font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                {tr(currentItem?.labelKey || 'dashboard')}
              </span>
            </div>

            {/* Tenant Database Switcher (shown compactly without raw slug clutter) */}
            {user?.isSuperAdmin && availableTenants.length > 1 && (
              <>
                <span className="hidden md:block h-4 w-px shrink-0" style={{ background: 'var(--border-medium)' }} />
                <div
                  className="hidden md:inline-flex items-center gap-1.5 rounded-xl border h-9 px-2.5 transition-colors"
                  style={{
                    background: 'var(--surface-pill)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Icon3D name="building" className="h-4 w-4 shrink-0" glow={false} />
                  <select
                    value={user.tenantSlug}
                    onChange={(e) => void switchTenant(e.target.value)}
                    className="bg-transparent text-xs font-bold outline-none max-w-[165px] truncate cursor-pointer appearance-none pe-1"
                    style={{ color: 'var(--text-primary)' }}
                    aria-label="Active Company"
                  >
                    {availableTenants.map((t) => (
                      <option key={t.slug} value={t.slug} style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>
                        {t.company_name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="h-3 w-3 opacity-55 shrink-0 pointer-events-none" />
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
              background: 'color-mix(in srgb, var(--bg-elevated) 70%, transparent)',
              borderColor: 'var(--border-subtle)',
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
              <Command className="h-2.5 w-2.5" />K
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

            {/* Minimal Connectivity Toggle */}
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              className="bravo-btn inline-flex items-center gap-1.5 rounded-xl border h-9 px-2.5 text-[11px] font-bold"
              style={{
                background: isOnline ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.14)',
                borderColor: isOnline ? 'rgba(16, 185, 129, 0.24)' : 'rgba(245, 158, 11, 0.42)',
                color: isOnline ? '#34d399' : '#fbbf24',
              }}
              title={locale === 'ar' ? 'انقر لتجربة وضع العمل دون إنترنت' : 'Toggle Offline simulation'}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: isOnline ? '#10b981' : '#f59e0b' }}
              />
              <span className="hidden sm:inline">{isOnline ? tr('online') : tr('offline')}</span>
            </button>

            {pendingCount > 0 && isOnline && (
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={syncing}
                className="bravo-btn bravo-btn-primary inline-flex items-center gap-1.5 rounded-xl h-9 px-3 text-[11px]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span className="font-num">{pendingCount}</span>
              </button>
            )}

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
                <Type className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{locale === 'ar' ? 'الخطوط' : 'Fonts'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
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
                <Icon3D name="palette" className="h-[18px] w-[18px]" glow={false} />
              </button>
              <AnimatePresence>
                {themeMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-12 end-0 z-50 w-[310px] sm:w-[336px] rounded-2xl border p-3 shadow-2xl space-y-2.5"
                    style={{
                      background: 'var(--bg-glass-strong)',
                      borderColor: 'var(--border-medium)',
                    }}
                  >
                    {/* Studio Tabs: Colors / Fonts / Numbers */}
                    <div
                      className="grid grid-cols-3 gap-1 rounded-xl border p-1 text-[11px] font-bold"
                      style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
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
                            className="rounded-lg py-1.5 px-2 transition-colors cursor-pointer whitespace-nowrap"
                            style={{
                              background: active ? 'var(--accent)' : 'transparent',
                              color: active ? 'var(--accent-contrast)' : 'var(--text-muted)',
                            }}
                          >
                            {locale === 'ar' ? tb.ar : tb.en}
                          </button>
                        );
                      })}
                    </div>

                    {/* Tab 1: Solid Gradient Color Themes */}
                    {studioTab === 'colors' && (
                      <div className="space-y-1.5 max-h-[340px] overflow-y-auto">
                        {LUXURY_THEMES.map((th) => {
                          const active = visual.theme === th.id;
                          return (
                            <button
                              key={th.id}
                              type="button"
                              onClick={() => setTheme(th.id)}
                              className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer border"
                              style={{
                                background: active
                                  ? 'color-mix(in srgb, var(--accent) 18%, var(--bg-elevated))'
                                  : 'var(--bg-surface)',
                                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                              }}
                            >
                              <span className="inline-flex items-center gap-2 truncate">
                                {active ? (
                                  <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-bright)' }} />
                                ) : (
                                  <span className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span className="truncate">
                                  {locale === 'ar' ? th.nameAr : locale === 'fr' ? th.nameFr : th.nameEn}
                                </span>
                              </span>
                              <span
                                className="h-5 w-14 rounded-lg border shrink-0"
                                style={{
                                  background: `linear-gradient(135deg, ${th.previewSwatches[0]} 0%, ${th.previewSwatches[1]} 52%, ${th.previewSwatches[2]} 100%)`,
                                  borderColor: 'var(--border-medium)',
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Tab 2: Arabic & UI Font Families */}
                    {studioTab === 'fonts' && (
                      <div className="space-y-1.5 max-h-[350px] overflow-y-auto">
                        {UI_FONT_PRESETS.map((fp) => {
                          const active = uiFont === fp.id;
                          return (
                            <button
                              key={fp.id}
                              type="button"
                              onClick={() => setUiFont(fp.id)}
                              className="w-full text-start rounded-xl px-3 py-2.5 transition-colors cursor-pointer border space-y-1"
                              style={{
                                fontFamily: fp.cssFamily,
                                background: active
                                  ? 'color-mix(in srgb, var(--accent) 18%, var(--bg-elevated))'
                                  : 'var(--bg-surface)',
                                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                                  {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-bright)' }} />}
                                  <span>{locale === 'ar' ? fp.nameAr : fp.nameEn}</span>
                                </span>
                                <span
                                  className="rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold"
                                  style={{
                                    background: 'var(--surface-pill)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-muted)',
                                  }}
                                >
                                  {locale === 'ar' ? fp.tagAr : fp.tagEn}
                                </span>
                              </div>
                              <div className="text-[11.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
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
                          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                            {locale === 'ar' ? 'نظام الأرقام' : 'Digit Script'}
                          </span>
                          <div
                            className="inline-flex rounded-lg border p-0.5 text-[11px] font-extrabold"
                            style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                          >
                            <button
                              type="button"
                              onClick={() => setNumeralStyle('western')}
                              className="rounded-md px-2.5 py-1 cursor-pointer transition-colors"
                              style={{
                                background: numeralStyle === 'western' ? 'var(--accent)' : 'transparent',
                                color: numeralStyle === 'western' ? 'var(--accent-contrast)' : 'var(--text-muted)',
                              }}
                            >
                              123
                            </button>
                            <button
                              type="button"
                              onClick={() => setNumeralStyle('arabic_indic')}
                              className="rounded-md px-2.5 py-1 cursor-pointer transition-colors"
                              style={{
                                background: numeralStyle === 'arabic_indic' ? 'var(--accent)' : 'transparent',
                                color: numeralStyle === 'arabic_indic' ? 'var(--accent-contrast)' : 'var(--text-muted)',
                              }}
                            >
                              ١٢٣
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5 max-h-[290px] overflow-y-auto">
                          {NUM_FONT_PRESETS.map((np) => {
                            const active = numFont === np.id;
                            return (
                              <button
                                key={np.id}
                                type="button"
                                onClick={() => setNumFont(np.id)}
                                className="w-full text-start rounded-xl px-3 py-2 transition-colors cursor-pointer border space-y-1"
                                style={{
                                  background: active
                                    ? 'color-mix(in srgb, var(--accent) 18%, var(--bg-elevated))'
                                    : 'var(--bg-surface)',
                                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                                }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold">
                                    {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-bright)' }} />}
                                    <span>{locale === 'ar' ? np.nameAr : np.nameEn}</span>
                                  </span>
                                  <span className="text-[9.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                    {locale === 'ar' ? np.tagAr : np.tagEn}
                                  </span>
                                </div>
                                <div
                                  className="text-[13px] font-bold flex items-center justify-between gap-2"
                                  dir="ltr"
                                  style={{
                                    fontFamily: np.cssFamily,
                                    letterSpacing: np.letterSpacing,
                                    fontVariantNumeric: 'tabular-nums lining-nums',
                                    color: active ? 'var(--accent-bright)' : 'var(--text-secondary)',
                                  }}
                                >
                                  <span>{numeralStyle === 'arabic_indic' ? '٧٢,٥٠٠.٠' : '72,500.0'}</span>
                                  <span>{numeralStyle === 'arabic_indic' ? '١٩٨.١٣' : '198.13'}</span>
                                  <span>{numeralStyle === 'arabic_indic' ? '١٠٠.٠٠%' : '100.00%'}</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div
                      className="pt-2 border-t text-[10px] text-center"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                    >
                      {locale === 'ar'
                        ? 'يتم حفظ الخطوط والألوان تلقائيًا على هذا الجهاز'
                        : 'Saved automatically on this device'}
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
              className="overflow-hidden border-b border-amber-500/30 bg-amber-500/12 no-print"
            >
              <div className="px-4 sm:px-8 py-2.5 text-xs font-bold text-amber-300 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Icon3D name="offline" className="h-4 w-4" />
                  {locale === 'ar'
                    ? `وضع Offline نشط — تُعرض البيانات المخبّأة وتُحفظ التعديلات في قائمة المزامنة (مهلة الترخيص: ${graceDays} يوم).`
                    : `Offline Mode active — reading local cache & queuing operations (${graceDays}d license grace).`}
                </span>
                <button
                  type="button"
                  onClick={() => setSimulatedOffline(false)}
                  className="bravo-btn rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-black"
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
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold min-w-0 rounded-xl cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              {active && (
                <motion.span
                  layoutId="mobile-dock-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="absolute inset-0.5 rounded-xl"
                  style={{ background: 'color-mix(in srgb, var(--accent) 14%, transparent)' }}
                />
              )}
              <span className="relative z-10">{item.icon}</span>
              <span className="relative z-10 truncate max-w-full px-0.5">{tr(item.labelKey)}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold cursor-pointer"
          style={{ color: drawerOpen ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          <MoreHorizontal className="h-[18px] w-[18px]" />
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
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex no-print"
            onClick={() => setDrawerOpen(false)}
          >
            <motion.div
              initial={{ x: locale === 'ar' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: locale === 'ar' ? '100%' : '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="w-[300px] max-w-[86vw] h-full flex flex-col border-e shadow-2xl"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-medium)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="h-16 flex items-center justify-between px-4 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5 font-extrabold text-sm">
                  <BravoLogo className="h-7 w-7" />
                  <span>BRAVO <span className="bravo-text-gradient">ERP 2027</span></span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="bravo-btn bravo-btn-ghost rounded-xl p-1.5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {worldCfg && (
                <div className="p-3 border-b space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center justify-between text-[10px] font-extrabold" style={{ color: 'var(--text-muted)' }}>
                    <span>{locale === 'ar' ? 'العالم النشط' : 'Active World'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        exitToWorldSelector();
                      }}
                      className="font-bold underline cursor-pointer"
                      style={{ color: worldCfg.hexBright }}
                    >
                      {locale === 'ar' ? 'الشاشات الثلاث' : 'All 3 Screens'}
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
                          className="flex flex-col items-center gap-1 rounded-xl border p-2 text-[9.5px] font-extrabold cursor-pointer"
                          style={{
                            background: isCur ? `color-mix(in srgb, ${w.hex} 18%, var(--bg-elevated))` : 'var(--surface-pill)',
                            borderColor: isCur ? w.hex : 'var(--border-subtle)',
                            color: isCur ? w.hexBright : 'var(--text-secondary)',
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
                  <select
                    value={user.tenantSlug}
                    onChange={(e) => {
                      void switchTenant(e.target.value);
                      setDrawerOpen(false);
                    }}
                    className="bravo-input w-full px-3 py-2 text-xs font-bold"
                  >
                    {availableTenants.map((t) => (
                      <option key={t.slug} value={t.slug}>
                        {t.company_name.slice(0, 24)} ({t.slug})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {renderNavButtons(false, 'drawer', true)}
              <div
                className="p-3.5 border-t flex items-center justify-between gap-2"
                style={{ borderColor: 'var(--border-subtle)' }}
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
                  className="rounded-xl p-2 text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  title={tr('logout')}
                >
                  <Icon3D name="logout" className="h-4 w-4" />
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
            className="fixed inset-0 z-[65] flex items-start justify-center bg-black/70 backdrop-blur-md pt-[10vh] px-4 no-print"
            onClick={() => setCmdOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="w-full max-w-xl rounded-2xl border overflow-hidden shadow-2xl"
              style={{
                background: 'var(--bg-glass-strong)',
                borderColor: 'var(--border-medium)',
                boxShadow: '0 30px 90px -12px rgba(0,0,0,0.85), 0 0 0 1px color-mix(in srgb, var(--accent) 25%, transparent)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="flex items-center gap-3 px-4 py-3.5 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Icon3D name="search" className="h-5 w-5" />
                <input
                  autoFocus
                  type="text"
                  value={cmdQuery}
                  onChange={(e) => {
                    setCmdQuery(e.target.value);
                    setGlobalSearch(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && cmdMatches[0]) {
                      setActiveSection(cmdMatches[0].id);
                      setCmdOpen(false);
                    }
                  }}
                  placeholder={locale === 'ar' ? 'اكتب اسم القسم أو كود الصنف / التركيبة...' : 'Type a module name, SKU, or formula...'}
                  className="flex-1 bg-transparent text-sm outline-none font-medium"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setCmdQuery('');
                      setGlobalSearch('');
                    }}
                    className="text-[11px] font-bold px-2 py-0.5 rounded-lg"
                    style={{ background: 'var(--surface-pill)', color: 'var(--text-muted)' }}
                  >
                    مسح
                  </button>
                )}
                <kbd
                  className="font-num text-[10px] px-1.5 py-0.5 rounded-md border"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  ESC
                </kbd>
              </div>
              <div className="max-h-[52vh] overflow-y-auto p-2 space-y-0.5">
                {cmdMatches.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setCmdOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-colors cursor-pointer"
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-hover)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-lg shrink-0"
                        style={{
                          background: `color-mix(in srgb, ${item.accent || 'var(--accent)'} 14%, transparent)`,
                          color: item.accent || 'var(--accent)',
                        }}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{tr(item.labelKey)}</span>
                    </span>
                    <ArrowUpLeft className="h-3.5 w-3.5 opacity-45 shrink-0" />
                  </button>
                ))}
                {cmdMatches.length === 0 && (
                  <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    {locale === 'ar'
                      ? `تم تطبيق البحث العام "${cmdQuery}" داخل الجداول`
                      : `Global filter "${cmdQuery}" applied to active view`}
                  </div>
                )}
              </div>
              <div
                className="px-4 py-2.5 border-t flex items-center justify-between text-[10px] font-medium"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <span>{locale === 'ar' ? 'اضغط Enter للانتقال السريع' : 'Press Enter to jump'}</span>
                <div className="flex items-center gap-1.5">
                  {LUXURY_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      title={th.nameAr}
                      onClick={() => setTheme(th.id)}
                      className="h-4 w-4 rounded-full border cursor-pointer transition-transform hover:scale-125"
                      style={{
                        background: th.previewSwatches[1] || th.previewSwatches[0],
                        borderColor: visual.theme === th.id ? '#fff' : 'rgba(255,255,255,0.2)',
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
