'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpLeft,
  Copy,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useApp } from '../AppContext';
import { DeptBadge, KpiCard, SegmentedTabs, SkeletonGrid, SpotlightCard, StatusBadge } from '../ui';
import { Icon3D } from '../Icons3D';

interface DashboardData {
  kpis: {
    totalRevenue: string;
    totalExpenses: string;
    netProfit: string;
    cashBalance: string;
    inventoryValuation: string;
    totalItems: number;
    lowStockCount: number;
    pendingQcCount: number;
    pendingSyncConflicts: number;
    trialBalanceOk: boolean;
    balanceSheetOk: boolean;
  };
  salesByDept: { department: string; revenue: number; cost: number; profit: number }[];
  trend: { day: string; revenue: number; cogs: number; profit: number }[];
  recentInvoices: {
    id: string;
    invoice_no: string;
    invoice_type: string;
    partner_name: string;
    total: string;
    currency_code: string;
    status: string;
    issued_at: string;
  }[];
  activeOrders: {
    id: string;
    order_no: string;
    department: string;
    planned_weight_kg: string;
    planned_units: number;
    completed_units: number;
    status: string;
    formula_name_ar: string;
  }[];
  lowStockItems: {
    id: string;
    code: string;
    name_ar: string;
    uom_code: string;
    min_stock: string;
    available: string;
    department: string;
  }[];
  expiryAlerts: {
    id: string;
    lot_number: string;
    expiry_date: string;
    qty_on_hand: string;
    code: string;
    name_ar: string;
    uom_code: string;
  }[];
}

const DEPT_META = [
  {
    code: 'detergents',
    titleAr: 'قسم المنظفات',
    titleEn: 'Detergents',
    tagAr: 'العناية المنزلية والصناعية',
    tagEn: 'Home & Industrial Care',
    descAr: 'سائل أطباق، صابون، شامبو، مطهرات، مزيلات دهون',
    descEn: 'Dish liquids, soaps, sanitizers, degreasers',
    img: '/images/dept-detergents.png',
    hex: '#38bdf8',
  },
  {
    code: 'cosmetics',
    titleAr: 'قسم مستحضرات التجميل',
    titleEn: 'Cosmetics',
    tagAr: 'السيروم والعناية الفاخرة',
    tagEn: 'Serums & Luxury Skincare',
    descAr: 'سيروم فيتامين C، كريمات، لوشن، زيوت نباتية',
    descEn: 'Vitamin C serums, creams, lotions, botanical oils',
    img: '/images/dept-cosmetics.png',
    hex: '#c084fc',
  },
  {
    code: 'perfumes',
    titleAr: 'قسم العطور',
    titleEn: 'Fine Perfumery',
    tagAr: 'العود والزيوت الفرنسية',
    tagEn: 'Oud & Extrait de Parfum',
    descAr: 'عطور زيتية وكحولية، برفانات EDP، معطرات وبخور',
    descEn: 'Fine EDP, concentrated oils, mists & bakhoor',
    img: '/images/dept-perfumes.png',
    hex: '#f5c451',
  },
];

const ROLE_LABELS: Record<string, { ar: string; en: string; scopeAr: string; scopeEn: string }> = {
  super_admin: { ar: 'مالك المنصة', en: 'Super Admin', scopeAr: 'صلاحية كاملة · جميع الشركات', scopeEn: 'Full Access · All Tenants' },
  company_admin: { ar: 'مدير الشركة', en: 'Company Admin', scopeAr: 'صلاحية إدارية كاملة', scopeEn: 'Full Tenant Access' },
  production_manager: { ar: 'مدير التصنيع', en: 'Production Manager', scopeAr: 'التركيبات والإنتاج والجودة', scopeEn: 'Formulations, MO & QC' },
  accountant: { ar: 'محاسب', en: 'Accountant', scopeAr: 'المالية والقيود والتقارير', scopeEn: 'Finance, Ledger & Reports' },
  warehouse_keeper: { ar: 'أمين مخزن', en: 'Warehouse Keeper', scopeAr: 'المخزون والتشغيلات والجرد', scopeEn: 'Inventory & Lot Control' },
  purchasing_manager: { ar: 'مدير المشتريات', en: 'Purchasing Manager', scopeAr: 'الموردون وأوامر الشراء', scopeEn: 'Suppliers & POs' },
  sales_manager: { ar: 'مدير المبيعات', en: 'Sales Manager', scopeAr: 'العملاء والفواتير والمبيعات', scopeEn: 'Customers & Sales' },
  cashier: { ar: 'كاشير', en: 'Cashier', scopeAr: 'نقطة البيع POS والورديات', scopeEn: 'POS Terminal & Shifts' },
  employee: { ar: 'موظف', en: 'Employee', scopeAr: 'عرض وتشغيل قياسي', scopeEn: 'Standard Access' },
};

