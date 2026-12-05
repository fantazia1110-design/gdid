'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  RefreshCw,
  ArrowUpLeft,
  Calculator,
  ScanBarcode,
  FlaskConical,
  Check,
  AlertCircle,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useApp } from '../AppContext';
import {
  CodeTag,
  DeptBadge,
  MiniSparkline,
  MoneyDisplay,
  SegmentedTabs,
  SkeletonGrid,
  StatusBadge,
} from '../ui';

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

const DIVISIONS = [
  {
    no: '01',
    code: 'detergents',
    titleAr: 'المنظفات الصناعية',
    titleEn: 'Detergents',
    subAr: 'سائل أطباق · صابون · مطهرات',
    subEn: 'Dish wash · soaps · sanitizers',
    img: '/images/dept-detergents.png',
    color: '#0284c7',
  },
  {
    no: '02',
    code: 'cosmetics',
    titleAr: 'مستحضرات التجميل',
    titleEn: 'Cosmetics',
    subAr: 'سيروم · كريمات · عناية بالبشرة',
    subEn: 'Serums · creams · skincare',
    img: '/images/dept-cosmetics.png',
    color: '#7c3aed',
  },
  {
    no: '03',
    code: 'perfumes',
    titleAr: 'العطور الفاخرة',
    titleEn: 'Fine Perfumery',
    subAr: 'برفان EDP · زيوت مركزة · بخور',
    subEn: 'EDP · pure oils · bakhoor',
    img: '/images/dept-perfumes.png',
    color: '#b45309',
  },
];

