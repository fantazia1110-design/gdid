'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpLeft, ArrowUpRight, ChevronDown } from 'lucide-react';
import { useApp } from './AppContext';
import { BravoLogo } from './ui';
import { Icon3D } from './Icons3D';
import { WORLD_LIST, type IndustrialWorld } from '@/lib/worlds';

interface WorldStat {
  revenue: number;
  cost: number;
  profit: number;
  margin: number;
  formulaCount: number;
  itemCount: number;
  moCount: number;
  activeMoCount: number;
  lowStockCount: number;
  pendingQcCount: number;
  invoiceCount: number;
}

const ROLE_LABELS_AR: Record<string, { ar: string; en: string }> = {
  super_admin: { ar: 'مالك المنصة', en: 'Platform Owner' },
  company_admin: { ar: 'مدير الشركة', en: 'Company Admin' },
  accountant: { ar: 'محاسب مالي', en: 'Accountant' },
  warehouse_keeper: { ar: 'أمين مستودع', en: 'Warehouse Keeper' },
  production_manager: { ar: 'مدير الإنتاج والتصنيع', en: 'Production Manager' },
  purchasing_manager: { ar: 'مدير المشتريات', en: 'Purchasing Manager' },
  sales_manager: { ar: 'مدير المبيعات', en: 'Sales Manager' },
  cashier: { ar: 'كاشير نقطة البيع', en: 'POS Cashier' },
  employee: { ar: 'موظف', en: 'Employee' },
};

const MODULES_PREVIEW_AR = [
  'لوحة القيادة',
  'التركيبات',
  'التكاليف',
  'المخزون',
  'التصنيع',
  'الجودة',
  'المشتريات',
  'المبيعات',
  'نقطة البيع',
  'العملاء والموردون',
  'المحاسبة',
  'التقارير',
  'الأكاديمية',
];

const MODULES_PREVIEW_EN = [
  'Dashboard',
  'Formulations',
  'Costing',
  'Inventory',
  'Manufacturing',
  'QC',
  'Purchasing',
  'Sales',
  'POS',
  'Partners',
  'Accounting',
  'Reports',
  'Academy',
];

