'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { useApp } from './AppContext';
import { BravoLogo, BravoSelect, FullFrameImage } from './ui';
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

const ROLE_LABELS: Record<string, { ar: string; en: string }> = {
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

const WORLD_SUBTITLE_AR: Record<IndustrialWorld, string> = {
  detergents: 'العناية المنزلية والصناعية',
  cosmetics: 'العناية بالبشرة والتجميل',
  perfumes: 'العطور الفاخرة والزيوت العطرية',
};

const WORLD_SUBTITLE_EN: Record<IndustrialWorld, string> = {
  detergents: 'Home & Industrial Care',
  cosmetics: 'Skincare & Beauty Atelier',
  perfumes: 'Fine Perfumery & Extracts',
};

export function WorldSelectorScreen() {
  const {
    user,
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
    visual,
    setTheme,
    tr,
  } = useApp();

  const isAr = locale === 'ar';
  const isLight = visual.theme === 'light_professional';
  const [hovered, setHovered] = useState<IndustrialWorld | null>(null);
  const [stats, setStats] = useState<Record<string, WorldStat> | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingStats(true);
    apiFetch<{
      worldStats?: Record<string, WorldStat>;
      salesByDept?: { department: string; revenue: number; cost: number; profit: number }[];
    }>('/api/v1/dashboard?scope=all', { skipWorldScope: true })
      .then((res) => {
        if (!active) return;
        if (res?.worldStats) {
          setStats(res.worldStats);
        } else if (res?.salesByDept) {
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
        // Cards stay immediately interactive even if telemetry is unavailable
      })
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, tenantSwitchCounter, user?.tenantSlug]);

  const activeGlow = hovered
    ? WORLD_LIST.find((w) => w.id === hovered)?.glow || 'rgba(229,185,76,0.18)'
    : 'rgba(229,185,76,0.10)';

  const displayName = (user?.fullName || '').split('—')[0].trim();
  const roleLabel = ROLE_LABELS[user?.roleCode || ''];
  const roleText = roleLabel ? (isAr ? roleLabel.ar : roleLabel.en) : user?.roleCode || '';

  return (
    <div className="relative min-h-screen bravo-ambient overflow-x-hidden flex flex-col">
      {/* Subtle Ambient Halo synced to hovered world */}
      <div
        className="pointer-events-none fixed inset-0 transition-all duration-700"
        style={{
          background: `radial-gradient(58% 42% at 50% 14%, ${activeGlow}, transparent 72%)`,
        }}
      />

      {/* Minimal Executive Top Bar */}
      <header
        className="sticky top-0 z-30 border-b transform-gpu pt-[env(safe-area-inset-top)]"
        style={{
          background: 'var(--bg-glass-strong)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto max-w-[1440px] h-14 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          {/* Start: Brand + Company */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 shrink-0">
              <div
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <BravoLogo className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              </div>
              <div dir="ltr" className="hidden sm:flex items-center gap-1 text-sm font-extrabold tracking-tight">
                <span>BRAVO</span>
                <span style={{ color: 'var(--accent)' }}>ERP</span>
              </div>
            </div>

            <span className="hidden sm:block h-4 w-px shrink-0" style={{ background: 'var(--border-subtle)' }} />

            {user?.isSuperAdmin && availableTenants.length > 1 ? (
              <BravoSelect
                variant="ghost"
                value={user.tenantSlug}
                onValueChange={(slug) => void switchTenant(slug)}
                prefixIcon={<Icon3D name="building" className="h-3.5 w-3.5" glow={false} />}
                className="h-8 sm:h-9 px-2 sm:px-2.5 text-[11px] sm:text-xs font-bold max-w-[130px] min-[420px]:max-w-[170px] sm:max-w-[230px]"
                menuMinWidth={240}
                aria-label="Active Company"
                options={availableTenants.map((t) => ({
                  value: t.slug,
                  label: t.company_name,
                  hint: t.slug,
                }))}
              />
            ) : (
              <span
                className="text-[11px] sm:text-xs font-extrabold truncate max-w-[120px] min-[420px]:max-w-[170px] sm:max-w-[240px]"
                style={{ color: 'var(--text-primary)' }}
              >
                {user?.companyName}
              </span>
            )}
          </div>

          {/* End: Theme + Language + Logout (solid opaque pills, fit 360px cleanly) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {!isOnline && (
              <span
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-2.5 h-8 sm:h-9 text-[11px] font-extrabold text-white"
                style={{ background: '#b45309', borderColor: '#92400e' }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                <span>{tr('offline')}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setTheme(isLight ? 'dark_luxury' : 'light_professional')}
              className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1 sm:gap-1.5 rounded-xl h-8 sm:h-9 px-2 sm:px-2.5 text-[10.5px] sm:text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
              title={isAr ? 'تبديل الوضع الليلي والنهاري' : 'Toggle day/night theme'}
            >
              <Icon3D name="palette" size="xs" glow={false} />
              <span className="sm:hidden">{isLight ? (isAr ? 'ليلي' : 'Dark') : (isAr ? 'نهاري' : 'Light')}</span>
              <span className="hidden sm:inline">{isLight ? (isAr ? 'الوضع الليلي' : 'Dark') : (isAr ? 'الوضع النهاري' : 'Light')}</span>
            </button>

            <button
              type="button"
              onClick={() => setLocale(locale === 'ar' ? 'en' : locale === 'en' ? 'fr' : 'ar')}
              className="bravo-btn bravo-btn-ghost rounded-xl h-8 sm:h-9 px-2 sm:px-2.5 text-[10.5px] sm:text-[11px] font-extrabold whitespace-nowrap"
              title="AR / EN / FR"
            >
              <span className="min-[420px]:hidden">{locale === 'ar' ? 'ع' : locale.toUpperCase()}</span>
              <span className="hidden min-[420px]:inline">{locale === 'ar' ? 'عربي' : locale === 'en' ? 'English' : 'Français'}</span>
            </button>

            <button
              type="button"
              onClick={logoutUser}
              className="bravo-btn inline-flex items-center gap-1.5 rounded-xl border h-8 px-3 text-xs font-extrabold text-white hover:brightness-110 transition-all cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)',
                borderColor: '#9f1239',
                color: '#ffffff',
              }}
              title={tr('logout')}
            >
              <Icon3D name="logout" className="h-3.5 w-3.5" glow={false} />
              <span>{tr('logout')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Stage */}
      <main className="relative z-10 flex-1 mx-auto w-full max-w-[1380px] px-5 sm:px-8 py-8 sm:py-10 flex flex-col justify-center gap-8">
        {/* Clean, Uncluttered Welcome Header */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="text-center max-w-2xl mx-auto space-y-2.5"
        >
          <p className="text-xs font-bold flex items-center justify-center gap-2" style={{ color: 'var(--text-secondary)' }}>
            <span>{isAr ? `مرحبًا، ${displayName}` : `Welcome, ${displayName}`}</span>
            <span className="opacity-35">·</span>
            <span style={{ color: 'var(--accent-bright)' }}>{roleText}</span>
          </p>

          <h1 className="text-2xl sm:text-[34px] font-extrabold tracking-tight leading-tight">
            {isAr ? (
              <>
                اختر <span className="bravo-text-gradient">القسم الرئيسي</span>
              </>
            ) : (
              <>
                Choose Your <span className="bravo-text-gradient">Main Department</span>
              </>
            )}
          </h1>

          <p className="text-xs sm:text-[13.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {isAr
              ? 'كل قسم يعمل بشكل مستقل بالكامل بتركيباته ومخزونه ومبيعاته وحساباته وتقاريره.'
              : 'Each department operates independently with its own formulations, inventory, sales, accounting, and reports.'}
          </p>
        </motion.div>

        {/* 3 Harmonious Studio World Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {WORLD_LIST.map((w, idx) => {
            const st = stats?.[w.id];
            const isHov = hovered === w.id;
            const isDim = hovered !== null && !isHov;
            const title = isAr ? w.worldTitleAr : locale === 'fr' ? w.worldTitleFr : w.worldTitleEn;
            const subtitle = isAr ? WORLD_SUBTITLE_AR[w.id] : WORLD_SUBTITLE_EN[w.id];
            const desc = isAr ? w.descAr : w.descEn;
            const alertText = st
              ? st.lowStockCount > 0
                ? isAr
                  ? `${fmtNum(st.lowStockCount, 0)} نقص مخزون`
                  : `${fmtNum(st.lowStockCount, 0)} low stock`
                : st.pendingQcCount > 0
                  ? isAr
                    ? `${fmtNum(st.pendingQcCount, 0)} فحص جودة`
                    : `${fmtNum(st.pendingQcCount, 0)} pending QC`
                  : null
              : null;

            const counters = [
              { key: 'items', label: isAr ? 'الأصناف' : 'Items', value: st ? fmtNum(st.itemCount, 0) : null },
              { key: 'formulas', label: isAr ? 'التركيبات' : 'Formulas', value: st ? fmtNum(st.formulaCount, 0) : null },
              { key: 'mos', label: isAr ? 'التصنيع' : 'MOs', value: st ? fmtNum(st.moCount, 0) : null },
              { key: 'invoices', label: isAr ? 'الفواتير' : 'Invoices', value: st ? fmtNum(st.invoiceCount, 0) : null },
            ];

            return (
              <motion.article
                key={w.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: idx * 0.07, ease: [0.22, 1, 0.36, 1] }}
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
                className="group relative flex flex-col overflow-hidden rounded-[24px] border cursor-pointer transition-all duration-300 outline-none focus-visible:ring-2"
                style={{
                  background: isLight
                    ? '#ffffff'
                    : 'linear-gradient(180deg, var(--bg-elevated) 0%, var(--bg-surface) 100%)',
                  borderColor: isHov
                    ? w.hex
                    : isLight
                      ? `color-mix(in srgb, ${w.hex} 34%, #cbd5e1)`
                      : `color-mix(in srgb, ${w.hex} 28%, var(--border-medium))`,
                  boxShadow: isHov
                    ? isLight
                      ? `0 22px 44px -20px color-mix(in srgb, ${w.hex} 40%, rgba(15,23,42,0.22)), 0 0 0 1.5px ${w.hex}`
                      : `0 28px 60px -24px ${w.glow}, 0 0 0 1px color-mix(in srgb, ${w.hex} 36%, transparent)`
                    : isLight
                      ? '0 10px 28px -16px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.06)'
                      : '0 20px 44px -26px rgba(0, 0, 0, 0.72)',
                  transform: isHov ? 'translateY(-5px)' : undefined,
                  opacity: isDim ? 0.8 : 1,
                }}
              >
                {/* Top subtle specular highlight in world color */}
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px]"
                  style={{ background: `linear-gradient(90deg, transparent, ${w.hexBright}, transparent)` }}
                />

                {/* Full-Frame Uncropped Studio Photo Stage (exact 11:6 / 1408x768) */}
                <div className="relative aspect-[11/6] w-full overflow-hidden border-b border-white/10 bg-[#06080d]">
                  <FullFrameImage
                    src={w.img}
                    alt={title}
                    loading="eager"
                    className="h-full w-full"
                    imgClassName="pointer-events-none"
                  />
                  {/* Whisper-light top edge scrim only — keeps 100% of bottles/caps/base unobstructed */}
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-14 z-10"
                    style={{
                      background: 'linear-gradient(180deg, rgba(6,8,13,0.48) 0%, rgba(6,8,13,0) 100%)',
                    }}
                  />

                  {/* Minimal Top Photo Row — Solid Full-Color Pills */}
                  <div className="absolute inset-x-3.5 top-3 z-20 flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-3 py-1 text-[11px] font-extrabold text-white shadow-md"
                      style={{ background: w.gradient }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      <span>{isAr ? 'شاشة' : 'Screen'}</span>
                      <span className="font-num font-black">{w.num}</span>
                    </span>

                    {alertText && (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/45 px-2.5 py-1 text-[10.5px] font-extrabold text-white shadow-md"
                        style={{ background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        <span>{alertText}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Calm, Balanced Card Body with World 3D Icon & Title below full photo */}
                <div className="flex-1 flex flex-col justify-between p-5 gap-4">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="bravo-icon-tile-3d h-12 w-12 rounded-2xl border-white/30 transition-transform duration-300 group-hover:scale-105"
                      style={{
                        background: w.gradient,
                      }}
                    >
                      <Icon3D name={w.icon} size="xl" />
                    </div>
                    <div className="min-w-0">
                      <h2
                        className="text-xl font-extrabold leading-snug"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {title}
                      </h2>
                      <p
                        className="text-xs font-bold truncate mt-0.5"
                        style={{ color: isLight ? w.hexDeep : w.hexBright }}
                      >
                        {subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-4">
                    {/* Fixed 2-line calm description for uniform card alignment */}
                    <p
                      className="text-[12.5px] leading-relaxed line-clamp-2 min-h-[2.6rem]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {desc}
                    </p>

                    {/* Row 1: Two Solid Full-Color Executive Financial Blocks */}
                    <div className="grid grid-cols-2 gap-3">
                      {/* Sales — Full-color solid world gradient */}
                      <div
                        className="rounded-2xl border border-white/20 p-3.5 space-y-2 text-white shadow-sm"
                        style={{
                          background:
                            w.id === 'detergents'
                              ? 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 52%, #075985 100%)'
                              : w.id === 'perfumes'
                                ? 'linear-gradient(135deg, #c2831a 0%, #925d0b 52%, #6b3f06 100%)'
                                : 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 52%, #4c1d95 100%)',
                          boxShadow: '0 10px 22px -14px rgba(2, 6, 23, 0.7), inset 0 1px 0 rgba(255,255,255,0.22)',
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <Icon3D name="revenue" className="h-4 w-4 shrink-0" glow={false} />
                          <span className="text-[11.5px] font-bold truncate text-white/95">
                            {isAr ? 'المبيعات' : 'Sales'}
                          </span>
                        </div>

                        {loadingStats && !st ? (
                          <div className="h-6 w-24 rounded-md animate-pulse bg-white/25" />
                        ) : (
                          <div className="font-num text-[17px] xl:text-[19px] font-black tracking-tight leading-none whitespace-nowrap text-white">
                            {fmtMoney(st?.revenue ?? 0, undefined, 0)}
                          </div>
                        )}

                        <div className="text-[10.5px] font-semibold flex items-center justify-between gap-1 pt-1.5 border-t border-white/20 text-white/90">
                          <span>{isAr ? 'التكلفة' : 'Cost'}</span>
                          <span className="font-num font-bold text-white">
                            {loadingStats && !st ? '—' : fmtMoney(st?.cost ?? 0, undefined, 0)}
                          </span>
                        </div>
                      </div>

                      {/* Profit — Full-color solid emerald gradient */}
                      <div
                        className="rounded-2xl border border-white/20 p-3.5 space-y-2 text-white shadow-sm"
                        style={{
                          background: 'linear-gradient(135deg, #059669 0%, #047857 52%, #065f46 100%)',
                          boxShadow: '0 10px 22px -14px #065f46, inset 0 1px 0 rgba(255,255,255,0.22)',
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <Icon3D name="profit" className="h-4 w-4 shrink-0" glow={false} />
                          <span className="text-[11.5px] font-bold truncate text-white/95">
                            {isAr ? 'صافي الربح' : 'Profit'}
                          </span>
                        </div>

                        {loadingStats && !st ? (
                          <div className="h-6 w-24 rounded-md animate-pulse bg-white/25" />
                        ) : (
                          <div className="font-num text-[17px] xl:text-[19px] font-black tracking-tight leading-none whitespace-nowrap text-white">
                            {fmtMoney(st?.profit ?? 0, undefined, 0)}
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-1.5 border-t border-white/20">
                          <span className="inline-flex items-center gap-1 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold leading-none bg-black/25 text-white border border-white/20">
                            <span>{isAr ? 'هامش' : 'Margin'}</span>
                            <span className="font-num">{st?.margin ?? 0}%</span>
                          </span>
                          <div className="h-1.5 flex-1 rounded-full overflow-hidden min-w-[18px] bg-black/25">
                            <div
                              className="h-full rounded-full transition-all duration-700 bg-white"
                              style={{
                                width: `${Math.min(100, Math.max(0, st?.margin ?? 0))}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Solid Crisp 4-Column Operational Strip */}
                    <div
                      className="grid grid-cols-4 rounded-2xl border overflow-hidden"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: 'var(--border-medium)',
                        boxShadow: `inset 0 2.5px 0 ${w.hex}`,
                      }}
                    >
                      {counters.map((c, cIdx) => (
                        <div
                          key={c.key}
                          className="py-3 px-1.5 flex flex-col items-center justify-center text-center gap-1"
                          style={
                            cIdx > 0
                              ? { borderInlineStart: '1px solid var(--border-subtle)' }
                              : undefined
                          }
                        >
                          {loadingStats && c.value === null ? (
                            <div className="h-5 w-6 rounded animate-pulse bg-white/15" />
                          ) : (
                            <span
                              className="font-num text-[17px] font-black leading-none"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {c.value ?? '0'}
                            </span>
                          )}
                          <span
                            className="text-[11px] font-bold leading-tight whitespace-nowrap"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {c.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Clean Full-Width Signature CTA */}
                  <div
                    className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 font-extrabold text-[13.5px] transition-all duration-300 group-hover:brightness-110"
                    style={{
                      background: w.gradient,
                      color: w.contrast,
                      boxShadow: `0 12px 26px -14px ${w.glow}`,
                    }}
                  >
                    <span>
                      {isAr ? `الدخول إلى ${w.worldTitleAr}` : `Enter ${w.worldTitleEn}`}
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/15 transition-transform duration-300 group-hover:scale-110">
                      {rtl ? <Icon3D name="arrow_go" size="sm" glow={false} /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* Quiet Single-Line Hint (no boxed bubble clutter) */}
        <p className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          {isAr
            ? 'يمكنك التبديل بين الأقسام الرئيسية الثلاثة في أي وقت من الشريط العلوي داخل النظام.'
            : 'Switch between the three worlds anytime from the top bar.'}
        </p>
      </main>
    </div>
  );
}
