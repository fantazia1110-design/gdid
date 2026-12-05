'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  WifiOff,
  LogOut,
  Search,
  Palette,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Building2,
  MoreHorizontal,
  Command,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  ArrowUpLeft,
  ShieldCheck,
} from 'lucide-react';
import { LUXURY_THEMES } from '@bravo/core/client';
import { useApp, type NavSectionId } from './AppContext';
import { BravoLogo, CodeTag } from './ui';

type NavGroupId = 'overview' | 'production' | 'commerce' | 'system';

interface NavItem {
  id: NavSectionId;
  labelKey: string;
  keywords: string;
  icon: React.ReactNode;
  group: NavGroupId;
  superAdminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  // 1. Overview
  { id: 'dashboard', labelKey: 'dashboard', keywords: 'home kpi overview لوحة القيادة الرئيسية', icon: <LayoutDashboard className="h-[16px] w-[16px]" />, group: 'overview' },
  { id: 'reports', labelKey: 'reports', keywords: 'analytics export excel csv pdf تقارير تحليلات تصدير', icon: <BarChart3 className="h-[16px] w-[16px]" />, group: 'overview' },

  // 2. Lab & Factory
  { id: 'formulations', labelKey: 'formulations', keywords: 'formula recipe perfumes cosmetics detergents تركيبات عطور تجميل منظفات', icon: <FlaskConical className="h-[16px] w-[16px]" />, group: 'production' },
  { id: 'costing', labelKey: 'costing', keywords: 'price calculator margin تكاليف تسعير حاسبة', icon: <Calculator className="h-[16px] w-[16px]" />, group: 'production' },
  { id: 'manufacturing', labelKey: 'manufacturing', keywords: 'production mo factory work order تصنيع إنتاج أوامر', icon: <Factory className="h-[16px] w-[16px]" />, group: 'production' },
  { id: 'qc', labelKey: 'qc', keywords: 'quality inspection lab quarantine جودة فحص معمل', icon: <ClipboardCheck className="h-[16px] w-[16px]" />, group: 'production' },
  { id: 'inventory', labelKey: 'inventory', keywords: 'stock raw material warehouse batch fifo fefo مخزون خامات مستودع', icon: <Boxes className="h-[16px] w-[16px]" />, group: 'production' },

  // 3. Commerce & Finance
  { id: 'pos', labelKey: 'pos', keywords: 'cashier checkout barcode shift نقطة البيع كاشير', icon: <ScanBarcode className="h-[16px] w-[16px]" />, group: 'commerce' },
  { id: 'sales', labelKey: 'sales', keywords: 'invoice order return vat مبيعات فواتير', icon: <Receipt className="h-[16px] w-[16px]" />, group: 'commerce' },
  { id: 'purchasing', labelKey: 'purchasing', keywords: 'po rfq supplier buy مشتريات موردين طلب شراء', icon: <ShoppingBag className="h-[16px] w-[16px]" />, group: 'commerce' },
  { id: 'partners', labelKey: 'partners', keywords: 'customer supplier statement عملاء موردين كشف حساب', icon: <Users className="h-[16px] w-[16px]" />, group: 'commerce' },
  { id: 'accounting', labelKey: 'accounting', keywords: 'journal ledger trial balance pnl bs محاسبة قيود ميزانية أرباح', icon: <BookOpen className="h-[16px] w-[16px]" />, group: 'commerce' },
  { id: 'courses', labelKey: 'courses', keywords: 'academy books training دورات كتب أكاديمية', icon: <GraduationCap className="h-[16px] w-[16px]" />, group: 'commerce' },

  // 4. System & SaaS
  { id: 'sync_center', labelKey: 'syncCenter', keywords: 'offline queue conflict مزامنة اوفلاين', icon: <RefreshCw className="h-[16px] w-[16px]" />, group: 'system' },
  { id: 'settings', labelKey: 'settings', keywords: 'theme users rbac backup fx audit إعدادات ثيمات مستخدمين نسخ', icon: <Sliders className="h-[16px] w-[16px]" />, group: 'system' },
  { id: 'control_plane', labelKey: 'controlPlane', keywords: 'saas tenant license seats admin شركات تراخيص مالك المنصة', icon: <Crown className="h-[16px] w-[16px]" />, group: 'system', superAdminOnly: true },
  { id: 'update_center', labelKey: 'updateCenter', keywords: 'release rollout migration version تحديثات إصدارات', icon: <DownloadCloud className="h-[16px] w-[16px]" />, group: 'system', superAdminOnly: true },
];

