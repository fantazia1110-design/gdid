'use client';

import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  Wallet,
  Boxes,
  AlertTriangle,
  ClipboardCheck,
  Factory,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  ArrowUpLeft,
  Calculator,
  ScanBarcode,
  CheckCircle2,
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
  Cell,
} from 'recharts';
import { useApp } from '../AppContext';
import { DeptBadge, KpiCard, SectionHeader, SkeletonGrid, StatusBadge } from '../ui';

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
  recentInvoices: { id: string; invoice_no: string; invoice_type: string; partner_name: string; total: string; currency_code: string; status: string; issued_at: string }[];
  activeOrders: { id: string; order_no: string; department: string; planned_weight_kg: string; planned_units: number; completed_units: number; status: string; formula_name_ar: string }[];
  lowStockItems: { id: string; code: string; name_ar: string; uom_code: string; min_stock: string; available: string; department: string }[];
  expiryAlerts: { id: string; lot_number: string; expiry_date: string; qty_on_hand: string; code: string; name_ar: string; uom_code: string }[];
}

export function DashboardView() {
  const { apiFetch, user, license, locale, fmtMoney, fmtNum, setActiveSection, tenantSwitchCounter, tr } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const load = async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<DashboardData>('/api/v1/dashboard', { cacheKey: `dashboard:${user?.tenantSlug}` });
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

  const deptColors: Record<string, string> = {
    detergents: '#38BDF8',
    cosmetics: '#C084FC',
    perfumes: '#F5C451',
    general: '#64748B',
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={locale === 'ar' ? `لوحة القيادة التنفيذية — ${user?.companyName}` : `Executive Dashboard — ${user?.companyName}`}
        subtitle={
          locale === 'ar'
            ? `قاعدة بيانات PostgreSQL مستقلة: bravo_tenant_${user?.tenantSlug?.replace(/-/g, '_')} (schema: public) · العملة الأساسية: ${user?.baseCurrency}`
            : `Isolated PostgreSQL DB: bravo_tenant_${user?.tenantSlug?.replace(/-/g, '_')} (schema: public) · Base Currency: ${user?.baseCurrency}`
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveSection('costing')}
              className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-white/5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Calculator className="h-3.5 w-3.5" style={{ color: 'var(--dept-perfumes)' }} />
              {tr('costing')}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('pos')}
              className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <ScanBarcode className="h-3.5 w-3.5" />
              {tr('pos')}
            </button>
            <button
              type="button"
              onClick={() => void load()}
              className="bravo-btn rounded-xl border p-2 hover:bg-white/5"
              style={{ borderColor: 'var(--border-subtle)' }}
              aria-label="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
      />

      {err && <div className="bravo-card p-4 border-rose-500/40 text-rose-300 text-xs font-bold">{err}</div>}

      {loading && !data ? (
        <SkeletonGrid count={4} />
      ) : data ? (
        <>
          {/* Primary Executive KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              label={locale === 'ar' ? 'إجمالي الإيرادات' : 'Total Revenue'}
              value={fmtMoney(data.kpis.totalRevenue)}
              sub={locale === 'ar' ? `المصروفات والتكاليف: ${fmtMoney(data.kpis.totalExpenses)}` : `Expenses & COGS: ${fmtMoney(data.kpis.totalExpenses)}`}
              icon={<TrendingUp className="h-4 w-4" />}
              accent="#10B981"
              onClick={() => setActiveSection('reports')}
            />
            <KpiCard
              label={locale === 'ar' ? 'صافي الربح التشغيلي' : 'Net Operating Profit'}
              value={fmtMoney(data.kpis.netProfit)}
              sub={
                data.kpis.trialBalanceOk && data.kpis.balanceSheetOk
                  ? locale === 'ar' ? '✓ ميزان المراجعة والميزانية متوازنان' : '✓ Trial Balance & Balance Sheet Balanced'
                  : 'Check Ledger'
              }
              icon={<CheckCircle2 className="h-4 w-4" />}
              accent="var(--accent)"
              onClick={() => setActiveSection('accounting')}
            />
            <KpiCard
              label={locale === 'ar' ? 'السيولة النقدية والبنوك' : 'Cash & Bank Balance'}
              value={fmtMoney(data.kpis.cashBalance)}
              sub={locale === 'ar' ? 'الخزينة + الكاشير + البنك التجاري' : 'Cash Box + POS Drawer + Bank'}
              icon={<Wallet className="h-4 w-4" />}
              accent="#38BDF8"
              onClick={() => setActiveSection('accounting')}
            />
            <KpiCard
              label={locale === 'ar' ? 'قيمة المخزون الحالية' : 'Inventory Valuation'}
              value={fmtMoney(data.kpis.inventoryValuation)}
              sub={locale === 'ar' ? `${fmtNum(data.kpis.totalItems, 0)} صنف · ${fmtNum(data.kpis.lowStockCount, 0)} نواقص` : `${data.kpis.totalItems} items · ${data.kpis.lowStockCount} low`}
              icon={<Boxes className="h-4 w-4" />}
              accent="var(--dept-inventory)"
              onClick={() => setActiveSection('inventory')}
            />
          </div>

          {/* 3 Bespoke Industrial Division Hero Launch Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                code: 'detergents',
                title: locale === 'ar' ? 'قسم المنظفات' : 'Detergents Division',
                desc: locale === 'ar' ? 'سائل أطباق، صابون، شامبو، مطهرات، مزيلات دهون، مساحيق' : 'Dish wash, soaps, sanitizers, degreasers, laundry care',
                img: '/images/dept-detergents.png',
                color: 'var(--dept-detergents)',
              },
              {
                code: 'cosmetics',
                title: locale === 'ar' ? 'قسم مستحضرات التجميل' : 'Cosmetics Division',
                desc: locale === 'ar' ? 'سيروم، كريمات البشرة والشعر، لوشن، زيوت، عناية شخصية' : 'Serums, skincare & hair creams, lotions, botanical oils',
                img: '/images/dept-cosmetics.png',
                color: 'var(--dept-cosmetics)',
              },
              {
                code: 'perfumes',
                title: locale === 'ar' ? 'قسم العطور' : 'Perfumes Division',
                desc: locale === 'ar' ? 'عطور زيتية وكحولية، برفانات EDP، معطرات وبخور' : 'Oil & alcohol perfumes, fine EDP, mists & bakhoor',
                img: '/images/dept-perfumes.png',
                color: 'var(--dept-perfumes)',
              },
            ].map((d) => {
              const rev = data.salesByDept.find((s) => s.department === d.code);
              return (
                <button
                  key={d.code}
                  type="button"
                  onClick={() => setActiveSection('formulations')}
                  className="bravo-card bravo-card-interactive group relative h-40 overflow-hidden text-start p-5 flex flex-col justify-between"
                >
                  <img
                    src={d.img}
                    alt={d.title}
                    className="absolute inset-0 h-full w-full object-cover opacity-40 bravo-img-zoom"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(135deg, rgba(8,10,16,0.9) 0%, color-mix(in srgb, ${d.color} 22%, rgba(8,10,16,0.72)) 100%)`,
                    }}
                  />
                  <div className="relative z-10 flex items-center justify-between">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white"
                      style={{ background: `color-mix(in srgb, ${d.color} 72%, black)` }}
                    >
                      <FlaskConical className="h-3 w-3" />
                      {d.title}
                    </span>
                    <ArrowUpLeft className="h-4 w-4 text-white/70 group-hover:text-white transition" />
                  </div>
                  <div className="relative z-10 space-y-1">
                    <p className="text-xs text-slate-200 line-clamp-1">{d.desc}</p>
                    <div className="flex items-center gap-3 text-[11px] font-num text-white/90 font-bold">
                      <span>{locale === 'ar' ? 'مبيعات:' : 'Sales:'} {fmtMoney(rev?.revenue ?? 0)}</span>
                      <span className="text-emerald-300">{locale === 'ar' ? 'ربح:' : 'Profit:'} {fmtMoney(rev?.profit ?? 0)}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Analytics Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bravo-card p-5 lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-extrabold">{locale === 'ar' ? 'اتجاه المبيعات والتكلفة والأرباح' : 'Revenue, COGS & Profit Trend'}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {locale === 'ar' ? 'مبني مباشرة من الفواتير المعتمدة وقيود الأستاذ العام' : 'Computed live from posted invoices & general ledger'}
                  </p>
                </div>
              </div>
              <div className="h-60 w-full" dir="ltr">
                {data.trend.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.trend}>
                      <defs>
                        <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#D4AF37" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ background: '#10141f', border: '1px solid rgba(212,175,55,0.35)', borderRadius: 12, fontSize: 12, color: '#fff' }}
                      />
                      <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#D4AF37" strokeWidth={2.5} fill="url(#revGrad)" />
                      <Area type="monotone" dataKey="profit" name="Profit" stroke="#10B981" strokeWidth={2} fill="url(#profGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    {locale === 'ar' ? 'أنشئ أول فاتورة مبيعات لعرض المنحنى الحي' : 'Create a sales invoice to populate the live chart'}
                  </div>
                )}
              </div>
            </div>

            <div className="bravo-card p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-extrabold mb-1">{locale === 'ar' ? 'ربحية الأقسام الصناعية' : 'Profit by Industrial Division'}</h3>
                <p className="text-[11px] mb-4" style={{ color: 'var(--text-muted)' }}>
                  {locale === 'ar' ? 'مقارنة الإيراد مقابل صافي الربح' : 'Revenue vs net profit by division'}
                </p>
                <div className="h-44 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.salesByDept.length > 0 ? data.salesByDept : [{ department: 'detergents', profit: 0 }, { department: 'cosmetics', profit: 0 }, { department: 'perfumes', profit: 0 }]}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="department" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                      <Tooltip contentStyle={{ background: '#10141f', border: '1px solid rgba(212,175,55,0.35)', borderRadius: 12, fontSize: 12, color: '#fff' }} />
                      <Bar dataKey="profit" radius={[8, 8, 0, 0]}>
                        {data.salesByDept.map((entry, idx) => (
                          <Cell key={idx} fill={deptColors[entry.department] || '#D4AF37'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {license && (
                <div className="mt-3 rounded-xl border p-3 text-xs flex items-center justify-between" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold truncate">{license.licenseKey}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {tr(license.saleType)} · {license.usedSeats}/{license.seatLimit} {locale === 'ar' ? 'مقعد' : 'seats'}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status="active" label={`${license.verification.daysUntilGraceExpiry}d`} />
                </div>
              )}
            </div>
          </div>

          {/* Operational Tables & Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Manufacturing Pipeline */}
            <div className="bravo-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <Factory className="h-4 w-4" style={{ color: 'var(--dept-manufacturing)' }} />
                  {locale === 'ar' ? 'أوامر التصنيع الأخيرة' : 'Recent Manufacturing Orders'}
                </h3>
                <button type="button" onClick={() => setActiveSection('manufacturing')} className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                  {locale === 'ar' ? 'عرض الكل' : 'View all'}
                </button>
              </div>
              <div className="space-y-2">
                {data.activeOrders.length === 0 ? (
                  <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>لا توجد أوامر تصنيع بعد</p>
                ) : (
                  data.activeOrders.map((mo) => (
                    <div key={mo.id} className="rounded-xl border p-3 flex items-center justify-between gap-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold font-num">{mo.order_no}</div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>{mo.formula_name_ar}</div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <DeptBadge department={mo.department} />
                          <span className="text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                            {fmtNum(mo.planned_weight_kg, 0)} kg
                          </span>
                        </div>
                      </div>
                      <StatusBadge status={mo.status} />
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Low Stock & Expiry Alerts */}
            <div className="bravo-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  {locale === 'ar' ? 'تنبيهات النواقص والصلاحية' : 'Low Stock & Expiry Alerts'}
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-num font-bold text-amber-400">
                  <ClipboardCheck className="h-3.5 w-3.5" /> QC: {data.kpis.pendingQcCount}
                </span>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {data.lowStockItems.map((it) => (
                  <div key={it.id} className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{it.name_ar}</div>
                      <div className="text-[10px] font-num text-amber-200/80">{it.code} · الحد الأدنى {fmtNum(it.min_stock, 0)} {it.uom_code}</div>
                    </div>
                    <span className="font-num font-extrabold text-amber-300 shrink-0">
                      {fmtNum(it.available, 1)} {it.uom_code}
                    </span>
                  </div>
                ))}
                {data.expiryAlerts.map((ex) => (
                  <div key={ex.id} className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{ex.name_ar}</div>
                      <div className="text-[10px] font-num text-rose-200/80">تشغيلة {ex.lot_number}</div>
                    </div>
                    <span className="font-num font-bold text-rose-300 text-[11px] shrink-0">
                      {String(ex.expiry_date).slice(0, 10)}
                    </span>
                  </div>
                ))}
                {data.lowStockItems.length === 0 && data.expiryAlerts.length === 0 && (
                  <p className="text-xs py-6 text-center text-emerald-400 font-bold">✓ جميع الأرصدة والصلاحيات في النطاق الآمن</p>
                )}
              </div>
            </div>

            {/* Recent Invoices */}
            <div className="bravo-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">{locale === 'ar' ? 'أحدث الفواتير المعتمدة' : 'Recent Invoices'}</h3>
                <button type="button" onClick={() => setActiveSection('sales')} className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                  {locale === 'ar' ? 'عرض الكل' : 'View all'}
                </button>
              </div>
              <div className="space-y-2">
                {data.recentInvoices.length === 0 ? (
                  <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>لا توجد فواتير بعد</p>
                ) : (
                  data.recentInvoices.map((inv) => (
                    <div key={inv.id} className="rounded-xl border p-3 flex items-center justify-between gap-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold font-num">{inv.invoice_no}</div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>{inv.partner_name}</div>
                      </div>
                      <div className="text-end shrink-0">
                        <div className="text-xs font-num font-extrabold">{fmtMoney(inv.total, inv.currency_code)}</div>
                        <StatusBadge status={inv.status} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