export function DashboardView() {
  const {
    apiFetch,
    user,
    license,
    locale,
    fmtNum,
    setActiveSection,
    setFocusDepartment,
    tenantSwitchCounter,
    tr,
  } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [chartType, setChartType] = useState<'bar' | 'area'>('bar');
  const [ledgerTab, setLedgerTab] = useState<'invoices' | 'manufacturing' | 'alerts'>('invoices');
  const [compactNums, setCompactNums] = useState(false);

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
        inv: t.map((x, i) => Math.max(10, 100 - i * 3 + (Number(x.cogs) || 0) * 0.04)),
      };
    }
    return {
      rev: [24, 31, 29, 41, 46, 55, 62],
      prof: [10, 14, 13, 19, 23, 27, 33],
      cash: [38, 42, 44, 49, 53, 57, 61],
      inv: [58, 56, 61, 59, 62, 64, 63],
    };
  }, [data?.trend]);

  const marginPct = useMemo(() => {
    if (!data) return null;
    const rev = Number(data.kpis.totalRevenue) || 0;
    const prof = Number(data.kpis.netProfit) || 0;
    if (rev <= 0) return '0';
    return ((prof / rev) * 100).toFixed(1);
  }, [data]);

  const totalDeptRev = useMemo(
    () => (data?.salesByDept || []).reduce((sum, s) => sum + Math.max(0, Number(s.revenue) || 0), 0),
    [data?.salesByDept]
  );

  const alertCount = (data?.lowStockItems.length ?? 0) + (data?.expiryAlerts.length ?? 0);

  const todayLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(isAr ? 'ar-EG' : locale === 'fr' ? 'fr-FR' : 'en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date());
    } catch {
      return '';
    }
  }, [isAr, locale]);

  const openDivision = (code: string) => {
    setFocusDepartment(code);
    setActiveSection('formulations');
  };

  return (
    <div className="space-y-6">
      {/* 1. Calm Swiss Editorial Greeting Header */}
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between pb-5 border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            <span>{todayLabel}</span>
            <span className="opacity-35">/</span>
            <CodeTag>bravo_tenant_{user?.tenantSlug?.replace(/-/g, '_')}</CodeTag>
            <CodeTag>{user?.baseCurrency}</CodeTag>
          </div>
          <h1 className="font-display text-[24px] sm:text-[28px] font-extrabold tracking-[-0.03em] leading-tight">
            {isAr ? `أهلاً، ${user?.fullName}` : `Welcome, ${user?.fullName}`}
          </h1>
          <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            {user?.companyName} —{' '}
            {isAr ? 'ملخّص الأداء المالي وخطوط التصنيع والمخزون' : 'Financial, manufacturing & inventory ledger summary'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => setCompactNums((v) => !v)}
            className="bravo-btn bravo-btn-ghost rounded-[8px] px-2.5 py-2 text-[11.5px] font-num"
            title={isAr ? 'تبديل عرض الأرقام المختصر أو الكامل' : 'Toggle compact numbers'}
          >
            {compactNums ? (isAr ? 'أرقام مختصرة' : 'Compact') : (isAr ? 'أرقام كاملة' : 'Exact')}
          </button>
          <button
            type="button"
            onClick={() => openDivision('all')}
            className="bravo-btn bravo-btn-ghost rounded-[8px] px-3 py-2 text-[12px] inline-flex items-center gap-1.5"
          >
            <FlaskConical className="h-3.5 w-3.5 opacity-70" />
            {tr('formulations')}
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('costing')}
            className="bravo-btn bravo-btn-ghost rounded-[8px] px-3 py-2 text-[12px] inline-flex items-center gap-1.5"
          >
            <Calculator className="h-3.5 w-3.5 opacity-70" />
            {tr('costing')}
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('pos')}
            className="bravo-btn bravo-btn-primary rounded-[8px] px-3.5 py-2 text-[12px] inline-flex items-center gap-1.5"
          >
            <ScanBarcode className="h-3.5 w-3.5" />
            {tr('pos')}
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="bravo-btn bravo-btn-ghost rounded-[8px] p-2"
            aria-label="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </motion.section>

      {err && (
        <div
          className="rounded-[8px] border border-s-[3px] px-4 py-3 text-xs font-medium"
          style={{
            borderColor: 'rgba(190,18,60,0.25)',
            borderInlineStartColor: '#be123c',
            background: 'rgba(190,18,60,0.06)',
          }}
        >
          {err}
        </div>
      )}

      {loading && !data ? (
        <SkeletonGrid count={4} />
      ) : data ? (
        <>
          {/* 2. Unified 4-Cell Divided Financial Metric Strip (Ramp / Mercury Signature) */}
          <section className="bravo-ledger-strip grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse">
            {[
              {
                label: isAr ? 'إجمالي الإيرادات' : 'Total Revenue',
                val: data.kpis.totalRevenue,
                tag: isAr ? 'الأستاذ العام' : 'GL Live',
                color: '#0f766e',
                spark: sparks.rev,
                sub: (
                  <span className="inline-flex items-center gap-1">
                    <span>{isAr ? 'التكاليف:' : 'Expenses:'}</span>
                    <MoneyDisplay value={data.kpis.totalExpenses} size="xs" compact={compactNums} />
                  </span>
                ),
                onClick: () => setActiveSection('reports'),
              },
              {
                label: isAr ? 'صافي الربح التشغيلي' : 'Net Operating Profit',
                val: data.kpis.netProfit,
                tag: marginPct ? `${marginPct}%` : '—',
                color: '#1d4ed8',
                spark: sparks.prof,
                sub:
                  data.kpis.trialBalanceOk && data.kpis.balanceSheetOk
                    ? isAr
                      ? 'ميزان المراجعة متوازن'
                      : 'Trial balance matched'
                    : isAr
                      ? 'يتطلب مراجعة'
                      : 'Review ledger',
                onClick: () => setActiveSection('accounting'),
              },
              {
                label: isAr ? 'السيولة النقدية والبنوك' : 'Cash & Bank',
                val: data.kpis.cashBalance,
                tag: user?.baseCurrency || 'EGP',
                color: '#0284c7',
                spark: sparks.cash,
                sub: isAr ? 'الخزينة + الكاشير + البنك' : 'Cash box + POS + Bank',
                onClick: () => setActiveSection('accounting'),
              },
              {
                label: isAr ? 'قيمة المخزون الحالية' : 'Inventory Value',
                val: data.kpis.inventoryValuation,
                tag: `${fmtNum(data.kpis.totalItems, 0)} SKU`,
                color: '#b45309',
                spark: sparks.inv,
                sub:
                  data.kpis.lowStockCount > 0
                    ? isAr
                      ? `${fmtNum(data.kpis.lowStockCount, 0)} أصناف تحت الحد الأدنى`
                      : `${data.kpis.lowStockCount} low-stock alerts`
                    : isAr
                      ? 'جميع الأرصدة آمنة'
                      : 'All stock healthy',
                onClick: () => setActiveSection('inventory'),
              },
            ].map((cell) => (
              <button
                key={cell.label}
                type="button"
                onClick={cell.onClick}
                className="group text-start p-5 flex flex-col justify-between gap-3.5 transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    className="inline-flex items-center gap-2 text-[11.5px] font-semibold truncate"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span className="h-[7px] w-[7px] rounded-[2px] shrink-0" style={{ background: cell.color }} />
                    <span className="truncate">{cell.label}</span>
                  </span>
                  <span
                    className="font-code text-[10px] rounded-[4px] border px-1.5 py-[1px] shrink-0"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {cell.tag}
                  </span>
                </div>

                <div className="flex items-end justify-between gap-2 w-full">
                  <MoneyDisplay value={cell.val} size="xl" compact={compactNums} />
                  <ArrowUpLeft className="h-3.5 w-3.5 opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
                </div>

                <div className="w-full pt-0.5">
                  <MiniSparkline points={cell.spark} color={cell.color} height={20} />
                </div>

                <div className="text-[11px] truncate w-full" style={{ color: 'var(--text-muted)' }}>
                  {cell.sub}
                </div>
              </button>
            ))}
          </section>

          {/* 3. Asymmetric 8 / 4 Executive Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Primary Column (8 cols): Chart + Unified Tabbed Operational Ledger */}
            <div className="lg:col-span-8 space-y-6 min-w-0">
              {/* Financial Performance Chart */}
              <div className="bravo-card p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-[15px] font-bold tracking-[-0.02em]">
                      {isAr ? 'حركة الإيرادات والتكلفة والأرباح' : 'Revenue, COGS & Profit'}
                    </h2>
                    <div className="flex flex-wrap items-center gap-4 mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-[2px]" style={{ background: '#0f766e' }} />
                        {isAr ? 'الإيرادات' : 'Revenue'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-[2px]" style={{ background: '#b45309' }} />
                        {isAr ? 'التكلفة COGS' : 'COGS'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-[2px]" style={{ background: '#1d4ed8' }} />
                        {isAr ? 'صافي الربح' : 'Net Profit'}
                      </span>
                    </div>
                  </div>
                  <SegmentedTabs
                    layoutId="dash-chart-mode"
                    size="sm"
                    value={chartType}
                    onChange={(v) => setChartType(v as 'bar' | 'area')}
                    options={[
                      { id: 'bar', label: isAr ? 'أعمدة' : 'Columns' },
                      { id: 'area', label: isAr ? 'منحنى' : 'Trend' },
                    ]}
                  />
                </div>

                <div className="h-64 w-full" dir="ltr">
                  {data.trend.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      {chartType === 'bar' ? (
                        <BarChart data={data.trend} barGap={4} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--chart-grid)" />
                          <XAxis
                            dataKey="day"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: 'var(--chart-tick)', fontSize: 11, fontFamily: 'Manrope, sans-serif' }}
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: 'var(--chart-tick)', fontSize: 11, fontFamily: 'Manrope, sans-serif' }}
                          />
                          <Tooltip
                            cursor={{ fill: 'var(--surface-hover)' }}
                            contentStyle={{
                              background: 'var(--tooltip-bg)',
                              color: 'var(--tooltip-text)',
                              border: 'none',
                              borderRadius: 8,
                              fontSize: 11.5,
                              fontFamily: 'Manrope, IBM Plex Sans Arabic, sans-serif',
                            }}
                          />
                          <Bar dataKey="revenue" name={isAr ? 'الإيرادات' : 'Revenue'} fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={24} />
                          <Bar dataKey="cogs" name={isAr ? 'التكلفة' : 'COGS'} fill="#b45309" radius={[4, 4, 0, 0]} maxBarSize={24} />
                          <Bar dataKey="profit" name={isAr ? 'الربح' : 'Profit'} fill="#1d4ed8" radius={[4, 4, 0, 0]} maxBarSize={24} />
                        </BarChart>
                      ) : (
                        <AreaChart data={data.trend} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                          <defs>
                            <linearGradient id="swissRev" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#0f766e" stopOpacity={0.22} />
                              <stop offset="100%" stopColor="#0f766e" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="swissProf" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#1d4ed8" stopOpacity={0.18} />
                              <stop offset="100%" stopColor="#1d4ed8" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--chart-grid)" />
                          <XAxis
                            dataKey="day"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: 'var(--chart-tick)', fontSize: 11, fontFamily: 'Manrope, sans-serif' }}
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: 'var(--chart-tick)', fontSize: 11, fontFamily: 'Manrope, sans-serif' }}
                          />
                          <Tooltip
                            contentStyle={{
                              background: 'var(--tooltip-bg)',
                              color: 'var(--tooltip-text)',
                              border: 'none',
                              borderRadius: 8,
                              fontSize: 11.5,
                              fontFamily: 'Manrope, IBM Plex Sans Arabic, sans-serif',
                            }}
                          />
                          <Area type="monotone" dataKey="revenue" name={isAr ? 'الإيرادات' : 'Revenue'} stroke="#0f766e" strokeWidth={2} fill="url(#swissRev)" />
                          <Area type="monotone" dataKey="profit" name={isAr ? 'الربح' : 'Profit'} stroke="#1d4ed8" strokeWidth={2} fill="url(#swissProf)" />
                        </AreaChart>
                      )}
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                      <TrendingUp className="h-6 w-6 opacity-30" />
                      <span>{isAr ? 'أنشئ أول فاتورة مبيعات لإظهار الرسم البياني الحي' : 'Create a sales invoice to populate the chart'}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Unified Tabbed Activity Ledger (Clean, Calm, Full-Width — Replaces 3 Cramped Cards!) */}
              <div className="bravo-card overflow-hidden">
                <div className="px-5 pt-3 flex flex-wrap items-center justify-between gap-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <SegmentedTabs
                    layoutId="dash-ledger"
                    variant="underline"
                    className="border-b-0"
                    value={ledgerTab}
                    onChange={(v) => setLedgerTab(v as typeof ledgerTab)}
                    options={[
                      { id: 'invoices', label: isAr ? 'أحدث الفواتير' : 'Recent Invoices', count: data.recentInvoices.length },
                      { id: 'manufacturing', label: isAr ? 'خط التصنيع' : 'Manufacturing', count: data.activeOrders.length },
                      { id: 'alerts', label: isAr ? 'النواقص والصلاحية' : 'Stock Alerts', count: alertCount },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSection(
                        ledgerTab === 'invoices' ? 'sales' : ledgerTab === 'manufacturing' ? 'manufacturing' : 'inventory'
                      )
                    }
                    className="text-[11.5px] font-semibold inline-flex items-center gap-1 pb-2 cursor-pointer hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    <span>{isAr ? 'فتح القسم الكامل' : 'Open full ledger'}</span>
                    <ArrowUpLeft className="h-3 w-3" />
                  </button>
                </div>

                {ledgerTab === 'invoices' && (
                  <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {data.recentInvoices.length === 0 ? (
                      <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        {isAr ? 'لا توجد فواتير مسجّلة بعد' : 'No invoices posted yet'}
                      </div>
                    ) : (
                      data.recentInvoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--surface-hover)] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <CodeTag>{inv.invoice_no}</CodeTag>
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-semibold truncate">{inv.partner_name}</div>
                              <div className="font-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {String(inv.issued_at || '').slice(0, 10)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <MoneyDisplay value={inv.total} currency={inv.currency_code} size="sm" />
                            <StatusBadge status={inv.status} />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {ledgerTab === 'manufacturing' && (
                  <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {data.activeOrders.length === 0 ? (
                      <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        {isAr ? 'لا توجد أوامر تصنيع حاليًا' : 'No manufacturing orders yet'}
                      </div>
                    ) : (
                      data.activeOrders.map((mo) => {
                        const pct =
                          mo.status === 'completed'
                            ? 100
                            : mo.planned_units > 0
                              ? Math.min(100, Math.round((mo.completed_units / mo.planned_units) * 100))
                              : 15;
                        return (
                          <div
                            key={mo.id}
                            className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-hover)] transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <CodeTag>{mo.order_no}</CodeTag>
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-semibold truncate">{mo.formula_name_ar}</div>
                                <div className="flex items-center gap-2 mt-1">
                                  <DeptBadge department={mo.department} />
                                  <span className="font-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                    {fmtNum(mo.planned_weight_kg, 0)} kg
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <div className="w-24 space-y-1">
                                <div className="flex justify-between font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  <span>{isAr ? 'الإنجاز' : 'Done'}</span>
                                  <span className="font-bold">{pct}%</span>
                                </div>
                                <div className="h-[4px] rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated-2)' }}>
                                  <div
                                    className="h-full rounded-full"
                                    style={{ width: `${pct}%`, background: mo.status === 'completed' ? '#0f766e' : '#0284c7' }}
                                  />
                                </div>
                              </div>
                              <StatusBadge status={mo.status} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {ledgerTab === 'alerts' && (
                  <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {data.lowStockItems.map((it) => (
                      <div key={it.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <AlertCircle className="h-4 w-4 shrink-0" style={{ color: '#b45309' }} />
                          <CodeTag>{it.code}</CodeTag>
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-semibold truncate">{it.name_ar}</div>
                            <div className="text-[10.5px] font-num" style={{ color: 'var(--text-muted)' }}>
                              {isAr ? 'الحد الأدنى:' : 'Min:'} {fmtNum(it.min_stock, 0)} {it.uom_code}
                            </div>
                          </div>
                        </div>
                        <span className="font-num text-[12px] font-bold shrink-0" style={{ color: '#b45309' }}>
                          {fmtNum(it.available, 1)} {it.uom_code}
                        </span>
                      </div>
                    ))}
                    {data.expiryAlerts.map((ex) => (
                      <div key={ex.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <AlertCircle className="h-4 w-4 shrink-0" style={{ color: '#be123c' }} />
                          <CodeTag>{ex.lot_number}</CodeTag>
                          <span className="text-[12.5px] font-semibold truncate">{ex.name_ar}</span>
                        </div>
                        <span className="font-code text-[11px] font-semibold shrink-0" style={{ color: '#be123c' }}>
                          {String(ex.expiry_date).slice(0, 10)}
                        </span>
                      </div>
                    ))}
                    {alertCount === 0 && (
                      <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                        <span
                          className="h-8 w-8 rounded-[8px] flex items-center justify-center"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Check className="h-4 w-4" />
                        </span>
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {isAr ? 'جميع الأرصدة والصلاحيات ضمن النطاق الآمن' : 'All stock levels & lot dates are healthy'}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Side Atelier Rail (4 cols): Industrial Divisions Index + System Compliance */}
            <div className="lg:col-span-4 space-y-6 min-w-0">
              {/* Industrial Divisions Index with Crisp Unobstructed Studio Photos */}
              <div className="bravo-card overflow-hidden">
                <div
                  className="px-5 py-3.5 border-b flex items-center justify-between"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <h2 className="font-display text-[14px] font-bold tracking-[-0.02em]">
                    {isAr ? 'الأقسام الصناعية' : 'Industrial Divisions'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => openDivision('all')}
                    className="text-[11px] font-semibold cursor-pointer hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    {isAr ? 'الكل' : 'All'}
                  </button>
                </div>

                {/* Minimal Proportional Stacked Share Bar */}
                <div className="px-5 pt-4 pb-2 space-y-1.5">
                  <div className="h-2 rounded-[3px] overflow-hidden flex gap-[2px]" style={{ background: 'var(--bg-elevated-2)' }}>
                    {DIVISIONS.map((d) => {
                      const rev = Math.max(0, Number(data.salesByDept.find((s) => s.department === d.code)?.revenue ?? 0));
                      const share = totalDeptRev > 0 ? (rev / totalDeptRev) * 100 : 33.33;
                      return (
                        <div
                          key={d.code}
                          style={{ width: `${share}%`, background: d.color, opacity: totalDeptRev > 0 ? 1 : 0.25 }}
                          title={`${isAr ? d.titleAr : d.titleEn}: ${Math.round(share)}%`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    <span>{isAr ? 'توزيع المبيعات حسب القسم' : 'Revenue share mix'}</span>
                    <MoneyDisplay value={totalDeptRev} size="xs" compact={compactNums} />
                  </div>
                </div>

                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {DIVISIONS.map((d) => {
                    const stat = data.salesByDept.find((s) => s.department === d.code);
                    const rev = Number(stat?.revenue ?? 0);
                    const prof = Number(stat?.profit ?? 0);
                    const share = totalDeptRev > 0 ? Math.round((rev / totalDeptRev) * 100) : 0;
                    const mgn = rev > 0 ? Math.round((prof / rev) * 100) : 0;
                    return (
                      <button
                        key={d.code}
                        type="button"
                        onClick={() => openDivision(d.code)}
                        className="group w-full px-5 py-3.5 flex items-center gap-3.5 text-start hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                      >
                        <div className="h-14 w-14 rounded-[8px] overflow-hidden shrink-0 border bg-black" style={{ borderColor: 'var(--border-subtle)' }}>
                          <img src={d.img} alt={isAr ? d.titleAr : d.titleEn} className="h-full w-full object-cover bravo-img-zoom" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-bold truncate flex items-center gap-1.5">
                              <span className="h-2.5 w-[3px] rounded-full shrink-0" style={{ background: d.color }} />
                              {isAr ? d.titleAr : d.titleEn}
                            </span>
                            <span className="font-code text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {share}%
                            </span>
                          </div>
                          <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {isAr ? d.subAr : d.subEn}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <MoneyDisplay value={rev} size="xs" compact={compactNums} />
                            <span className="font-num text-[10px] font-semibold" style={{ color: '#0f766e' }}>
                              {isAr ? `هامش ${mgn}%` : `${mgn}% margin`}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean System, Accounting & License Key-Value Card */}
              <div className="bravo-card overflow-hidden">
                <div className="px-5 py-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h2 className="font-display text-[14px] font-bold tracking-[-0.02em]">
                    {isAr ? 'حالة النظام والترخيص' : 'System & Compliance'}
                  </h2>
                </div>
                <div className="divide-y text-[12px]" style={{ borderColor: 'var(--border-subtle)' }}>
                  {license && (
                    <>
                      <div className="px-5 py-2.5 flex items-center justify-between gap-2">
                        <span style={{ color: 'var(--text-muted)' }}>{isAr ? 'الترخيص' : 'License'}</span>
                        <CodeTag>{license.licenseKey}</CodeTag>
                      </div>
                      <div className="px-5 py-2.5 flex items-center justify-between gap-2">
                        <span style={{ color: 'var(--text-muted)' }}>{isAr ? 'الباقة' : 'Plan'}</span>
                        <span className="font-semibold">{tr(license.saleType)}</span>
                      </div>
                      <div className="px-5 py-2.5 flex items-center justify-between gap-2">
                        <span style={{ color: 'var(--text-muted)' }}>{isAr ? 'المقاعد' : 'Seats'}</span>
                        <span className="font-num font-bold">
                          {license.usedSeats} / {license.seatLimit}
                        </span>
                      </div>
                      <div className="px-5 py-2.5 flex items-center justify-between gap-2">
                        <span style={{ color: 'var(--text-muted)' }}>{isAr ? 'مهلة Offline' : 'Offline Grace'}</span>
                        <StatusBadge
                          status="active"
                          label={`${license.verification.daysUntilGraceExpiry} ${isAr ? 'يوم' : 'days'}`}
                        />
                      </div>
                    </>
                  )}
                  <div className="px-5 py-2.5 flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>{isAr ? 'ميزان المراجعة' : 'Trial Balance'}</span>
                    <StatusBadge
                      status={data.kpis.trialBalanceOk ? 'passed' : 'warning'}
                      label={data.kpis.trialBalanceOk ? (isAr ? 'متوازن' : 'Balanced') : (isAr ? 'مراجعة' : 'Check')}
                    />
                  </div>
                  <div className="px-5 py-2.5 flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>{isAr ? 'فحوصات QC معلّقة' : 'Pending QC'}</span>
                    <button
                      type="button"
                      onClick={() => setActiveSection('qc')}
                      className="font-num font-bold cursor-pointer hover:underline"
                      style={{ color: data.kpis.pendingQcCount > 0 ? '#b45309' : 'var(--accent)' }}
                    >
                      {fmtNum(data.kpis.pendingQcCount, 0)}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