export function DashboardView() {
  const {
    apiFetch,
    user,
    license,
    locale,
    rtl,
    fmtMoney,
    fmtNum,
    setActiveSection,
    setFocusDepartment,
    tenantSwitchCounter,
    tr,
  } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [chartView, setChartView] = useState<'rev_profit' | 'rev_cogs'>('rev_profit');
  const [mixMetric, setMixMetric] = useState<'revenue' | 'profit'>('revenue');
  const [hoveredDept, setHoveredDept] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const copyLicenseKey = (key: string) => {
    try {
      void navigator.clipboard?.writeText(key);
    } catch {
      // ignore in restricted iframe
    }
    setCopiedKey(true);
    window.setTimeout(() => setCopiedKey(false), 1800);
  };

  const isAr = locale === 'ar';

  const load = async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<DashboardData>('/api/v1/dashboard', {
        cacheKey: `dashboard:${user?.tenantSlug}`,
      });
      setData(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  const sparks = useMemo(() => {
    const t = data?.trend || [];
    if (t.length >= 2) {
      return {
        rev: t.map((x) => Number(x.revenue) || 0),
        prof: t.map((x) => Number(x.profit) || 0),
        cash: t.map((x, i) => (Number(x.revenue) || 0) * 0.65 + (i + 1) * 180),
        inv: t.map((x, i) => Math.max(10, 100 - i * 4 + (Number(x.cogs) || 0) * 0.05)),
      };
    }
    return {
      rev: [28, 35, 32, 46, 52, 64, 72],
      prof: [12, 16, 15, 22, 26, 31, 38],
      cash: [42, 45, 49, 53, 58, 62, 69],
      inv: [68, 64, 71, 66, 70, 74, 72],
    };
  }, [data?.trend]);

  const donutData = useMemo(() => {
    const gradients: Record<string, { from: string; to: string }> = {
      perfumes: { from: '#fde68a', to: '#d97706' },
      cosmetics: { from: '#e9d5ff', to: '#9333ea' },
      detergents: { from: '#7dd3fc', to: '#0284c7' },
    };
    const raw = DEPT_META.map((m) => {
      const match = data?.salesByDept.find((s) => s.department === m.code);
      const revenue = Math.max(0, Number(match?.revenue ?? 0));
      const profit = Math.max(0, Number(match?.profit ?? 0));
      const margin = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
      const g = gradients[m.code] || { from: m.hex, to: m.hex };
      return {
        code: m.code,
        name: isAr ? m.titleAr : m.titleEn,
        shortName: isAr ? m.titleAr.replace(/^قسم\s+/, '') : m.titleEn,
        img: m.img,
        revenue,
        profit,
        margin,
        value: mixMetric === 'revenue' ? revenue : profit,
        color: m.hex,
        gradFrom: g.from,
        gradTo: g.to,
      };
    }).sort((a, b) => b.value - a.value);
    const sum = raw.reduce((a, b) => a + b.value, 0);
    return { items: raw, total: sum };
  }, [data?.salesByDept, isAr, mixMetric]);

  const activeSlice = useMemo(
    () => donutData.items.find((i) => i.code === hoveredDept) || null,
    [donutData.items, hoveredDept]
  );

  const fmtCompactMoney = (val: number) => fmtMoney(val, undefined, Math.abs(val % 1) < 0.005 ? 0 : 2);

  const marginPct = useMemo(() => {
    if (!data) return null;
    const rev = Number(data.kpis.totalRevenue) || 0;
    const prof = Number(data.kpis.netProfit) || 0;
    if (rev <= 0) return null;
    return ((prof / rev) * 100).toFixed(1);
  }, [data]);

  const openDivision = (code: string) => {
    setFocusDepartment(code);
    setActiveSection('formulations');
  };

  const seatPct = license
    ? Math.min(100, Math.max(10, Math.round((license.usedSeats / Math.max(1, license.seatLimit)) * 100)))
    : 0;

  const roleInfo = ROLE_LABELS[user?.roleCode || ''] || {
    ar: user?.roleCode || 'مستخدم',
    en: user?.roleCode || 'User',
    scopeAr: 'صلاحية قياسية',
    scopeEn: 'Standard access',
  };
  const displayName = (user?.fullName || '').split('—')[0].trim();

  return (
    <div className="space-y-6">
      {/* Executive Dashboard Banner — Clear Photography, Section Identity, User & Role, Zero Buttons */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-[22px] border min-h-[210px] sm:min-h-[235px] p-6 sm:p-8 flex flex-col justify-between gap-6"
        style={{
          borderColor: 'var(--border-medium)',
          boxShadow: '0 24px 56px -26px rgba(0,0,0,0.72)',
        }}
      >
        {/* Crisp Full-Opacity Lab Studio Photography */}
        <img
          src="/images/hero-lab.png"
          alt="BRAVO Industrial Chemistry & Perfumery Laboratory"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />

        {/* Directional Gradient Scrim — Dark behind text, bright & crystal clear over the laboratory */}
        <div
          className="absolute inset-0"
          style={{
            background: rtl
              ? 'linear-gradient(270deg, rgba(6,8,13,0.92) 0%, rgba(6,8,13,0.72) 40%, rgba(6,8,13,0.18) 72%, rgba(6,8,13,0.06) 100%)'
              : 'linear-gradient(90deg, rgba(6,8,13,0.92) 0%, rgba(6,8,13,0.72) 40%, rgba(6,8,13,0.18) 72%, rgba(6,8,13,0.06) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(180deg, rgba(6,8,13,0.18) 0%, rgba(6,8,13,0.04) 45%, rgba(6,8,13,0.58) 100%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{
            background: 'linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 65%, white), transparent)',
          }}
        />

        {/* Top: Clear Section Identity */}
        <div className="relative z-10 flex items-center gap-2.5 max-w-xl">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-black/55 backdrop-blur-md text-amber-300"
          >
            <Icon3D name="dashboard" className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <div className="text-[11px] font-bold tracking-wide text-amber-300">
              {isAr ? 'القسم الحالي' : 'Current Section'}
            </div>
            <div className="text-base sm:text-lg font-extrabold text-white tracking-tight">
              {isAr ? 'لوحة القيادة التنفيذية' : 'Executive Dashboard'}
            </div>
          </div>
        </div>

        {/* Bottom: Clean User, Role/Permission & Company Strip (no buttons) */}
        <div className="relative z-10 space-y-2.5 max-w-2xl">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-[26px] font-extrabold tracking-tight text-white leading-snug drop-shadow">
              {isAr ? `أهلاً، ${displayName}` : `Welcome, ${displayName}`}
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-200/90 flex items-center gap-1.5 font-medium">
              <Icon3D name="building" className="h-4 w-4" />
              <span className="truncate">{user?.companyName}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11.5px]">
            <span className="inline-flex items-center gap-2 rounded-xl border border-amber-300/30 bg-black/55 backdrop-blur-md px-3 py-1.5 font-bold text-white">
              <Icon3D name="user_role" className="h-4 w-4" />
              <span>{isAr ? roleInfo.ar : roleInfo.en}</span>
              <span className="h-3 w-px bg-white/20" />
              <span className="font-medium text-amber-200/90">{isAr ? roleInfo.scopeAr : roleInfo.scopeEn}</span>
            </span>
          </div>
        </div>
      </motion.section>

      {err && (
        <div className="bravo-card p-4 border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-bold">{err}</div>
      )}

      {loading && !data ? (
        <SkeletonGrid count={4} />
      ) : data ? (
        <>
          {/* 4 Luminous Spotlight KPI Cards with Vector Sparklines */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              index={0}
              label={isAr ? 'إجمالي الإيرادات' : 'Total Revenue'}
              value={fmtMoney(data.kpis.totalRevenue)}
              sub={
                isAr
                  ? `التكاليف والمصروفات: ${fmtMoney(data.kpis.totalExpenses)}`
                  : `COGS & Expenses: ${fmtMoney(data.kpis.totalExpenses)}`
              }
              icon={<Icon3D name="revenue" className="h-6 w-6" />}
              accent="#10b981"
              badge={isAr ? 'حيّ · GL' : 'Live GL'}
              sparkline={sparks.rev}
              onClick={() => setActiveSection('reports')}
            />
            <KpiCard
              index={1}
              label={isAr ? 'صافي الربح التشغيلي' : 'Net Operating Profit'}
              value={fmtMoney(data.kpis.netProfit)}
              sub={
                data.kpis.trialBalanceOk && data.kpis.balanceSheetOk
                  ? isAr
                    ? '✓ ميزان المراجعة والميزانية متوازنان'
                    : '✓ Trial Balance & Sheet Balanced'
                  : isAr
                    ? 'مراجعة القيود المحاسبية'
                    : 'Check Ledger'
              }
              icon={<Icon3D name="profit" className="h-6 w-6" />}
              accent="var(--accent)"
              badge={marginPct ? `${marginPct}%` : isAr ? 'متوازن' : 'Balanced'}
              sparkline={sparks.prof}
              onClick={() => setActiveSection('accounting')}
            />
            <KpiCard
              index={2}
              label={isAr ? 'السيولة النقدية والبنوك' : 'Cash & Bank Liquidity'}
              value={fmtMoney(data.kpis.cashBalance)}
              sub={isAr ? 'الخزينة + الكاشير + الحساب البنكي' : 'Treasury + POS Drawer + Bank'}
              icon={<Icon3D name="wallet" className="h-6 w-6" />}
              accent="#38bdf8"
              badge={user?.baseCurrency}
              sparkline={sparks.cash}
              onClick={() => setActiveSection('accounting')}
            />
            <KpiCard
              index={3}
              label={isAr ? 'تقييم المخزون الحالي' : 'Inventory Valuation'}
              value={fmtMoney(data.kpis.inventoryValuation)}
              sub={
                isAr
                  ? `${fmtNum(data.kpis.totalItems, 0)} صنف مسجّل · ${fmtNum(data.kpis.lowStockCount, 0)} نواقص`
                  : `${data.kpis.totalItems} SKUs · ${data.kpis.lowStockCount} low stock`
              }
              icon={<Icon3D name="inventory" className="h-6 w-6" />}
              accent="#14b8a6"
              badge={data.kpis.lowStockCount > 0 ? `${data.kpis.lowStockCount} !` : 'OK'}
              sparkline={sparks.inv}
              onClick={() => setActiveSection('inventory')}
            />
          </div>

          {/* 3 Tall Luminous Studio Division Gallery Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <div>
                <h2 className="text-sm font-extrabold tracking-tight">
                  {isAr ? 'الأقسام الصناعية الرئيسية' : 'Industrial Atelier Divisions'}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {isAr
                    ? 'اختر أي قسم للانتقال مباشرة إلى تركيباته المعتمدة ومحرّك التكبير'
                    : 'Click any division to jump directly to its filtered formulations'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDivision('all')}
                className="text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                <span>{isAr ? 'كل التركيبات' : 'All formulas'}</span>
                <ArrowUpLeft className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {DEPT_META.map((d, i) => {
                const stat = data.salesByDept.find((s) => s.department === d.code);
                const rev = stat?.revenue ?? 0;
                const prof = stat?.profit ?? 0;
                const mgn = rev > 0 ? Math.round((prof / rev) * 100) : 0;
                return (
                  <motion.button
                    key={d.code}
                    type="button"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + i * 0.07, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    onClick={() => openDivision(d.code)}
                    className="group relative h-56 rounded-[20px] overflow-hidden text-start border transition-all duration-300 hover:-translate-y-1 cursor-pointer"
                    style={{
                      borderColor: 'var(--border-medium)',
                      boxShadow: '0 20px 44px -22px rgba(0,0,0,0.75)',
                    }}
                  >
                    {/* Crisp High-Opacity Studio Photo */}
                    <img
                      src={d.img}
                      alt={isAr ? d.titleAr : d.titleEn}
                      className="absolute inset-0 h-full w-full object-cover bravo-img-zoom"
                    />
                    {/* Minimal Editorial Scrim — Keeps the glass flacon/beaker razor sharp! */}
                    <div
                      className="absolute inset-0 transition-opacity duration-300"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(5,7,12,0.52) 0%, rgba(5,7,12,0.08) 42%, rgba(5,7,12,0.94) 100%)',
                      }}
                    />
                    {/* Hover Accent Glow Rim */}
                    <div
                      className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-[20px]"
                      style={{ boxShadow: `inset 0 0 0 1.5px ${d.hex}` }}
                    />

                    {/* Top Bar */}
                    <div className="relative z-10 flex items-center justify-between p-4">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white backdrop-blur-md border border-white/20"
                        style={{ background: `color-mix(in srgb, ${d.hex} 32%, rgba(0,0,0,0.55))` }}
                      >
                        <Icon3D name={d.code as 'perfumes' | 'cosmetics' | 'detergents'} className="h-4 w-4" />
                        {isAr ? d.titleAr : d.titleEn}
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-white transition-transform duration-300 group-hover:scale-110 group-hover:bg-white group-hover:text-black">
                        <ArrowUpLeft className="h-4 w-4" />
                      </span>
                    </div>

                    {/* Bottom Frosted Dock */}
                    <div className="absolute inset-x-0 bottom-0 z-10 p-4 space-y-2.5">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: d.hex }}>
                          {isAr ? d.tagAr : d.tagEn}
                        </div>
                        <p className="text-xs text-slate-100/90 font-medium line-clamp-1 mt-0.5">
                          {isAr ? d.descAr : d.descEn}
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-black/55 backdrop-blur-xl border border-white/15 px-3 py-2 text-[10.5px]">
                        <div>
                          <div className="text-white/55 text-[9.5px]">{isAr ? 'المبيعات' : 'Sales'}</div>
                          <div className="font-num font-extrabold text-white truncate">{fmtMoney(rev)}</div>
                        </div>
                        <div>
                          <div className="text-white/55 text-[9.5px]">{isAr ? 'الربح' : 'Profit'}</div>
                          <div className="font-num font-extrabold text-emerald-300 truncate">{fmtMoney(prof)}</div>
                        </div>
                        <div className="text-end">
                          <div className="text-white/55 text-[9.5px]">{isAr ? 'الهامش' : 'Margin'}</div>
                          <div className="font-num font-extrabold" style={{ color: d.hex }}>
                            {mgn}%
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Analytics Bento Row: Interactive Area Chart + Luxury Division Mix & License */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <SpotlightCard className="p-5 sm:p-6 lg:col-span-7 flex flex-col">
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div className="flex items-start gap-2.5">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 20%, var(--bg-elevated)), var(--bg-surface))',
                      borderColor: 'color-mix(in srgb, var(--accent) 34%, transparent)',
                    }}
                  >
                    <Icon3D name="revenue" className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold">
                      {isAr ? 'الأداء المالي واتجاه التدفقات' : 'Revenue, COGS & Profit Flow'}
                    </h3>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {isAr
                        ? 'مستخرج مباشرة من الفواتير المعتمدة وقيود الأستاذ العام'
                        : 'Computed live from posted invoices & general ledger'}
                    </p>
                  </div>
                </div>
                <SegmentedTabs
                  layoutId="dash-chart-tabs"
                  size="sm"
                  value={chartView}
                  onChange={(v) => setChartView(v as 'rev_profit' | 'rev_cogs')}
                  options={[
                    { id: 'rev_profit', label: isAr ? 'الإيراد والربح' : 'Rev & Profit' },
                    { id: 'rev_cogs', label: isAr ? 'الإيراد والتكلفة' : 'Rev & COGS' },
                  ]}
                />
              </div>

              <div className="relative z-10 flex-1 min-h-[300px] w-full" dir="ltr">
                {data.trend.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="bravoRevGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#e5b94c" stopOpacity={0.42} />
                          <stop offset="95%" stopColor="#e5b94c" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="bravoProfGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" stopOpacity={0.38} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="bravoCogsGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.36} />
                          <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 6" vertical={false} stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8b95ad', fontSize: 11 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8b95ad', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          background: 'rgba(11, 14, 22, 0.94)',
                          border: '1px solid rgba(255,255,255,0.14)',
                          borderRadius: 14,
                          fontSize: 12,
                          color: '#f8fafc',
                          boxShadow: '0 18px 40px -10px rgba(0,0,0,0.8)',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        name={isAr ? 'الإيرادات' : 'Revenue'}
                        stroke="#e5b94c"
                        strokeWidth={2.5}
                        fill="url(#bravoRevGrad)"
                        activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
                      />
                      {chartView === 'rev_profit' ? (
                        <Area
                          type="monotone"
                          dataKey="profit"
                          name={isAr ? 'الربح' : 'Profit'}
                          stroke="#10b981"
                          strokeWidth={2.2}
                          fill="url(#bravoProfGrad)"
                          activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
                        />
                      ) : (
                        <Area
                          type="monotone"
                          dataKey="cogs"
                          name={isAr ? 'التكلفة' : 'COGS'}
                          stroke="#38bdf8"
                          strokeWidth={2.2}
                          fill="url(#bravoCogsGrad)"
                          activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
                        />
                      )}
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <Icon3D name="revenue" className="h-9 w-9 opacity-75" />
                    <span>{isAr ? 'أنشئ أول فاتورة مبيعات لعرض المنحنى الحي' : 'Create a sales invoice to populate the chart'}</span>
                  </div>
                )}
              </div>
            </SpotlightCard>

            {/* Elevated Interactive Division Revenue Mix + Prestigious License Pass */}
            <SpotlightCard
              spotColor={activeSlice?.color || 'var(--accent)'}
              className="p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-5"
            >
              {/* Soft Ambient Corner Halo reacting to hovered division */}
              <div
                className="pointer-events-none absolute -top-16 -end-16 h-48 w-48 rounded-full opacity-20 blur-3xl transition-colors duration-500"
                style={{ background: activeSlice?.color || 'var(--accent)' }}
              />

              <div className="relative z-10 space-y-4">
                {/* Header + Revenue/Profit Toggle */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                      style={{
                        background: 'color-mix(in srgb, var(--accent) 14%, var(--bg-elevated))',
                        borderColor: 'color-mix(in srgb, var(--accent) 30%, transparent)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Icon3D name="pie" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold tracking-tight truncate">
                        {isAr ? 'توزيع المبيعات حسب القسم' : 'Division Sales Mix'}
                      </h3>
                      <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                        {mixMetric === 'revenue'
                          ? isAr
                            ? 'حصة كل قطاع صناعي من الإيرادات'
                            : 'Revenue share by industrial line'
                          : isAr
                            ? 'حصة كل قطاع صناعي من صافي الربح'
                            : 'Net profit share by industrial line'}
                      </p>
                    </div>
                  </div>
                  <SegmentedTabs
                    layoutId="dash-mix-metric"
                    size="sm"
                    value={mixMetric}
                    onChange={(v) => setMixMetric(v as 'revenue' | 'profit')}
                    options={[
                      { id: 'revenue', label: isAr ? 'إيرادات' : 'Sales' },
                      { id: 'profit', label: isAr ? 'أرباح' : 'Profit' },
                    ]}
                  />
                </div>

                {/* Precision Horological SVG Donut Ring + Live Hover Center Readout */}
                <div className="relative flex items-center justify-center py-1">
                  {/* Soft Radial Core Glow synced to active slice */}
                  <div
                    className="pointer-events-none absolute h-36 w-36 rounded-full opacity-20 blur-2xl transition-all duration-300"
                    style={{ background: activeSlice ? activeSlice.color : 'var(--accent)' }}
                  />
                  <div className="relative h-[212px] w-[212px]">
                    <svg viewBox="0 0 220 220" className="h-full w-full overflow-visible">
                      <defs>
                        {donutData.items.map((item) => (
                          <linearGradient
                            key={item.code}
                            id={`mix-grad-${item.code}`}
                            x1="0%"
                            y1="0%"
                            x2="100%"
                            y2="100%"
                          >
                            <stop offset="0%" stopColor={item.gradFrom} />
                            <stop offset="100%" stopColor={item.gradTo} />
                          </linearGradient>
                        ))}
                        <filter id="mix-glow" x="-25%" y="-25%" width="150%" height="150%">
                          <feGaussianBlur stdDeviation="3.5" result="blur" />
                          <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </defs>

                      {/* Recessed circular track */}
                      <circle
                        cx="110"
                        cy="110"
                        r="82"
                        fill="none"
                        stroke="rgba(148,163,184,0.10)"
                        strokeWidth="18"
                      />
                      {/* Delicate inner compass ring */}
                      <circle
                        cx="110"
                        cy="110"
                        r="64"
                        fill="none"
                        stroke="rgba(148,163,184,0.22)"
                        strokeWidth="1"
                        strokeDasharray="2 5"
                      />
                      {/* Outer subtle hairline bezel */}
                      <circle
                        cx="110"
                        cy="110"
                        r="97"
                        fill="none"
                        stroke="rgba(148,163,184,0.09)"
                        strokeWidth="1"
                      />

                      {/* Animated Gradient Arc Segments */}
                      {(() => {
                        const r = 82;
                        const C = 2 * Math.PI * r;
                        const nonZero = donutData.items.filter((x) => x.value > 0);
                        const gap = nonZero.length > 1 ? 24 : 0;
                        let cumRatio = 0;

                        return donutData.items.map((item) => {
                          if (donutData.total <= 0 || item.value <= 0) return null;
                          const ratio = item.value / donutData.total;
                          const segLen = Math.max(4, ratio * C - gap);
                          const startAngle = -90 + cumRatio * 360 + (nonZero.length > 1 ? (gap / 2 / C) * 360 : 0);
                          cumRatio += ratio;
                          const isActive = hoveredDept === item.code;
                          const isDimmed = hoveredDept !== null && !isActive;

                          return (
                            <motion.circle
                              key={`${mixMetric}-${item.code}`}
                              cx="110"
                              cy="110"
                              r={r}
                              fill="none"
                              stroke={`url(#mix-grad-${item.code})`}
                              strokeLinecap="round"
                              transform={`rotate(${startAngle} 110 110)`}
                              initial={{ strokeDasharray: `0 ${C}`, opacity: 0.4 }}
                              animate={{
                                strokeDasharray: `${segLen} ${C}`,
                                strokeWidth: isActive ? 22 : 16,
                                opacity: isDimmed ? 0.26 : 1,
                              }}
                              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                              filter={isActive ? 'url(#mix-glow)' : undefined}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredDept(item.code)}
                              onMouseLeave={() => setHoveredDept(null)}
                              onClick={() => openDivision(item.code)}
                            />
                          );
                        });
                      })()}
                    </svg>

                    {/* Clean Spacious Center Dial Readout */}
                    <div className="pointer-events-none absolute inset-[42px] flex flex-col items-center justify-center text-center rounded-full">
                      <AnimatePresence mode="wait">
                        {activeSlice ? (
                          <motion.div
                            key={activeSlice.code}
                            initial={{ opacity: 0, scale: 0.92 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.92 }}
                            transition={{ duration: 0.16 }}
                            className="flex flex-col items-center gap-0.5 px-1"
                          >
                            <span
                              className="text-[10.5px] font-extrabold truncate max-w-[116px]"
                              style={{ color: activeSlice.color }}
                            >
                              {activeSlice.shortName}
                            </span>
                            <span className="font-num text-[26px] font-extrabold leading-none tracking-tight">
                              {donutData.total > 0 ? Math.round((activeSlice.value / donutData.total) * 100) : 0}%
                            </span>
                            <span className="font-num text-[10.5px] font-bold mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                              {fmtCompactMoney(activeSlice.value)}
                            </span>
                          </motion.div>
                        ) : (
                          <motion.div
                            key={`total-${mixMetric}`}
                            initial={{ opacity: 0, scale: 0.94 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.94 }}
                            transition={{ duration: 0.16 }}
                            className="flex flex-col items-center gap-0.5 px-1"
                          >
                            <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                              {mixMetric === 'revenue'
                                ? isAr
                                  ? 'إجمالي الإيرادات'
                                  : 'Total Sales'
                                : isAr
                                  ? 'إجمالي الأرباح'
                                  : 'Total Profit'}
                            </span>
                            <span className="font-num text-[21px] font-extrabold leading-tight tracking-tight">
                              {fmtNum(donutData.total, Math.abs(donutData.total % 1) < 0.005 ? 0 : 2)}
                            </span>
                            <span
                              className="rounded-full border px-2 py-[1px] text-[9.5px] font-extrabold mt-0.5"
                              style={{
                                background: 'color-mix(in srgb, var(--accent) 12%, transparent)',
                                borderColor: 'color-mix(in srgb, var(--accent) 28%, transparent)',
                                color: 'var(--accent)',
                              }}
                            >
                              {user?.baseCurrency === 'EGP' && isAr ? 'ج.م' : user?.baseCurrency}
                            </span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {/* Ranked Interactive Division Breakdown Tiles */}
                <div className="space-y-2">
                  {donutData.items.map((item, idx) => {
                    const pct = donutData.total > 0 ? Math.round((item.value / donutData.total) * 100) : 0;
                    const isActive = hoveredDept === item.code;
                    const isLeader = idx === 0 && item.value > 0;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onMouseEnter={() => setHoveredDept(item.code)}
                        onMouseLeave={() => setHoveredDept(null)}
                        onClick={() => openDivision(item.code)}
                        className="group w-full text-start rounded-2xl border p-2.5 sm:p-3 transition-all duration-200 cursor-pointer space-y-2"
                        style={{
                          background: isActive
                            ? `color-mix(in srgb, ${item.color} 11%, var(--bg-elevated))`
                            : 'color-mix(in srgb, var(--bg-elevated) 68%, transparent)',
                          borderColor: isActive
                            ? `color-mix(in srgb, ${item.color} 55%, transparent)`
                            : 'var(--border-subtle)',
                          transform: isActive ? 'translateY(-1px)' : undefined,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* Crisp Mini Studio Photo Avatar */}
                            <div
                              className="h-9 w-9 rounded-xl overflow-hidden shrink-0 border bg-black"
                              style={{
                                borderColor: `color-mix(in srgb, ${item.color} 55%, transparent)`,
                                boxShadow: isActive ? `0 0 12px -2px ${item.color}` : undefined,
                              }}
                            >
                              <img src={item.img} alt={item.name} className="h-full w-full object-cover bravo-img-zoom" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-extrabold truncate">{item.name}</span>
                                {isLeader && (
                                  <span
                                    className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-[1px] text-[9px] font-extrabold shrink-0"
                                    style={{
                                      background: `color-mix(in srgb, ${item.color} 18%, transparent)`,
                                      color: item.color,
                                    }}
                                  >
                                    <Icon3D name="control_plane" className="h-3.5 w-3.5" glow={false} />
                                    {isAr ? 'الأعلى' : 'Top'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-num mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                {isAr ? `هامش الربح ${item.margin}%` : `${item.margin}% margin`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-end">
                              <div className="font-num text-xs font-extrabold leading-tight">
                                {fmtCompactMoney(item.value)}
                              </div>
                            </div>
                            <span
                              className="font-num min-w-[42px] text-center rounded-lg px-2 py-1 text-[11px] font-extrabold border"
                              style={{
                                background: `color-mix(in srgb, ${item.color} 14%, transparent)`,
                                borderColor: `color-mix(in srgb, ${item.color} 32%, transparent)`,
                                color: item.color,
                              }}
                            >
                              {pct}%
                            </span>
                          </div>
                        </div>

                        {/* Smooth Animated Gradient Share Meter */}
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-pill)' }}>
                          <motion.div
                            key={`bar-${mixMetric}-${item.code}`}
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(item.value > 0 ? 4 : 0, pct)}%` }}
                            transition={{ duration: 0.55, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                            className="h-full rounded-full"
                            style={{
                              background: `linear-gradient(90deg, ${item.gradTo}, ${item.gradFrom})`,
                              boxShadow: isActive ? `0 0 10px ${item.color}` : undefined,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Redesigned Prestigious Ed25519 License Security Pass */}
              {license && (
                <div
                  className="relative z-10 overflow-hidden rounded-2xl border p-4 space-y-3"
                  style={{
                    background:
                      'linear-gradient(135deg, color-mix(in srgb, #10b981 9%, var(--bg-elevated)), color-mix(in srgb, var(--accent) 8%, var(--bg-surface)))',
                    borderColor: 'color-mix(in srgb, #10b981 28%, var(--border-subtle))',
                  }}
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-px"
                    style={{
                      background: 'linear-gradient(90deg, transparent, rgba(16,185,129,0.6), color-mix(in srgb, var(--accent) 55%, transparent), transparent)',
                    }}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400">
                        <Icon3D name="shield" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-400">
                          {isAr ? 'ترخيص موثّق · Ed25519' : 'Verified · Ed25519'}
                        </div>
                        <button
                          type="button"
                          onClick={() => copyLicenseKey(license.licenseKey)}
                          className="inline-flex items-center gap-1.5 font-num font-extrabold text-[11.5px] truncate hover:opacity-80 cursor-pointer mt-0.5"
                          title={isAr ? 'نسخ مفتاح الترخيص' : 'Copy license key'}
                        >
                          <span className="truncate">{license.licenseKey}</span>
                          {copiedKey ? (
                            <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                          ) : (
                            <Copy className="h-3 w-3 opacity-45 shrink-0" />
                          )}
                        </button>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-num font-extrabold text-emerald-300 shrink-0">
                      <Icon3D name="clock" className="h-3.5 w-3.5" glow={false} />
                      {license.verification.daysUntilGraceExpiry} {isAr ? 'يوم' : 'd'}
                    </span>
                  </div>

                  {/* Seat Usage Meter & Plan Metadata */}
                  <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: 'var(--text-secondary)' }}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
                        {isAr ? `باقة ${tr(license.saleType)}` : `${tr(license.saleType)} plan`}
                      </span>
                      <span className="inline-flex items-center gap-1 font-num font-extrabold">
                        <Icon3D name="partners" className="h-3.5 w-3.5" glow={false} />
                        <span>{license.usedSeats}</span>
                        <span className="opacity-40">/</span>
                        <span style={{ color: 'var(--text-muted)' }}>{license.seatLimit}</span>
                        <span className="text-[10px] font-semibold ms-0.5" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'مقعد' : 'seats'}
                        </span>
                      </span>
                    </div>

                    <div className="h-2 rounded-full overflow-hidden p-[1px]" style={{ background: 'var(--surface-pill)' }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${seatPct}%` }}
                        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full"
                        style={{
                          background: 'linear-gradient(90deg, var(--accent), #10b981)',
                          boxShadow: '0 0 10px rgba(16, 185, 129, 0.45)',
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      <span>{isAr ? 'مهلة العمل Offline النشطة' : 'Active offline grace'}</span>
                      <span className="font-num font-semibold">
                        {isAr
                          ? `متبقي ${Math.max(0, license.seatLimit - license.usedSeats)} مقعد`
                          : `${Math.max(0, license.seatLimit - license.usedSeats)} remaining`}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </SpotlightCard>
          </div>

          {/* Operational Pulse Feed (3 Columns) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Manufacturing Pipeline */}
            <SpotlightCard className="p-5 space-y-3.5">
              <div className="relative z-10 flex items-center justify-between">
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{
                      background: 'color-mix(in srgb, var(--dept-manufacturing) 16%, transparent)',
                      color: 'var(--dept-manufacturing)',
                    }}
                  >
                    <Icon3D name="manufacturing" className="h-4 w-4" />
                  </span>
                  {isAr ? 'خط التصنيع والأوامر' : 'Manufacturing Pipeline'}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveSection('manufacturing')}
                  className="text-[11px] font-bold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  {isAr ? 'عرض الكل' : 'View all'}
                </button>
              </div>
              <div className="relative z-10 space-y-2.5">
                {data.activeOrders.length === 0 ? (
                  <p className="text-xs py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'لا توجد أوامر تصنيع بعد' : 'No manufacturing orders yet'}
                  </p>
                ) : (
                  data.activeOrders.map((mo) => {
                    const pct =
                      mo.status === 'completed'
                        ? 100
                        : mo.planned_units > 0
                          ? Math.min(100, Math.round((mo.completed_units / mo.planned_units) * 100))
                          : 20;
                    return (
                      <div
                        key={mo.id}
                        className="rounded-xl border p-3 space-y-2 transition-colors"
                        style={{
                          background: 'color-mix(in srgb, var(--bg-elevated) 75%, transparent)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold font-num">{mo.order_no}</div>
                            <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                              {mo.formula_name_ar}
                            </div>
                          </div>
                          <StatusBadge status={mo.status} />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <DeptBadge department={mo.department} />
                          <span className="font-num font-bold" style={{ color: 'var(--text-muted)' }}>
                            {fmtNum(mo.planned_weight_kg, 0)} kg · {pct}%
                          </span>
                        </div>
                        <div className="h-1 rounded-full overflow-hidden" style={{ background: 'var(--surface-pill)' }}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              background: mo.status === 'completed' ? '#10b981' : 'var(--dept-manufacturing)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </SpotlightCard>

            {/* Stock & Expiry Radar */}
            <SpotlightCard className="p-5 space-y-3.5">
              <div className="relative z-10 flex items-center justify-between">
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                    <Icon3D name="alert" className="h-4 w-4" />
                  </span>
                  {isAr ? 'رادار النواقص والصلاحية' : 'Stock & Expiry Radar'}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveSection('qc')}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/12 px-2.5 py-0.5 text-[10.5px] font-num font-bold text-amber-400 cursor-pointer"
                >
                  <Icon3D name="qc" className="h-3.5 w-3.5" glow={false} /> QC: {data.kpis.pendingQcCount}
                </button>
              </div>
              <div className="relative z-10 space-y-2 max-h-72 overflow-y-auto">
                {data.lowStockItems.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{it.name_ar}</div>
                      <div className="text-[10px] font-num opacity-75">
                        {it.code} · {isAr ? 'الحد الأدنى' : 'Min'} {fmtNum(it.min_stock, 0)} {it.uom_code}
                      </div>
                    </div>
                    <span className="font-num font-extrabold text-amber-400 shrink-0 rounded-lg bg-amber-500/15 px-2 py-1 text-[11px]">
                      {fmtNum(it.available, 1)} {it.uom_code}
                    </span>
                  </div>
                ))}
                {data.expiryAlerts.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{ex.name_ar}</div>
                      <div className="text-[10px] font-num opacity-75">
                        {isAr ? 'تشغيلة' : 'Lot'} {ex.lot_number}
                      </div>
                    </div>
                    <span className="font-num font-bold text-rose-400 text-[11px] shrink-0 rounded-lg bg-rose-500/15 px-2 py-1">
                      {String(ex.expiry_date).slice(0, 10)}
                    </span>
                  </div>
                ))}
                {data.lowStockItems.length === 0 && data.expiryAlerts.length === 0 && (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                      <Icon3D name="toast_success" className="h-6 w-6" />
                    </span>
                    <p className="text-xs font-extrabold text-emerald-400">
                      {isAr ? 'جميع الأرصدة والصلاحيات آمنة' : 'All stock & lots within safe thresholds'}
                    </p>
                  </div>
                )}
              </div>
            </SpotlightCard>

            {/* Recent Posted Invoices */}
            <SpotlightCard className="p-5 space-y-3.5">
              <div className="relative z-10 flex items-center justify-between">
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{
                      background: 'color-mix(in srgb, var(--accent) 16%, transparent)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Icon3D name="sales" className="h-4 w-4" />
                  </span>
                  {isAr ? 'أحدث الفواتير المعتمدة' : 'Recent Invoices'}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveSection('sales')}
                  className="text-[11px] font-bold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  {isAr ? 'عرض الكل' : 'View all'}
                </button>
              </div>
              <div className="relative z-10 space-y-2.5">
                {data.recentInvoices.length === 0 ? (
                  <p className="text-xs py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'لا توجد فواتير بعد' : 'No invoices yet'}
                  </p>
                ) : (
                  data.recentInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors"
                      style={{
                        background: 'color-mix(in srgb, var(--bg-elevated) 75%, transparent)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold font-num">{inv.invoice_no}</div>
                        <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {inv.partner_name}
                        </div>
                      </div>
                      <div className="text-end shrink-0 space-y-1">
                        <div className="text-xs font-num font-extrabold">{fmtMoney(inv.total, inv.currency_code)}</div>
                        <StatusBadge status={inv.status} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </SpotlightCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
