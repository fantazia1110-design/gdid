'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Icon3D } from '../Icons3D';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { calculateCosting, getQualityTierLabel, type CostingEngineInput, type CostingEngineOutput } from '@bravo/core/client';
import { useApp } from '../AppContext';
import { getCurrencyShortLabel } from '@/lib/currency-meta';
import { KpiCard, SectionHeader, BravoSelect } from '../ui';

interface SavedScenario {
  id: string;
  name: string;
  input: CostingEngineInput;
  result: CostingEngineOutput;
  createdAt: string;
}

const BATCH_PRESETS_KG = [25, 50, 100, 250, 500, 1000];
const UNIT_PRESETS_G = [30, 50, 100, 250, 500, 1000];

const CATEGORY_GRADIENTS: Record<string, { label: string; bg: string }> = {
  production: { label: 'إنتاج', bg: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' },
  raw: { label: 'خامات', bg: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)' },
  operating: { label: 'تشغيل', bg: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)' },
  packaging: { label: 'تغليف', bg: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' },
  waste: { label: 'فاقد', bg: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' },
  tax: { label: 'ضرائب', bg: 'linear-gradient(135deg, #475569 0%, #334155 100%)' },
  profit: { label: 'ربحية', bg: 'linear-gradient(135deg, #059669 0%, #047857 100%)' },
};

const CHART_PALETTE = [
  { id: 'raw', name: 'الخامات', start: '#38bdf8', end: '#0284c7', pill: 'linear-gradient(135deg, #0284c7, #0369a1)' },
  { id: 'op', name: 'التشغيل', start: '#c084fc', end: '#7c3aed', pill: 'linear-gradient(135deg, #7c3aed, #6d28d9)' },
  { id: 'fill', name: 'التعبئة', start: '#fb7185', end: '#e11d48', pill: 'linear-gradient(135deg, #e11d48, #be123c)' },
  { id: 'pack', name: 'العبوات', start: '#fbbf24', end: '#d97706', pill: 'linear-gradient(135deg, #d97706, #b45309)' },
  { id: 'carton', name: 'الكراتين', start: '#34d399', end: '#059669', pill: 'linear-gradient(135deg, #059669, #047857)' },
  { id: 'tax', name: 'الضريبة', start: '#94a3b8', end: '#475569', pill: 'linear-gradient(135deg, #475569, #334155)' },
];

export function CostingView() {
  const { apiFetch, locale, fmtMoney, fmtMoneyText, fmtNum, activeCurrency, currencyDisplayLocale, containerUnits, cartonUnits, openSettingsTab, toast, tenantSwitchCounter } = useApp();
  const activeCurrSym = getCurrencyShortLabel(activeCurrency, currencyDisplayLocale);
  const [formulas, setFormulas] = useState<{ id: string; code: string; name_ar: string; quality_tier?: string }[]>([]);
  const [selectedFormulaId, setSelectedFormulaId] = useState('');
  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<CostingEngineInput>({
    scenarioName: 'سيناريو تسعير احترافي — تشغيلة 100 كجم',
    orderWeightKg: 100,
    unitWeightGrams: 1000,
    wastePct: 2,
    ingredients: [
      { name: 'ماء منزوع الأيونات RO', percentage: 72.5, pricePerKg: 1.5 },
      { name: 'سلفونيك أسيد 96% LABSA', percentage: 11.5, pricePerKg: 84 },
      { name: 'تكسابون SLES 70%', percentage: 9.0, pricePerKg: 92 },
      { name: 'بيتايين معزز رغوة', percentage: 3.0, pricePerKg: 78 },
      { name: 'صودا كاوية 99%', percentage: 1.6, pricePerKg: 48 },
      { name: 'ملح صناعي', percentage: 1.6, pricePerKg: 6 },
      { name: 'عطر ليمون مركز', percentage: 0.6, pricePerKg: 420 },
      { name: 'مادة حافظة', percentage: 0.2, pricePerKg: 295 },
    ],
    laborCost: 1200,
    electricityCost: 420,
    waterCost: 110,
    depreciationCost: 300,
    fillingCost: 450,
    extraExpenses: 250,
    bottleCostPerUnit: 6.5,
    capCostPerUnit: 1.8,
    labelCostPerUnit: 2.25,
    unitsPerCarton: 12,
    cartonCost: 14,
    taxPct: 14,
    sellingPricePerUnit: 95,
    desiredMarginPct: 42,
  });

  const loadRefs = async () => {
    try {
      const [fRes, sRes] = await Promise.all([
        apiFetch<{ formulations: { id: string; code: string; name_ar: string; quality_tier?: string }[] }>('/api/v1/formulations'),
        apiFetch<{ scenarios: SavedScenario[] }>('/api/v1/costing'),
      ]);
      setFormulas(fRes.formulations);
      setScenarios(sRes.scenarios);
    } catch {
      // works even offline with live Decimal.js engine!
    }
  };

  useEffect(() => {
    void loadRefs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  const loadFromFormula = async (id: string) => {
    setSelectedFormulaId(id);
    if (!id) return;
    try {
      const d = await apiFetch<{
        formula: { name_ar: string; base_batch_size_kg: string; department: string };
        ingredients: { item_id: string; item_name_ar: string; percentage: string; live_avg_cost: string }[];
      }>(`/api/v1/formulations/${id}`);
      const defaultUnitG = d.formula.department === 'cosmetics' ? 30 : d.formula.department === 'perfumes' ? 85 : 1000;
      setForm((prev) => ({
        ...prev,
        scenarioName: `${d.formula.name_ar} — ${Number(d.formula.base_batch_size_kg)} كجم`,
        orderWeightKg: Number(d.formula.base_batch_size_kg),
        unitWeightGrams: defaultUnitG,
        ingredients: d.ingredients.map((i) => ({
          itemId: i.item_id,
          name: i.item_name_ar,
          percentage: Number(i.percentage),
          pricePerKg: Number(i.live_avg_cost),
        })),
      }));
      toast(locale === 'ar' ? 'تم استيراد التركيبة وأسعار المخزون الحية!' : 'Loaded formula with live inventory prices!', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  // Real-time exact Decimal.js evaluation (works both Online and Offline!)
  const calc = useMemo(() => {
    try {
      return calculateCosting(form);
    } catch {
      return null;
    }
  }, [form]);

  const pullLiveAndSave = async (saveScenario: boolean) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ input: CostingEngineInput; result: CostingEngineOutput }>('/api/v1/costing', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          formulationId: selectedFormulaId || null,
          pullLiveInventoryPrices: !saveScenario,
          saveScenario,
        }),
      });
      setForm(res.input);
      if (saveScenario) {
        toast(locale === 'ar' ? 'تم حفظ السيناريو للمقارنة بنجاح!' : 'Costing scenario saved!', 'success');
        void loadRefs();
      } else {
        toast(locale === 'ar' ? 'تم تحديث الأسعار من متوسط تكلفة المخزون!' : 'Synced live prices from inventory!', 'success');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteScenario = async (id: string) => {
    try {
      await apiFetch('/api/v1/costing', { method: 'POST', body: JSON.stringify({ action: 'delete', id }) });
      setScenarios((prev) => prev.filter((s) => s.id !== id));
      toast('تم حذف السيناريو', 'info');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  // Normalize ingredient percentages proportionally to exactly 100.00%
  const balanceTo100 = () => {
    const sum = form.ingredients.reduce((acc, row) => acc + Number(row.percentage || 0), 0);
    if (sum <= 0 || form.ingredients.length === 0) return;
    const scaled = form.ingredients.map((row) => ({
      ...row,
      percentage: Number(((Number(row.percentage || 0) / sum) * 100).toFixed(2)),
    }));
    const newSum = scaled.reduce((acc, row) => acc + row.percentage, 0);
    const diff = Number((100 - newSum).toFixed(2));
    if (Math.abs(diff) > 0) {
      const largestIdx = scaled.reduce((best, r, i, a) => (r.percentage > a[best].percentage ? i : best), 0);
      scaled[largestIdx].percentage = Number((scaled[largestIdx].percentage + diff).toFixed(2));
    }
    setForm((prev) => ({ ...prev, ingredients: scaled }));
    toast('تمت موازنة نسب التركيبة تلقائيًا إلى 100.00%', 'success');
  };

  const totalPct = form.ingredients.reduce((a, b) => a + Number(b.percentage || 0), 0);
  const pctDiff = Number((100 - totalPct).toFixed(2));
  const isPctBalanced = Math.abs(pctDiff) <= 0.01;

  const orderWeightNum = Number(form.orderWeightKg || 0);
  const ingredientRows = useMemo(() => {
    const rows = form.ingredients.map((ing) => {
      const pct = Number(ing.percentage || 0);
      const price = Number(ing.pricePerKg || 0);
      const weightKg = (orderWeightNum * pct) / 100;
      const lineCost = weightKg * price;
      return { ...ing, pct, price, weightKg, lineCost };
    });
    const rawTotal = rows.reduce((a, r) => a + r.lineCost, 0);
    return {
      rows: rows.map((r) => ({ ...r, sharePct: rawTotal > 0 ? (r.lineCost / rawTotal) * 100 : 0 })),
      rawTotal,
      totalWeightKg: rows.reduce((a, r) => a + r.weightKg, 0),
    };
  }, [form.ingredients, orderWeightNum]);

  const operatingSubtotal =
    Number(form.laborCost || 0) +
    Number(form.electricityCost || 0) +
    Number(form.waterCost || 0) +
    Number(form.depreciationCost || 0) +
    Number(form.fillingCost || 0) +
    Number(form.extraExpenses || 0);

  const unitPackSubtotal =
    Number(form.bottleCostPerUnit || 0) +
    Number(form.capCostPerUnit || 0) +
    Number(form.labelCostPerUnit || 0);

  const expectedUnits = calc ? Math.max(1, Number(calc.expectedUnitsAfterWaste || 0)) : 1;
  const totalOrderCostNum = calc ? Math.max(0.01, Number(calc.totalOrderCost || 0)) : 1;

  const chartData = calc
    ? [
        { ...CHART_PALETTE[0], value: Number(calc.totalRawMaterialsCost) },
        { ...CHART_PALETTE[1], value: Number(calc.totalOperatingCost) },
        { ...CHART_PALETTE[2], value: Number(calc.totalFillingCost) },
        { ...CHART_PALETTE[3], value: Number(calc.totalPackagingCost) },
        { ...CHART_PALETTE[4], value: Number(calc.totalWrappingCartonCost) },
        { ...CHART_PALETTE[5], value: Number(calc.taxAmount) },
      ].map((d) => ({
        ...d,
        sharePct: totalOrderCostNum > 0 ? (d.value / totalOrderCostNum) * 100 : 0,
        perUnit: d.value / expectedUnits,
      }))
    : [];

  const indicators14 = useMemo(() => {
    if (!calc) return [];
    const perU = (v: string | number) => Number(v || 0) / expectedUnits;
    const share = (v: string | number) => (Number(v || 0) / totalOrderCostNum) * 100;
    return [
      { id: 1, label: 'عدد القطع النظري', cat: 'production', value: `${fmtNum(calc.theoreticalUnits, 0)} قطعة`, unit: `${fmtNum(form.unitWeightGrams, 0)} جم/قطعة`, sharePct: null as number | null },
      { id: 2, label: 'القطع المتوقعة بعد الفاقد', cat: 'production', value: `${fmtNum(calc.expectedUnitsAfterWaste, 0)} قطعة`, unit: `فاقد ${fmtNum(form.wastePct, 1)}%`, sharePct: null },
      { id: 3, label: 'إجمالي الخامات', cat: 'raw', value: fmtMoney(calc.totalRawMaterialsCost), unit: fmtMoney(perU(calc.totalRawMaterialsCost)), sharePct: share(calc.totalRawMaterialsCost) },
      { id: 4, label: 'تكلفة الكيلو خام', cat: 'raw', value: <span className="inline-flex items-center gap-1">{fmtMoney(calc.costPerKg)}<span>/ كجم</span></span>, unit: fmtMoney((Number(calc.costPerKg) * Number(form.unitWeightGrams || 0)) / 1000), sharePct: null },
      { id: 5, label: 'تكلفة التشغيل (عمالة / طاقة / إهلاك)', cat: 'operating', value: fmtMoney(calc.totalOperatingCost), unit: fmtMoney(perU(calc.totalOperatingCost)), sharePct: share(calc.totalOperatingCost) },
      { id: 6, label: 'تكلفة التعبئة', cat: 'operating', value: fmtMoney(calc.totalFillingCost), unit: fmtMoney(perU(calc.totalFillingCost)), sharePct: share(calc.totalFillingCost) },
      { id: 7, label: 'تكلفة العبوات والأغطية والاستيكرات', cat: 'packaging', value: fmtMoney(calc.totalPackagingCost), unit: fmtMoney(perU(calc.totalPackagingCost)), sharePct: share(calc.totalPackagingCost) },
      { id: 8, label: `تكلفة الكراتين (${calc.breakdown.cartonCount} كرتونة)`, cat: 'packaging', value: fmtMoney(calc.totalWrappingCartonCost), unit: fmtMoney(perU(calc.totalWrappingCartonCost)), sharePct: share(calc.totalWrappingCartonCost) },
      { id: 9, label: 'مصاريف إضافية', cat: 'operating', value: fmtMoney(calc.extraExpensesCost), unit: fmtMoney(perU(calc.extraExpensesCost)), sharePct: share(calc.extraExpensesCost) },
      { id: 10, label: 'تقدير قيمة الفاقد', cat: 'waste', value: fmtMoney(calc.wasteCostEstimate), unit: fmtMoney(perU(calc.wasteCostEstimate)), sharePct: share(calc.wasteCostEstimate) },
      { id: 11, label: 'المجموع قبل الضريبة', cat: 'tax', value: fmtMoney(calc.subtotalOrderCost), unit: fmtMoney(perU(calc.subtotalOrderCost)), sharePct: share(calc.subtotalOrderCost), highlight: true },
      { id: 12, label: `الضرائب (${fmtNum(form.taxPct, 1)}%)`, cat: 'tax', value: fmtMoney(calc.taxAmount), unit: fmtMoney(perU(calc.taxAmount)), sharePct: share(calc.taxAmount) },
      { id: 13, label: `السعر المقترح للبيع (عند هامش ${fmtNum(form.desiredMarginPct, 0)}%)`, cat: 'profit', value: fmtMoney(calc.suggestedSellingPrice), unit: <span className="inline-flex items-center gap-1"><span>الحالي:</span>{fmtMoney(calc.effectiveSellingPrice)}</span>, sharePct: null, highlight: true },
      { id: 14, label: 'نقطة التعادل (Break-Even)', cat: 'profit', value: `${fmtNum(calc.breakEvenUnits, 0)} قطعة`, unit: `${fmtNum((calc.breakEvenUnits / expectedUnits) * 100, 1)}% من الدفعة`, sharePct: null },
    ];
  }, [calc, expectedUnits, totalOrderCostNum, fmtMoney, fmtNum, form.unitWeightGrams, form.wastePct, form.taxPct, form.desiredMarginPct]);

  // Identify best scenarios for solid badge highlights
  const bestMarginId = useMemo(() => {
    if (scenarios.length < 2) return null;
    return scenarios.reduce((best, s) =>
      Number(s.result.profitMarginPct) > Number(best.result.profitMarginPct) ? s : best
    ).id;
  }, [scenarios]);

  const lowestCostId = useMemo(() => {
    if (scenarios.length < 2) return null;
    return scenarios.reduce((best, s) =>
      Number(s.result.unitCost) < Number(best.result.unitCost) ? s : best
    ).id;
  }, [scenarios]);

  const unitCostNum = calc ? Number(calc.unitCost) : 0;
  const sellingPriceNum = calc ? Number(calc.effectiveSellingPrice) : 0;
  const suggestedPriceNum = calc ? Number(calc.suggestedSellingPrice) : 0;
  const priceScaleMax = Math.max(unitCostNum, sellingPriceNum, suggestedPriceNum, 1) * 1.12;
  const isProfitable = calc ? Number(calc.unitProfit) >= 0 : true;
  const marginPctNum = calc ? Number(calc.profitMarginPct) : 0;
  const targetMarginNum = Number(form.desiredMarginPct || 0);

  return (
    <div className="space-y-5">
      {/* Executive Header */}
      <SectionHeader
        title="حاسبة التكاليف الصناعية المتقدمة"
        subtitle="محرك Decimal.js دقيق (14 مؤشرًا ماليًا وإنتاجيًا) — ربط مباشر مع التركيبات ومتوسط تكلفة المخزون ومقارنة السيناريوهات"
        icon={<Icon3D name="costing" className="h-7 w-7" />}
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="bravo-btn bravo-btn-ghost rounded-xl px-3.5 py-2 text-xs font-bold gap-1.5"
            >
              <Icon3D name="printer" size="sm" glow={false} />
              طباعة PDF
            </button>
            <button
              type="button"
              onClick={() => void pullLiveAndSave(false)}
              disabled={saving}
              className="bravo-btn rounded-xl px-3.5 py-2 text-xs font-extrabold text-white gap-1.5 border border-white/20 shadow-md hover:brightness-110"
              style={{ background: 'linear-gradient(135deg, #0284c7 0%, #1d4ed8 100%)' }}
            >
              <Icon3D name="refresh" size="sm" glow={false} className={`.5 .5 ${saving ? 'animate-spin' : ''}`} />
              جلب أسعار المخزون
            </button>
            <button
              type="button"
              onClick={() => void pullLiveAndSave(true)}
              disabled={saving}
              className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs gap-1.5"
            >
              <Icon3D name="save" size="sm" glow={false} />
              حفظ السيناريو
            </button>
          </div>
        }
      />

      {/* Top Live 4 Full-Color Solid Gradient KPI Cards */}
      {calc && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <KpiCard
              index={0}
              label="تكلفة القطعة النهائية"
              value={fmtMoney(calc.unitCost)}
              sub={<><span>سعر مقترح:</span>{fmtMoney(calc.suggestedSellingPrice)}<span>· {fmtNum(calc.expectedUnitsAfterWaste, 0)} قطعة صافية</span></>}
              accent="#F5C451"
              icon={<Icon3D name="bottle" size="md" glow={false} />}
            />
            <KpiCard
              index={1}
              label="ربح القطعة الواحدة"
              value={fmtMoney(calc.unitProfit)}
              sub={`هامش ${fmtNum(calc.profitMarginPct, 1)}% · زيادة Markup ${fmtNum(calc.markupPct, 1)}%`}
              accent={isProfitable ? '#10B981' : '#FB7185'}
              icon={<Icon3D name="trending_up" size="md" glow={false} />}
            />
            <KpiCard
              index={2}
              label="إجمالي تكلفة الطلبية"
              value={fmtMoney(calc.totalOrderCost)}
              sub={<><span>قبل الضريبة</span>{fmtMoney(calc.subtotalOrderCost)}<span>+ ضريبة</span>{fmtMoney(calc.taxAmount)}</>}
              accent="#38BDF8"
              icon={<Icon3D name="layers" size="md" glow={false} />}
            />
            <KpiCard
              index={3}
              label="صافي ربح الطلبية"
              value={fmtMoney(calc.orderProfit)}
              sub={`نقطة التعادل: ${fmtNum(calc.breakEvenUnits, 0)} قطعة · ${fmtNum(orderWeightNum, 0)} كجم`}
              accent="#C084FC"
              icon={<Icon3D name="sparkles" size="md" glow={false} />}
            />
          </div>

          {/* Pricing Benchmark Bar */}
          <div className="bravo-card px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white border border-white/20 shadow-sm shrink-0"
                style={{
                  background: !isProfitable
                    ? 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)'
                    : marginPctNum >= targetMarginNum
                    ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                    : 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
                }}
              >
                {!isProfitable ? (
                  <Icon3D name="alert" size="sm" glow={false} />
                ) : (
                  <Icon3D name="check" size="sm" glow={false} />
                )}
                {!isProfitable
                  ? 'تنبيه: السعر أقل من التكلفة!'
                  : marginPctNum >= targetMarginNum
                  ? 'التسعير يحقق الهامش المستهدف'
                  : `أقل من الهامش المستهدف (${fmtNum(targetMarginNum - marginPctNum, 1)}%-)`}
              </span>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span style={{ color: 'var(--text-secondary)' }}>
                  التكلفة:{' '}
                  <strong className="font-num" style={{ color: 'var(--text-primary)' }}>
                    {fmtMoney(calc.unitCost)}
                  </strong>
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  البيع الحالي:{' '}
                  <strong className="font-num" style={{ color: isProfitable ? '#34d399' : '#fb7185' }}>
                    {fmtMoney(calc.effectiveSellingPrice)}
                  </strong>
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  المقترح ({fmtNum(targetMarginNum, 0)}%):{' '}
                  <strong className="font-num" style={{ color: '#fbbf24' }}>
                    {fmtMoney(calc.suggestedSellingPrice)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 lg:min-w-[340px]">
              {/* Visual cost vs selling bar */}
              <div className="flex-1 space-y-1">
                <div
                  className="relative h-2.5 w-full rounded-full overflow-hidden border"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (unitCostNum / priceScaleMax) * 100)}%`,
                      background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                    }}
                    title="تكلفة القطعة"
                  />
                  <span
                    className="absolute top-0 bottom-0 w-1 rounded-full"
                    style={{
                      insetInlineStart: `${Math.min(97, (sellingPriceNum / priceScaleMax) * 100)}%`,
                      background: isProfitable ? '#10b981' : '#f43f5e',
                      boxShadow: isProfitable ? '0 0 8px #10b981' : '0 0 8px #f43f5e',
                    }}
                    title="سعر البيع الحالي"
                  />
                  <span
                    className="absolute top-0 bottom-0 w-0.5"
                    style={{
                      insetInlineStart: `${Math.min(98, (suggestedPriceNum / priceScaleMax) * 100)}%`,
                      background: '#f59e0b',
                    }}
                    title="السعر المقترح"
                  />
                </div>
                <div className="flex justify-between text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  <span>التكلفة</span>
                  <span>نسبة التكلفة للسعر: <span className="font-num">{sellingPriceNum > 0 ? fmtNum((unitCostNum / sellingPriceNum) * 100, 1) : '0'}%</span></span>
                </div>
              </div>

              {Math.abs(sellingPriceNum - suggestedPriceNum) >= 0.05 && (
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      sellingPricePerUnit: Number(suggestedPriceNum.toFixed(2)),
                    }))
                  }
                  className="bravo-btn shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-white border border-white/20 shadow-sm hover:brightness-110 gap-1 no-print"
                  style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' }}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  تطبيق المقترح
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 01: Scenario Identity & Production Parameters */}
      <div className="bravo-table-shell">
        <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg font-num text-xs font-extrabold text-white border border-white/25 shadow-sm"
              style={{ background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)' }}
            >
              01
            </span>
            <div>
              <h3 className="text-sm font-extrabold leading-tight">هوية السيناريو ومعلمات الإنتاج</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                استورد تركيبة محفوظة أو عدّل وزن الدفعة والقطعة ونسب الفاقد والضريبة والهامش
              </p>
            </div>
          </div>
          {calc && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white border border-white/20 shadow-sm"
                style={{ background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' }}
              >
                <span className="font-num">{fmtNum(calc.theoreticalUnits, 0)}</span>
                <span>قطعة نظري</span>
              </span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white border border-white/20 shadow-sm"
                style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
              >
                <span className="font-num">{fmtNum(calc.expectedUnitsAfterWaste, 0)}</span>
                <span>قطعة صافية</span>
              </span>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Row 1: Formula selector + Scenario name */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-5">
              <label className="bravo-field-label">
                <span className="inline-flex items-center gap-1.5">
                  <Icon3D name="formulations" size="sm" glow={false} />
                  استيراد تركيبة محفوظة (بأسعار المخزون الحية)
                </span>
                <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {formulas.length} تركيبة
                </span>
              </label>
              <BravoSelect
                value={selectedFormulaId}
                onChange={(e) => void loadFromFormula(e.target.value)}
                className="bravo-input w-full px-3 py-2"
              >
                <option value="">— إدخال يدوي حر أو اختر تركيبة معتمدة —</option>
                {formulas.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.name_ar} [{getQualityTierLabel(f.quality_tier, 'ar', true)}]
                  </option>
                ))}
              </BravoSelect>
            </div>

            <div className="lg:col-span-7">
              <label className="bravo-field-label">
                <span>اسم السيناريو</span>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  يظهر في جدول المقارنة وتقرير PDF
                </span>
              </label>
              <input
                value={form.scenarioName}
                onChange={(e) => setForm({ ...form, scenarioName: e.target.value })}
                placeholder="مثال: سائل أطباق ليمون — تشغيلة 100 كجم"
                className="bravo-input w-full px-3.5 py-2"
              />
            </div>
          </div>

          {/* Row 2: 5 Sculpted Numeric Inputs with Unit Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div>
              <label className="bravo-field-label">
                <span>وزن الطلبية</span>
                <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>Batch</span>
              </label>
              <div className="bravo-input-group">
                <input
                  type="number"
                  step="1"
                  min="0.1"
                  value={form.orderWeightKg}
                  onChange={(e) => setForm({ ...form, orderWeightKg: Number(e.target.value) })}
                  className="bravo-input-bare font-num text-end"
                />
                <span className="bravo-input-unit">كجم</span>
              </div>
              <div className="flex flex-wrap gap-1 mt-1.5 no-print">
                {BATCH_PRESETS_KG.map((kg) => {
                  const active = Number(form.orderWeightKg) === kg;
                  return (
                    <button
                      key={kg}
                      type="button"
                      onClick={() => setForm({ ...form, orderWeightKg: kg })}
                      className="rounded-md px-1.5 py-0.5 font-num text-[10px] font-extrabold transition border"
                      style={
                        active
                          ? { background: 'linear-gradient(135deg, #2563eb, #1d4ed8)', color: '#fff', borderColor: 'rgba(255,255,255,0.28)' }
                          : { background: 'var(--surface-pill)', color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }
                      }
                    >
                      {kg}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="bravo-field-label">
                <span>وزن القطعة</span>
                <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>Unit</span>
              </label>
              <div className="bravo-input-group">
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={form.unitWeightGrams}
                  onChange={(e) => setForm({ ...form, unitWeightGrams: Number(e.target.value) })}
                  className="bravo-input-bare font-num text-end"
                />
                <span className="bravo-input-unit">جم</span>
              </div>
              <div className="flex flex-wrap gap-1 mt-1.5 no-print">
                {UNIT_PRESETS_G.map((g) => {
                  const active = Number(form.unitWeightGrams) === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setForm({ ...form, unitWeightGrams: g })}
                      className="rounded-md px-1.5 py-0.5 font-num text-[10px] font-extrabold transition border"
                      style={
                        active
                          ? { background: 'linear-gradient(135deg, #0284c7, #0369a1)', color: '#fff', borderColor: 'rgba(255,255,255,0.28)' }
                          : { background: 'var(--surface-pill)', color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }
                      }
                    >
                      {g}
                    </button>
                  );
                })}
                {containerUnits
                  .filter((u) => Number(u.net_weight_g || u.net_volume_ml || 0) > 0)
                  .slice(0, 8)
                  .map((u) => {
                    const grams = Number(u.net_weight_g || u.net_volume_ml || 0);
                    const cost = u.default_cost != null && Number(u.default_cost) > 0 ? Number(u.default_cost) : null;
                    const active = Number(form.unitWeightGrams) === grams;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            unitWeightGrams: grams,
                            ...(cost !== null ? { bottleCostPerUnit: cost } : {}),
                          })
                        }
                        title={cost !== null ? `${u.name_ar} — وزن ${grams} جم · تكلفة افتراضية ${cost}` : `${u.name_ar} — ${grams} جم`}
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold transition border cursor-pointer"
                        style={
                          active
                            ? { background: 'linear-gradient(135deg, #7c3aed, #5b21b6)', color: '#fff', borderColor: 'rgba(255,255,255,0.28)' }
                            : { background: 'color-mix(in srgb, #7c3aed 12%, var(--surface-pill))', color: 'var(--text-primary)', borderColor: 'rgba(124,58,237,0.35)' }
                        }
                      >
                        {u.name_ar}
                      </button>
                    );
                  })}
              </div>
            </div>

            <div>
              <label className="bravo-field-label">
                <span>نسبة الفاقد</span>
                <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>Waste</span>
              </label>
              <div className="bravo-input-group">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  value={form.wastePct}
                  onChange={(e) => setForm({ ...form, wastePct: Number(e.target.value) })}
                  className="bravo-input-bare font-num text-end"
                />
                <span className="bravo-input-unit">%</span>
              </div>
              {calc && (
                <div className="mt-1.5 text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  فاقد مقدّر: <span className="font-num">{fmtMoney(calc.wasteCostEstimate)}</span>
                </div>
              )}
            </div>

            <div>
              <label className="bravo-field-label">
                <span>ضريبة القيمة المضافة</span>
                <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>VAT</span>
              </label>
              <div className="bravo-input-group">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  value={form.taxPct}
                  onChange={(e) => setForm({ ...form, taxPct: Number(e.target.value) })}
                  className="bravo-input-bare font-num text-end"
                />
                <span className="bravo-input-unit">%</span>
              </div>
              {calc && (
                <div className="mt-1.5 text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  قيمة الضريبة: <span className="font-num">{fmtMoney(calc.taxAmount)}</span>
                </div>
              )}
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="bravo-field-label">
                <span>الهامش المطلوب</span>
                <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>Target</span>
              </label>
              <div className="bravo-input-group">
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="95"
                  value={form.desiredMarginPct}
                  onChange={(e) => setForm({ ...form, desiredMarginPct: Number(e.target.value) })}
                  className="bravo-input-bare font-num text-end"
                />
                <span className="bravo-input-unit">%</span>
              </div>
              {calc && (
                <div className="mt-1.5 text-[10.5px] font-bold" style={{ color: '#fbbf24' }}>
                  المقترح: <span className="font-num">{fmtMoney(calc.suggestedSellingPrice)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 02: Full Interactive Spreadsheet BOM Ingredients Table */}
      <div className="bravo-table-shell">
        <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg font-num text-xs font-extrabold text-white border border-white/25 shadow-sm"
              style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
            >
              02
            </span>
            <div>
              <h3 className="text-sm font-extrabold leading-tight">جدول مكونات التركيبة وتكلفة الخامات</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                تحرير فوري للنسبة وسعر الكيلو — يتم حساب الوزن المطلوب وتكلفة كل خامة وحصتها لحظيًا
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white border border-white/20 shadow-sm"
              style={{
                background: isPctBalanced
                  ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                  : 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)',
              }}
            >
              {isPctBalanced ? <Icon3D name="check" size="sm" glow={false} /> : <Icon3D name="alert" size="sm" glow={false} />}
              <span>المجموع:</span>
              <span className="font-num">{totalPct.toFixed(2)}%</span>
              {!isPctBalanced && (
                <span className="font-num text-white/90">({pctDiff > 0 ? `+${pctDiff}` : pctDiff}%)</span>
              )}
            </span>

            {!isPctBalanced && (
              <button
                type="button"
                onClick={balanceTo100}
                className="bravo-btn rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-white border border-white/20 shadow-sm hover:brightness-110 gap-1 no-print"
                style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' }}
              >
                <Icon3D name="scale" size="sm" glow={false} />
                موازنة 100%
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  ingredients: [
                    ...form.ingredients,
                    {
                      name: `مكون جديد ${form.ingredients.length + 1}`,
                      percentage: pctDiff > 0 ? pctDiff : 0,
                      pricePerKg: 50,
                    },
                  ],
                })
              }
              className="bravo-btn rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-white border border-white/20 shadow-sm hover:brightness-110 gap-1 no-print"
              style={{ background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)' }}
            >
              <Icon3D name="plus" size="sm" glow={false} />
              إضافة مكون
            </button>
          </div>
        </div>

        <div className="bravo-table-scroll">
          <table className="bravo-table bravo-table-compact">
            <thead>
              <tr>
                <th className="w-11 text-center">#</th>
                <th className="text-start min-w-[230px]">اسم المادة الخام / المكون</th>
                <th className="text-center w-[132px]">النسبة %</th>
                <th className="text-end w-[112px]">الوزن المطلوب</th>
                <th className="text-center w-[142px]">سعر الكيلو</th>
                <th className="text-end w-[134px] bravo-col-emphasis">تكلفة المكون</th>
                <th className="text-start w-[140px]">الحصة من الخامات</th>
                <th className="w-12 text-center no-print">حذف</th>
              </tr>
            </thead>
            <tbody>
              {ingredientRows.rows.map((ing, idx) => (
                <tr key={idx}>
                  <td className="text-center font-num text-[11.5px] font-extrabold" style={{ color: 'var(--text-muted)' }}>
                    {idx + 1}
                  </td>
                  <td>
                    <input
                      value={ing.name}
                      onChange={(e) => {
                        const arr = [...form.ingredients];
                        arr[idx] = { ...arr[idx], name: e.target.value };
                        setForm({ ...form, ingredients: arr });
                      }}
                      placeholder="اسم المادة الخام"
                      className="bravo-input bravo-input-cell w-full font-bold"
                    />
                  </td>
                  <td>
                    <div className="bravo-input-group bravo-input-group-sm">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={ing.percentage}
                        onChange={(e) => {
                          const arr = [...form.ingredients];
                          arr[idx] = { ...arr[idx], percentage: Number(e.target.value) };
                          setForm({ ...form, ingredients: arr });
                        }}
                        className="bravo-input-bare font-num text-center"
                      />
                      <span className="bravo-input-unit">%</span>
                    </div>
                  </td>
                  <td className="text-center whitespace-nowrap font-num font-bold text-xs">
                    {fmtNum(ing.weightKg, 2)}{' '}
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>كجم</span>
                  </td>
                  <td>
                    <div className="bravo-input-group bravo-input-group-sm">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={ing.pricePerKg}
                        onChange={(e) => {
                          const arr = [...form.ingredients];
                          arr[idx] = { ...arr[idx], pricePerKg: Number(e.target.value) };
                          setForm({ ...form, ingredients: arr });
                        }}
                        className="bravo-input-bare font-num text-center"
                      />
                      <span className="bravo-input-unit"><span className="bravo-curr-chip">{activeCurrSym}</span></span>
                    </div>
                  </td>
                  <td className="text-end whitespace-nowrap bravo-col-emphasis font-num font-extrabold text-xs">
                    {fmtMoney(ing.lineCost)}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div
                        className="h-2 flex-1 rounded-full overflow-hidden"
                        style={{ background: 'var(--bg-elevated)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, ing.sharePct)}%`,
                            background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                          }}
                        />
                      </div>
                      <span className="font-num text-[11px] font-bold w-11 text-center">
                        {fmtNum(ing.sharePct, 1)}%
                      </span>
                    </div>
                  </td>
                  <td className="text-center no-print">
                    <button
                      type="button"
                      disabled={form.ingredients.length <= 1}
                      onClick={() =>
                        setForm({
                          ...form,
                          ingredients: form.ingredients.filter((_, i) => i !== idx),
                        })
                      }
                      className="bravo-btn inline-flex h-8 w-8 items-center justify-center rounded-lg text-white border border-white/15 transition hover:brightness-115 disabled:opacity-35"
                      style={{ background: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' }}
                      title="حذف المكون"
                    >
                      <Icon3D name="trash" size="sm" glow={false} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="text-center font-num text-[11px]">Σ</td>
                <td className="font-extrabold text-xs">
                  إجمالي التركيبة ({form.ingredients.length} مواد خام)
                </td>
                <td className="text-center">
                  <span
                    className="inline-flex items-center rounded-full px-2.5 py-0.5 font-num text-[11px] font-extrabold text-white border border-white/20"
                    style={{
                      background: isPctBalanced
                        ? 'linear-gradient(135deg, #059669, #047857)'
                        : 'linear-gradient(135deg, #e11d48, #9f1239)',
                    }}
                  >
                    {totalPct.toFixed(2)}%
                  </span>
                </td>
                <td className="text-end font-num font-extrabold text-xs whitespace-nowrap">
                  {fmtNum(ingredientRows.totalWeightKg, 2)} كجم
                </td>
                <td className="text-center font-num text-[11px] font-bold whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                  متوسط: {calc ? fmtMoney(calc.costPerKg) : '—'}/كجم
                </td>
                <td className="text-center font-num font-extrabold text-sm whitespace-nowrap bravo-col-emphasis">
                  {fmtMoney(calc ? calc.totalRawMaterialsCost : ingredientRows.rawTotal)}
                </td>
                <td className="font-num text-[11px] font-extrabold text-center">100.0%</td>
                <td className="no-print" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* SECTIONS 03 & 04: Operating Costs + Packaging & Selling Price */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 03: Operating Costs */}
        <div className="bravo-table-shell">
          <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg font-num text-xs font-extrabold text-white border border-white/25 shadow-sm"
                style={{ background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)' }}
              >
                03
              </span>
              <div>
                <h3 className="text-sm font-extrabold leading-tight flex items-center gap-1.5">
                  <Icon3D name="manufacturing" size="sm" glow={false} />
                  تكاليف التشغيل لإجمالي الطلبية
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  تُوزَّع على عدد القطع الصافية بعد خصم الفاقد
                </p>
              </div>
            </div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-num text-[11px] font-extrabold text-white border border-white/20 shadow-sm"
              style={{ background: 'linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%)' }}
            >
              {fmtMoney(operatingSubtotal)}
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {(
                [
                  ['laborCost', 'العمالة المباشرة', 'أجور التشغيل والخلط'],
                  ['electricityCost', 'الكهرباء والطاقة', 'الخلاطات والتسخين'],
                  ['waterCost', 'المياه والمرافق', 'التنظيف والتبريد'],
                  ['depreciationCost', 'إهلاك المعدات', 'نصيب التشغيلة'],
                  ['fillingCost', 'تكلفة التعبئة', 'خطوط التعبئة اليدوية/الآلية'],
                  ['extraExpenses', 'مصاريف إضافية', 'جودة / نقل داخلي'],
                ] as const
              ).map(([key, label, hint]) => (
                <div key={key}>
                  <label className="bravo-field-label">
                    <span>{label}</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{hint}</span>
                  </label>
                  <div className="bravo-input-group">
                    <input
                      type="number"
                      step="10"
                      min="0"
                      value={form[key] ?? 0}
                      onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
                      className="bravo-input-bare font-num text-end"
                    />
                    <span className="bravo-input-unit"><span className="bravo-curr-chip">{activeCurrSym}</span></span>
                  </div>
                </div>
              ))}
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
                نصيب القطعة من التشغيل والتعبئة والإضافات
              </span>
              <span className="font-num font-extrabold text-sm">
                {fmtMoney(operatingSubtotal / expectedUnits)}{' '}
                <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>/ قطعة</span>
              </span>
            </div>
          </div>
        </div>

        {/* Card 04: Packaging & Target Selling Price */}
        <div className="bravo-table-shell">
          <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg font-num text-xs font-extrabold text-white border border-white/25 shadow-sm"
                style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' }}
              >
                04
              </span>
              <div>
                <h3 className="text-sm font-extrabold leading-tight flex items-center gap-1.5">
                  <Icon3D name="bottle" size="sm" glow={false} />
                  العبوات والتغليف وسعر البيع
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  تكلفة التعبئة للقطعة الواحدة والكرتونة والتسعير المستهدف
                </p>
              </div>
            </div>
            {calc && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-num text-[11px] font-extrabold text-white border border-white/20 shadow-sm"
                style={{ background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' }}
              >
                {fmtMoney(Number(calc.totalPackagingCost) + Number(calc.totalWrappingCartonCost))}
              </span>
            )}
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[10.5px]" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-extrabold" style={{ color: 'var(--text-muted)' }}>قوالب الكراتين:</span>
                {cartonUnits
                  .filter((c) => Number(c.units_per_pack || c.factor_to_base || 0) >= 1)
                  .map((c) => {
                    const cnt = Number(c.units_per_pack || c.factor_to_base);
                    const cost = c.default_cost != null && Number(c.default_cost) > 0 ? Number(c.default_cost) : null;
                    const active = Number(form.unitsPerCarton) === cnt;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            unitsPerCarton: cnt,
                            ...(cost !== null ? { cartonCost: cost } : {}),
                          })
                        }
                        className="rounded-lg border px-2 py-0.5 font-extrabold cursor-pointer transition"
                        style={
                          active
                            ? { background: 'linear-gradient(135deg, #059669, #047857)', color: '#fff', borderColor: 'transparent' }
                            : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }
                        }
                      >
                        {c.name_ar}
                      </button>
                    );
                  })}
              </div>
              <button
                type="button"
                onClick={() => openSettingsTab('units')}
                className="text-[10px] font-extrabold text-amber-400 hover:underline cursor-pointer shrink-0"
              >
                + إضافة عبوة / كرتونة من الإعدادات
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {(
                [
                  ['bottleCostPerUnit', 'سعر العبوة', 'per_unit', '0.25'],
                  ['capCostPerUnit', 'سعر الغطاء / البامب', 'per_unit', '0.1'],
                  ['labelCostPerUnit', 'سعر الاستيكر / الليبل', 'per_unit', '0.1'],
                  ['unitsPerCarton', 'عدد القطع بالكرتونة', 'count', '1'],
                  ['cartonCost', 'سعر الكرتونة والتغليف', 'per_carton', '0.5'],
                ] as const
              ).map(([key, label, unit, step]) => (
                <div key={key}>
                  <label className="bravo-field-label">
                    <span>{label}</span>
                  </label>
                  <div className="bravo-input-group">
                    <input
                      type="number"
                      step={step}
                      min="0"
                      value={form[key] ?? 0}
                      onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
                      className="bravo-input-bare font-num text-end"
                    />
                    <span className="bravo-input-unit inline-flex items-center gap-1">
                      {unit === 'count' ? (
                        'قطعة'
                      ) : (
                        <>
                          <span className="bravo-curr-chip">{activeCurrSym}</span>
                          <span>{unit === 'per_carton' ? '/كرتونة' : '/قطعة'}</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              ))}

              {/* Highlighted Target Selling Price input */}
              <div
                className="rounded-xl border p-2.5 -m-0.5"
                style={{
                  background: 'color-mix(in srgb, #10b981 12%, var(--bg-elevated))',
                  borderColor: 'color-mix(in srgb, #10b981 48%, var(--border-medium))',
                }}
              >
                <label className="bravo-field-label" style={{ color: '#34d399' }}>
                    <span className="inline-flex items-center gap-1">سعر البيع المستهدف <Icon3D name="star" size="xs" glow={false} /></span>
                  {calc && (
                    <span className="font-num text-[10px]">
                      هامش {fmtNum(calc.profitMarginPct, 1)}%
                    </span>
                  )}
                </label>
                <div className="bravo-input-group">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={form.sellingPricePerUnit ?? 0}
                    onChange={(e) => setForm({ ...form, sellingPricePerUnit: Number(e.target.value) })}
                    className="bravo-input-bare font-num text-end text-emerald-400"
                  />
                  <span className="bravo-input-unit inline-flex items-center gap-1">
                    <span className="bravo-curr-chip">{activeCurrSym}</span>
                    <span>/قطعة</span>
                  </span>
                </div>
              </div>
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
                تغليف القطعة (عبوة + غطاء + استيكر)
                {calc ? ` · ${calc.breakdown.cartonCount} كرتونة` : ''}
              </span>
              <span className="font-num font-extrabold text-sm">
                {fmtMoney(unitPackSubtotal)}{' '}
                <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>/ قطعة</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 05: Detailed 14 Indicators Table + Cost Structure Chart */}
      {calc && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Unified 14-Metric Executive Table */}
          <div className="xl:col-span-7 bravo-table-shell">
            <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg font-num text-xs font-extrabold text-white border border-white/25 shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' }}
                >
                  05
                </span>
                <div>
                  <h3 className="text-sm font-extrabold leading-tight">
                    تفصيل مخرجات الحاسبة (14 مؤشرًا دقيقًا)
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    حسابات مالية وإنتاجية بدقة Decimal.js شاملة تكلفة القطعة ونسبة المساهمة
                  </p>
                </div>
              </div>
              <span
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 font-num text-[11px] font-extrabold text-white border border-white/20 shadow-sm"
                style={{ background: 'linear-gradient(135deg, #0284c7, #1d4ed8)' }}
              >
                14 مؤشرًا
              </span>
            </div>

            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="w-10 text-center">#</th>
                    <th className="text-start min-w-[200px]">المؤشر المالي / الإنتاجي</th>
                    <th className="text-center w-[86px]">التصنيف</th>
                    <th className="text-end w-[130px] bravo-col-emphasis">القيمة الإجمالية</th>
                    <th className="text-end w-[116px]">لكل قطعة / مرجع</th>
                    <th className="text-start w-[118px]">الحصة %</th>
                  </tr>
                </thead>
                <tbody>
                  {indicators14.map((row) => {
                    const cat = CATEGORY_GRADIENTS[row.cat];
                    return (
                      <tr
                        key={row.id}
                        style={
                          row.highlight
                            ? { background: 'color-mix(in srgb, var(--accent) 10%, var(--bg-elevated))' }
                            : undefined
                        }
                      >
                        <td className="text-center font-num text-[11px] font-extrabold" style={{ color: 'var(--text-muted)' }}>
                          {row.id}
                        </td>
                        <td className={`text-xs ${row.highlight ? 'font-extrabold' : 'font-bold'}`}>
                          {row.label}
                        </td>
                        <td className="text-center whitespace-nowrap">
                          <span
                            className="inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white border border-white/20 shadow-sm"
                            style={{ background: cat.bg }}
                          >
                            {cat.label}
                          </span>
                        </td>
                        <td className="text-end whitespace-nowrap font-num font-extrabold text-xs bravo-col-emphasis">
                          {row.value}
                        </td>
                        <td className="text-end whitespace-nowrap font-num text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                          {row.unit}
                        </td>
                        <td>
                          {row.sharePct !== null ? (
                            <div className="flex items-center gap-1.5">
                              <div
                                className="h-1.5 flex-1 rounded-full overflow-hidden"
                                style={{ background: 'var(--bg-elevated)' }}
                              >
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${Math.min(100, row.sharePct)}%`,
                                    background: cat.bg,
                                  }}
                                />
                              </div>
                              <span className="font-num text-[10.5px] font-bold w-10 text-center">
                                {fmtNum(row.sharePct, 1)}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="text-center font-num text-[11px]">Σ</td>
                    <td colSpan={2} className="font-extrabold text-xs">
                      إجمالي تكلفة الطلبية النهائية (شامل الضريبة)
                    </td>
                    <td className="text-end font-num font-extrabold text-sm bravo-col-emphasis whitespace-nowrap">
                      {fmtMoney(calc.totalOrderCost)}
                    </td>
                    <td className="text-center font-num font-extrabold text-xs whitespace-nowrap">
                      {fmtMoney(calc.unitCost)} / ق
                    </td>
                    <td className="font-num text-[11px] font-extrabold text-center">100.0%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Cost Structure Analytics Chart + Breakdown Legend */}
          <div className="xl:col-span-5 bravo-table-shell">
            <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold leading-tight">توزيع هيكل التكلفة</h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  مساهمة كل بند من إجمالي تكلفة الطلبية ({fmtMoney(calc.totalOrderCost)})
                </p>
              </div>
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 font-num text-[10.5px] font-extrabold text-white border border-white/20"
                style={{ background: 'linear-gradient(135deg, #475569, #334155)' }}
              >
                6 بنود
              </span>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 8 }} barCategoryGap="24%">
                    <defs>
                      {chartData.map((d) => (
                        <linearGradient key={d.id} id={`costBar_${d.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={d.start} stopOpacity={1} />
                          <stop offset="100%" stopColor={d.end} stopOpacity={0.95} />
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fontWeight: 700, fill: 'var(--text-secondary)' }}
                      axisLine={{ stroke: 'var(--border-subtle)' }}
                      tickLine={false}
                      interval={0}
                      dy={6}
                    />
                    <YAxis
                      tick={{ fontSize: 10.5, fontWeight: 600, fill: 'var(--text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                      tickFormatter={(v) => (Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(1)}k` : String(v))}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                      formatter={(val: unknown) => [fmtMoneyText(Number(val)), 'التكلفة']}
                      contentStyle={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-medium)',
                        borderRadius: 12,
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        boxShadow: '0 14px 36px -8px rgba(0,0,0,0.65)',
                      }}
                    />
                    <Bar dataKey="value" radius={[9, 9, 3, 3]} maxBarSize={44}>
                      {chartData.map((d) => (
                        <Cell key={d.id} fill={`url(#costBar_${d.id})`} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Clean structured Cost Breakdown Legend */}
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                {chartData.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border px-3 py-2 text-xs"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <span
                      className="h-3 w-3 rounded-full shrink-0 shadow-sm"
                      style={{ background: item.pill }}
                    />
                    <span className="font-extrabold w-16 shrink-0">{item.name}</span>
                    <div
                      className="h-2 flex-1 rounded-full overflow-hidden"
                      style={{ background: 'var(--surface-pill)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, item.sharePct)}%`, background: item.pill }}
                      />
                    </div>
                    <div className="text-end shrink-0 min-w-[82px]">
                      <div className="font-num font-extrabold text-[11.5px] leading-tight">
                        {fmtMoney(item.value)}
                      </div>
                      <div className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {fmtMoney(item.perUnit)}/ق
                      </div>
                    </div>
                    <span
                      className="inline-flex items-center justify-center rounded-full px-2 py-0.5 font-num text-[10px] font-extrabold text-white border border-white/20 w-12 shrink-0"
                      style={{ background: item.pill }}
                    >
                      {fmtNum(item.sharePct, 1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 06: Saved Scenarios Side-by-Side Comparison Table */}
      <div className="bravo-table-shell">
        <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg font-num text-xs font-extrabold text-white border border-white/25 shadow-sm"
              style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)' }}
            >
              06
            </span>
            <div>
              <h3 className="text-sm font-extrabold leading-tight">
                مقارنة السيناريوهات المحفوظة (Side-by-Side Comparison)
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                احفظ عدة بدائل للتسعير أو أوزان التشغيلات لمقارنة تكلفة القطعة والهامش ونقطة التعادل
              </p>
            </div>
          </div>

          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white border border-white/20 shadow-sm"
            style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)' }}
          >
            <span className="font-num">{scenarios.length}</span>
            <span>سيناريو</span>
          </span>
        </div>

        <div className="bravo-table-scroll">
          <table className="bravo-table">
            <thead>
              <tr>
                <th className="w-11 text-center">#</th>
                <th className="text-start min-w-[230px]">اسم السيناريو</th>
                <th className="text-end">الوزن (كجم)</th>
                <th className="text-end">القطع الصافية</th>
                <th className="text-end">تكلفة القطعة</th>
                <th className="text-end">سعر البيع</th>
                <th className="text-end">ربح القطعة</th>
                <th className="text-end">نقطة التعادل</th>
                <th className="text-center">هامش الربح</th>
                <th className="text-end bravo-col-emphasis">صافي ربح الطلبية</th>
                <th className="text-center no-print">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center">
                    <div className="inline-flex flex-col items-center gap-2.5 max-w-md mx-auto">
                      <span
                        className="inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white border border-white/20 shadow-lg"
                        style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #2563eb 100%)' }}
                      >
                        <Icon3D name="save" size="md" glow={false} />
                      </span>
                      <div className="text-sm font-extrabold">لا توجد سيناريوهات محفوظة بعد</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        احفظ السيناريو الحالي لمقارنة بدائل الأسعار، أوزان التشغيلات، وتكاليف العبوات جنبًا إلى جنب.
                      </p>
                      <button
                        type="button"
                        onClick={() => void pullLiveAndSave(true)}
                        disabled={saving}
                        className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs gap-1.5 mt-1 no-print"
                      >
                        <Icon3D name="save" size="sm" glow={false} />
                        حفظ السيناريو الحالي الآن
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                scenarios.map((s, idx) => {
                  const sMargin = Number(s.result.profitMarginPct);
                  const isBestMargin = s.id === bestMarginId;
                  const isLowestCost = s.id === lowestCostId;
                  return (
                    <tr key={s.id}>
                      <td className="text-center font-num text-[11px] font-extrabold" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td>
                        <div className="font-extrabold text-xs leading-snug">{s.name}</div>
                        {(isBestMargin || isLowestCost) && (
                          <div className="flex flex-wrap justify-center gap-1 mt-1">
                            {isBestMargin && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold text-white border border-white/20"
                                style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
                              >
                                <Icon3D name="award" size="xs" glow={false} />
                                أعلى هامش
                              </span>
                            )}
                            {isLowestCost && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold text-white border border-white/20"
                                style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
                              >
                                <Icon3D name="sparkles" size="xs" glow={false} />
                                أقل تكلفة قطعة
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="text-end font-num whitespace-nowrap font-bold">
                        {fmtNum(s.input.orderWeightKg, 1)} كجم
                      </td>
                      <td className="text-end font-num whitespace-nowrap font-bold">
                        {fmtNum(s.result.expectedUnitsAfterWaste, 0)}
                      </td>
                      <td className="text-end font-num whitespace-nowrap font-extrabold">
                        {fmtMoney(s.result.unitCost)}
                      </td>
                      <td className="text-end font-num whitespace-nowrap font-bold">
                        {fmtMoney(s.result.effectiveSellingPrice)}
                      </td>
                      <td
                        className={`text-end font-num font-extrabold whitespace-nowrap ${
                          Number(s.result.unitProfit) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {fmtMoney(s.result.unitProfit)}
                      </td>
                      <td className="text-end font-num whitespace-nowrap text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                        {fmtNum(s.result.breakEvenUnits, 0)} ق
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <span
                          className="inline-flex items-center justify-center rounded-full px-2.5 py-0.5 font-num text-[11px] font-extrabold text-white border border-white/20 shadow-sm"
                          style={{
                            background:
                              sMargin >= 30
                                ? 'linear-gradient(135deg, #059669, #047857)'
                                : sMargin >= 15
                                ? 'linear-gradient(135deg, #d97706, #b45309)'
                                : 'linear-gradient(135deg, #e11d48, #9f1239)',
                          }}
                        >
                          {fmtNum(s.result.profitMarginPct, 1)}%
                        </span>
                      </td>
                      <td className="text-end font-num font-extrabold whitespace-nowrap bravo-col-emphasis">
                        {fmtMoney(s.result.orderProfit)}
                      </td>
                      <td className="text-center whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setForm(s.input);
                              toast(`تم تحميل السيناريو: ${s.name}`, 'info');
                            }}
                            className="bravo-btn rounded-lg px-2.5 py-1 text-[11px] font-extrabold text-white border border-white/20 shadow-sm hover:brightness-110 gap-1"
                            style={{ background: 'linear-gradient(135deg, #0284c7, #1d4ed8)' }}
                          >
                            <Icon3D name="download" size="xs" glow={false} />
                            تحميل
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteScenario(s.id)}
                            className="bravo-btn rounded-lg px-2 py-1 text-[11px] font-extrabold text-white border border-white/20 shadow-sm hover:brightness-110"
                            style={{ background: 'linear-gradient(135deg, #e11d48, #9f1239)' }}
                            title="حذف السيناريو"
                          >
                            <Icon3D name="trash" size="xs" glow={false} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
