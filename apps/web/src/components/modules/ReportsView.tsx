'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildReportsSuiteBundle, deptLabel } from '@/lib/document-templates';
import { DataTable, DeptBadge, KpiCard, SectionFilterBar, SectionHeader, StatusBadge, matchesAnyField } from '../ui';

export function ReportsView() {
  const {
    apiFetch,
    downloadExport,
    openPrintPreview,
    user,
    activeCurrency,
    locale,
    fmtMoney,
    fmtMoneyText,
    fmtNum,
    fmtUnit,
    tenantSwitchCounter,
    toast,
    activeWorld,
  } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [data, setData] = useState<{
    productProfit: { code: string; name_ar: string; department: string; qty_sold: string; total_revenue: string; avg_cost: string; margin_pct: string; total_profit: string }[];
    rawConsumed: { code: string; name_ar: string; uom_code: string; total_qty: string; total_cost: string }[];
    moVariance: { order_no: string; formula_name_ar: string; department: string; plannedTotal: string; actualTotal: string; varianceAmount: string; variancePct: string; status: string }[];
    taxSummary: { outputVat: string; inputVat: string; netVatPayable: string };
  } | null>(null);

  useEffect(() => {
    void apiFetch<typeof data>('/api/v1/reports').then(setData).catch((e) => toast(String(e), 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  const datasets = [
    { key: 'inventory', label: 'تقرير تقييم المخزون' },
    { key: 'formulas', label: 'دليل التركيبات والأسعار' },
    { key: 'variance', label: 'انحراف تكاليف التصنيع' },
    { key: 'products', label: 'ربحية المنتجات' },
    { key: 'customers', label: 'العملاء والربحية' },
    { key: 'raw_consumed', label: 'استهلاك المواد الخام' },
    { key: 'sales', label: 'سجل المبيعات والفواتير' },
    { key: 'purchasing', label: 'سجل المشتريات (PO/PR)' },
    { key: 'manufacturing', label: 'سجل أوامر التصنيع' },
    { key: 'accounting', label: 'القوائم المالية (4 أوراق)' },
  ];

  const handlePrintReport = () => {
    if (!data) {
      toast('جاري تحميل بيانات التقرير...', 'info');
      return;
    }
    openPrintPreview(
      buildReportsSuiteBundle(data, {
        companyName: user?.companyName || 'BRAVO ERP 2027',
        tenantSlug: user?.tenantSlug,
        printedBy: user?.fullName,
        departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
        currencyCode: activeCurrency,
        locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
        fmtMoneyText,
        fmtNum,
        fmtUnit,
      })
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="التقارير والتحليلات"
        subtitle="الربحية، استهلاك الخامات، الانحراف والتصدير"
        icon={<Icon3D name="reports" className="h-7 w-7" />}
        actions={
          <>
            <button
              type="button"
              onClick={() => void downloadExport('all', 'xlsx')}
              className="bravo-btn rounded-xl border border-white/20 text-white px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs"
              style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', color: '#ffffff' }}
            >
              <Icon3D name="download" className="h-4 w-4" glow={false} /> الحزمة الشاملة Excel (.xlsx)
            </button>
            <button type="button" onClick={handlePrintReport} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="printer" className="h-4 w-4" /> معاينة وطباعة PDF
            </button>
          </>
        }
      />

      <SectionFilterBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        placeholder="ابحث في ملفات التصدير أو التقارير (ربحية، مخزون، موردين، فحوصات، ضرائب)..."
        totalCount={datasets.length}
        filteredCount={datasets.filter((d) => matchesAnyField([d.label, d.key], searchQuery)).length}
        countLabel="تقرير"
        filters={[
          {
            id: 'rep-scope',
            label: 'نطاق العرض',
            value: sectionFilter,
            onChange: setSectionFilter,
            options: [
              { value: 'all', label: 'كل التقارير' },
              { value: 'exports', label: 'حزم التصدير فقط' },
              { value: 'tables', label: 'الجداول التحليلية فقط' },
            ],
          },
        ]}
      />

      {sectionFilter !== 'tables' && (
      <div className="bravo-card p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
            <Icon3D name="table" className="h-5 w-5" /> مركز التصدير الفوري — ملفات Excel أصلية (.xlsx RTL بمعادلات SUM) &amp; UTF-8 CSV
          </h3>
          <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            متوافق مع Excel وLibreOffice وGoogle Sheets بدون أي تحذير صيغة
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {datasets.filter((d) => matchesAnyField([d.label, d.key], searchQuery)).map((d) => (
            <div key={d.key} className="rounded-xl border p-3 flex flex-col justify-between gap-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              <span className="text-xs font-bold">{d.label}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void downloadExport(d.key, 'xlsx')}
                  className="bravo-btn flex-1 text-center rounded-lg border border-white/20 text-white py-1 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 shadow-xs"
                  style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', color: '#ffffff' }}
                >
                  <Icon3D name="download" className="h-3.5 w-3.5" glow={false} /> XLSX
                </button>
                <button type="button" onClick={() => void downloadExport(d.key, 'csv')} className="bravo-btn flex-1 text-center rounded-lg border py-1 text-[11px] font-bold inline-flex items-center justify-center gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  CSV
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      {data && sectionFilter !== 'exports' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <KpiCard index={0} label="ضريبة المخرجات (VAT مبيعات)" value={fmtMoney(data.taxSummary?.outputVat)} accent="#38BDF8" />
            <KpiCard index={1} label="ضريبة المدخلات (VAT مشتريات)" value={fmtMoney(data.taxSummary?.inputVat)} accent="#10B981" />
            <KpiCard index={2} label="صافي الضريبة المستحقة" value={fmtMoney(data.taxSummary?.netVatPayable)} accent="var(--accent)" />
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-extrabold">ربحية المنتجات والأقسام</h3>
            <DataTable
              exportTitle="ربحية المنتجات والأقسام"
              rows={data.productProfit || []}
              columns={[
                { key: 'code', header: 'الكود', render: (r) => <span className="font-num font-bold">{r.code}</span> },
                { key: 'name', header: 'المنتج', render: (r) => <span className="font-bold">{r.name_ar}</span> },
                ...(!activeWorld
                  ? [{ key: 'dept', header: 'القسم', render: (r: NonNullable<typeof data.productProfit>[number]) => <DeptBadge department={r.department} /> }]
                  : []),
                { key: 'qty', header: 'المباع', align: 'end', render: (r) => <span className="font-num">{fmtNum(r.qty_sold, 0)}</span> },
                { key: 'rev', header: 'الإيراد', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.total_revenue)}</span> },
                { key: 'mrg', header: 'الهامش %', align: 'end', render: (r) => <span className="font-num">{fmtNum(r.margin_pct, 1)}%</span> },
                { key: 'prof', header: 'صافي الربح', align: 'end', render: (r) => <span className="font-num font-extrabold text-emerald-400">{fmtMoney(r.total_profit)}</span> },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="text-sm font-extrabold">استهلاك المواد الخام في التصنيع</h3>
              <DataTable
                exportTitle="استهلاك المواد الخام"
                rows={data.rawConsumed || []}
                columns={[
                  { key: 'n', header: 'المادة', render: (r) => <span className="font-bold">{r.name_ar}</span> },
                  { key: 'q', header: 'المستهلك', align: 'end', render: (r) => <span className="font-num">{fmtNum(r.total_qty, 2)} {fmtUnit(r.uom_code)}</span> },
                  { key: 'c', header: 'التكلفة', align: 'end', render: (r) => <span className="font-num font-bold text-amber-400">{fmtMoney(r.total_cost)}</span> },
                ]}
              />
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-extrabold">انحراف التصنيع (المخطط مقابل الفعلي)</h3>
              <DataTable
                exportTitle="انحراف تكاليف التصنيع"
                rows={data.moVariance || []}
                columns={[
                  { key: 'o', header: 'الأمر', render: (r) => <span className="font-num font-bold">{r.order_no}</span> },
                  { key: 'p', header: 'مخطط', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.plannedTotal)}</span> },
                  { key: 'a', header: 'فعلي', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.actualTotal)}</span> },
                  { key: 'v', header: 'الانحراف', align: 'end', render: (r) => <span className={`font-num font-bold ${Number(r.varianceAmount) > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{fmtMoney(r.varianceAmount)} ({r.variancePct}%)</span> },
                  { key: 's', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
                ]}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
