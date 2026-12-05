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
import { Icon3D, type Icon3DName } from '../Icons3D';
import { WORLD_MAP, getWorldTitle } from '@/lib/worlds';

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
  salesByProduct?: { code: string; name_ar: string; qty: number; revenue: number; cost: number; profit: number }[];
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
    activeWorld,
    worldSwitchCounter,
    tenantSwitchCounter,
    tr,
  } = useApp();
  const worldCfg = activeWorld ? WORLD_MAP[activeWorld] : null;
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
  }, [tenantSwitchCounter, worldSwitchCounter, activeWorld]);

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

    // Inside a dedicated Industrial World, NEVER show the other 2 worlds!
    if (activeWorld && worldCfg) {
      const wSale = data?.salesByDept.find((s) => s.department === activeWorld);
      const totalRevenue = Math.max(0, Number(wSale?.revenue ?? 0));
      const totalCost = Math.max(0, Number(wSale?.cost ?? 0));
      const totalProfit = Math.max(0, Number(wSale?.profit ?? Math.max(0, totalRevenue - totalCost)));
      const avgMargin = totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : '0.0';
      const prods = (data?.salesByProduct || []).filter((p) => Number(p.revenue) > 0);
      const palette = [
        { color: worldCfg.hex, from: worldCfg.hexBright, to: worldCfg.hexDeep },
        { color: '#10b981', from: '#6ee7b7', to: '#047857' },
        { color: '#f59e0b', from: '#fde68a', to: '#b45309' },
        { color: '#fb7185', from: '#fda4af', to: '#be123c' },
        { color: '#60a5fa', from: '#bfdbfe', to: '#1d4ed8' },
      ];

      if (prods.length >= 2) {
        const items = prods
          .map((p, idx) => {
            const pal = palette[idx % palette.length];
            const rev = Math.max(0, Number(p.revenue));
            const prof = Math.max(0, Number(p.profit));
            const margin = rev > 0 ? Math.round((prof / rev) * 100) : 0;
            return {
              code: p.code,
              icon: worldCfg.icon as Icon3DName,
              name: p.name_ar,
              shortName: p.name_ar.slice(0, 18),
              img: worldCfg.img,
              revenue: rev,
              profit: prof,
              margin,
              value: mixMetric === 'revenue' ? rev : prof,
              color: pal.color,
              gradFrom: pal.from,
              gradTo: pal.to,
              subNote: isAr ? `${fmtNum(p.qty, 0)} وحدة مباعة` : `${fmtNum(p.qty, 0)} sold`,
              targetSection: 'sales' as const,
            };
          })
          .sort((a, b) => b.value - a.value);
        const sum = items.reduce((a, b) => a + b.value, 0);
        return { items, total: sum, totalRevenue, totalProfit, avgMargin, mode: 'products' as const };
      }

      // Single-product or cost-structure breakdown inside this world (Net Profit vs COGS)
      const topProd = prods[0];
      const items = [
        {
          code: 'profit_share',
          icon: 'profit' as Icon3DName,
          name: isAr ? 'صافي ربح القطاع' : 'Division Net Profit',
          shortName: isAr ? 'صافي الربح' : 'Net Profit',
          img: worldCfg.img,
          revenue: totalRevenue,
          profit: totalProfit,
          margin: totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 100) : 0,
          value: totalProfit,
          color: '#10b981',
          gradFrom: '#6ee7b7',
          gradTo: '#047857',
          subNote: topProd ? topProd.name_ar : getWorldTitle(activeWorld, locale),
          targetSection: 'sales' as const,
        },
        {
          code: 'cogs_share',
          icon: 'costing' as Icon3DName,
          name: isAr ? 'تكلفة البضاعة المباعة (COGS)' : 'Cost of Goods Sold',
          shortName: isAr ? 'التكلفة' : 'COGS',
          img: worldCfg.img,
          revenue: totalRevenue,
          profit: totalCost,
          margin: totalRevenue > 0 ? Math.round((totalCost / totalRevenue) * 100) : 0,
          value: mixMetric === 'revenue' ? totalCost : 0,
          color: worldCfg.hex,
          gradFrom: worldCfg.hexBright,
          gradTo: worldCfg.hexDeep,
          subNote: isAr ? `مركز تكلفة ${worldCfg.costCenter}` : `Cost center ${worldCfg.costCenter}`,
          targetSection: 'costing' as const,
        },
      ].filter((x) => (mixMetric === 'profit' ? x.code === 'profit_share' : true));

      const sum = mixMetric === 'revenue' ? totalRevenue : totalProfit;
      return { items, total: sum, totalRevenue, totalProfit, avgMargin, mode: 'structure' as const };
    }

    const raw = DEPT_META.map((m) => {
      const match = data?.salesByDept.find((s) => s.department === m.code);
      const revenue = Math.max(0, Number(match?.revenue ?? 0));
      const profit = Math.max(0, Number(match?.profit ?? 0));
      const margin = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
      const g = gradients[m.code] || { from: m.hex, to: m.hex };
      return {
        code: m.code,
        icon: m.code as Icon3DName,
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
        subNote: '',
        targetSection: 'formulations' as const,
      };
    }).sort((a, b) => b.value - a.value);
    const sum = raw.reduce((a, b) => a + b.value, 0);
    const totalRevenue = raw.reduce((a, b) => a + b.revenue, 0);
    const totalProfit = raw.reduce((a, b) => a + b.profit, 0);
    const avgMargin = totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : '0.0';
    return { items: raw, total: sum, totalRevenue, totalProfit, avgMargin, mode: 'divisions' as const };
  }, [activeWorld, data?.salesByDept, data?.salesByProduct, fmtNum, isAr, locale, mixMetric, worldCfg]);

  const activeSlice = useMemo(
    () => donutData.items.find((i) => i.code === hoveredDept) || null,
    [donutData.items, hoveredDept]
  );

  const fmtCompactMoney = (val: number) => fmtMoney(val, undefined, Math.abs(val % 1) < 0.005 ? 0 : 2);

  const moStats = useMemo(() => {
    const list = data?.activeOrders || [];
    const completed = list.filter((m) => m.status === 'completed').length;
    const inProgress = list.filter((m) => m.status !== 'completed' && m.status !== 'cancelled').length;
    const totalKg = list.reduce((acc, m) => acc + (Number(m.planned_weight_kg) || 0), 0);
    return { total: list.length, completed, inProgress, totalKg };
  }, [data?.activeOrders]);

  const invoiceStats = useMemo(() => {
    const list = data?.recentInvoices || [];
    const totalAmount = list.reduce((acc, inv) => acc + (Number(inv.total) || 0), 0);
    const paidCount = list.filter((inv) => inv.status.toLowerCase() === 'paid').length;
    const maxAmount = list.reduce((mx, inv) => Math.max(mx, Number(inv.total) || 0), 0);
    return { count: list.length, totalAmount, paidCount, maxAmount };
  }, [data?.recentInvoices]);

  const daysUntilExpiry = (dateStr: string) => {
    const d = new Date(String(dateStr).slice(0, 10) + 'T00:00:00Z');
    if (Number.isNaN(d.getTime())) return null;
    const today = new Date();
    const utcNow = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    return Math.round((d.getTime() - utcNow) / 86400000);
  };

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
        {/* Crisp Full-Opacity World Studio Photography */}
        <img
          src={worldCfg ? worldCfg.img : '/images/hero-lab.png'}
          alt={worldCfg ? worldCfg.worldTitleEn : 'BRAVO Industrial Chemistry & Perfumery Laboratory'}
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

        {/* Top: Clear Section & World Identity (Zero Buttons) */}
        <div className="relative z-10 flex items-center gap-3 max-w-xl">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-black/55 backdrop-blur-md shadow-lg"
            style={{
              borderColor: worldCfg ? `color-mix(in srgb, ${worldCfg.hex} 58%, transparent)` : 'rgba(252,211,77,0.35)',
              boxShadow: worldCfg ? `0 8px 24px -10px ${worldCfg.glow}` : undefined,
            }}
          >
            <Icon3D name={worldCfg ? worldCfg.icon : 'dashboard'} className="h-6 w-6" />
          </span>
          <div className="leading-tight">
            <div
              className="text-[11px] font-bold tracking-wide"
              style={{ color: worldCfg ? worldCfg.hexBright : '#fcd34d' }}
            >
              {worldCfg
                ? isAr
                  ? `شاشة ${worldCfg.num} · ${worldCfg.shortAr} فقط (${worldCfg.costCenter})`
                  : `Screen ${worldCfg.num} · ${worldCfg.shortEn} only (${worldCfg.costCenter})`
                : isAr
                  ? 'القسم الحالي'
                  : 'Current Section'}
            </div>
            <div className="text-base sm:text-xl font-extrabold text-white tracking-tight">
              {worldCfg
                ? isAr
                  ? `لوحة قيادة ${worldCfg.worldTitleAr}`
                  : `${worldCfg.worldTitleEn} Dashboard`
                : isAr
                  ? 'لوحة القيادة التنفيذية'
                  : 'Executive Dashboard'}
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

          {/* 3 Tall Luminous Studio Division Gallery Cards (shown only in unfiltered view) */}
          {!activeWorld && (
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
          )}

          {/* Analytics Bento Row: Interactive Area Chart + Luxury Division Mix & License */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <SpotlightCard className="p-5 sm:p-6 xl:col-span-7 flex flex-col">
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
              className="p-5 sm:p-6 xl:col-span-5 flex flex-col justify-between gap-5"
            >
              {/* Soft Ambient Corner Halo reacting to hovered division */}
              <div
                className="pointer-events-none absolute -top-16 -end-16 h-48 w-48 rounded-full opacity-20 blur-3xl transition-colors duration-500"
                style={{ background: activeSlice?.color || 'var(--accent)' }}
              />

              <div className="relative z-10 space-y-4">
                {/* Row 1: Spacious Uncramped Header + Avg Margin Pill */}
                <div className="flex items-start justify-between gap-3 pb-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-sm"
                      style={{
                        background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 20%, var(--bg-elevated)), var(--bg-surface))',
                        borderColor: 'color-mix(in srgb, var(--accent) 34%, transparent)',
                      }}
                    >
                      <Icon3D name="pie" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-[15px] font-extrabold tracking-tight leading-snug">
                        {worldCfg
                          ? isAr
                            ? `تحليل مبيعات ${worldCfg.worldTitleAr}`
                            : `${worldCfg.shortEn} Sales & Margin`
                          : isAr
                            ? 'توزيع المبيعات حسب القسم'
                            : 'Division Sales Mix'}
                      </h3>
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {worldCfg
                          ? donutData.mode === 'products'
                            ? isAr
                              ? `حصة منتجات ${worldCfg.shortAr} فقط`
                              : `${worldCfg.shortEn} product share only`
                            : isAr
                              ? `هيكل الإيراد والربح والتكلفة لـ${worldCfg.shortAr} فقط`
                              : `Profit vs COGS structure for ${worldCfg.shortEn}`
                          : mixMetric === 'revenue'
                            ? isAr
                              ? 'حصة كل قطاع صناعي من إجمالي الإيرادات'
                              : 'Revenue share by industrial line'
                            : isAr
                              ? 'حصة كل قطاع صناعي من صافي الأرباح'
                              : 'Net profit share by industrial line'}
                      </p>
                    </div>
                  </div>
                  <span
                    className="inline-flex flex-col items-end shrink-0 rounded-xl border px-2.5 py-1 text-end"
                    style={{
                      background: 'rgba(16, 185, 129, 0.09)',
                      borderColor: 'rgba(16, 185, 129, 0.28)',
                    }}
                  >
                    <span className="text-[9px] font-bold text-emerald-300/80 leading-none">
                      {isAr ? 'متوسط الهامش' : 'Avg Margin'}
                    </span>
                    <span className="font-num text-xs font-extrabold text-emerald-400 leading-tight mt-0.5">
                      {donutData.avgMargin}%
                    </span>
                  </span>
                </div>

                {/* Row 2: Dedicated Full-Width 2-Column Executive Metric Switcher (Zero Overlap) */}
                <div
                  className="grid grid-cols-2 gap-1.5 rounded-2xl border p-1.5"
                  style={{
                    background: 'color-mix(in srgb, var(--bg-elevated) 78%, transparent)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {(
                    [
                      {
                        id: 'revenue' as const,
                        label: isAr ? 'الإيرادات' : 'Revenue',
                        total: donutData.totalRevenue,
                        icon: 'revenue' as const,
                        activeGrad: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent) 60%, var(--accent-deep) 100%)',
                        activeText: 'var(--accent-contrast)',
                      },
                      {
                        id: 'profit' as const,
                        label: isAr ? 'الأرباح' : 'Profit',
                        total: donutData.totalProfit,
                        icon: 'profit' as const,
                        activeGrad: 'linear-gradient(135deg, #34d399 0%, #10b981 55%, #047857 100%)',
                        activeText: '#04120c',
                      },
                    ]
                  ).map((opt) => {
                    const active = mixMetric === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMixMetric(opt.id)}
                        className="relative flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-start transition-colors cursor-pointer"
                        style={{ color: active ? opt.activeText : 'var(--text-secondary)' }}
                      >
                        {active && (
                          <motion.span
                            layoutId="dash-mix-metric-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-xl shadow-md"
                            style={{ background: opt.activeGrad }}
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1.5 min-w-0">
                          <Icon3D name={opt.icon} className="h-4 w-4 shrink-0" glow={false} />
                          <span className="text-xs font-extrabold truncate">{opt.label}</span>
                        </span>
                        <span
                          className="relative z-10 font-num text-[11px] font-extrabold whitespace-nowrap"
                          style={{ opacity: active ? 0.92 : 0.72 }}
                        >
                          {fmtNum(opt.total, 0)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Recessed Obsidian Donut Dial Chamber */}
                <div
                  className="relative flex flex-col items-center justify-center rounded-2xl border py-3.5 px-3"
                  style={{
                    background: 'color-mix(in srgb, var(--bg-surface) 72%, rgba(0,0,0,0.28))',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {/* Soft Radial Core Glow synced to active slice */}
                  <div
                    className="pointer-events-none absolute h-36 w-36 rounded-full opacity-20 blur-2xl transition-all duration-300"
                    style={{ background: activeSlice ? activeSlice.color : mixMetric === 'profit' ? '#10b981' : 'var(--accent)' }}
                  />
                  <div className="relative h-[196px] w-[196px]">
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
                        stroke="rgba(148,163,184,0.11)"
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
                                opacity: isDimmed ? 0.25 : 1,
                              }}
                              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                              filter={isActive ? 'url(#mix-glow)' : undefined}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredDept(item.code)}
                              onMouseLeave={() => setHoveredDept(null)}
                              onClick={() => (activeWorld ? setActiveSection(item.targetSection) : openDivision(item.code))}
                            />
                          );
                        });
                      })()}
                    </svg>

                    {/* Clean Spacious Center Dial Readout */}
                    <div className="pointer-events-none absolute inset-[38px] flex flex-col items-center justify-center text-center rounded-full">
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
                            <Icon3D
                              name={activeSlice.icon}
                              className="h-4 w-4 mb-0.5"
                            />
                            <span
                              className="text-[10px] font-extrabold truncate max-w-[110px]"
                              style={{ color: activeSlice.color }}
                            >
                              {activeSlice.shortName}
                            </span>
                            <span className="font-num text-[24px] font-extrabold leading-none tracking-tight">
                              {donutData.total > 0 ? Math.round((activeSlice.value / donutData.total) * 100) : 0}%
                            </span>
                            <span className="font-num text-[10px] font-bold mt-0.5" style={{ color: 'var(--text-secondary)' }}>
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
                                background: mixMetric === 'profit'
                                  ? 'rgba(16,185,129,0.14)'
                                  : 'color-mix(in srgb, var(--accent) 12%, transparent)',
                                borderColor: mixMetric === 'profit'
                                  ? 'rgba(16,185,129,0.34)'
                                  : 'color-mix(in srgb, var(--accent) 28%, transparent)',
                                color: mixMetric === 'profit' ? '#34d399' : 'var(--accent)',
                              }}
                            >
                              {user?.baseCurrency === 'EGP' && isAr ? 'ج.م' : user?.baseCurrency}
                            </span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Quick Legend Dots Under Dial */}
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[10.5px]">
                    {donutData.items.map((item) => {
                      const pct = donutData.total > 0 ? Math.round((item.value / donutData.total) * 100) : 0;
                      const active = hoveredDept === item.code;
                      return (
                        <button
                          key={`leg-${item.code}`}
                          type="button"
                          onMouseEnter={() => setHoveredDept(item.code)}
                          onMouseLeave={() => setHoveredDept(null)}
                          onClick={() => (activeWorld ? setActiveSection(item.targetSection) : openDivision(item.code))}
                          className="inline-flex items-center gap-1.5 font-bold transition-opacity cursor-pointer"
                          style={{
                            opacity: hoveredDept && !active ? 0.42 : 1,
                            color: active ? item.color : 'var(--text-secondary)',
                          }}
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ background: item.color, boxShadow: `0 0 8px ${item.color}` }}
                          />
                          <span>{item.shortName}</span>
                          <span className="font-num font-extrabold" style={{ color: item.color }}>
                            {pct}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ranked Interactive Division Breakdown Tiles */}
                <div className="space-y-2.5">
                  {donutData.items.map((item, idx) => {
                    const pct = donutData.total > 0 ? Math.round((item.value / donutData.total) * 100) : 0;
                    const isActive = hoveredDept === item.code;
                    const isLeader = donutData.mode !== 'structure' && idx === 0 && item.value > 0;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onMouseEnter={() => setHoveredDept(item.code)}
                        onMouseLeave={() => setHoveredDept(null)}
                        onClick={() => (activeWorld ? setActiveSection(item.targetSection) : openDivision(item.code))}
                        className="group relative overflow-hidden w-full text-start rounded-2xl border p-3 transition-all duration-200 cursor-pointer space-y-2.5"
                        style={{
                          background: isActive
                            ? `color-mix(in srgb, ${item.color} 11%, var(--bg-elevated))`
                            : 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)',
                          borderColor: isActive
                            ? `color-mix(in srgb, ${item.color} 55%, transparent)`
                            : 'var(--border-subtle)',
                          transform: isActive ? 'translateY(-1px)' : undefined,
                        }}
                      >
                        <span
                          className="absolute inset-y-2.5 start-0 w-[3px] rounded-e-full transition-opacity"
                          style={{ background: item.color, opacity: isActive ? 1 : 0.65 }}
                        />
                        <div className="flex items-center justify-between gap-3 ps-1.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* Mini Studio Photo Avatar + Rank Badge */}
                            <div className="relative shrink-0">
                              <div
                                className="h-10 w-10 rounded-xl overflow-hidden border bg-black"
                                style={{
                                  borderColor: `color-mix(in srgb, ${item.color} 55%, transparent)`,
                                  boxShadow: isActive ? `0 0 12px -2px ${item.color}` : undefined,
                                }}
                              >
                                <img src={item.img} alt={item.name} className="h-full w-full object-cover bravo-img-zoom" />
                              </div>
                              <span
                                className="font-num absolute -top-1.5 -start-1.5 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-extrabold border shadow"
                                style={{
                                  background: isLeader ? item.color : 'var(--bg-surface)',
                                  borderColor: item.color,
                                  color: isLeader ? '#0b0e14' : item.color,
                                }}
                              >
                                {idx + 1}
                              </span>
                            </div>

                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Icon3D
                                  name={item.icon}
                                  className="h-3.5 w-3.5 shrink-0"
                                  glow={false}
                                />
                                <span className="text-xs font-extrabold truncate">{item.name}</span>
                                {isLeader && (
                                  <span
                                    className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-[1px] text-[9px] font-extrabold shrink-0 border"
                                    style={{
                                      background: `color-mix(in srgb, ${item.color} 16%, transparent)`,
                                      borderColor: `color-mix(in srgb, ${item.color} 36%, transparent)`,
                                      color: item.color,
                                    }}
                                  >
                                    <Icon3D name="control_plane" className="h-3 w-3" glow={false} />
                                    {isAr ? 'الأعلى' : 'Top'}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                                {donutData.mode === 'structure' ? (
                                  <span className="truncate max-w-[180px]">{item.subNote}</span>
                                ) : (
                                  <>
                                    <span className="text-emerald-400/90 font-bold">
                                      {isAr ? `هامش ${item.margin}%` : `${item.margin}% margin`}
                                    </span>
                                    <span className="opacity-35">·</span>
                                    <span>
                                      {item.subNote
                                        ? item.subNote
                                        : mixMetric === 'revenue'
                                          ? isAr
                                            ? `ربح ${fmtNum(item.profit, 0)}`
                                            : `Profit ${fmtNum(item.profit, 0)}`
                                          : isAr
                                            ? `مبيعات ${fmtNum(item.revenue, 0)}`
                                            : `Sales ${fmtNum(item.revenue, 0)}`}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-end">
                              <div className="font-num text-xs font-extrabold leading-tight whitespace-nowrap">
                                {fmtCompactMoney(item.value)}
                              </div>
                            </div>
                            <span
                              className="font-num min-w-[44px] text-center rounded-lg px-2 py-1 text-[11px] font-extrabold border"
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
                        <div className="h-2 rounded-full overflow-hidden ms-1.5" style={{ background: 'var(--surface-pill)' }}>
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

          {/* Operational Pulse Feed (3 Harmonized Executive Columns) */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-stretch">
            {/* 1. Manufacturing Pipeline */}
            <SpotlightCard
              spotColor="var(--dept-manufacturing)"
              className="p-5 sm:p-6 flex flex-col gap-4"
            >
              {/* Standardized Header */}
              <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      background: 'linear-gradient(145deg, color-mix(in srgb, var(--dept-manufacturing) 20%, var(--bg-elevated)), var(--bg-surface))',
                      borderColor: 'color-mix(in srgb, var(--dept-manufacturing) 36%, transparent)',
                    }}
                  >
                    <Icon3D name="manufacturing" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold tracking-tight leading-snug truncate">
                      {isAr ? 'خط التصنيع والأوامر' : 'Manufacturing Pipeline'}
                    </h3>
                    <p className="text-[11px] font-num mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                      {isAr
                        ? `${moStats.total} أوامر · إجمالي ${fmtNum(moStats.totalKg, 0)} kg`
                        : `${moStats.total} orders · ${fmtNum(moStats.totalKg, 0)} kg total`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('manufacturing')}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold shrink-0 transition-all hover:scale-[1.03] cursor-pointer"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 10%, var(--bg-elevated))',
                    borderColor: 'color-mix(in srgb, var(--accent) 28%, transparent)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>{isAr ? 'عرض الكل' : 'View all'}</span>
                  <ArrowUpLeft className="h-3 w-3" />
                </button>
              </div>

              {/* Compact Summary Strip */}
              <div className="relative z-10 grid grid-cols-3 gap-2">
                <div
                  className="rounded-xl border px-2.5 py-2 text-center"
                  style={{ background: 'color-mix(in srgb, var(--bg-elevated) 68%, transparent)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[9.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'الإجمالي' : 'Total'}
                  </div>
                  <div className="font-num text-sm font-extrabold mt-0.5">{moStats.total}</div>
                </div>
                <div
                  className="rounded-xl border px-2.5 py-2 text-center"
                  style={{ background: 'rgba(245, 158, 11, 0.08)', borderColor: 'rgba(245, 158, 11, 0.24)' }}
                >
                  <div className="text-[9.5px] font-bold text-amber-300/85">
                    {isAr ? 'قيد التشغيل' : 'Active'}
                  </div>
                  <div className="font-num text-sm font-extrabold text-amber-400 mt-0.5">{moStats.inProgress}</div>
                </div>
                <div
                  className="rounded-xl border px-2.5 py-2 text-center"
                  style={{ background: 'rgba(16, 185, 129, 0.08)', borderColor: 'rgba(16, 185, 129, 0.24)' }}
                >
                  <div className="text-[9.5px] font-bold text-emerald-300/85">
                    {isAr ? 'مكتمل' : 'Done'}
                  </div>
                  <div className="font-num text-sm font-extrabold text-emerald-400 mt-0.5">{moStats.completed}</div>
                </div>
              </div>

              {/* Order Cards */}
              <div className="relative z-10 flex-1 space-y-3">
                {data.activeOrders.length === 0 ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-center">
                    <Icon3D name="inbox" className="h-9 w-9 opacity-75" />
                    <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                      {isAr ? 'لا توجد أوامر تصنيع بعد' : 'No manufacturing orders yet'}
                    </p>
                  </div>
                ) : (
                  data.activeOrders.map((mo, idx) => {
                    const isDone = mo.status === 'completed';
                    const pct = isDone
                      ? 100
                      : mo.planned_units > 0
                        ? Math.min(100, Math.round((mo.completed_units / mo.planned_units) * 100))
                        : 0;
                    const accentHex = isDone ? '#10b981' : '#f59e0b';
                    return (
                      <motion.button
                        key={mo.id}
                        type="button"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: idx * 0.05 }}
                        onClick={() => setActiveSection('manufacturing')}
                        className="group relative overflow-hidden w-full text-start rounded-2xl border p-3.5 space-y-3 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                        style={{
                          background: 'color-mix(in srgb, var(--bg-elevated) 78%, transparent)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span
                          className="absolute inset-y-3 start-0 w-[3px] rounded-e-full"
                          style={{ background: accentHex }}
                        />

                        {/* Top Row: Code + Status */}
                        <div className="flex items-center justify-between gap-2 ps-2">
                          <span
                            className="font-num text-[11.5px] font-extrabold tracking-wide rounded-lg border px-2 py-0.5"
                            style={{
                              background: 'var(--surface-pill)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            {mo.order_no}
                          </span>
                          <StatusBadge status={mo.status} />
                        </div>

                        {/* Formula Name */}
                        <div className="ps-2">
                          <div className="text-[12.5px] font-bold leading-snug line-clamp-2">
                            {mo.formula_name_ar}
                          </div>
                        </div>

                        {/* Clean Separated Metadata Row */}
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 pt-2.5 ps-2 border-t"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <DeptBadge department={mo.department} />
                          <div className="inline-flex items-center gap-1.5 font-num text-[10.5px] font-bold">
                            <span
                              className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5"
                              style={{
                                background: 'var(--bg-surface)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <Icon3D name="scale" className="h-3 w-3" glow={false} />
                              <span>{fmtNum(mo.planned_weight_kg, 0)} kg</span>
                            </span>
                            {mo.planned_units > 0 && (
                              <span
                                className="rounded-lg border px-2 py-0.5"
                                style={{
                                  background: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {fmtNum(mo.completed_units, 0)}/{fmtNum(mo.planned_units, 0)} {isAr ? 'وحدة' : 'u'}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Progress Track with Explicit Label */}
                        <div className="space-y-1.5 ps-2">
                          <div className="flex items-center justify-between text-[10px]">
                            <span style={{ color: 'var(--text-muted)' }}>
                              {isAr ? 'نسبة الإنجاز' : 'Completion'}
                            </span>
                            <span className="font-num font-extrabold" style={{ color: accentHex }}>
                              {pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--surface-pill)' }}>
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${pct > 0 ? pct : 6}%` }}
                              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                              className={`h-full rounded-full ${!isDone && pct === 0 ? 'animate-pulse opacity-65' : ''}`}
                              style={{
                                background: isDone
                                  ? 'linear-gradient(90deg, #059669, #34d399)'
                                  : 'linear-gradient(90deg, #d97706, #fbbf24)',
                                boxShadow: isDone ? '0 0 8px rgba(16,185,129,0.4)' : '0 0 8px rgba(245,158,11,0.35)',
                              }}
                            />
                          </div>
                        </div>
                      </motion.button>
                    );
                  })
                )}
              </div>
            </SpotlightCard>

            {/* 2. Stock & Expiry Radar */}
            <SpotlightCard
              spotColor="#f59e0b"
              className="p-5 sm:p-6 flex flex-col gap-4"
            >
              {/* Standardized Header */}
              <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      background: 'linear-gradient(145deg, rgba(245,158,11,0.22), var(--bg-surface))',
                      borderColor: 'rgba(245,158,11,0.36)',
                    }}
                  >
                    <Icon3D name="alert" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold tracking-tight leading-snug truncate">
                      {isAr ? 'رادار النواقص والصلاحية' : 'Stock & Expiry Radar'}
                    </h3>
                    <p className="text-[11px] font-num mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                      {isAr
                        ? `${data.lowStockItems.length} نقص خامات · ${data.expiryAlerts.length} قرب صلاحية`
                        : `${data.lowStockItems.length} low stock · ${data.expiryAlerts.length} expiring`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('qc')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-1 text-[10.5px] font-extrabold text-amber-300 shrink-0 transition-all hover:scale-[1.03] cursor-pointer"
                  title={isAr ? 'الانتقال إلى فحص الجودة' : 'Open Quality Control'}
                >
                  <Icon3D name="qc" className="h-3.5 w-3.5" glow={false} />
                  <span>{isAr ? 'جودة' : 'QC'}:</span>
                  <span className="font-num">{data.kpis.pendingQcCount}</span>
                </button>
              </div>

              {/* Compact Summary Strip */}
              <div className="relative z-10 grid grid-cols-2 gap-2">
                <div
                  className="rounded-xl border px-3 py-2 flex items-center justify-between"
                  style={{ background: 'rgba(245, 158, 11, 0.08)', borderColor: 'rgba(245, 158, 11, 0.24)' }}
                >
                  <span className="text-[10px] font-bold text-amber-300/90">
                    {isAr ? 'نقص مخزون' : 'Low Stock'}
                  </span>
                  <span className="font-num text-sm font-extrabold text-amber-400">
                    {data.lowStockItems.length}
                  </span>
                </div>
                <div
                  className="rounded-xl border px-3 py-2 flex items-center justify-between"
                  style={{ background: 'rgba(244, 63, 94, 0.08)', borderColor: 'rgba(244, 63, 94, 0.24)' }}
                >
                  <span className="text-[10px] font-bold text-rose-300/90">
                    {isAr ? 'قرب الصلاحية' : 'Expiring'}
                  </span>
                  <span className="font-num text-sm font-extrabold text-rose-400">
                    {data.expiryAlerts.length}
                  </span>
                </div>
              </div>

              {/* Separated Alert Zones */}
              <div className="relative z-10 flex-1 space-y-3.5 max-h-[380px] overflow-y-auto pe-0.5">
                {data.lowStockItems.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-extrabold text-amber-300/85 px-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400 bravo-pulse-dot" />
                        {isAr ? 'خامات دون الحد الأدنى' : 'Below minimum stock'}
                      </span>
                      <span className="font-num opacity-75">{data.lowStockItems.length}</span>
                    </div>
                    {data.lowStockItems.map((it) => {
                      const avail = Number(it.available) || 0;
                      const min = Math.max(0.01, Number(it.min_stock) || 0);
                      const ratio = Math.min(100, Math.max(6, Math.round((avail / min) * 100)));
                      const deficit = Math.max(0, min - avail);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => setActiveSection('inventory')}
                          className="relative overflow-hidden w-full text-start rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] p-3 space-y-2 transition-all hover:border-amber-400/45 hover:-translate-y-0.5 cursor-pointer"
                        >
                          <span className="absolute inset-y-2.5 start-0 w-[3px] rounded-e-full bg-amber-400" />
                          <div className="flex items-start justify-between gap-2.5 ps-2">
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-extrabold leading-snug truncate">{it.name_ar}</div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                                <span className="rounded-md bg-black/25 px-1.5 py-[1px] border border-white/10 font-bold text-slate-200/85">
                                  {it.code}
                                </span>
                                <span>
                                  {isAr ? 'الحد الأدنى' : 'Min'} {fmtNum(min, 0)} {it.uom_code}
                                </span>
                              </div>
                            </div>
                            <div className="text-end shrink-0 space-y-0.5">
                              <span className="inline-block font-num font-extrabold text-amber-300 rounded-lg border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[11px] whitespace-nowrap">
                                {fmtNum(avail, 1)} {it.uom_code}
                              </span>
                              <div className="font-num text-[9.5px] font-bold text-amber-400/85 whitespace-nowrap">
                                {isAr ? `عجز ${fmtNum(deficit, 1)} ${it.uom_code}` : `-${fmtNum(deficit, 1)} ${it.uom_code}`}
                              </div>
                            </div>
                          </div>
                          {/* Stock Fill Ratio Meter */}
                          <div className="ps-2 flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-black/30">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${ratio}%`,
                                  background: 'linear-gradient(90deg, #f59e0b, #fde047)',
                                }}
                              />
                            </div>
                            <span className="font-num text-[9.5px] font-extrabold text-amber-300/90 min-w-[30px] text-end">
                              {ratio}%
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {data.expiryAlerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-extrabold text-rose-300/85 px-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400 bravo-pulse-dot" />
                        {isAr ? 'تشغيلات تقترب من الانتهاء' : 'Expiring batches (FEFO)'}
                      </span>
                      <span className="font-num opacity-75">{data.expiryAlerts.length}</span>
                    </div>
                    {data.expiryAlerts.map((ex) => {
                      const dLeft = daysUntilExpiry(ex.expiry_date);
                      const dLabel =
                        dLeft === null
                          ? ''
                          : dLeft < 0
                            ? isAr
                              ? `منتهي منذ ${Math.abs(dLeft)} يوم`
                              : `Expired ${Math.abs(dLeft)}d ago`
                            : dLeft === 0
                              ? isAr
                                ? 'ينتهي اليوم'
                                : 'Expires today'
                              : isAr
                                ? `متبقي ${dLeft} يوم`
                                : `${dLeft}d left`;
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => setActiveSection('inventory')}
                          className="relative overflow-hidden w-full text-start rounded-2xl border border-rose-500/28 bg-rose-500/[0.08] p-3 transition-all hover:border-rose-400/50 hover:-translate-y-0.5 cursor-pointer"
                        >
                          <span className="absolute inset-y-2.5 start-0 w-[3px] rounded-e-full bg-rose-400" />
                          <div className="flex items-start justify-between gap-2.5 ps-2">
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-extrabold leading-snug truncate">{ex.name_ar}</div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                                <span className="rounded-md bg-black/25 px-1.5 py-[1px] border border-white/10 font-bold text-slate-200/85">
                                  {ex.lot_number}
                                </span>
                                {Number(ex.qty_on_hand) > 0 && (
                                  <span>
                                    {fmtNum(ex.qty_on_hand, 1)} {ex.uom_code}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-end shrink-0 space-y-0.5">
                              <span className="inline-flex items-center gap-1 font-num font-extrabold text-rose-300 text-[11px] rounded-lg border border-rose-400/30 bg-rose-500/15 px-2 py-0.5 whitespace-nowrap">
                                <Icon3D name="clock" className="h-3 w-3" glow={false} />
                                {String(ex.expiry_date).slice(0, 10)}
                              </span>
                              {dLabel && (
                                <div className="font-num text-[9.5px] font-bold text-rose-400/90">
                                  {dLabel}
                                </div>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {data.lowStockItems.length === 0 && data.expiryAlerts.length === 0 && (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-400/30">
                      <Icon3D name="toast_success" className="h-7 w-7" />
                    </span>
                    <p className="text-xs font-extrabold text-emerald-400">
                      {isAr ? 'جميع الأرصدة والصلاحيات آمنة' : 'All stock & lots within safe thresholds'}
                    </p>
                  </div>
                )}
              </div>
            </SpotlightCard>

            {/* 3. Recent Posted Invoices */}
            <SpotlightCard
              spotColor="var(--accent)"
              className="p-5 sm:p-6 flex flex-col gap-4"
            >
              {/* Standardized Header */}
              <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 22%, var(--bg-elevated)), var(--bg-surface))',
                      borderColor: 'color-mix(in srgb, var(--accent) 36%, transparent)',
                    }}
                  >
                    <Icon3D name="sales" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold tracking-tight leading-snug truncate">
                      {isAr ? 'أحدث الفواتير المعتمدة' : 'Recent Invoices'}
                    </h3>
                    <p className="text-[11px] font-num mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                      {isAr
                        ? `${invoiceStats.count} فواتير · ${invoiceStats.paidCount} مدفوعة`
                        : `${invoiceStats.count} invoices · ${invoiceStats.paidCount} paid`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('sales')}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold shrink-0 transition-all hover:scale-[1.03] cursor-pointer"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 10%, var(--bg-elevated))',
                    borderColor: 'color-mix(in srgb, var(--accent) 28%, transparent)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>{isAr ? 'عرض الكل' : 'View all'}</span>
                  <ArrowUpLeft className="h-3 w-3" />
                </button>
              </div>

              {/* Compact Summary Strip */}
              <div
                className="relative z-10 rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2"
                style={{
                  background: 'linear-gradient(135deg, color-mix(in srgb, var(--accent) 10%, var(--bg-elevated)), rgba(16,185,129,0.06))',
                  borderColor: 'color-mix(in srgb, var(--accent) 26%, var(--border-subtle))',
                }}
              >
                <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'إجمالي أحدث الفواتير' : 'Displayed Total'}
                </span>
                <span className="font-num text-xs sm:text-[13px] font-extrabold whitespace-nowrap" style={{ color: 'var(--accent-bright)' }}>
                  {fmtMoney(invoiceStats.totalAmount)}
                </span>
              </div>

              {/* Invoice Ledger Cards */}
              <div className="relative z-10 flex-1 space-y-2.5">
                {data.recentInvoices.length === 0 ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-center">
                    <Icon3D name="inbox" className="h-9 w-9 opacity-75" />
                    <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                      {isAr ? 'لا توجد فواتير بعد' : 'No invoices yet'}
                    </p>
                  </div>
                ) : (
                  data.recentInvoices.map((inv, idx) => {
                    const st = (inv.status || '').toLowerCase();
                    const isPaid = st === 'paid';
                    const stripeColor = isPaid ? '#10b981' : st === 'partial' ? '#f59e0b' : '#38bdf8';
                    const amt = Number(inv.total) || 0;
                    const shareW = invoiceStats.maxAmount > 0 ? Math.max(12, Math.round((amt / invoiceStats.maxAmount) * 100)) : 0;
                    const dateShort = inv.issued_at ? String(inv.issued_at).slice(0, 10) : '';
                    return (
                      <motion.button
                        key={inv.id}
                        type="button"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: idx * 0.05 }}
                        onClick={() => setActiveSection('sales')}
                        className="group relative overflow-hidden w-full text-start rounded-2xl border p-3.5 space-y-2.5 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                        style={{
                          background: 'color-mix(in srgb, var(--bg-elevated) 78%, transparent)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span
                          className="absolute inset-y-3 start-0 w-[3px] rounded-e-full"
                          style={{ background: stripeColor }}
                        />
                        <div className="flex items-start justify-between gap-3 ps-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="font-num text-[11px] font-extrabold rounded-lg border px-2 py-0.5"
                                style={{
                                  background: 'var(--surface-pill)',
                                  borderColor: 'var(--border-subtle)',
                                }}
                              >
                                {inv.invoice_no}
                              </span>
                              {dateShort && (
                                <span className="font-num text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                                  {dateShort}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-bold leading-snug truncate" style={{ color: 'var(--text-secondary)' }}>
                              {inv.partner_name}
                            </div>
                          </div>

                          <div className="text-end shrink-0 flex flex-col items-end gap-1.5">
                            <div className="text-xs sm:text-[13px] font-num font-extrabold leading-none whitespace-nowrap">
                              {fmtMoney(inv.total, inv.currency_code)}
                            </div>
                            <StatusBadge status={inv.status} />
                          </div>
                        </div>

                        {/* Subtle Relative Ticket Weight Bar */}
                        <div className="h-1 rounded-full overflow-hidden ms-2" style={{ background: 'var(--surface-pill)' }}>
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${shareW}%`,
                              background: isPaid
                                ? 'linear-gradient(90deg, var(--accent), #10b981)'
                                : `linear-gradient(90deg, ${stripeColor}, var(--accent))`,
                              opacity: 0.85,
                            }}
                          />
                        </div>
                      </motion.button>
                    );
                  })
                )}
              </div>
            </SpotlightCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