export function WorldSelectorScreen() {
  const {
    user,
    license,
    availableTenants,
    switchTenant,
    tenantSwitchCounter,
    enterWorld,
    logoutUser,
    locale,
    setLocale,
    rtl,
    isOnline,
    fmtMoney,
    fmtNum,
    apiFetch,
    tr,
  } = useApp();

  const isAr = locale === 'ar';
  const [hovered, setHovered] = useState<IndustrialWorld | null>(null);
  const [stats, setStats] = useState<Record<string, WorldStat> | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingStats(true);
    apiFetch<{ worldStats?: Record<string, WorldStat>; salesByDept?: { department: string; revenue: number; cost: number; profit: number }[] }>(
      '/api/v1/dashboard?scope=all',
      { cacheKey: `world-hub:${user?.tenantSlug}`, skipWorldScope: true }
    )
      .then((res) => {
        if (!active) return;
        if (res.worldStats) {
          setStats(res.worldStats);
        } else if (res.salesByDept) {
          const map: Record<string, WorldStat> = {};
          for (const w of WORLD_LIST) {
            const s = res.salesByDept.find((x) => x.department === w.id);
            const rev = Number(s?.revenue ?? 0);
            const cost = Number(s?.cost ?? 0);
            const prof = Number(s?.profit ?? 0);
            map[w.id] = {
              revenue: rev,
              cost,
              profit: prof,
              margin: rev > 0 ? Math.round((prof / rev) * 100) : 0,
              formulaCount: 0,
              itemCount: 0,
              moCount: 0,
              activeMoCount: 0,
              lowStockCount: 0,
              pendingQcCount: 0,
              invoiceCount: 0,
            };
          }
          setStats(map);
        }
      })
      .catch(() => {
        // Non-blocking: gateway cards remain fully clickable even if metrics fail
      })
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, tenantSwitchCounter, user?.tenantSlug]);

  const activeGlow = hovered
    ? WORLD_LIST.find((w) => w.id === hovered)?.glow || 'rgba(229,185,76,0.22)'
    : 'rgba(229,185,76,0.14)';

  const displayName = (user?.fullName || '').split('—')[0].trim();
  const roleLabel = ROLE_LABELS_AR[user?.roleCode || ''];
  const roleText = roleLabel ? (isAr ? roleLabel.ar : roleLabel.en) : user?.roleCode || '';
  const mods = isAr ? MODULES_PREVIEW_AR : MODULES_PREVIEW_EN;

  return (
    <div className="relative min-h-screen bravo-ambient overflow-x-hidden flex flex-col">
      {/* Dynamic Ambient Halo reacting to hovered World */}
      <div
        className="pointer-events-none fixed inset-0 transition-all duration-700"
        style={{
          background: `radial-gradient(62% 48% at 50% 18%, ${activeGlow}, transparent 72%)`,
        }}
      />

      {/* Top Executive Bar */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-2xl"
        style={{
          background: 'color-mix(in srgb, var(--bg-surface) 78%, transparent)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand + Tenant */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-lg"
              style={{
                background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 22%, var(--bg-elevated)), var(--bg-surface))',
                borderColor: 'color-mix(in srgb, var(--accent) 36%, transparent)',
              }}
            >
              <BravoLogo className="h-6 w-6" />
            </div>
            <div className="min-w-0 hidden sm:block">
              <div className="text-sm font-extrabold tracking-tight leading-none">
                BRAVO <span className="bravo-text-gradient">ERP 2027</span>
              </div>
              <div className="text-[10px] font-bold mt-1" style={{ color: 'var(--text-muted)' }}>
                {isAr ? 'بوابة العوالم الصناعية الثلاثة' : '3 Industrial Worlds Gateway'}
              </div>
            </div>

            <span className="hidden md:block h-5 w-px mx-1" style={{ background: 'var(--border-medium)' }} />

            {user?.isSuperAdmin && availableTenants.length > 0 ? (
              <div
                className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5"
                style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}
              >
                <Icon3D name="building" className="h-4 w-4" />
                <select
                  value={user.tenantSlug}
                  onChange={(e) => void switchTenant(e.target.value)}
                  className="bg-transparent text-xs font-bold outline-none max-w-[165px] sm:max-w-[210px] truncate cursor-pointer appearance-none pe-1"
                  style={{ color: 'var(--text-primary)' }}
                  aria-label="Active Tenant Database"
                >
                  {availableTenants.map((t) => (
                    <option key={t.slug} value={t.slug} style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>
                      {t.company_name.slice(0, 26)} ({t.slug})
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-3 w-3 opacity-55 shrink-0 pointer-events-none" />
              </div>
            ) : (
              <div
                className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold truncate max-w-[200px]"
                style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}
              >
                <Icon3D name="building" className="h-4 w-4" />
                <span className="truncate">{user?.companyName}</span>
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Online status pill */}
            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-bold"
              style={{
                background: isOnline ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.14)',
                borderColor: isOnline ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.42)',
                color: isOnline ? '#10b981' : '#f59e0b',
              }}
            >
              <Icon3D name={isOnline ? 'online' : 'offline'} className="h-3.5 w-3.5" glow={false} />
              <span>{isOnline ? tr('online') : tr('offline')}</span>
            </span>

            {/* Language switcher */}
            <div
              className="inline-flex items-center rounded-xl border p-0.5 text-[11px] font-extrabold"
              style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}
            >
              {(['ar', 'en', 'fr'] as const).map((lng) => {
                const active = locale === lng;
                return (
                  <button
                    key={lng}
                    type="button"
                    onClick={() => setLocale(lng)}
                    className="rounded-lg px-2 py-1 uppercase transition-colors cursor-pointer"
                    style={{
                      background: active ? 'var(--accent)' : 'transparent',
                      color: active ? 'var(--accent-contrast)' : 'var(--text-muted)',
                    }}
                  >
                    {lng}
                  </button>
                );
              })}
            </div>

            {/* Logout */}
            <button
              type="button"
              onClick={logoutUser}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
            >
              <Icon3D name="logout" className="h-4 w-4" glow={false} />
              <span className="hidden sm:inline">{tr('logout')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-7 sm:py-10 flex flex-col justify-center gap-7 sm:gap-9">
        {/* Welcome Heading */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="text-center max-w-3xl mx-auto space-y-3"
        >
          <div
            className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold"
            style={{
              background: 'color-mix(in srgb, var(--bg-elevated) 82%, transparent)',
              borderColor: 'color-mix(in srgb, var(--accent) 32%, var(--border-subtle))',
            }}
          >
            <Icon3D name="user_role" className="h-4 w-4" glow={false} />
            <span>
              {isAr ? `مرحبًا، ${displayName}` : `Welcome, ${displayName}`}
            </span>
            <span className="opacity-35">·</span>
            <span style={{ color: 'var(--accent-bright)' }}>{roleText}</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {isAr ? (
              <>
                اختر <span className="bravo-text-gradient">عالم التشغيل</span> الصناعي
              </>
            ) : (
              <>
                Choose Your <span className="bravo-text-gradient">Industrial World</span>
              </>
            )}
          </h1>

          <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {isAr
              ? 'ثلاث شاشات مستقلة — عند الدخول إلى أي عالم يتم عرض وتصفية جميع الأقسام والبيانات والحسابات والتقارير الخاصة به فقط.'
              : 'Three isolated environments — entering a world scopes every module, record, ledger, POS terminal, and export exclusively to that division.'}
          </p>
        </motion.div>

        {/* 3 Luxury Dedicated World Screens */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {WORLD_LIST.map((w, idx) => {
            const st = stats?.[w.id];
            const isHov = hovered === w.id;
            const isDim = hovered !== null && !isHov;
            const title = isAr ? w.worldTitleAr : locale === 'fr' ? w.worldTitleFr : w.worldTitleEn;
            const desc = isAr ? w.descAr : w.descEn;
            const tags = isAr ? w.highlightsAr : w.highlightsEn;

            return (
              <motion.article
                key={w.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                onMouseEnter={() => setHovered(w.id)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => enterWorld(w.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    enterWorld(w.id);
                  }
                }}
                className="group relative flex flex-col overflow-hidden rounded-[26px] border cursor-pointer transition-all duration-300 outline-none focus-visible:ring-2"
                style={{
                  background: 'linear-gradient(180deg, color-mix(in srgb, var(--bg-elevated) 88%, transparent), color-mix(in srgb, var(--bg-surface) 96%, transparent))',
                  borderColor: isHov
                    ? `color-mix(in srgb, ${w.hex} 70%, white 10%)`
                    : `color-mix(in srgb, ${w.hex} 26%, var(--border-subtle))`,
                  boxShadow: isHov
                    ? `0 28px 65px -24px ${w.glow}, 0 0 0 1px color-mix(in srgb, ${w.hex} 40%, transparent)`
                    : '0 22px 48px -28px rgba(0,0,0,0.78)',
                  transform: isHov ? 'translateY(-6px)' : undefined,
                  opacity: isDim ? 0.78 : 1,
                }}
              >
                {/* Top specular edge bar */}
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px]"
                  style={{ background: `linear-gradient(90deg, transparent, ${w.hexBright}, ${w.hex}, transparent)` }}
                />

                {/* Studio Hero Photo Stage */}
                <div className="relative h-52 sm:h-56 overflow-hidden bg-black">
                  <img
                    src={w.img}
                    alt={title}
                    className="h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                  {/* Rich gradient scrim for crisp contrast */}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(180deg, rgba(6,8,13,0.45) 0%, rgba(6,8,13,0.12) 45%, rgba(9,12,19,0.94) 100%)',
                    }}
                  />
                  <div
                    className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                    style={{
                      background: `radial-gradient(circle at 50% 85%, ${w.glow}, transparent 68%)`,
                    }}
                  />

                  {/* Top Row Badges */}
                  <div className="absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-2">
                    <span
                      className="font-num inline-flex items-center gap-1.5 rounded-full border bg-black/55 backdrop-blur-md px-3 py-1 text-[11px] font-extrabold text-white"
                      style={{ borderColor: `color-mix(in srgb, ${w.hex} 52%, transparent)` }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: w.hex, boxShadow: `0 0 8px ${w.hex}` }}
                      />
                      <span>{isAr ? `شاشة ${w.num}` : `SCREEN ${w.num}`}</span>
                    </span>

                    <span
                      className="font-num rounded-full border bg-black/55 backdrop-blur-md px-2.5 py-1 text-[10px] font-extrabold tracking-wider"
                      style={{ borderColor: 'rgba(255,255,255,0.18)', color: w.hexBright }}
                    >
                      {w.costCenter}
                    </span>
                  </div>

                  {/* Floating 3D Icon + Title over bottom of photo */}
                  <div className="absolute inset-x-5 bottom-4 z-10 flex items-end gap-3.5">
                    <div
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border backdrop-blur-xl shadow-2xl transition-transform duration-300 group-hover:scale-105"
                      style={{
                        background: `linear-gradient(145deg, color-mix(in srgb, ${w.hex} 28%, rgba(10,14,22,0.88)), rgba(10,14,22,0.92))`,
                        borderColor: `color-mix(in srgb, ${w.hex} 62%, white 10%)`,
                        boxShadow: `0 12px 28px -8px ${w.glow}`,
                      }}
                    >
                      <Icon3D name={w.icon} className="h-9 w-9" />
                    </div>
                    <div className="min-w-0 pb-0.5">
                      <div
                        className="font-num text-[10px] font-extrabold uppercase tracking-[0.14em]"
                        style={{ color: w.hexBright }}
                      >
                        {isAr ? w.tagAr : w.tagEn}
                      </div>
                      <h2 className="text-xl sm:text-[22px] font-extrabold text-white tracking-tight leading-tight mt-0.5">
                        {title}
                      </h2>
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex-1 flex flex-col justify-between p-5 sm:p-6 gap-5">
                  <div className="space-y-4">
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {desc}
                    </p>

                    {/* Highlight pills */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold"
                          style={{
                            background: `color-mix(in srgb, ${w.hex} 10%, transparent)`,
                            borderColor: `color-mix(in srgb, ${w.hex} 28%, transparent)`,
                            color: w.hexBright,
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    {/* Live Isolated Telemetry 2x2 */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div
                        className="rounded-2xl border p-3"
                        style={{ background: 'color-mix(in srgb, var(--bg-surface) 80%, transparent)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'مبيعات القسم' : 'Division Sales'}
                        </div>
                        <div className="font-num text-sm font-extrabold mt-1 truncate">
                          {loadingStats && !st ? '—' : fmtMoney(st?.revenue ?? 0, undefined, 0)}
                        </div>
                      </div>

                      <div
                        className="rounded-2xl border p-3"
                        style={{ background: 'color-mix(in srgb, var(--bg-surface) 80%, transparent)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          <span>{isAr ? 'صافي الربح' : 'Net Profit'}</span>
                          {st && st.revenue > 0 && (
                            <span className="font-num text-emerald-400 font-extrabold">{st.margin}%</span>
                          )}
                        </div>
                        <div className="font-num text-sm font-extrabold text-emerald-400 mt-1 truncate">
                          {loadingStats && !st ? '—' : fmtMoney(st?.profit ?? 0, undefined, 0)}
                        </div>
                      </div>

                      <div
                        className="rounded-2xl border p-3 flex items-center justify-between gap-2"
                        style={{ background: 'color-mix(in srgb, var(--bg-surface) 80%, transparent)', borderColor: 'var(--border-subtle)' }}
                      >
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'أصناف · تركيبات' : 'Items · Formulas'}
                        </span>
                        <span className="font-num text-xs font-extrabold whitespace-nowrap">
                          {st ? `${fmtNum(st.itemCount, 0)} · ${fmtNum(st.formulaCount, 0)}` : '—'}
                        </span>
                      </div>

                      <div
                        className="rounded-2xl border p-3 flex items-center justify-between gap-2"
                        style={{ background: 'color-mix(in srgb, var(--bg-surface) 80%, transparent)', borderColor: 'var(--border-subtle)' }}
                      >
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'تصنيع · فواتير' : 'MOs · Invoices'}
                        </span>
                        <span className="font-num text-xs font-extrabold whitespace-nowrap">
                          {st ? `${fmtNum(st.moCount, 0)} · ${fmtNum(st.invoiceCount, 0)}` : '—'}
                        </span>
                      </div>
                    </div>

                    {/* Alert micro strip if any */}
                    {st && (st.lowStockCount > 0 || st.pendingQcCount > 0) && (
                      <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
                        {st.lowStockCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-amber-300 font-num">
                            <Icon3D name="alert" className="h-3.5 w-3.5" glow={false} />
                            {isAr ? `${st.lowStockCount} نقص مخزون` : `${st.lowStockCount} low stock`}
                          </span>
                        )}
                        {st.pendingQcCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-purple-400/30 bg-purple-500/12 px-2 py-0.5 text-purple-200 font-num">
                            <Icon3D name="qc" className="h-3.5 w-3.5" glow={false} />
                            {isAr ? `${st.pendingQcCount} فحص جودة معلّق` : `${st.pendingQcCount} pending QC`}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Included Modules Scope Note */}
                    <div
                      className="rounded-xl border px-3 py-2 text-[10px] leading-relaxed"
                      style={{
                        background: 'color-mix(in srgb, var(--bg-elevated) 55%, transparent)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <span className="font-extrabold" style={{ color: w.hexBright }}>
                        {isAr ? 'يشمل كل الأقسام مخصصة لهذا العالم فقط: ' : 'All modules scoped exclusively: '}
                      </span>
                      {mods.join(' · ')}
                    </div>
                  </div>

                  {/* Primary Action CTA */}
                  <div
                    className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 font-extrabold text-sm shadow-lg transition-all duration-300 group-hover:brightness-110"
                    style={{
                      background: w.gradient,
                      color: w.contrast,
                      boxShadow: `0 12px 28px -12px ${w.glow}`,
                    }}
                  >
                    <span>
                      {isAr ? `الدخول إلى ${w.worldTitleAr}` : `Enter ${w.worldTitleEn}`}
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/15 transition-transform duration-300 group-hover:scale-110">
                      {rtl ? <ArrowUpLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* Bottom Security & Switch Tip Strip */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {license && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 font-bold text-emerald-300">
              <Icon3D name="shield" className="h-3.5 w-3.5" glow={false} />
              <span>{isAr ? 'ترخيص موثّق Ed25519' : 'Ed25519 Verified'}</span>
              <span className="opacity-40">·</span>
              <span className="font-num">
                {license.verification.daysUntilGraceExpiry} {isAr ? 'يوم Offline' : 'd offline'}
              </span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1" style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-pill)' }}>
            <Icon3D name="database" className="h-3.5 w-3.5" glow={false} />
            <span>
              {isAr
                ? 'يمكنك التبديل بين الشاشات الثلاث في أي وقت من الشريط العلوي أو القائمة الجانبية'
                : 'Switch between the 3 worlds anytime from the top bar or sidebar'}
            </span>
          </span>
        </div>
      </main>
    </div>
  );
}
