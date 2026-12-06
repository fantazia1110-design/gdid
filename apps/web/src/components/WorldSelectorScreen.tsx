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
    tr,
  } = useApp();

  const isAr = locale === 'ar';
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
        className="sticky top-0 z-30 border-b backdrop-blur-2xl"
        style={{
          background: 'color-mix(in srgb, var(--bg-surface) 80%, transparent)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto max-w-[1380px] h-16 px-5 sm:px-8 flex items-center justify-between gap-4">
          {/* Start: Brand + Company */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl border"
                style={{
                  background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 18%, var(--bg-elevated)), var(--bg-surface))',
                  borderColor: 'var(--border-medium)',
                }}
              >
                <BravoLogo className="h-5 w-5" />
              </div>
              <div dir="ltr" className="hidden sm:flex items-center gap-1.5 text-[15px] font-extrabold tracking-tight">
                <span>BRAVO</span>
                <span style={{ color: 'var(--accent)' }}>ERP</span>
              </div>
            </div>

            <span className="hidden sm:block h-4 w-px" style={{ background: 'var(--border-medium)' }} />

            {user?.isSuperAdmin && availableTenants.length > 1 ? (
              <div
                className="inline-flex items-center gap-2 rounded-xl border h-9 px-3"
                style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}
              >
                <Icon3D name="building" className="h-4 w-4 shrink-0" glow={false} />
                <select
                  value={user.tenantSlug}
                  onChange={(e) => void switchTenant(e.target.value)}
                  className="bg-transparent text-xs font-bold outline-none max-w-[170px] sm:max-w-[230px] truncate cursor-pointer appearance-none pe-1"
                  style={{ color: 'var(--text-primary)' }}
                  aria-label="Active Company"
                >
                  {availableTenants.map((t) => (
                    <option key={t.slug} value={t.slug} style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>
                      {t.company_name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-3.5 w-3.5 opacity-55 shrink-0 pointer-events-none" />
              </div>
            ) : (
              <div
                className="inline-flex items-center gap-2 text-xs font-bold truncate max-w-[220px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Icon3D name="building" className="h-4 w-4 shrink-0" glow={false} />
                <span className="truncate">{user?.companyName}</span>
              </div>
            )}
          </div>

          {/* End: Language + Logout (offline badge shown only if offline) */}
          <div className="flex items-center gap-2.5 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/12 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <span>{tr('offline')}</span>
              </span>
            )}

            <div
              className="inline-flex items-center rounded-xl border h-9 p-1 text-[11px] font-extrabold"
              style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}
            >
              {(['ar', 'en', 'fr'] as const).map((lng) => {
                const active = locale === lng;
                return (
                  <button
                    key={lng}
                    type="button"
                    onClick={() => setLocale(lng)}
                    className="rounded-lg px-2.5 h-full uppercase transition-colors cursor-pointer"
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

            <button
              type="button"
              onClick={logoutUser}
              className="inline-flex items-center gap-1.5 rounded-xl border h-9 px-3 text-xs font-bold text-rose-300 border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/18 transition-colors cursor-pointer"
            >
              <Icon3D name="logout" className="h-4 w-4" glow={false} />
              <span className="hidden sm:inline">{tr('logout')}</span>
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
                اختر <span className="bravo-text-gradient">عالم التشغيل</span> الصناعي
              </>
            ) : (
              <>
                Choose Your <span className="bravo-text-gradient">Industrial World</span>
              </>
            )}
          </h1>

          <p className="text-xs sm:text-[13.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {isAr
              ? 'كل شاشة معزولة بالكامل بجميع أقسامها وتركيباتها ومخزونها وحساباتها وتقاريرها.'
              : 'Each workspace is completely isolated with its own modules, inventory, ledgers, and reports.'}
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
                  background: 'linear-gradient(180deg, color-mix(in srgb, var(--bg-elevated) 92%, transparent), color-mix(in srgb, var(--bg-surface) 98%, transparent))',
                  borderColor: isHov
                    ? `color-mix(in srgb, ${w.hex} 68%, white 10%)`
                    : `color-mix(in srgb, ${w.hex} 24%, var(--border-subtle))`,
                  boxShadow: isHov
                    ? `0 28px 60px -24px ${w.glow}, 0 0 0 1px color-mix(in srgb, ${w.hex} 36%, transparent)`
                    : '0 20px 44px -26px rgba(0,0,0,0.72)',
                  transform: isHov ? 'translateY(-5px)' : undefined,
                  opacity: isDim ? 0.78 : 1,
                }}
              >
                {/* Top subtle specular highlight in world color */}
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px]"
                  style={{ background: `linear-gradient(90deg, transparent, ${w.hexBright}, transparent)` }}
                />

                {/* Studio Photo Stage */}
                <div className="relative h-56 overflow-hidden bg-black">
                  <img
                    src={w.img}
                    alt={title}
                    className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03] [backface-visibility:hidden] select-none pointer-events-none"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(180deg, rgba(6,8,13,0.42) 0%, rgba(6,8,13,0.10) 44%, rgba(8,11,18,0.95) 100%)',
                    }}
                  />

                  {/* Minimal Top Photo Row */}
                  <div className="absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full border bg-black/55 backdrop-blur-md px-3 py-1 text-[11px] font-bold text-white"
                      style={{ borderColor: `color-mix(in srgb, ${w.hex} 48%, transparent)` }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: w.hex, boxShadow: `0 0 8px ${w.hex}` }}
                      />
                      <span>{isAr ? 'شاشة' : 'Screen'}</span>
                      <span className="font-num font-extrabold">{w.num}</span>
                    </span>

                    {alertText && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/60 backdrop-blur-md px-2.5 py-1 text-[10.5px] font-bold text-amber-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                        <span>{alertText}</span>
                      </span>
                    )}
                  </div>

                  {/* World Icon & Title */}
                  <div className="absolute inset-x-5 bottom-4 z-10 flex items-center gap-3.5">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border backdrop-blur-xl shadow-xl transition-transform duration-300 group-hover:scale-105"
                      style={{
                        background: `linear-gradient(145deg, color-mix(in srgb, ${w.hex} 26%, rgba(10,14,22,0.88)), rgba(10,14,22,0.94))`,
                        borderColor: `color-mix(in srgb, ${w.hex} 58%, white 8%)`,
                        boxShadow: `0 10px 24px -10px ${w.glow}`,
                      }}
                    >
                      <Icon3D name={w.icon} className="h-7 w-7" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-xl font-extrabold text-white tracking-tight leading-snug">
                        {title}
                      </h2>
                      <p className="text-xs font-semibold truncate mt-0.5" style={{ color: w.hexBright }}>
                        {subtitle}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Calm, Balanced Card Body */}
                <div className="flex-1 flex flex-col justify-between p-5 gap-5">
                  <div className="space-y-4">
                    {/* Fixed 2-line calm description for uniform card alignment */}
                    <p
                      className="text-[12.5px] leading-relaxed line-clamp-2 min-h-[2.6rem]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {desc}
                    </p>

                    {/* Row 1: Two Harmonized Financial Blocks */}
                    <div className="grid grid-cols-2 gap-3">
                      {/* Sales — Tinted strictly in the world's signature color */}
                      <div
                        className="rounded-2xl border p-3.5 space-y-2"
                        style={{
                          background: `linear-gradient(160deg, color-mix(in srgb, ${w.hex} 14%, var(--bg-elevated)), color-mix(in srgb, ${w.hex} 4%, var(--bg-surface)))`,
                          borderColor: `color-mix(in srgb, ${w.hex} 32%, transparent)`,
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <Icon3D name="revenue" className="h-4 w-4 shrink-0" glow={false} />
                          <span
                            className="text-[11.5px] font-bold truncate"
                            style={{ color: `color-mix(in srgb, ${w.hexBright} 85%, var(--text-primary))` }}
                          >
                            {isAr ? 'المبيعات' : 'Sales'}
                          </span>
                        </div>

                        {loadingStats && !st ? (
                          <div className="h-6 w-24 rounded-md animate-pulse bg-white/10" />
                        ) : (
                          <div
                            className="font-num text-[17px] xl:text-[19px] font-black tracking-tight leading-none whitespace-nowrap"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {fmtMoney(st?.revenue ?? 0, undefined, 0)}
                          </div>
                        )}

                        <div className="text-[10.5px] font-medium flex items-center justify-between gap-1 pt-1" style={{ color: 'var(--text-muted)' }}>
                          <span>{isAr ? 'التكلفة' : 'Cost'}</span>
                          <span className="font-num font-bold" style={{ color: 'var(--text-secondary)' }}>
                            {loadingStats && !st ? '—' : fmtMoney(st?.cost ?? 0, undefined, 0)}
                          </span>
                        </div>
                      </div>

                      {/* Profit — Calm Emerald accent + separated margin pill */}
                      <div
                        className="rounded-2xl border p-3.5 space-y-2"
                        style={{
                          background: 'linear-gradient(160deg, color-mix(in srgb, #10b981 14%, var(--bg-elevated)), color-mix(in srgb, #10b981 4%, var(--bg-surface)))',
                          borderColor: 'color-mix(in srgb, #10b981 34%, transparent)',
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <Icon3D name="profit" className="h-4 w-4 shrink-0" glow={false} />
                          <span
                            className="text-[11.5px] font-bold truncate"
                            style={{ color: 'color-mix(in srgb, #6ee7b7 85%, var(--text-primary))' }}
                          >
                            {isAr ? 'صافي الربح' : 'Profit'}
                          </span>
                        </div>

                        {loadingStats && !st ? (
                          <div className="h-6 w-24 rounded-md animate-pulse bg-emerald-400/15" />
                        ) : (
                          <div
                            className="font-num text-[17px] xl:text-[19px] font-black tracking-tight leading-none whitespace-nowrap"
                            style={{ color: '#34d399' }}
                          >
                            {fmtMoney(st?.profit ?? 0, undefined, 0)}
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <span
                            className="inline-flex items-center gap-1 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold leading-none"
                            style={{
                              background: 'color-mix(in srgb, #10b981 22%, transparent)',
                              color: 'color-mix(in srgb, #a7f3d0 92%, var(--text-primary))',
                            }}
                          >
                            <span>{isAr ? 'هامش' : 'Margin'}</span>
                            <span className="font-num">{st?.margin ?? 0}%</span>
                          </span>
                          <div
                            className="h-1 flex-1 rounded-full overflow-hidden min-w-[18px]"
                            style={{ background: 'color-mix(in srgb, #10b981 18%, var(--bg-surface))' }}
                          >
                            <div
                              className="h-full rounded-full transition-all duration-700"
                              style={{
                                width: `${Math.min(100, Math.max(0, st?.margin ?? 0))}%`,
                                background: '#34d399',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Unified Single-Bar 4-Column Operational Strip (Zero rainbow noise!) */}
                    <div
                      className="grid grid-cols-4 rounded-2xl border overflow-hidden"
                      style={{
                        background: `color-mix(in srgb, ${w.hex} 7%, var(--bg-surface))`,
                        borderColor: `color-mix(in srgb, ${w.hex} 22%, var(--border-subtle))`,
                      }}
                    >
                      {counters.map((c, cIdx) => (
                        <div
                          key={c.key}
                          className="py-3 px-1.5 flex flex-col items-center justify-center text-center gap-1"
                          style={
                            cIdx > 0
                              ? { borderInlineStart: `1px solid color-mix(in srgb, ${w.hex} 16%, var(--border-subtle))` }
                              : undefined
                          }
                        >
                          {loadingStats && c.value === null ? (
                            <div className="h-5 w-6 rounded animate-pulse bg-white/10" />
                          ) : (
                            <span
                              className="font-num text-[17px] font-black leading-none"
                              style={{ color: `color-mix(in srgb, ${w.hexBright} 45%, var(--text-primary))` }}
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
                      {rtl ? <ArrowUpLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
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
            ? 'يمكنك التبديل بين الشاشات الثلاث في أي وقت من الشريط العلوي داخل النظام.'
            : 'Switch between the three worlds anytime from the top bar.'}
        </p>
      </main>
    </div>
  );
}
