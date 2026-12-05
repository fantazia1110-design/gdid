'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Save, RefreshCw, Plus, Trash2, Printer } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts';
import { calculateCosting, type CostingEngineInput, type CostingEngineOutput } from '@bravo/core/client';
import { useApp } from '../AppContext';
import { KpiCard, SectionHeader } from '../ui';

interface SavedScenario {
  id: string;
  name: string;
  input: CostingEngineInput;
  result: CostingEngineOutput;
  createdAt: string;
}

export function CostingView() {
  const { apiFetch, locale, fmtMoney, fmtNum, toast, tenantSwitchCounter } = useApp();
  const [formulas, setFormulas] = useState<{ id: string; code: string; name_ar: string }[]>([]);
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
        apiFetch<{ formulations: { id: string; code: string; name_ar: string }[] }>('/api/v1/formulations'),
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

  const chartData = calc
    ? [
        { name: 'الخامات', value: Number(calc.totalRawMaterialsCost), color: '#38BDF8' },
        { name: 'التشغيل', value: Number(calc.totalOperatingCost), color: '#C084FC' },
        { name: 'التعبئة', value: Number(calc.totalFillingCost), color: '#FB7185' },
        { name: 'العبوات', value: Number(calc.totalPackagingCost), color: '#F5C451' },
        { name: 'الكراتين', value: Number(calc.totalWrappingCartonCost), color: '#10B981' },
        { name: 'الضريبة', value: Number(calc.taxAmount), color: '#94A3B8' },
      ]
    : [];

  return (
    <div className="space-y-5">
      <SectionHeader
        title={locale === 'ar' ? 'حاسبة التكاليف الصناعية المتقدمة (Costing Engine)' : 'Advanced Industrial Costing Engine'}
        subtitle={locale === 'ar' ? 'دقة Decimal.js كاملة — فصل التكلفة المخططة عن الفعلية، 14 مؤشر ربحية، ومقارنة السيناريوهات' : 'Decimal.js precision · 14 cost & profit metrics · live inventory prices · scenario comparator'}
        accentVar="var(--dept-perfumes)"
        icon={<Calculator className="h-5 w-5" />}
        actions={
          <>
            <button type="button" onClick={() => window.print()} className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <Printer className="h-3.5 w-3.5" /> طباعة PDF
            </button>
            <button type="button" disabled={saving} onClick={() => void pullLiveAndSave(false)} className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5" style={{ borderColor: 'var(--border-strong)' }}>
              <RefreshCw className="h-3.5 w-3.5" /> جلب أسعار المخزون
            </button>
            <button type="button" disabled={saving} onClick={() => void pullLiveAndSave(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Save className="h-3.5 w-3.5" /> حفظ السيناريو
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Inputs Panel */}
        <div className="xl:col-span-7 space-y-4 text-xs">
          <div className="bravo-card p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1">استيراد تركيبة محفوظة</label>
                <select value={selectedFormulaId} onChange={(e) => void loadFromFormula(e.target.value)} className="bravo-input w-full px-3 py-2">
                  <option value="">— تركيبة حرة داخل الحاسبة —</option>
                  {formulas.map((f) => <option key={f.id} value={f.id}>{f.code} — {f.name_ar}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold block mb-1">اسم السيناريو</label>
                <input value={form.scenarioName || ''} onChange={(e) => setForm({ ...form, scenarioName: e.target.value })} className="bravo-input w-full px-3 py-2" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { label: 'وزن الطلبية (kg)', key: 'orderWeightKg' },
                { label: 'وزن القطعة (g)', key: 'unitWeightGrams' },
                { label: 'الفاقد (%)', key: 'wastePct' },
                { label: 'الضريبة (%)', key: 'taxPct' },
                { label: 'الهامش المطلوب (%)', key: 'desiredMarginPct' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="text-[11px] font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>{f.label}</label>
                  <input
                    type="number"
                    step="0.1"
                    value={String((form as unknown as Record<string, unknown>)[f.key] ?? 0)}
                    onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}
                    className="bravo-input font-num w-full px-2.5 py-2 text-end"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Ingredients */}
          <div className="bravo-card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold">مكونات التركيبة (النسبة % × سعر الكيلو)</span>
              <span className="font-num font-bold text-amber-400">
                المجموع: {calc ? fmtNum(calc.totalIngredientPct, 2) : '0'}%
              </span>
            </div>
            {form.ingredients.map((ing, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <input
                  value={ing.name}
                  onChange={(e) => {
                    const arr = [...form.ingredients];
                    arr[i] = { ...arr[i], name: e.target.value };
                    setForm({ ...form, ingredients: arr });
                  }}
                  className="bravo-input col-span-5 px-2.5 py-1.5"
                />
                <input
                  type="number"
                  step="0.01"
                  value={String(ing.percentage)}
                  onChange={(e) => {
                    const arr = [...form.ingredients];
                    arr[i] = { ...arr[i], percentage: Number(e.target.value) };
                    setForm({ ...form, ingredients: arr });
                  }}
                  className="bravo-input font-num col-span-3 px-2 py-1.5 text-end"
                  placeholder="%"
                />
                <input
                  type="number"
                  step="0.1"
                  value={String(ing.pricePerKg)}
                  onChange={(e) => {
                    const arr = [...form.ingredients];
                    arr[i] = { ...arr[i], pricePerKg: Number(e.target.value) };
                    setForm({ ...form, ingredients: arr });
                  }}
                  className="bravo-input font-num col-span-3 px-2 py-1.5 text-end"
                  placeholder="سعر/كجم"
                />
                <button
                  type="button"
                  onClick={() => form.ingredients.length > 1 && setForm({ ...form, ingredients: form.ingredients.filter((_, x) => x !== i) })}
                  className="col-span-1 text-rose-400 flex justify-center"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setForm({ ...form, ingredients: [...form.ingredients, { name: 'مكون إضافي', percentage: 0, pricePerKg: 0 }] })}
              className="bravo-btn inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Plus className="h-3.5 w-3.5" /> إضافة مكون
            </button>
          </div>

          {/* Operating & Packaging Costs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bravo-card p-4 space-y-2.5">
              <h4 className="font-extrabold">تكاليف التشغيل (لإجمالي الطلبية)</h4>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'العمالة', key: 'laborCost' },
                  { label: 'الكهرباء', key: 'electricityCost' },
                  { label: 'المياه', key: 'waterCost' },
                  { label: 'الإهلاك', key: 'depreciationCost' },
                  { label: 'التعبئة', key: 'fillingCost' },
                  { label: 'مصاريف إضافية', key: 'extraExpenses' },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="text-[11px] block mb-0.5" style={{ color: 'var(--text-muted)' }}>{f.label}</label>
                    <input
                      type="number"
                      step="1"
                      value={String((form as unknown as Record<string, unknown>)[f.key] ?? 0)}
                      onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}
                      className="bravo-input font-num w-full px-2.5 py-1.5 text-end"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="bravo-card p-4 space-y-2.5">
              <h4 className="font-extrabold">العبوات والتغليف وسعر البيع</h4>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'العبوة / قطعة', key: 'bottleCostPerUnit' },
                  { label: 'الغطاء / قطعة', key: 'capCostPerUnit' },
                  { label: 'الاستيكر / قطعة', key: 'labelCostPerUnit' },
                  { label: 'قطع / كرتونة', key: 'unitsPerCarton' },
                  { label: 'سعر الكرتونة', key: 'cartonCost' },
                  { label: 'سعر البيع المستهدف', key: 'sellingPricePerUnit' },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="text-[11px] block mb-0.5" style={{ color: 'var(--text-muted)' }}>{f.label}</label>
                    <input
                      type="number"
                      step="0.25"
                      value={String((form as unknown as Record<string, unknown>)[f.key] ?? 0)}
                      onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}
                      className="bravo-input font-num w-full px-2.5 py-1.5 text-end"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Live 14-Metric Outputs Panel */}
        <div className="xl:col-span-5 space-y-4">
          {calc && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <KpiCard label="تكلفة القطعة النهائية" value={fmtMoney(calc.unitCost)} sub={`سعر مقترح: ${fmtMoney(calc.suggestedSellingPrice)}`} accent="#F5C451" />
                <KpiCard label="ربح القطعة الواحدة" value={fmtMoney(calc.unitProfit)} sub={`هامش ${fmtNum(calc.profitMarginPct, 1)}% · زيادة ${fmtNum(calc.markupPct, 1)}%`} accent={Number(calc.unitProfit) >= 0 ? '#10B981' : '#FB7185'} />
                <KpiCard label="إجمالي تكلفة الطلبية" value={fmtMoney(calc.totalOrderCost)} sub={`شامل ضريبة ${fmtMoney(calc.taxAmount)}`} accent="#38BDF8" />
                <KpiCard label="صافي ربح الطلبية" value={fmtMoney(calc.orderProfit)} sub={`نقطة التعادل: ${fmtNum(calc.breakEvenUnits, 0)} قطعة`} accent="#C084FC" />
              </div>

              <div className="bravo-card p-4 space-y-2 text-xs">
                <h4 className="font-extrabold mb-2">تفصيل مخرجات الحاسبة (14 مؤشرًا دقيقًا)</h4>
                {[
                  ['عدد القطع النظري', `${fmtNum(calc.theoreticalUnits, 0)} قطعة`],
                  ['القطع المتوقعة بعد الفاقد', `${fmtNum(calc.expectedUnitsAfterWaste, 0)} قطعة`],
                  ['إجمالي الخامات', fmtMoney(calc.totalRawMaterialsCost)],
                  ['تكلفة الكيلو خام', fmtMoney(calc.costPerKg)],
                  ['تكلفة التشغيل (عمالة/طاقة/إهلاك)', fmtMoney(calc.totalOperatingCost)],
                  ['تكلفة التعبئة', fmtMoney(calc.totalFillingCost)],
                  ['تكلفة العبوات والأغطية والاستيكرات', fmtMoney(calc.totalPackagingCost)],
                  [`تكلفة الكراتين (${calc.breakdown.cartonCount} كرتونة)`, fmtMoney(calc.totalWrappingCartonCost)],
                  ['مصاريف إضافية', fmtMoney(calc.extraExpensesCost)],
                  ['تقدير قيمة الفاقد', fmtMoney(calc.wasteCostEstimate)],
                  ['الضرائب', fmtMoney(calc.taxAmount)],
                  ['نقطة التعادل (Break-Even)', `${fmtNum(calc.breakEvenUnits, 0)} عبوة`],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between py-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                    <span className="font-num font-bold">{v}</span>
                  </div>
                ))}
              </div>

              <div className="bravo-card p-4">
                <h4 className="text-xs font-extrabold mb-3">توزيع هيكل التكلفة</h4>
                <div className="h-44 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--chart-grid)" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-tick)', fontSize: 10, fontFamily: 'Manrope, sans-serif' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-tick)', fontSize: 10, fontFamily: 'Manrope, sans-serif' }} />
                      <Tooltip contentStyle={{ background: 'var(--tooltip-bg)', border: 'none', borderRadius: 8, color: 'var(--tooltip-text)', fontSize: 11 }} />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {chartData.map((d, i) => <Cell key={i} fill={d.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Multi-Scenario Comparison Table */}
      <div className="bravo-card p-5 space-y-3">
        <h3 className="text-sm font-extrabold">مقارنة السيناريوهات المحفوظة ({scenarios.length})</h3>
        {scenarios.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>احفظ سيناريوهين أو أكثر للمقارنة الفورية بين تكلفة القطعة وهامش الربح ونقطة التعادل.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead style={{ background: 'var(--bg-elevated)' }}>
                <tr>
                  <th className="px-3 py-2 text-start">السيناريو</th>
                  <th className="px-3 py-2 text-end">الوزن (kg)</th>
                  <th className="px-3 py-2 text-end">القطع الصافية</th>
                  <th className="px-3 py-2 text-end">إجمالي الطلبية</th>
                  <th className="px-3 py-2 text-end">تكلفة القطعة</th>
                  <th className="px-3 py-2 text-end">سعر البيع</th>
                  <th className="px-3 py-2 text-end">ربح الطلبية</th>
                  <th className="px-3 py-2 text-end">الهامش %</th>
                  <th className="px-3 py-2 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {scenarios.map((s) => (
                  <tr key={s.id} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2.5 font-bold">{s.name}</td>
                    <td className="px-3 py-2.5 text-end font-num">{fmtNum(s.input.orderWeightKg, 1)}</td>
                    <td className="px-3 py-2.5 text-end font-num">{fmtNum(s.result.expectedUnitsAfterWaste, 0)}</td>
                    <td className="px-3 py-2.5 text-end font-num">{fmtMoney(s.result.totalOrderCost)}</td>
                    <td className="px-3 py-2.5 text-end font-num font-bold text-amber-400">{fmtMoney(s.result.unitCost)}</td>
                    <td className="px-3 py-2.5 text-end font-num">{fmtMoney(s.result.effectiveSellingPrice)}</td>
                    <td className="px-3 py-2.5 text-end font-num font-bold text-emerald-400">{fmtMoney(s.result.orderProfit)}</td>
                    <td className="px-3 py-2.5 text-end font-num">{fmtNum(s.result.profitMarginPct, 1)}%</td>
                    <td className="px-3 py-2.5 text-center space-x-1 space-x-reverse">
                      <button type="button" onClick={() => setForm(s.input)} className="text-sky-400 hover:underline font-bold">تحميل</button>
                      <button type="button" onClick={() => void deleteScenario(s.id)} className="text-rose-400 hover:underline font-bold">حذف</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
