'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { useApp } from './AppContext';
import { BravoLogo, FullFrameImage } from './ui';
import { Icon3D } from './Icons3D';
import { LanguageSwitcher3D } from './LanguageSwitcher3D';
import { WORLD_LIST, type IndustrialWorld } from '@/lib/worlds';

interface WorldStat {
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
    tenantSwitchCounter,
    enterWorld,
    logoutUser,
    locale,
    rtl,
    isOnline,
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
    }>('/api/v1/dashboard?scope=all', { skipWorldScope: true })
      .then((res) => {
        if (!active) return;
        if (res?.worldStats) {
          setStats(res.worldStats);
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

            <span
              className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold truncate max-w-[160px] min-[420px]:max-w-[210px] sm:max-w-[280px]"
              style={{ color: 'var(--text-primary)' }}
            >
              <Icon3D name="building" className="h-3.5 w-3.5 shrink-0" glow={false} />
              <span className="truncate">{user?.companyName}</span>
            </span>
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

            <LanguageSwitcher3D compact />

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

                {/* Full-Bleed Responsive Studio Photo Stage */}
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/10">
                  <FullFrameImage
                    src={w.img}
                    alt={title}
                    objectPosition={
                      w.id === 'cosmetics'
                        ? 'center 24%'
                        : w.id === 'detergents'
                          ? 'center 64%'
                          : 'center 50%'
                    }
                    loading="eager"
                    className="absolute inset-0 h-full w-full"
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

                    {/* Solid Crisp 4-Column Operational Strip */}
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
            ? 'يمكنك الرجوع إلى القائمة الرئيسية أو التبديل بين الأقسام في أي وقت من القائمة الجانبية أو الشريط العلوي.'
            : 'Return to the main menu or switch departments anytime from the sidebar or top bar.'}
        </p>
      </main>
    </div>
  );
}
