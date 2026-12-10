'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
import { DeptBadge, FullFrameImage, KpiCard, SegmentedTabs, SkeletonGrid, SpotlightCard, StatusBadge, CurrencyBadge } from '../ui';
import { Icon3D, type Icon3DName } from '../Icons3D';
import { WORLD_MAP, getWorldTitle } from '@/lib/worlds';
import { assetUrl } from '@/lib/static-preview';
import { getCurrencyDef } from '@/lib/currency-meta';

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
    img: assetUrl('/images/dept-detergents.jpg?v=4'),
    hex: '#38bdf8',
    hexLight: '#0369a1',
  },
  {
    code: 'cosmetics',
    titleAr: 'قسم مستحضرات التجميل',
    titleEn: 'Cosmetics',
    tagAr: 'السيروم والعناية الفاخرة',
    tagEn: 'Serums & Luxury Skincare',
    descAr: 'سيروم فيتامين C، كريمات، لوشن، زيوت نباتية',
    descEn: 'Vitamin C serums, creams, lotions, botanical oils',
    img: assetUrl('/images/dept-cosmetics.jpg?v=4'),
    hex: '#c084fc',
    hexLight: '#6d28d9',
  },
  {
    code: 'perfumes',
    titleAr: 'قسم العطور',
    titleEn: 'Fine Perfumery',
    tagAr: 'العود والزيوت الفرنسية',
    tagEn: 'Oud & Extrait de Parfum',
    descAr: 'عطور زيتية وكحولية، برفانات EDP، معطرات وبخور',
    descEn: 'Fine EDP, concentrated oils, mists & bakhoor',
    img: assetUrl('/images/dept-perfumes.jpg?v=4'),
    hex: '#f5c451',
    hexLight: '#b45309',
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
    locale,
    rtl,
    fmtMoney,
    fmtNum,
    fmtUnit,
    activeCurrency,
    currencyDisplayLocale,
    convertAmount,
    setActiveSection,
    setFocusDepartment,
    activeWorld,
    worldSwitchCounter,
    tenantSwitchCounter,
    visual,
  } = useApp();
  const isLight = visual.theme === 'light_professional';
  const worldCfg = activeWorld ? WORLD_MAP[activeWorld] : null;
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [pulsePanel, setPulsePanel] = useState<'all' | 'orders' | 'alerts' | 'invoices'>('all');
  const [chartView, setChartView] = useState<'rev_profit' | 'rev_cogs'>('rev_profit');
  const [mixMetric, setMixMetric] = useState<'revenue' | 'profit'>('revenue');
  const [hoveredDept, setHoveredDept] = useState<string | null>(null);

  const isAr = locale === 'ar';
  const isFr = locale === 'fr';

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

  const fmtCompactMoney = (val: number) => {
    const conv = convertAmount(val);
    return fmtMoney(val, undefined, Math.abs(conv % 1) < 0.005 ? 0 : getCurrencyDef(activeCurrency).decimals);
  };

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

  const roleInfo = ROLE_LABELS[user?.roleCode || ''] || {
    ar: user?.roleCode || 'مستخدم',
    en: user?.roleCode || 'User',
    scopeAr: 'صلاحية قياسية',
    scopeEn: 'Standard access',
  };
  const displayName = (user?.fullName || '').split('—')[0].trim();

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Executive Dashboard Banner — Harmonized Day (Porcelain) & Night (Obsidian Atelier) Palette */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className={`relative overflow-hidden rounded-[22px] border p-4 sm:p-6 ${isLight ? '' : 'bravo-dark-surface'}`}
        style={
          isLight
            ? {
                background: rtl
                  ? `linear-gradient(270deg, color-mix(in srgb, ${worldCfg ? worldCfg.hex : 'var(--accent)'} 10%, #ffffff) 0%, #ffffff 56%, color-mix(in srgb, ${worldCfg ? worldCfg.hex : 'var(--accent)'} 6%, #f4f7fb) 100%)`
                  : `linear-gradient(90deg, color-mix(in srgb, ${worldCfg ? worldCfg.hex : 'var(--accent)'} 10%, #ffffff) 0%, #ffffff 56%, color-mix(in srgb, ${worldCfg ? worldCfg.hex : 'var(--accent)'} 6%, #f4f7fb) 100%)`,
                borderColor: worldCfg ? `color-mix(in srgb, ${worldCfg.hex} 38%, #cbd5e1)` : '#cbd5e1',
                boxShadow:
                  'inset 0 1px 0 #ffffff, 0 12px 30px -16px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.06)',
                color: '#060b16',
              }
            : {
                background: 'var(--bg-surface)',
                borderColor: worldCfg ? `color-mix(in srgb, ${worldCfg.hex} 46%, var(--border-medium))` : 'var(--border-medium)',
                boxShadow: '0 18px 40px -22px rgba(0, 0, 0, 0.78)',
                color: '#ffffff',
              }
        }
      >
        {/* Soft Ambient Blurred World Backdrop — Night mode only (keeps Day mode clean pure porcelain) */}
        {!isLight && (
          <img
            src={worldCfg ? worldCfg.img : assetUrl('/images/hero-lab.png')}
            alt=""
            aria-hidden="true"
            className="bravo-img-backdrop opacity-40"
          />
        )}

        {/* Directional Gradient Scrim harmonized with active Night theme */}
        {!isLight && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: rtl
                ? `linear-gradient(270deg, color-mix(in srgb, ${worldCfg ? worldCfg.hexDeep : 'var(--accent-deep)'} 38%, var(--bg-surface)) 0%, color-mix(in srgb, var(--bg-surface) 88%, #020617) 56%, color-mix(in srgb, var(--bg-base) 76%, transparent) 100%)`
                : `linear-gradient(90deg, color-mix(in srgb, ${worldCfg ? worldCfg.hexDeep : 'var(--accent-deep)'} 38%, var(--bg-surface)) 0%, color-mix(in srgb, var(--bg-surface) 88%, #020617) 56%, color-mix(in srgb, var(--bg-base) 76%, transparent) 100%)`,
            }}
          />
        )}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] z-20"
          style={{
            background: worldCfg
              ? worldCfg.gradient
              : 'linear-gradient(90deg, var(--accent-deep), var(--accent), var(--accent-deep))',
          }}
        />

        {/* Responsive 2-Column Editorial Hero: Identity on Start + Full-Size Studio Photo Window on End */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch gap-4 lg:gap-6">
          <div className="lg:col-span-7 xl:col-span-7 flex flex-col justify-center gap-3.5 min-w-0">
            {/* Top: Clear Section & World Identity */}
            <div className="flex items-center gap-3.5 max-w-xl">
              <span
                className="bravo-icon-tile-3d h-12 w-12 rounded-2xl border-white/30"
                style={{
                  background: worldCfg
                    ? worldCfg.gradient
                    : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                  borderColor: worldCfg ? worldCfg.hexDeep : 'var(--accent-deep)',
                  boxShadow: isLight
                    ? `0 8px 18px -10px ${worldCfg ? worldCfg.hex : 'var(--accent)'}`
                    : worldCfg
                      ? `0 8px 24px -10px ${worldCfg.glow}`
                      : undefined,
                }}
              >
                <Icon3D name={worldCfg ? worldCfg.icon : 'dashboard'} size="xl" />
              </span>
              <div className="leading-tight min-w-0">
                <div
                  className="text-[11.5px] font-extrabold"
                  style={{
                    color: isLight
                      ? (worldCfg ? worldCfg.hexDeep : 'var(--accent-deep)')
                      : (worldCfg ? worldCfg.hexBright : '#fde68a'),
                  }}
                >
                  {worldCfg
                    ? isAr
                      ? worldCfg.nameAr
                      : worldCfg.nameEn
                    : isAr
                      ? 'القسم الحالي'
                      : isFr
                        ? 'Section actuelle'
                        : 'Current Section'}
                </div>
                <div
                  className="text-base sm:text-xl font-extrabold truncate"
                  style={{ color: isLight ? '#060b16' : '#ffffff' }}
                >
                  {worldCfg
                    ? isAr
                      ? `لوحة قيادة ${worldCfg.shortAr}`
                      : `${worldCfg.shortEn} Dashboard`
                    : isAr
                      ? 'لوحة القيادة التنفيذية'
                      : isFr
                        ? 'Tableau de bord exécutif'
                        : 'Executive Dashboard'}
                </div>
              </div>
            </div>

            {/* Bottom: Clean User, Role/Permission & Company Strip */}
            <div className="space-y-2.5 max-w-2xl">
              <div className="space-y-1">
                <h1
                  className="text-xl sm:text-[27px] font-black leading-snug"
                  style={{
                    color: isLight ? '#020617' : '#ffffff',
                    textShadow: isLight ? 'none' : '0 2px 10px rgba(0, 0, 0, 0.35)',
                  }}
                >
                  {isAr ? `أهلاً، ${displayName}` : isFr ? `Bonjour, ${displayName}` : `Welcome, ${displayName}`}
                </h1>
                <p
                  className="text-xs sm:text-[13.5px] flex items-center gap-1.5 font-bold"
                  style={{ color: isLight ? '#334155' : '#e2e8f0' }}
                >
                  <Icon3D name="building" size="sm" />
                  <span className="truncate">{user?.companyName}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11.5px]">
                <span
                  className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 font-extrabold text-white shadow-sm"
                  style={
                    isLight
                      ? {
                          background: worldCfg
                            ? worldCfg.gradient
                            : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                          borderColor: worldCfg ? worldCfg.hexDeep : 'var(--accent-deep)',
                          color: '#ffffff',
                        }
                      : {
                          background: 'var(--bg-elevated)',
                          borderColor: worldCfg
                            ? `color-mix(in srgb, ${worldCfg.hexBright} 44%, var(--border-medium))`
                            : 'var(--border-medium)',
                          color: '#ffffff',
                        }
                  }
                >
                  <Icon3D name="user_role" size="sm" glow={false} />
                  <span>{isAr ? roleInfo.ar : roleInfo.en}</span>
                  <span className="h-3 w-px bg-white/35" />
                  <span
                    className="font-bold"
                    style={{
                      color: isLight
                        ? 'rgba(255, 255, 255, 0.96)'
                        : (worldCfg ? worldCfg.hexBright : '#fde68a'),
                    }}
                  >
                    {isAr ? roleInfo.scopeAr : roleInfo.scopeEn}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Full-Bleed Responsive Studio Photo Window — original generous size */}
          <div className="lg:col-span-5 xl:col-span-5 w-full flex">
            <div
              className="relative w-full aspect-[16/9] lg:aspect-auto lg:min-h-[225px] xl:min-h-[250px] lg:h-full rounded-2xl overflow-hidden border-2"
              style={{
                borderColor: isLight
                  ? (worldCfg ? `color-mix(in srgb, ${worldCfg.hex} 58%, #cbd5e1)` : '#cbd5e1')
                  : (worldCfg ? `color-mix(in srgb, ${worldCfg.hexBright} 48%, rgba(255,255,255,0.2))` : 'rgba(252,211,77,0.35)'),
                boxShadow: isLight
                  ? '0 14px 28px -14px rgba(15, 23, 42, 0.28)'
                  : '0 18px 40px -16px rgba(0, 0, 0, 0.85)',
              }}
            >
              <FullFrameImage
                src={worldCfg ? worldCfg.img : '/images/hero-lab.png'}
                alt={worldCfg ? (isAr ? worldCfg.nameAr : worldCfg.worldTitleEn) : 'BRAVO Industrial Chemistry & Perfumery Laboratory'}
                objectPosition={
                  activeWorld === 'cosmetics'
                    ? 'center 22%'
                    : activeWorld === 'detergents'
                      ? 'center 66%'
                      : activeWorld === 'perfumes'
                        ? 'center 50%'
                        : 'center 58%'
                }
                loading="eager"
                zoomable
                className="absolute inset-0 h-full w-full"
              />
            </div>
          </div>
        </div>

        {/* 4 Quick Action Shortcuts positioned directly below the section photo */}
        <div
          className="relative z-10 mt-3.5 sm:mt-4 pt-3.5 sm:pt-4 border-t grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5"
          style={{
            borderColor: isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.12)',
          }}
        >
          {(
            [
              {
                id: 'pos' as const,
                label: isAr ? 'نقطة البيع' : isFr ? 'Caisse POS' : 'Open POS',
                icon: 'pos' as Icon3DName,
                grad: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                border: 'rgba(16, 185, 129, 0.55)',
              },
              {
                id: 'sales' as const,
                label: isAr ? 'فاتورة مبيعات' : isFr ? 'Vente' : 'Sales Invoice',
                icon: 'sales' as Icon3DName,
                grad: worldCfg
                  ? `linear-gradient(135deg, color-mix(in srgb, ${worldCfg.hex} 72%, #020617) 0%, ${worldCfg.hexDeep} 100%)`
                  : 'linear-gradient(135deg, #d97706 0%, #92400e 100%)',
                border: worldCfg
                  ? `color-mix(in srgb, ${worldCfg.hexBright} 50%, transparent)`
                  : 'rgba(251, 191, 36, 0.55)',
              },
              {
                id: 'manufacturing' as const,
                label: isAr ? 'أمر تصنيع' : isFr ? 'Production' : 'Work Order',
                icon: 'manufacturing' as Icon3DName,
                grad: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                border: 'rgba(56, 189, 248, 0.5)',
              },
              {
                id: 'formulations' as const,
                label: isAr ? 'التركيبات' : isFr ? 'Formules' : 'Formulations',
                icon: 'formulations' as Icon3DName,
                grad: 'linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%)',
                border: 'rgba(167, 139, 250, 0.5)',
              },
            ]
          ).map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => setActiveSection(act.id)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] cursor-pointer min-w-0"
              style={{
                background: act.grad,
                borderColor: act.border,
              }}
            >
              <Icon3D name={act.icon} className="h-4 w-4 shrink-0" glow={false} />
              <span className="truncate">{act.label}</span>
            </button>
          ))}
        </div>
      </motion.section>

      {err && (
        <div
          className="bravo-card p-4 border-rose-400/50 text-white text-xs font-extrabold shadow-sm"
          style={{ background: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' }}
        >
          {err}
        </div>
      )}

      {loading && !data ? (
        <SkeletonGrid count={4} />
      ) : data ? (
        <>
          {/* 4 Luminous Spotlight KPI Cards with Vector Sparklines */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
            <KpiCard
              index={0}
              label={isAr ? 'إجمالي الإيرادات' : 'Total Revenue'}
              value={fmtMoney(data.kpis.totalRevenue)}
              sub={
                isAr ? (
                  <>
                    <span>التكاليف والمصروفات:</span>
                    {fmtMoney(data.kpis.totalExpenses)}
                  </>
                ) : (
                  <>
                    <span>COGS & Expenses:</span>
                    {fmtMoney(data.kpis.totalExpenses)}
                  </>
                )
              }
              icon={<Icon3D name="revenue" className="h-6 w-6" />}
              accent={worldCfg ? worldCfg.hex : '#e5b94c'}
              badge={isAr ? 'معتمد' : 'Posted'}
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
                    ? 'ميزان المراجعة والميزانية متوازنان'
                    : 'Trial Balance & Sheet Balanced'
                  : isAr
                    ? 'مراجعة القيود المحاسبية'
                    : 'Check Ledger'
              }
              icon={<Icon3D name="profit" className="h-6 w-6" />}
              accent={Number(data.kpis.netProfit) < 0 ? '#fb7185' : '#10b981'}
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
              accent={activeWorld === 'detergents' ? '#7c3aed' : '#38bdf8'}
              badge={isAr ? 'سيولة فورية' : locale === 'fr' ? 'Liquidité' : 'Liquid'}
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

          {/* 3 Compact Division Quick-Entry Cards (unfiltered view, no duplicate sales/profit figures) */}
          {!activeWorld && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="text-xs sm:text-sm font-extrabold tracking-tight">
                {isAr ? 'دخول سريع لتركيبات الأقسام' : isFr ? 'Accès rapide aux divisions' : 'Quick Division Access'}
              </h2>
              <button
                type="button"
                onClick={() => openDivision('all')}
                className="bravo-btn bravo-btn-ghost rounded-xl px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isAr ? 'كل التركيبات' : isFr ? 'Toutes' : 'All formulas'}</span>
                <Icon3D name="arrow_go" size="xs" glow={false} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {DEPT_META.map((d, i) => (
                <motion.button
                  key={d.code}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 + i * 0.04, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => openDivision(d.code)}
                  className={`group relative flex items-center gap-3 rounded-2xl border p-2.5 text-start transition-all duration-200 hover:-translate-y-0.5 cursor-pointer ${isLight ? '' : 'bravo-dark-surface'}`}
                  style={{
                    background: isLight ? '#ffffff' : 'var(--bg-surface)',
                    borderColor: isLight ? '#cbd5e1' : 'var(--border-medium)',
                    boxShadow: isLight
                      ? '0 4px 14px -8px rgba(15, 23, 42, 0.14)'
                      : '0 10px 26px -16px rgba(0, 0, 0, 0.65)',
                  }}
                >
                  <span
                    className="absolute inset-y-2.5 start-0 w-[3px] rounded-e-full transition-opacity opacity-80 group-hover:opacity-100"
                    style={{ background: isLight ? d.hexLight : d.hex }}
                  />
                  <div
                    className="relative h-12 w-[74px] sm:h-14 sm:w-[84px] shrink-0 rounded-xl overflow-hidden border ms-1"
                    style={{ borderColor: isLight ? `color-mix(in srgb, ${d.hexLight} 38%, #cbd5e1)` : `color-mix(in srgb, ${d.hex} 42%, transparent)` }}
                  >
                    <FullFrameImage
                      src={d.img}
                      alt={isAr ? d.titleAr : d.titleEn}
                      className="absolute inset-0 h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon3D name={d.code as 'perfumes' | 'cosmetics' | 'detergents'} size="xs" glow={false} />
                      <span className="text-xs sm:text-[13px] font-extrabold truncate" style={{ color: isLight ? '#020617' : '#ffffff' }}>
                        {isAr ? d.titleAr : d.titleEn}
                      </span>
                    </div>
                    <p className="text-[10.5px] font-semibold truncate" style={{ color: isLight ? d.hexLight : d.hex }}>
                      {isAr ? d.tagAr : d.tagEn}
                    </p>
                  </div>
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-transform duration-200 group-hover:scale-110"
                    style={{
                      background: isLight ? '#f1f5f9' : 'var(--bg-elevated)',
                      borderColor: isLight ? '#cbd5e1' : 'var(--border-medium)',
                    }}
                  >
                    <Icon3D name="arrow_go" size="xs" glow={false} />
                  </span>
                </motion.button>
              ))}
            </div>
          </div>
          )}

          {/* Analytics Bento Row: Interactive Area Chart + Interactive Division Mix (Donut) */}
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
                  ariaLabel={isAr ? 'مقياس بيانات الرسم البياني' : isFr ? 'Mesure du graphique' : 'Chart metric'}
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
                    <AreaChart
                      data={data.trend.map((pt) => ({
                        ...pt,
                        revenue: Number(convertAmount(pt.revenue).toFixed(2)),
                        profit: Number(convertAmount(pt.profit).toFixed(2)),
                        cogs: Number(convertAmount(pt.cogs).toFixed(2)),
                      }))}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="bravoRevGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={worldCfg ? worldCfg.hex : '#e5b94c'} stopOpacity={0.38} />
                          <stop offset="95%" stopColor={worldCfg ? worldCfg.hex : '#e5b94c'} stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="bravoProfGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" stopOpacity={0.38} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="bravoCogsGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={activeWorld === 'detergents' ? '#a855f7' : '#38bdf8'} stopOpacity={0.36} />
                          <stop offset="95%" stopColor={activeWorld === 'detergents' ? '#a855f7' : '#38bdf8'} stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 6" vertical={false} stroke={isLight ? 'rgba(15,23,42,0.12)' : 'rgba(148,163,184,0.12)'} />
                      <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: isLight ? '#334155' : '#94a3b8', fontSize: 11, fontWeight: 600 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: isLight ? '#334155' : '#94a3b8', fontSize: 11, fontWeight: 600 }} />
                      <Tooltip
                        labelStyle={{ color: isLight ? '#020617' : '#f8fafc', fontWeight: 800 }}
                        itemStyle={{ color: isLight ? '#0f172a' : '#f8fafc', fontWeight: 700 }}
                        contentStyle={
                          isLight
                            ? {
                                background: '#ffffff',
                                border: '1.5px solid #94a3b8',
                                borderRadius: 14,
                                fontSize: 12,
                                fontWeight: 700,
                                color: '#020617',
                                boxShadow: '0 14px 32px -12px rgba(15, 23, 42, 0.2)',
                              }
                            : {
                                background: 'var(--bg-surface)',
                                border: '1px solid var(--border-medium)',
                                borderRadius: 14,
                                fontSize: 12,
                                fontWeight: 700,
                                color: '#f8fafc',
                                boxShadow: '0 18px 40px -10px rgba(0, 0, 0, 0.8)',
                              }
                        }
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        name={isAr ? 'الإيرادات' : 'Revenue'}
                        stroke={worldCfg ? worldCfg.hex : '#e5b94c'}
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
                          stroke={activeWorld === 'detergents' ? '#a855f7' : '#38bdf8'}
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
                            ? `تحليل مبيعات ${worldCfg.shortAr}`
                            : `${worldCfg.shortEn} Sales & Margin`
                          : isAr
                            ? 'توزيع المبيعات حسب القسم'
                            : 'Division Sales Mix'}
                      </h3>
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {worldCfg
                          ? donutData.mode === 'products'
                            ? isAr
                              ? `حصة منتجات ${worldCfg.shortAr}`
                              : `${worldCfg.shortEn} product share`
                            : isAr
                              ? `هيكل الإيراد والربح والتكلفة لـ${worldCfg.shortAr}`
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
                    className="inline-flex flex-col items-end shrink-0 rounded-xl border border-emerald-400/50 px-3 py-1.5 text-end text-white shadow-xs"
                    style={{
                      background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                    }}
                  >
                    <span className="text-[9px] font-bold text-white/90 leading-none">
                      {isAr ? 'متوسط الهامش' : 'Avg Margin'}
                    </span>
                    <span className="font-num text-xs font-black text-white leading-tight mt-0.5">
                      {donutData.avgMargin}%
                    </span>
                  </span>
                </div>

                {/* Row 2: Dedicated Full-Width 2-Column Executive Metric Switcher (Zero Overlap) */}
                <div
                  className="grid grid-cols-2 gap-1.5 rounded-2xl border p-1.5"
                  style={{
                    background: 'var(--bg-elevated)',
                    borderColor: 'var(--border-medium)',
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
                          {fmtNum(convertAmount(opt.total), Math.abs(convertAmount(opt.total)) < 100 ? 2 : 0)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Recessed Solid Donut Dial Chamber */}
                <div
                  className="relative flex flex-col items-center justify-center rounded-2xl border py-3.5 px-3"
                  style={{
                    background: isLight ? '#eef3f9' : 'color-mix(in srgb, var(--bg-surface) 76%, #020617)',
                    borderColor: 'var(--border-medium)',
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
                              {fmtNum(
                                convertAmount(donutData.total),
                                Math.abs(convertAmount(donutData.total) % 1) < 0.005 ? 0 : getCurrencyDef(activeCurrency).decimals
                              )}
                            </span>
                            <CurrencyBadge code={activeCurrency} size="xs" gleam showCoin={false} locale={currencyDisplayLocale} className="mt-0.5" />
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
                          background: 'var(--bg-elevated)',
                          borderColor: isActive ? item.color : 'var(--border-medium)',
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
                                className="relative h-10 w-[72px] rounded-xl overflow-hidden border"
                                style={{
                                  borderColor: `color-mix(in srgb, ${item.color} 50%, transparent)`,
                                  boxShadow: isActive ? `0 0 10px -2px ${item.color}` : undefined,
                                }}
                              >
                                <FullFrameImage src={item.img} alt={item.name} className="absolute inset-0 h-full w-full" />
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
                                    className="inline-flex items-center gap-0.5 rounded-full px-2 py-[1px] text-[9.5px] font-extrabold shrink-0 border border-white/20 text-white shadow-xs"
                                    style={{
                                      background: `linear-gradient(135deg, ${item.color} 0%, color-mix(in srgb, ${item.color} 62%, #020617) 100%)`,
                                    }}
                                  >
                                    <Icon3D name="control_plane" size="xs" glow={false} />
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
                                            ? `ربح ${fmtCompactMoney(item.profit)}`
                                            : `Profit ${fmtCompactMoney(item.profit)}`
                                          : isAr
                                            ? `مبيعات ${fmtCompactMoney(item.revenue)}`
                                            : `Sales ${fmtCompactMoney(item.revenue)}`}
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
                              className="font-num min-w-[46px] text-center rounded-lg px-2 py-1 text-[11px] font-extrabold border border-white/20 text-white shadow-xs"
                              style={{
                                background: `linear-gradient(135deg, ${item.color} 0%, color-mix(in srgb, ${item.color} 62%, #020617) 100%)`,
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
            </SpotlightCard>
          </div>

          {/* Elevated Operational Pulse Section Header & 4 Clear Interactive Filter Tabs */}
          {(() => {
            const ordersCount = data.activeOrders.length;
            const alertsCount = data.lowStockItems.length + data.expiryAlerts.length;
            const invoicesCount = data.recentInvoices.length;
            const totalCount = ordersCount + alertsCount + invoicesCount;

            const pulseTabs: {
              id: 'all' | 'orders' | 'alerts' | 'invoices';
              label: string;
              sub: string;
              icon: Icon3DName;
              count: number;
              accent: string;
              accentLight: string;
              activeGrad: string;
              activeBorder: string;
            }[] = [
              {
                id: 'all',
                label: isAr ? 'الكل' : isFr ? 'Tout' : 'All',
                sub: isAr ? 'عرض جميع اللوحات' : isFr ? 'Toutes les vues' : 'All 3 panels',
                icon: 'grid',
                count: totalCount,
                accent: worldCfg ? worldCfg.hex : '#e5b94c',
                accentLight: worldCfg ? worldCfg.hexDeep : '#b45309',
                activeGrad: worldCfg
                  ? `linear-gradient(135deg, color-mix(in srgb, ${worldCfg.hex} 72%, #020617) 0%, ${worldCfg.hexDeep} 100%)`
                  : 'linear-gradient(135deg, #334155 0%, #0f172a 100%)',
                activeBorder: worldCfg ? worldCfg.hexBright : 'rgba(148, 163, 184, 0.55)',
              },
              {
                id: 'orders',
                label: isAr ? 'التصنيع' : isFr ? 'Production' : 'Production',
                sub: isAr ? 'أوامر وخط الإنتاج' : isFr ? 'Ordres actifs' : 'Active orders',
                icon: 'manufacturing',
                count: ordersCount,
                accent: '#38bdf8',
                accentLight: '#0369a1',
                activeGrad: 'linear-gradient(135deg, #0284c7 0%, #075985 100%)',
                activeBorder: 'rgba(56, 189, 248, 0.65)',
              },
              {
                id: 'alerts',
                label: isAr ? 'التنبيهات' : isFr ? 'Alertes' : 'Alerts',
                sub:
                  alertsCount > 0
                    ? isAr
                      ? 'نواقص وصلاحية'
                      : isFr
                        ? 'Stock & péremption'
                        : 'Stock & expiry'
                    : isAr
                      ? 'الأرصدة آمنة'
                      : isFr
                        ? 'Tout est bon'
                        : 'All safe',
                icon: 'alert',
                count: alertsCount,
                accent: alertsCount > 0 ? '#f59e0b' : '#10b981',
                accentLight: alertsCount > 0 ? '#b45309' : '#047857',
                activeGrad:
                  alertsCount > 0
                    ? 'linear-gradient(135deg, #d97706 0%, #92400e 100%)'
                    : 'linear-gradient(135deg, #059669 0%, #065f46 100%)',
                activeBorder: alertsCount > 0 ? 'rgba(251, 191, 36, 0.65)' : 'rgba(52, 211, 153, 0.65)',
              },
              {
                id: 'invoices',
                label: isAr ? 'الفواتير' : isFr ? 'Factures' : 'Invoices',
                sub: isAr ? 'أحدث المبيعات' : isFr ? 'Ventes récentes' : 'Recent sales',
                icon: 'sales',
                count: invoicesCount,
                accent: '#10b981',
                accentLight: '#047857',
                activeGrad: 'linear-gradient(135deg, #059669 0%, #065f46 100%)',
                activeBorder: 'rgba(52, 211, 153, 0.65)',
              },
            ];

            return (
              <section
                className={`relative overflow-hidden rounded-[20px] border p-3.5 sm:p-4 lg:p-5 space-y-3.5 ${isLight ? '' : 'bravo-dark-surface'}`}
                style={{
                  background: isLight
                    ? 'linear-gradient(180deg, #ffffff 0%, #f6f9fc 100%)'
                    : 'var(--bg-surface)',
                  borderColor: isLight ? '#cbd5e1' : 'var(--border-medium)',
                  boxShadow: isLight
                    ? '0 8px 24px -16px rgba(15, 23, 42, 0.14)'
                    : '0 14px 32px -20px rgba(0, 0, 0, 0.7)',
                }}
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px]"
                  style={{
                    background: worldCfg
                      ? worldCfg.gradient
                      : 'linear-gradient(90deg, #0284c7, #f59e0b, #10b981)',
                  }}
                />

                {/* Top Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-xs"
                      style={{
                        background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 20%, var(--bg-elevated)), var(--bg-surface))',
                        borderColor: 'color-mix(in srgb, var(--accent) 36%, transparent)',
                      }}
                    >
                      <Icon3D name="history" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2
                          className="text-sm sm:text-base font-black tracking-tight truncate"
                          style={{ color: isLight ? '#020617' : '#ffffff' }}
                        >
                          {isAr ? 'آخر العمليات والتنبيهات' : isFr ? 'Activité récente et alertes' : 'Recent Activity & Alerts'}
                        </h2>
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold border shrink-0"
                          style={{
                            background: isLight ? 'rgba(5, 150, 105, 0.1)' : 'rgba(16, 185, 129, 0.14)',
                            borderColor: isLight ? 'rgba(5, 150, 105, 0.35)' : 'rgba(52, 211, 153, 0.38)',
                            color: isLight ? '#047857' : '#34d399',
                          }}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 bravo-pulse-dot" />
                          {isAr ? 'مباشر' : isFr ? 'En direct' : 'Live'}
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs font-medium mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                        {isAr
                          ? 'متابعة سريعة لخط الإنتاج، النواقص والصلاحية، وأحدث الفواتير'
                          : isFr
                            ? 'Suivi rapide de la production, alertes stock et factures récentes'
                            : 'Live view of production orders, stock alerts, and recent invoices'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4 Spacious Color-Coded Interactive Filter Cards (2x2 on mobile, 4-across on sm+) */}
                <div
                  role="tablist"
                  aria-label={isAr ? 'تصفية آخر العمليات والتنبيهات' : 'Filter recent activity'}
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5"
                >
                  {pulseTabs.map((t) => {
                    const active = pulsePanel === t.id;
                    const toneColor = isLight ? t.accentLight : t.accent;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPulsePanel(t.id)}
                        className="group relative overflow-hidden flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 sm:px-3.5 sm:py-3 text-start transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer min-w-0"
                        style={
                          active
                            ? {
                                background: t.activeGrad,
                                borderColor: t.activeBorder,
                                color: '#ffffff',
                                boxShadow: `0 10px 22px -12px ${t.accent}`,
                              }
                            : {
                                background: isLight ? '#f1f5f9' : 'var(--bg-elevated)',
                                borderColor: isLight ? '#cbd5e1' : 'var(--border-medium)',
                                color: isLight ? '#0f172a' : '#f1f5f9',
                              }
                        }
                      >
                        {!active && (
                          <span
                            className="absolute inset-y-2.5 start-0 w-[3px] rounded-e-full opacity-80 group-hover:opacity-100 transition-opacity"
                            style={{ background: toneColor }}
                          />
                        )}

                        <div className={`flex items-center gap-2 sm:gap-2.5 min-w-0 ${!active ? 'ps-1.5' : ''}`}>
                          <span
                            className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border"
                            style={
                              active
                                ? {
                                    background: 'rgba(255, 255, 255, 0.16)',
                                    borderColor: 'rgba(255, 255, 255, 0.28)',
                                  }
                                : {
                                    background: isLight ? '#ffffff' : 'var(--bg-surface)',
                                    borderColor: `color-mix(in srgb, ${toneColor} 34%, transparent)`,
                                  }
                            }
                          >
                            <Icon3D name={t.icon} className="h-4 w-4 sm:h-[18px] sm:w-[18px]" glow={false} />
                          </span>
                          <div className="min-w-0 leading-tight">
                            <div className="text-xs sm:text-[13px] font-black truncate">
                              {t.label}
                            </div>
                            <div
                              className="text-[10px] font-semibold truncate mt-0.5 hidden sm:block"
                              style={{
                                color: active ? 'rgba(255, 255, 255, 0.85)' : 'var(--text-muted)',
                              }}
                            >
                              {t.sub}
                            </div>
                          </div>
                        </div>

                        <span
                          className="font-num shrink-0 min-w-[28px] h-7 px-2 inline-flex items-center justify-center rounded-xl text-xs font-black border"
                          style={
                            active
                              ? {
                                  background: 'rgba(2, 6, 23, 0.34)',
                                  borderColor: 'rgba(255, 255, 255, 0.35)',
                                  color: '#ffffff',
                                }
                              : {
                                  background: `color-mix(in srgb, ${toneColor} ${isLight ? '13%' : '18%'}, transparent)`,
                                  borderColor: `color-mix(in srgb, ${toneColor} 38%, transparent)`,
                                  color: toneColor,
                                }
                          }
                        >
                          {fmtNum(t.count, 0)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* Operational Pulse Feed (3 Harmonized Executive Columns) */}
          <div className={`grid grid-cols-1 gap-5 items-stretch ${pulsePanel === 'all' ? 'xl:grid-cols-3' : 'xl:grid-cols-1'}`}>
            {/* 1. Manufacturing Pipeline */}
            {(pulsePanel === 'all' || pulsePanel === 'orders') && (
            <SpotlightCard
              spotColor="var(--dept-manufacturing)"
              className="p-5 sm:p-6 flex flex-col gap-4"
            >
              {/* Standardized Header */}
              <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 shadow-xs"
                    style={{
                      background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #075985 100%)',
                    }}
                  >
                    <Icon3D name="manufacturing" className="h-5 w-5" glow={false} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold tracking-tight leading-snug truncate">
                      {isAr ? 'خط التصنيع والأوامر' : isFr ? 'Pipeline de production' : 'Manufacturing Pipeline'}
                    </h3>
                    <p className="text-[11px] mt-0.5 truncate font-num" style={{ color: 'var(--text-muted)' }}>
                      {isAr
                        ? `إجمالي الوزن: ${fmtNum(moStats.totalKg, 0)} ${fmtUnit('kg')}`
                        : isFr
                          ? `Poids total : ${fmtNum(moStats.totalKg, 0)} ${fmtUnit('kg')}`
                          : `Total weight: ${fmtNum(moStats.totalKg, 0)} ${fmtUnit('kg')}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('manufacturing')}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-1 text-[10.5px] font-extrabold text-white shrink-0 transition-all hover:brightness-110 cursor-pointer shadow-xs"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 68%, #020617) 100%)',
                  }}
                >
                  <span>{isAr ? 'عرض الكل' : 'View all'}</span>
                  <Icon3D name="arrow_go" size="xs" glow={false} />
                </button>
              </div>

              {/* Solid Full-Color Summary Strip */}
              <div className="relative z-10 grid grid-cols-3 gap-2">
                <div
                  className="rounded-xl border border-white/15 px-2.5 py-2.5 text-center text-white shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)' }}
                >
                  <div className="text-[9.5px] font-bold text-white/90">
                    {isAr ? 'الإجمالي' : 'Total'}
                  </div>
                  <div className="font-num text-sm font-black mt-0.5 text-white">{moStats.total}</div>
                </div>
                <div
                  className="rounded-xl border border-amber-400/50 px-2.5 py-2.5 text-center text-white shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' }}
                >
                  <div className="text-[9.5px] font-bold text-white/90">
                    {isAr ? 'قيد التشغيل' : 'Active'}
                  </div>
                  <div className="font-num text-sm font-black mt-0.5 text-white">{moStats.inProgress}</div>
                </div>
                <div
                  className="rounded-xl border border-emerald-400/50 px-2.5 py-2.5 text-center text-white shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #059669 0%, #065f46 100%)' }}
                >
                  <div className="text-[9.5px] font-bold text-white/90">
                    {isAr ? 'مكتمل' : 'Done'}
                  </div>
                  <div className="font-num text-sm font-black mt-0.5 text-white">{moStats.completed}</div>
                </div>
              </div>

              {/* Order Cards — Solid Opaque Layered Surfaces */}
              <div className="relative z-10 flex-1 space-y-3">
                {data.activeOrders.length === 0 ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-center">
                    <Icon3D name="inbox" className="h-9 w-9 opacity-75" />
                    <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                      {isAr ? 'لا توجد أوامر تصنيع بعد' : 'No manufacturing orders yet'}
                    </p>
                  </div>
                ) : (
                  (pulsePanel === 'all' ? data.activeOrders.slice(0, 4) : data.activeOrders)
                    .map((mo, idx) => {
                    const isDone = mo.status === 'completed';
                    const pct = isDone
                      ? 100
                      : mo.planned_units > 0
                        ? Math.min(100, Math.round((mo.completed_units / mo.planned_units) * 100))
                        : 0;
                    const accentHex = isDone ? '#10b981' : '#f59e0b';
                    const solidCardBg = isLight
                      ? `color-mix(in srgb, ${accentHex} 9%, #eaf0f7)`
                      : `color-mix(in srgb, ${accentHex} 14%, var(--bg-elevated))`;
                    const solidCardBorder = isLight
                      ? `color-mix(in srgb, ${accentHex} 38%, #94a3b8)`
                      : `color-mix(in srgb, ${accentHex} 42%, var(--border-medium))`;
                    const solidPillBg = isLight ? '#dce5f0' : 'var(--bg-elevated-2)';
                    return (
                      <motion.button
                        key={mo.id}
                        type="button"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: idx * 0.05 }}
                        onClick={() => setActiveSection('manufacturing')}
                        className="group relative overflow-hidden w-full text-start rounded-2xl border p-3.5 space-y-3 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-sm"
                        style={{
                          background: solidCardBg,
                          borderColor: solidCardBorder,
                        }}
                      >
                        <span
                          className="absolute inset-y-3 start-0 w-[3.5px] rounded-e-full"
                          style={{ background: accentHex }}
                        />

                        {/* Top Row: Code + Status */}
                        <div className="flex items-center justify-between gap-2 ps-2">
                          <span
                            className="font-num text-[11.5px] font-extrabold tracking-wide rounded-lg border px-2.5 py-0.5 text-white shadow-xs"
                            style={{
                              background: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
                              borderColor: 'rgba(255,255,255,0.18)',
                            }}
                          >
                            {mo.order_no}
                          </span>
                          <StatusBadge status={mo.status} />
                        </div>

                        {/* Formula Name */}
                        <div className="ps-2">
                          <div className="text-[12.5px] font-extrabold leading-snug line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                            {mo.formula_name_ar}
                          </div>
                        </div>

                        {/* Clean Separated Metadata Row */}
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 pt-2.5 ps-2 border-t"
                          style={{ borderColor: solidCardBorder }}
                        >
                          {!worldCfg ? (
                            <DeptBadge department={mo.department} />
                          ) : (
                            <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                              {isAr ? 'أمر إنتاج' : isFr ? 'Ordre prod.' : 'Production Order'}
                            </span>
                          )}
                          <div className="inline-flex items-center gap-1.5 font-num text-[10.5px] font-extrabold">
                            <span
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5"
                              style={{
                                background: solidPillBg,
                                borderColor: 'var(--border-medium)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              <Icon3D name="scale" size="xs" glow={false} />
                              <span>{fmtNum(mo.planned_weight_kg, 0)} {fmtUnit('kg')}</span>
                            </span>
                            {mo.planned_units > 0 && (
                              <span
                                className="rounded-lg border px-2.5 py-0.5"
                                style={{
                                  background: solidPillBg,
                                  borderColor: 'var(--border-medium)',
                                  color: 'var(--text-primary)',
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
                            <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
                              {isAr ? 'نسبة الإنجاز' : 'Completion'}
                            </span>
                            <span className="font-num font-black" style={{ color: isDone ? (isLight ? '#047857' : '#34d399') : (isLight ? '#b45309' : '#fbbf24') }}>
                              {pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden" style={{ background: isLight ? '#cbd5e1' : 'var(--bg-elevated-2)' }}>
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
                {pulsePanel === 'all' && data.activeOrders.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setPulsePanel('orders')}
                    className="w-full rounded-xl border border-dashed py-2 text-[11px] font-extrabold transition-colors hover:brightness-110 cursor-pointer"
                    style={{
                      borderColor: 'var(--border-medium)',
                      color: 'var(--text-secondary)',
                      background: 'var(--bg-elevated)',
                    }}
                  >
                    {isAr
                      ? `عرض ${fmtNum(data.activeOrders.length - 4, 0)} أوامر إضافية`
                      : isFr
                        ? `Voir ${fmtNum(data.activeOrders.length - 4, 0)} ordres de plus`
                        : `Show ${fmtNum(data.activeOrders.length - 4, 0)} more orders`}
                  </button>
                )}
              </div>
            </SpotlightCard>
            )}

            {/* 2. Stock & Expiry Radar */}
            {(pulsePanel === 'all' || pulsePanel === 'alerts') && (
            <SpotlightCard
              spotColor="#f59e0b"
              className="p-5 sm:p-6 flex flex-col gap-4"
            >
              {/* Standardized Header */}
              <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 shadow-xs"
                    style={{
                      background: 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #78350f 100%)',
                    }}
                  >
                    <Icon3D name="alert" className="h-5 w-5" glow={false} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold tracking-tight leading-snug truncate">
                      {isAr ? 'رادار النواقص والصلاحية' : isFr ? 'Alertes stock & péremption' : 'Stock & Expiry Radar'}
                    </h3>
                    <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                      {isAr
                        ? 'متابعة الحد الأدنى وتواريخ الصلاحية'
                        : isFr
                          ? 'Seuils minimums et lots FEFO'
                          : 'Min-stock & expiry monitoring (FEFO)'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('qc')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-2.5 py-1 text-[10.5px] font-extrabold text-white shrink-0 transition-all hover:brightness-110 cursor-pointer shadow-xs"
                  style={{ background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' }}
                  title={isAr ? 'الانتقال إلى فحص الجودة' : 'Open Quality Control'}
                >
                  <Icon3D name="qc" className="h-3.5 w-3.5" glow={false} />
                  <span>{isAr ? 'جودة' : 'QC'}:</span>
                  <span className="font-num">{data.kpis.pendingQcCount}</span>
                </button>
              </div>

              {/* Solid Full-Color Summary Strip */}
              <div className="relative z-10 grid grid-cols-2 gap-2">
                <div
                  className="rounded-xl border border-amber-400/50 px-3 py-2.5 flex items-center justify-between text-white shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' }}
                >
                  <span className="text-[10.5px] font-bold text-white/95">
                    {isAr ? 'نقص مخزون' : 'Low Stock'}
                  </span>
                  <span className="font-num text-sm font-black text-white">
                    {data.lowStockItems.length}
                  </span>
                </div>
                <div
                  className="rounded-xl border border-rose-400/50 px-3 py-2.5 flex items-center justify-between text-white shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' }}
                >
                  <span className="text-[10.5px] font-bold text-white/95">
                    {isAr ? 'قرب الصلاحية' : 'Expiring'}
                  </span>
                  <span className="font-num text-sm font-black text-white">
                    {data.expiryAlerts.length}
                  </span>
                </div>
              </div>

              {/* Separated Alert Zones */}
              <div className="relative z-10 flex-1 space-y-3.5">
                {data.lowStockItems.length > 0 && (
                  <div className="space-y-2">
                    <div
                      className="flex items-center text-[10px] font-extrabold px-1"
                      style={{ color: isLight ? '#b45309' : '#fcd34d' }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 bravo-pulse-dot" />
                        {isAr ? 'خامات دون الحد الأدنى' : isFr ? 'Sous le seuil minimum' : 'Below minimum stock'}
                      </span>
                    </div>
                    {(pulsePanel === 'all' ? data.lowStockItems.slice(0, 3) : data.lowStockItems)
                      .map((it) => {
                      const avail = Number(it.available) || 0;
                      const min = Math.max(0.01, Number(it.min_stock) || 0);
                      const ratio = Math.min(100, Math.max(6, Math.round((avail / min) * 100)));
                      const deficit = Math.max(0, min - avail);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => setActiveSection('inventory')}
                          className="relative overflow-hidden w-full text-start rounded-2xl border p-3 space-y-2 transition-all hover:-translate-y-0.5 cursor-pointer shadow-sm"
                          style={{
                            background: isLight
                              ? 'color-mix(in srgb, #f59e0b 9%, #fef9ee)'
                              : 'color-mix(in srgb, #f59e0b 12%, var(--bg-elevated))',
                            borderColor: isLight
                              ? 'color-mix(in srgb, #d97706 42%, #cbd5e1)'
                              : 'color-mix(in srgb, #f59e0b 40%, var(--border-medium))',
                          }}
                        >
                          <span className="absolute inset-y-2.5 start-0 w-[3.5px] rounded-e-full bg-amber-500" />
                          <div className="flex items-start justify-between gap-2.5 ps-2">
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-extrabold leading-snug truncate">{it.name_ar}</div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                                <span
                                  className="rounded-md px-1.5 py-[1px] border font-bold"
                                  style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                                >
                                  {it.code}
                                </span>
                                <span>
                                  {isAr ? 'الحد الأدنى' : 'Min'} {fmtNum(min, 0)} {fmtUnit(it.uom_code)}
                                </span>
                              </div>
                            </div>
                            <div className="text-end shrink-0 space-y-0.5">
                              <span
                                className="inline-block font-num font-extrabold text-white rounded-lg border border-white/15 px-2 py-0.5 text-[11px] whitespace-nowrap shadow-xs"
                                style={{ background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' }}
                              >
                                {fmtNum(avail, 1)} {fmtUnit(it.uom_code)}
                              </span>
                              <div
                                className="font-num text-[9.5px] font-extrabold whitespace-nowrap"
                                style={{ color: isLight ? '#b45309' : '#fbbf24' }}
                              >
                                {isAr ? `عجز ${fmtNum(deficit, 1)} ${fmtUnit(it.uom_code)}` : `-${fmtNum(deficit, 1)} ${fmtUnit(it.uom_code)}`}
                              </div>
                            </div>
                          </div>
                          {/* Stock Fill Ratio Meter */}
                          <div className="ps-2 flex items-center gap-2">
                            <div
                              className="flex-1 h-1.5 rounded-full overflow-hidden"
                              style={{ background: isLight ? '#e2d5b5' : 'var(--bg-elevated-2)' }}
                            >
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${ratio}%`,
                                  background: 'linear-gradient(90deg, #d97706, #f59e0b)',
                                }}
                              />
                            </div>
                            <span
                              className="font-num text-[9.5px] font-extrabold min-w-[30px] text-end"
                              style={{ color: isLight ? '#b45309' : '#fcd34d' }}
                            >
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
                    <div
                      className="flex items-center text-[10px] font-extrabold px-1"
                      style={{ color: isLight ? '#be123c' : '#fda4af' }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 bravo-pulse-dot" />
                        {isAr ? 'تشغيلات تقترب من الانتهاء' : isFr ? 'Lots proches de péremption' : 'Expiring batches (FEFO)'}
                      </span>
                    </div>
                    {(pulsePanel === 'all' ? data.expiryAlerts.slice(0, 3) : data.expiryAlerts)
                      .map((ex) => {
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
                          className="relative overflow-hidden w-full text-start rounded-2xl border p-3 transition-all hover:-translate-y-0.5 cursor-pointer shadow-sm"
                          style={{
                            background: isLight
                              ? 'color-mix(in srgb, #e11d48 8%, #fff1f3)'
                              : 'color-mix(in srgb, #e11d48 12%, var(--bg-elevated))',
                            borderColor: isLight
                              ? 'color-mix(in srgb, #e11d48 40%, #cbd5e1)'
                              : 'color-mix(in srgb, #e11d48 42%, var(--border-medium))',
                          }}
                        >
                          <span className="absolute inset-y-2.5 start-0 w-[3.5px] rounded-e-full bg-rose-500" />
                          <div className="flex items-start justify-between gap-2.5 ps-2">
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-extrabold leading-snug truncate">{ex.name_ar}</div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                                <span
                                  className="rounded-md px-1.5 py-[1px] border font-bold"
                                  style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                                >
                                  {ex.lot_number}
                                </span>
                                {Number(ex.qty_on_hand) > 0 && (
                                  <span>
                                    {fmtNum(ex.qty_on_hand, 1)} {fmtUnit(ex.uom_code)}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-end shrink-0 space-y-0.5">
                              <span
                                className="inline-flex items-center gap-1 font-num font-extrabold text-white text-[11px] rounded-lg border border-white/15 px-2 py-0.5 whitespace-nowrap shadow-xs"
                                style={{ background: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' }}
                              >
                                <Icon3D name="clock" size="xs" glow={false} />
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

                {pulsePanel === 'all' && (data.lowStockItems.length > 3 || data.expiryAlerts.length > 3) && (
                  <button
                    type="button"
                    onClick={() => setPulsePanel('alerts')}
                    className="w-full rounded-xl border border-dashed py-2 text-[11px] font-extrabold transition-colors hover:brightness-110 cursor-pointer"
                    style={{
                      borderColor: 'var(--border-medium)',
                      color: 'var(--text-secondary)',
                      background: 'var(--bg-elevated)',
                    }}
                  >
                    {isAr
                      ? `عرض كل التنبيهات (${fmtNum(data.lowStockItems.length + data.expiryAlerts.length, 0)})`
                      : isFr
                        ? `Voir toutes les alertes (${fmtNum(data.lowStockItems.length + data.expiryAlerts.length, 0)})`
                        : `Show all alerts (${fmtNum(data.lowStockItems.length + data.expiryAlerts.length, 0)})`}
                  </button>
                )}

                {data.lowStockItems.length === 0 && data.expiryAlerts.length === 0 && (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-center">
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/50 shadow-sm"
                      style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                    >
                      <Icon3D name="toast_success" className="h-7 w-7" glow={false} />
                    </span>
                    <p className="text-xs font-extrabold text-emerald-400">
                      {isAr ? 'جميع الأرصدة والصلاحيات آمنة' : 'All stock & lots within safe thresholds'}
                    </p>
                  </div>
                )}
              </div>
            </SpotlightCard>
            )}

            {/* 3. Recent Posted Invoices */}
            {(pulsePanel === 'all' || pulsePanel === 'invoices') && (
            <SpotlightCard
              spotColor="var(--accent)"
              className="p-5 sm:p-6 flex flex-col gap-4"
            >
              {/* Standardized Header */}
              <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 shadow-xs"
                    style={{
                      background: 'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 68%, #020617) 100%)',
                    }}
                  >
                    <Icon3D name="sales" className="h-5 w-5" glow={false} />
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
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-1 text-[10.5px] font-extrabold text-white shrink-0 transition-all hover:brightness-110 cursor-pointer shadow-xs"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 68%, #020617) 100%)',
                  }}
                >
                  <span>{isAr ? 'عرض الكل' : 'View all'}</span>
                  <Icon3D name="arrow_go" size="xs" glow={false} />
                </button>
              </div>

              {/* Solid Full-Color Summary Strip */}
              <div
                className="relative z-10 rounded-xl border border-white/20 px-3.5 py-2.5 flex items-center justify-between gap-2 text-white shadow-sm"
                style={{
                  background: 'linear-gradient(135deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 68%, #020617) 100%)',
                }}
              >
                <span className="text-[10.5px] font-bold text-white/95">
                  {isAr ? 'إجمالي أحدث الفواتير' : 'Displayed Total'}
                </span>
                <span className="font-num text-xs sm:text-[13.5px] font-black whitespace-nowrap text-white">
                  {fmtMoney(invoiceStats.totalAmount)}
                </span>
              </div>

              {/* Invoice Ledger Cards — Solid Opaque Layered Surfaces */}
              <div className="relative z-10 flex-1 space-y-2.5">
                {data.recentInvoices.length === 0 ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-center">
                    <Icon3D name="inbox" className="h-9 w-9 opacity-75" />
                    <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                      {isAr ? 'لا توجد فواتير بعد' : 'No invoices yet'}
                    </p>
                  </div>
                ) : (
                  (pulsePanel === 'all' ? data.recentInvoices.slice(0, 4) : data.recentInvoices)
                    .map((inv, idx) => {
                    const st = (inv.status || '').toLowerCase();
                    const isPaid = st === 'paid';
                    const stripeColor = isPaid ? '#10b981' : st === 'partial' ? '#f59e0b' : '#0284c7';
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
                        className="group relative overflow-hidden w-full text-start rounded-2xl border p-3.5 space-y-2.5 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-sm"
                        style={{
                          background: isLight
                            ? `color-mix(in srgb, ${stripeColor} 8%, #eaf0f7)`
                            : `color-mix(in srgb, ${stripeColor} 12%, var(--bg-elevated))`,
                          borderColor: isLight
                            ? `color-mix(in srgb, ${stripeColor} 38%, #94a3b8)`
                            : `color-mix(in srgb, ${stripeColor} 40%, var(--border-medium))`,
                        }}
                      >
                        <span
                          className="absolute inset-y-3 start-0 w-[3.5px] rounded-e-full"
                          style={{ background: stripeColor }}
                        />
                        <div className="flex items-start justify-between gap-3 ps-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="font-num text-[11px] font-extrabold rounded-lg border px-2 py-0.5 text-white shadow-xs"
                                style={{
                                  background: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
                                  borderColor: 'rgba(255,255,255,0.18)',
                                }}
                              >
                                {inv.invoice_no}
                              </span>
                              {dateShort && (
                                <span className="font-num text-[9.5px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                                  {dateShort}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-extrabold leading-snug truncate" style={{ color: 'var(--text-primary)' }}>
                              {inv.partner_name}
                            </div>
                          </div>

                          <div className="text-end shrink-0 flex flex-col items-end gap-1.5">
                            <div className="text-xs sm:text-[13px] font-num font-black leading-none whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                              {fmtMoney(inv.total, inv.currency_code)}
                            </div>
                            <StatusBadge status={inv.status} />
                          </div>
                        </div>

                        {/* Solid Relative Ticket Weight Bar */}
                        <div className="h-1.5 rounded-full overflow-hidden ms-2" style={{ background: isLight ? '#cbd5e1' : 'var(--bg-elevated-2)' }}>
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
                {pulsePanel === 'all' && data.recentInvoices.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setPulsePanel('invoices')}
                    className="w-full rounded-xl border border-dashed py-2 text-[11px] font-extrabold transition-colors hover:brightness-110 cursor-pointer"
                    style={{
                      borderColor: 'var(--border-medium)',
                      color: 'var(--text-secondary)',
                      background: 'var(--bg-elevated)',
                    }}
                  >
                    {isAr
                      ? `عرض ${fmtNum(data.recentInvoices.length - 4, 0)} فواتير إضافية`
                      : isFr
                        ? `Voir ${fmtNum(data.recentInvoices.length - 4, 0)} factures de plus`
                        : `Show ${fmtNum(data.recentInvoices.length - 4, 0)} more invoices`}
                  </button>
                )}
              </div>
            </SpotlightCard>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