const GROUP_LABELS: Record<NavGroupId, { ar: string; en: string; fr: string }> = {
  overview: { ar: 'نظرة عامة', en: 'Overview', fr: 'Aperçu' },
  production: { ar: 'المختبر والتصنيع', en: 'Lab & Factory', fr: 'Labo & Usine' },
  commerce: { ar: 'التجارة والمالية', en: 'Commerce & Finance', fr: 'Commerce & Finance' },
  system: { ar: 'النظام والمنصة', en: 'System', fr: 'Système' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    license,
    availableTenants,
    activeSection,
    setActiveSection,
    locale,
    setLocale,
    rtl,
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
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const themeRef = useRef<HTMLDivElement>(null);

  const isLightTheme = visual.theme === 'light_professional' || visual.theme === 'professional_blue';

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((i) => !i.superAdminOnly || user?.isSuperAdmin),
    [user?.isSuperAdmin]
  );
  const currentItem = visibleNav.find((n) => n.id === activeSection) || visibleNav[0];
  const currentGroupLabel =
    locale === 'ar'
      ? GROUP_LABELS[currentItem.group].ar
      : locale === 'fr'
        ? GROUP_LABELS[currentItem.group].fr
        : GROUP_LABELS[currentItem.group].en;

  const pendingCount = offlineQueue.filter((q) => q.status === 'pending' || q.status === 'failed').length;
  const conflictCount = offlineQueue.filter((q) => q.status === 'conflict').length;
  const graceDays = license?.verification.daysUntilGraceExpiry ?? 15;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery('');
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setThemeMenuOpen(false);
        setDrawerOpen(false);
      }
    };
    const onPointer = (e: MouseEvent) => {
      if (themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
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

  const groupOrder: NavGroupId[] = ['overview', 'production', 'commerce', 'system'];
  const mobileTabs: NavSectionId[] = ['dashboard', 'formulations', 'inventory', 'pos'];

  const renderNavList = (compact: boolean, scope: string, closeOnClick = false) => (
    <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-4">
      {groupOrder.map((gId) => {
        const items = visibleNav.filter((i) => i.group === gId);
        if (items.length === 0) return null;
        const gLabel =
          locale === 'ar' ? GROUP_LABELS[gId].ar : locale === 'fr' ? GROUP_LABELS[gId].fr : GROUP_LABELS[gId].en;
        return (
          <div key={gId} className="space-y-0.5">
            {!compact ? (
              <div
                className="px-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.04em]"
                style={{ color: 'var(--text-muted)' }}
              >
                {gLabel}
              </div>
            ) : (
              <div className="mx-auto my-2 h-px w-5" style={{ background: 'var(--border-medium)' }} />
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
                  className={`group relative w-full flex items-center ${
                    compact ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-[7px]'
                  } rounded-[8px] text-[12.5px] transition-colors cursor-pointer`}
                  style={{
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId={`rail-active-${scope}`}
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-[8px] border"
                      style={{
                        background: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.045)',
                      }}
                    />
                  )}
                  {!active && (
                    <span
                      className="absolute inset-0 rounded-[8px] opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ background: 'var(--surface-hover)' }}
                    />
                  )}
                  <span
                    className="relative z-10 shrink-0 transition-colors"
                    style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                  >
                    {item.icon}
                  </span>
                  {!compact && <span className="relative z-10 truncate flex-1 text-start">{tr(item.labelKey)}</span>}
                  {!compact && item.id === 'sync_center' && (pendingCount > 0 || conflictCount > 0) && (
                    <span
                      className="relative z-10 font-num rounded-[4px] px-1.5 py-[1px] text-[10px] font-bold"
                      style={{
                        background: conflictCount > 0 ? '#be123c' : '#b45309',
                        color: '#ffffff',
                      }}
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
    visual.maxWidth === '1440' ? 'max-w-[1360px]' : visual.maxWidth === '1920' ? 'max-w-[1800px]' : 'max-w-[2400px]';

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--bg-base)' }}>
      {/* Outer Flat Architectural Navigation Rail (No heavy border box wall!) */}
      <aside
        className={`hidden sm:flex flex-col shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-out z-30 no-print ${
          collapsed ? 'w-[64px]' : 'w-[64px] lg:w-[248px]'
        }`}
        style={{ background: 'var(--bg-base)' }}
      >
        {/* Brand Row + Workspace Switcher */}
        <div className="px-3 pt-3.5 pb-2 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveSection('dashboard')}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer"
            >
              <BravoLogo className="h-7 w-7 shrink-0" />
              <div className={`${collapsed ? 'hidden' : 'hidden lg:flex'} items-baseline gap-1.5 min-w-0`}>
                <span className="font-display text-[15px] font-extrabold tracking-[-0.03em]">BRAVO</span>
                <span className="font-code text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  2027
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="hidden lg:flex rounded-[6px] p-1.5 hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Toggle sidebar"
            >
              {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden rounded-[6px] p-1.5 hover:bg-[var(--surface-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Open drawer"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>

          {/* Embedded Tenant Workspace Switcher (like Linear / Notion) */}
          {!collapsed && (
            <div className="hidden lg:block">
              {user?.isSuperAdmin && availableTenants.length > 0 ? (
                <div
                  className="relative flex items-center gap-2 rounded-[8px] border px-2.5 py-1.5"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <Building2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <select
                    value={user.tenantSlug}
                    onChange={(e) => void switchTenant(e.target.value)}
                    className="w-full bg-transparent text-[11.5px] font-semibold outline-none truncate cursor-pointer appearance-none pe-4"
                    style={{ color: 'var(--text-primary)' }}
                    aria-label="Active company"
                  >
                    {availableTenants.map((t) => (
                      <option key={t.slug} value={t.slug}>
                        {t.company_name.slice(0, 26)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="h-3 w-3 opacity-50 absolute end-2 pointer-events-none" />
                </div>
              ) : (
                <div
                  className="flex items-center gap-2 rounded-[8px] border px-2.5 py-1.5 text-[11.5px] font-semibold truncate"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <Building2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">{user?.companyName}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <div className="hidden lg:flex flex-col flex-1 min-h-0">{renderNavList(collapsed, 'desktop')}</div>
        <div className="flex lg:hidden flex-col flex-1 min-h-0">{renderNavList(true, 'tablet')}</div>

        {/* Quiet Bottom Account + License Bar */}
        <div className="p-2.5 space-y-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {!collapsed && license && (
            <div
              className="hidden lg:flex items-center justify-between px-2.5 py-1.5 rounded-[7px] text-[10.5px]"
              style={{ background: 'var(--surface-pill)', color: 'var(--text-muted)' }}
            >
              <span className="inline-flex items-center gap-1.5 font-medium truncate">
                <ShieldCheck className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
                <span>{tr(license.saleType)}</span>
              </span>
              <span className="font-code text-[10px] shrink-0">
                {license.usedSeats}/{license.seatLimit} · {graceDays}d
              </span>
            </div>
          )}

          <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2 px-1.5 py-1'}`}>
            <div
              className="h-7 w-7 shrink-0 rounded-[7px] flex items-center justify-center text-[10.5px] font-display font-bold"
              style={{
                background: 'var(--btn-primary-bg)',
                color: 'var(--btn-primary-fg)',
              }}
            >
              {(user?.fullName || 'U').slice(0, 2).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="hidden lg:block min-w-0 flex-1 leading-tight">
                <div className="text-[11.5px] font-semibold truncate">{user?.fullName}</div>
                <div className="font-code text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {user?.roleCode}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={logoutUser}
              title={tr('logout')}
              className={`${collapsed ? 'hidden' : 'hidden lg:flex'} rounded-[6px] p-1.5 hover:bg-[var(--surface-hover)] transition-colors cursor-pointer`}
              style={{ color: 'var(--text-muted)' }}
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Inset Floating Porcelain Workspace Sheet */}
      <div className="flex-1 min-w-0 flex flex-col lg:p-2.5 lg:ps-0">
        <div className="flex-1 flex flex-col min-w-0 bravo-sheet lg:rounded-[16px] overflow-x-clip">
          {/* Calm 56px Minimalist Top Header */}
          <header
            className="sticky top-0 z-20 h-14 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-7 border-b no-print lg:rounded-t-[16px]"
            style={{
              background: 'var(--bg-glass)',
              backdropFilter: 'blur(10px)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {/* Start: Mobile menu + Minimalist Breadcrumb */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="sm:hidden bravo-btn bravo-btn-ghost rounded-[7px] p-1.5"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              <div className="sm:hidden flex items-center gap-2 font-display font-bold text-sm truncate">
                <BravoLogo className="h-6 w-6 shrink-0" />
                <span className="truncate">{tr(currentItem.labelKey)}</span>
              </div>

              <nav className="hidden sm:flex items-center gap-1.5 text-[12px] min-w-0">
                <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                  {currentGroupLabel}
                </span>
                {rtl ? (
                  <ChevronLeft className="h-3.5 w-3.5 opacity-40 shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 opacity-40 shrink-0" />
                )}
                <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {tr(currentItem.labelKey)}
                </span>
              </nav>
            </div>

            {/* Center: Clean Flat Quick Jump Command Bar */}
            <button
              type="button"
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery('');
              }}
              className="hidden md:flex items-center justify-between gap-3 rounded-[8px] border px-3 py-1.5 w-64 xl:w-80 text-[12px] transition-colors cursor-pointer hover:border-[var(--border-medium)]"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0 opacity-70" />
                <span className="truncate">
                  {locale === 'ar' ? 'انتقال سريع أو بحث...' : 'Quick jump or search...'}
                </span>
              </span>
              <kbd
                className="font-code inline-flex items-center gap-0.5 rounded-[4px] border px-1.5 py-[1px] text-[10px] shrink-0"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            {/* End: Compact Crisp Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCmdOpen(true);
                  setCmdQuery('');
                }}
                className="md:hidden bravo-btn bravo-btn-ghost rounded-[7px] p-1.5"
                aria-label="Search"
              >
                <Search className="h-4 w-4" />
              </button>

              {/* Flat Status Indicator */}
              <button
                type="button"
                onClick={() => setSimulatedOffline(!simulatedOffline)}
                className="bravo-btn inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  background: isOnline ? 'var(--bg-elevated)' : 'rgba(180, 83, 9, 0.1)',
                  borderColor: isOnline ? 'var(--border-subtle)' : 'rgba(180, 83, 9, 0.35)',
                  color: isOnline ? 'var(--text-secondary)' : '#b45309',
                }}
                title={locale === 'ar' ? 'انقر لمحاكاة العمل بدون إنترنت' : 'Toggle Offline simulation'}
              >
                <span
                  className={`h-[6px] w-[6px] rounded-[1.5px] ${isOnline ? 'bravo-dot-live' : ''}`}
                  style={{ background: isOnline ? '#0f766e' : '#b45309' }}
                />
                <span className="hidden sm:inline">{isOnline ? tr('online') : 'Offline'}</span>
              </button>

              {pendingCount > 0 && isOnline && (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={syncing}
                  className="bravo-btn bravo-btn-accent inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-[11px]"
                >
                  <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
                  <span className="font-num">{pendingCount}</span>
                </button>
              )}

              <span className="hidden sm:block h-4 w-px mx-0.5" style={{ background: 'var(--border-subtle)' }} />

              {/* Numerals 123 / ١٢٣ */}
              <button
                type="button"
                onClick={() => setNumeralStyle(numeralStyle === 'western' ? 'arabic_indic' : 'western')}
                className="hidden sm:inline-flex bravo-btn rounded-[7px] px-2 py-1 text-[11px] font-semibold hover:bg-[var(--surface-hover)]"
                style={{ color: 'var(--text-secondary)' }}
                title={locale === 'ar' ? 'تبديل شكل الأرقام (123 / ١٢٣)' : 'Switch numeral style'}
              >
                {numeralStyle === 'western' ? '123' : '١٢٣'}
              </button>

              {/* Language AR / EN / FR */}
              <button
                type="button"
                onClick={() => setLocale(locale === 'ar' ? 'en' : locale === 'en' ? 'fr' : 'ar')}
                className="bravo-btn rounded-[7px] px-2 py-1 text-[11px] font-code font-semibold uppercase hover:bg-[var(--surface-hover)]"
                style={{ color: 'var(--text-secondary)' }}
                title="Language: AR / EN / FR"
              >
                {locale}
              </button>

              {/* 1-Click Light / Dark Switch */}
              <button
                type="button"
                onClick={() => setTheme(isLightTheme ? 'dark_luxury' : 'light_professional')}
                className="bravo-btn rounded-[7px] p-1.5 hover:bg-[var(--surface-hover)]"
                style={{ color: 'var(--text-secondary)' }}
                title={isLightTheme ? (locale === 'ar' ? 'الوضع الداكن' : 'Dark mode') : (locale === 'ar' ? 'الوضع الفاتح' : 'Light mode')}
              >
                {isLightTheme ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              </button>

              {/* 6-Theme Palette Popover */}
              <div ref={themeRef} className="relative">
                <button
                  type="button"
                  onClick={() => setThemeMenuOpen((v) => !v)}
                  className="bravo-btn bravo-btn-ghost rounded-[7px] p-1.5"
                  aria-label="Theme palettes"
                >
                  <Palette className="h-3.5 w-3.5" />
                </button>
                <AnimatePresence>
                  {themeMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      transition={{ duration: 0.14 }}
                      className="absolute top-10 end-0 z-50 w-60 rounded-[12px] border p-2 space-y-0.5"
                      style={{
                        background: 'var(--bg-surface)',
                        borderColor: 'var(--border-medium)',
                        boxShadow: 'var(--shadow-pop)',
                      }}
                    >
                      <div
                        className="px-2.5 py-1.5 text-[10.5px] font-semibold flex items-center justify-between"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span>{locale === 'ar' ? 'لوحات الألوان (6)' : 'Color Palettes (6)'}</span>
                        <span className="font-code text-[9.5px]">{isLightTheme ? 'LIGHT' : 'DARK'}</span>
                      </div>
                      {LUXURY_THEMES.map((th) => {
                        const active = visual.theme === th.id;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => {
                              setTheme(th.id);
                              setThemeMenuOpen(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-[12px] font-medium transition-colors cursor-pointer hover:bg-[var(--surface-hover)]"
                            style={active ? { background: 'var(--surface-active)', fontWeight: 600 } : undefined}
                          >
                            <span className="inline-flex items-center gap-2 truncate">
                              <span
                                className="h-3.5 w-3.5 rounded-[4px] border shrink-0"
                                style={{
                                  background: th.previewSwatches[0],
                                  borderColor: 'var(--border-medium)',
                                  boxShadow: `inset -5px 0 0 ${th.previewSwatches[2]}`,
                                }}
                              />
                              <span className="truncate">
                                {locale === 'ar' ? th.nameAr : locale === 'fr' ? th.nameFr : th.nameEn}
                              </span>
                            </span>
                            {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>

          {/* Quiet Offline Banner */}
          <AnimatePresence>
            {!isOnline && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden border-b no-print"
                style={{ background: 'rgba(180, 83, 9, 0.08)', borderColor: 'rgba(180, 83, 9, 0.25)' }}
              >
                <div className="px-4 sm:px-7 py-2 text-[12px] font-medium flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <WifiOff className="h-3.5 w-3.5 shrink-0" style={{ color: '#b45309' }} />
                    {locale === 'ar'
                      ? `وضع العمل دون اتصال (Offline) — تُحفظ التعديلات محليًا في قائمة المزامنة (مهلة الترخيص: ${graceDays} يوم).`
                      : `Offline mode — reading local cache & queuing operations (${graceDays}d license grace).`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSimulatedOffline(false)}
                    className="bravo-btn bravo-btn-primary rounded-[6px] px-2.5 py-1 text-[11px]"
                  >
                    {locale === 'ar' ? 'إعادة الاتصال' : 'Reconnect'}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Workspace Canvas */}
          <main
            className={`flex-1 w-full mx-auto ${containerMaxClass} px-4 sm:px-6 lg:px-8 py-6 pb-24 sm:pb-10`}
          >
            {visual.pageTransitions ? (
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSection}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                >
                  {children}
                </motion.div>
              </AnimatePresence>
            ) : (
              <div>{children}</div>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Clean Flat Bottom Bar (<640px) */}
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 h-15 border-t grid grid-cols-5 items-center px-1 no-print"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {mobileTabs.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold min-w-0 cursor-pointer"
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
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold cursor-pointer"
          style={{ color: drawerOpen ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          <MoreHorizontal className="h-[16px] w-[16px]" />
          <span>{tr('more')}</span>
        </button>
      </nav>

      {/* Slide-Out Drawer (Mobile & Tablet) */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex no-print"
            onClick={() => setDrawerOpen(false)}
          >
            <motion.div
              initial={{ x: rtl ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: rtl ? '100%' : '-100%' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-[280px] max-w-[85vw] h-full flex flex-col border-e"
              style={{ background: 'var(--bg-base)', borderColor: 'var(--border-medium)', boxShadow: 'var(--shadow-pop)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-14 flex items-center justify-between px-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-2 font-display font-bold text-sm">
                  <BravoLogo className="h-6 w-6" />
                  <span>BRAVO</span>
                  <CodeTag>2027</CodeTag>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-[6px] p-1.5 hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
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
                    className="bravo-input w-full px-2.5 py-2 text-xs font-semibold"
                  >
                    {availableTenants.map((t) => (
                      <option key={t.slug} value={t.slug}>
                        {t.company_name.slice(0, 26)} ({t.slug})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {renderNavList(false, 'drawer', true)}
              <div className="p-3 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs truncate">
                  <div className="font-semibold truncate">{user?.fullName}</div>
                  <div className="font-code text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {user?.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logoutUser}
                  className="rounded-[6px] p-2 hover:bg-[var(--surface-hover)] cursor-pointer"
                  style={{ color: '#be123c' }}
                  title={tr('logout')}
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Crisp Command Palette (Ctrl+K / ⌘K) */}
      <AnimatePresence>
        {cmdOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[65] flex items-start justify-center bg-black/45 backdrop-blur-[2px] pt-[11vh] px-4 no-print"
            onClick={() => setCmdOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.14 }}
              className="w-full max-w-lg rounded-[12px] border overflow-hidden"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-medium)',
                boxShadow: 'var(--shadow-pop)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 px-4 py-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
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
                  placeholder={locale === 'ar' ? 'ابحث عن قسم أو كود صنف...' : 'Jump to module or filter...'}
                  className="flex-1 bg-transparent text-[13px] outline-none"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setCmdQuery('');
                      setGlobalSearch('');
                    }}
                    className="text-[11px] font-medium px-2 py-0.5 rounded-[5px] cursor-pointer"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                  >
                    {locale === 'ar' ? 'مسح' : 'Clear'}
                  </button>
                )}
                <CodeTag>ESC</CodeTag>
              </div>
              <div className="max-h-[50vh] overflow-y-auto p-1.5">
                {cmdMatches.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setCmdOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-[7px] px-3 py-2 text-[12.5px] font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span style={{ color: 'var(--text-muted)' }}>{item.icon}</span>
                      <span className="truncate">{tr(item.labelKey)}</span>
                      <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        · {locale === 'ar' ? GROUP_LABELS[item.group].ar : GROUP_LABELS[item.group].en}
                      </span>
                    </span>
                    <ArrowUpLeft className="h-3.5 w-3.5 opacity-35 shrink-0" />
                  </button>
                ))}
                {cmdMatches.length === 0 && (
                  <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    {locale === 'ar' ? `تم تطبيق التصفية "${cmdQuery}"` : `Filter "${cmdQuery}" applied`}
                  </div>
                )}
              </div>
              <div
                className="px-4 py-2 border-t flex items-center justify-between text-[10.5px]"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--table-head)', color: 'var(--text-muted)' }}
              >
                <span>{locale === 'ar' ? 'Enter للانتقال السريع' : 'Press Enter to open'}</span>
                <div className="flex items-center gap-1.5">
                  {LUXURY_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      title={th.nameAr}
                      onClick={() => setTheme(th.id)}
                      className="h-4 w-4 rounded-[4px] border cursor-pointer transition-transform hover:scale-110"
                      style={{
                        background: th.previewSwatches[0],
                        borderColor: visual.theme === th.id ? 'var(--text-primary)' : 'var(--border-medium)',
                        boxShadow: `inset -6px 0 0 ${th.previewSwatches[2]}`,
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
