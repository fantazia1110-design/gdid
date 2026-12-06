'use client';

import React, { useEffect, useState } from 'react';
import {
  Plus,
  Eye,
  Trash2,
} from 'lucide-react';
import { Icon3D } from '../Icons3D';
import { PRESET_SCALE_SIZES_KG } from '@bravo/core/client';
import { useApp } from '../AppContext';
import { assetUrl } from '@/lib/static-preview';
import { DataTable, DeptBadge, Modal, SectionHeader, SegmentedTabs, SkeletonGrid, StatusBadge, ViewToggle, ZoomableThumb } from '../ui';

interface FormulaRow {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  department: 'detergents' | 'cosmetics' | 'perfumes';
  subcategory: string;
  description: string;
  image_url: string;
  base_batch_size_kg: string;
  density_g_ml: string | null;
  current_version: number;
  status: string;
  cost_per_kg: string;
  cost_per_liter: string | null;
  ingredient_count: string;
}

interface ItemOption {
  id: string;
  code: string;
  name_ar: string;
  avg_cost: string;
  density_g_ml: string | null;
  item_type: string;
}

export function FormulationsView() {
  const { apiFetch, locale, fmtMoney, fmtNum, tr, toast, viewModes, tenantSwitchCounter, globalSearch, focusDepartment, setFocusDepartment, activeWorld } = useApp();
  const [deptFilter, setDeptFilter] = useState<string>(activeWorld || focusDepartment || 'all');

  useEffect(() => {
    if (focusDepartment && focusDepartment !== deptFilter) {
      setDeptFilter(focusDepartment);
      setFocusDepartment('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusDepartment]);
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<FormulaRow[]>([]);
  const [categories, setCategories] = useState<{ code: string; department: string; name_ar: string; name_en: string }[]>([]);
  const [rawItems, setRawItems] = useState<ItemOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Detail & Scaling drawer state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [scaleKg, setScaleKg] = useState<number>(100);
  const [diffResult, setDiffResult] = useState<Record<string, unknown> | null>(null);

  // Create Formula Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newF, setNewF] = useState({
    code: '',
    nameAr: '',
    nameEn: '',
    department: (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes',
    subcategory: activeWorld === 'cosmetics' ? 'serum' : activeWorld === 'perfumes' ? 'edp' : 'dish_liquid',
    baseBatchSizeKg: '100',
    densityGPerMl: '1.03',
    description: '',
    safetyPrecautions: 'ارتداء القفازات والنظارة الواقية وتهوية منطقة الخلط.',
    equipmentRequired: 'خلاط ستانلس 316L، مقياس pH رقمي',
    finalSpecs: 'pH متعادل، مظهر شفاف متجانس',
    ingredients: [{ itemId: '', additionOrder: 1, phase: 'A', percentage: '100', notes: '' }],
    steps: [{ stepNo: 1, title: 'تحضير وخلط المرحلة A', instruction: 'يتم الخلط تدريجيًا حتى تمام التجانس.', stirringMinutes: 25, stirringRpm: 300, temperatureC: 25, equipment: 'خلاط 316L' }],
  });

  // New Version Modal
  const [versionOpen, setVersionOpen] = useState(false);
  const [verSummary, setVerSummary] = useState('');
  const [verIngs, setVerIngs] = useState<{ itemId: string; additionOrder: number; phase: string; percentage: string }[]>([]);

  // Custom Category Modal
  const [catOpen, setCatOpen] = useState(false);
  const [newCat, setNewCat] = useState({ code: '', department: (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes', nameAr: '', nameEn: '' });

  const viewMode = viewModes.formulations || 'grid';

  const load = async () => {
    setLoading(true);
    try {
      const [fRes, invRes] = await Promise.all([
        apiFetch<{ formulations: FormulaRow[]; categories: { code: string; department: string; name_ar: string; name_en: string }[] }>(
          `/api/v1/formulations?department=${deptFilter}&search=${encodeURIComponent(search || globalSearch)}`
        ),
        apiFetch<{ items: ItemOption[] }>('/api/v1/inventory'),
      ]);
      setRows(fRes.formulations);
      setCategories(fRes.categories);
      const mats = invRes.items.filter((i) => ['raw_material', 'oil', 'fragrance', 'chemical'].includes(i.item_type));
      setRawItems(mats);
      if (mats[0] && !newF.ingredients[0].itemId) {
        setNewF((prev) => ({
          ...prev,
          ingredients: [{ ...prev.ingredients[0], itemId: mats[0].id }],
        }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Load failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deptFilter, tenantSwitchCounter, globalSearch]);

  const openDetail = async (id: string, customScale?: number) => {
    setSelectedId(id);
    setDiffResult(null);
    try {
      const url = customScale ? `/api/v1/formulations/${id}?scaleKg=${customScale}` : `/api/v1/formulations/${id}`;
      const res = await apiFetch<Record<string, unknown>>(url);
      setDetail(res);
      const scaled = res.scaled as { targetWeightKg: string };
      setScaleKg(Number(scaled.targetWeightKg));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Failed', 'error');
    }
  };

  const runVersionDiff = async (id: string, fromV: number, toV: number) => {
    try {
      const d = await apiFetch<Record<string, unknown>>(`/api/v1/formulations/${id}?fromVersion=${fromV}&toVersion=${toV}`);
      setDiffResult(d);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Diff error', 'error');
    }
  };

  const totalPct = newF.ingredients.reduce((acc, i) => acc + (Number(i.percentage) || 0), 0);

  const handleCreateFormula = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/formulations', {
        method: 'POST',
        body: JSON.stringify({
          ...newF,
          ingredients: newF.ingredients.map((i, idx) => ({ ...i, additionOrder: idx + 1, percentage: Number(i.percentage) })),
          steps: newF.steps.map((s, idx) => ({ ...s, stepNo: idx + 1 })),
        }),
      });
      toast(locale === 'ar' ? 'تم إنشاء التركيبة واعتماد الإصدار v1 بنجاح!' : 'Formulation created and v1 approved!', 'success');
      setCreateOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    try {
      await apiFetch(`/api/v1/formulations/${selectedId}`, {
        method: 'POST',
        body: JSON.stringify({
          changeSummary: verSummary || 'تحديث النسب والمكونات',
          approveImmediately: true,
          ingredients: verIngs.map((i, idx) => ({ ...i, additionOrder: idx + 1, percentage: Number(i.percentage) })),
        }),
      });
      toast(locale === 'ar' ? 'تم اعتماد الإصدار الجديد للتركيبة!' : 'New formulation version approved!', 'success');
      setVersionOpen(false);
      await openDetail(selectedId, scaleKg);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/formulations', {
        method: 'POST',
        body: JSON.stringify({ action: 'add_category', ...newCat }),
      });
      toast(locale === 'ar' ? 'تمت إضافة التصنيف الفرعي بنجاح' : 'Custom subcategory added', 'success');
      setCatOpen(false);
      setNewCat({ code: '', department: 'detergents', nameAr: '', nameEn: '' });
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const detFormula = detail?.formula as Record<string, string> | undefined;
  const detScaled = detail?.scaled as {
    targetWeightKg: string;
    targetWeightGrams: string;
    targetVolumeLiters: string | null;
    formulaDensityGPerMl: string | null;
    totalPercentage: string;
    totalIngredientCost: string;
    costPerKg: string;
    costPerLiter: string | null;
    ingredients: {
      itemId: string; itemCode: string; itemName: string; additionOrder: number; phase: string;
      percentage: string; qtyGrams: string; qtyKg: string; qtyMl: string | null; qtyLiters: string | null;
      densityGPerMl: string | null; unitCostPerKg: string; lineCost: string;
    }[];
  } | undefined;
  const detVersions = (detail?.versions as { id: string; version_no: number; change_summary: string; status: string; cost_per_kg: string; approved_by: string; created_at: string }[]) || [];
  const detSteps = (detail?.steps as { id: string; step_no: number; title: string; instruction: string; stirring_minutes: number; stirring_rpm: number; temperature_c: string; equipment: string }[]) || [];

  return (
    <div className="space-y-5">
      <SectionHeader
        title={locale === 'ar' ? 'الأقسام الصناعية ومحرك التركيبات' : 'Industrial Divisions & Formulation Engine'}
        subtitle={locale === 'ar' ? 'المنظفات · مستحضرات التجميل · العطور — تكبير تلقائي للدفعات، كثافة الوزن/الحجم، وإدارة الإصدارات' : 'Detergents · Cosmetics · Perfumes — auto-scaling, density-aware mass↔volume, version diff'}
        accentVar="var(--dept-cosmetics)"
        icon={<Icon3D name="formulations" className="h-7 w-7" />}
        actions={
          <>
            <ViewToggle sectionCode="formulations" />
            <button
              type="button"
              onClick={() => setCatOpen(true)}
              className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-white/5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Icon3D name="folder_plus" className="h-4 w-4" glow={false} />
              {locale === 'ar' ? 'تصنيف فرعي' : 'Add Category'}
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              {locale === 'ar' ? 'تركيبة جديدة' : 'New Formula'}
            </button>
          </>
        }
      />

      {/* Department Filter Tabs (locked inside dedicated world) + Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {activeWorld ? (
          <DeptBadge department={activeWorld} />
        ) : (
          <SegmentedTabs
            layoutId="formulations-dept-tabs"
            value={deptFilter}
            onChange={setDeptFilter}
            options={[
              { id: 'all', label: tr('all'), color: 'var(--accent)' },
              { id: 'detergents', label: tr('detergents'), color: 'var(--dept-detergents)' },
              { id: 'cosmetics', label: tr('cosmetics'), color: 'var(--dept-cosmetics)' },
              { id: 'perfumes', label: tr('perfumes'), color: 'var(--dept-perfumes)' },
            ]}
          />
        )}
        <div className="flex gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void load()}
            placeholder={locale === 'ar' ? 'ابحث بالكود أو الاسم...' : 'Search code or name...'}
            className="bravo-input px-3.5 py-2 text-xs w-full sm:w-60"
          />
          <button type="button" onClick={() => void load()} className="bravo-btn bravo-btn-ghost rounded-xl px-3.5 py-2 text-xs font-bold">
            {locale === 'ar' ? 'بحث' : 'Search'}
          </button>
        </div>
      </div>

      {/* Grid View vs Table View */}
      {loading ? (
        <SkeletonGrid count={3} />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {rows.map((f) => (
            <div key={f.id} className="group bravo-card bravo-card-interactive overflow-hidden flex flex-col">
              <div className="relative h-52 overflow-hidden bg-black/50">
                <img src={assetUrl(f.image_url || '/images/hero-lab.png')} alt={f.name_ar} className="h-full w-full object-cover bravo-img-zoom" />
                <div
                  className="absolute inset-0"
                  style={{ background: 'linear-gradient(180deg, rgba(5,7,12,0.45) 0%, rgba(5,7,12,0.05) 45%, rgba(5,7,12,0.92) 100%)' }}
                />
                <div className="absolute top-3.5 start-3.5 flex items-center gap-1.5">
                  <DeptBadge department={f.department} />
                  <span className="rounded-full bg-black/60 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-num font-bold text-white border border-white/20">
                    v{f.current_version}
                  </span>
                </div>
                <div className="absolute top-3.5 end-3.5">
                  <StatusBadge status={f.status} />
                </div>
                <div className="absolute bottom-3.5 inset-x-4 text-white space-y-0.5">
                  <div className="text-[11px] font-num text-amber-300 font-bold tracking-wide">{f.code}</div>
                  <h3 className="text-base font-extrabold line-clamp-1 leading-snug">{locale === 'ar' ? f.name_ar : f.name_en}</h3>
                </div>
              </div>
              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>{f.description || '—'}</p>
                <div className="grid grid-cols-3 gap-2 rounded-2xl p-3 text-center border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>{locale === 'ar' ? 'سعر الكيلو' : 'Cost/kg'}</div>
                    <div className="font-num text-xs font-extrabold mt-0.5">{fmtMoney(f.cost_per_kg)}</div>
                  </div>
                  <div className="border-x" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>{locale === 'ar' ? 'سعر اللتر' : 'Cost/L'}</div>
                    <div className="font-num text-xs font-extrabold mt-0.5">{f.cost_per_liter ? fmtMoney(f.cost_per_liter) : '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>{locale === 'ar' ? 'المكونات' : 'Ings'}</div>
                    <div className="font-num text-xs font-extrabold mt-0.5">{fmtNum(f.ingredient_count, 0)}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void openDetail(f.id)}
                  className="bravo-btn bravo-btn-primary w-full rounded-xl py-2.5 text-xs flex items-center justify-center gap-1.5"
                >
                  <Icon3D name="scale" className="h-4 w-4" glow={false} />
                  {locale === 'ar' ? 'فتح التركيبة والتكبير والإصدارات' : 'Open, Scale & Versions'}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <DataTable
          rows={rows}
          enablePrint
          columns={[
            {
              key: 'img', header: 'الصورة', render: (r) => <ZoomableThumb src={r.image_url} alt={r.name_ar} />,
            },
            { key: 'code', header: 'الكود', sortValue: (r) => r.code, render: (r) => <span className="font-num font-bold">{r.code}</span> },
            {
              key: 'name', header: 'التركيبة', sortValue: (r) => r.name_ar,
              render: (r) => (
                <div>
                  <div className="font-bold">{locale === 'ar' ? r.name_ar : r.name_en}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{r.subcategory}</div>
                </div>
              ),
            },
            { key: 'dept', header: 'القسم', render: (r) => <DeptBadge department={r.department} /> },
            { key: 'ver', header: 'الإصدار', align: 'center', render: (r) => <span className="font-num font-bold">v{r.current_version}</span> },
            { key: 'kg', header: 'تكلفة الكيلو', align: 'end', sortValue: (r) => Number(r.cost_per_kg), render: (r) => <span className="font-num font-bold">{fmtMoney(r.cost_per_kg)}</span> },
            { key: 'ltr', header: 'تكلفة اللتر', align: 'end', render: (r) => <span className="font-num">{r.cost_per_liter ? fmtMoney(r.cost_per_liter) : '—'}</span> },
            { key: 'status', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', header: 'إجراء', align: 'center',
              render: (r) => (
                <button
                  type="button"
                  onClick={() => void openDetail(r.id)}
                  className="bravo-btn inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold hover:bg-white/10"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
                >
                  <Eye className="h-3.5 w-3.5" /> فتح
                </button>
              ),
            },
          ]}
        />
      )}

      {/* Formulation Detail, Auto-Scaling, Version Diff & Printable Sheet Modal */}
      <Modal
        open={Boolean(selectedId && detFormula && detScaled)}
        onClose={() => { setSelectedId(null); setDetail(null); }}
        title={detFormula ? `${detFormula.code} — ${locale === 'ar' ? detFormula.name_ar : detFormula.name_en}` : ''}
        subtitle={detFormula ? `v${detFormula.current_version} · ${detFormula.final_specs || ''}` : ''}
        maxWidth="max-w-5xl"
      >
        {detFormula && detScaled && (
          <div className="space-y-5">
            {/* Auto-Scaling Bar (1, 5, 20, 100, 500, 1000 kg + custom) */}
            <div className="rounded-xl border p-4 space-y-3 no-print" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                  <Icon3D name="scale" className="h-5 w-5" />
                  {locale === 'ar' ? 'تغيير حجم التركيبة تلقائيًا مع الحفاظ على دقة النسب:' : 'Auto-Scale Batch Size (exact Decimal.js ratios):'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVerIngs(detScaled.ingredients.map((i) => ({ itemId: i.itemId, additionOrder: i.additionOrder, phase: i.phase, percentage: String(Number(i.percentage)) })));
                      setVerSummary('');
                      setVersionOpen(true);
                    }}
                    className="bravo-btn rounded-lg border px-2.5 py-1 text-xs font-bold hover:bg-white/10"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    + إصدار جديد
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="bravo-btn rounded-lg border px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1 hover:bg-white/10"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <Icon3D name="printer" className="h-4 w-4" /> طباعة PDF
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_SCALE_SIZES_KG.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => void openDetail(detFormula.id, sz)}
                    className={`bravo-btn font-num rounded-lg px-3 py-1.5 text-xs font-extrabold border ${
                      Number(scaleKg) === sz ? 'bravo-btn-primary border-transparent' : ''
                    }`}
                    style={Number(scaleKg) === sz ? undefined : { borderColor: 'var(--border-subtle)' }}
                  >
                    {sz} kg
                  </button>
                ))}
                <div className="inline-flex items-center gap-1 ms-2">
                  <input
                    type="number"
                    min={0.1}
                    step="0.5"
                    value={scaleKg}
                    onChange={(e) => setScaleKg(Number(e.target.value))}
                    className="bravo-input font-num w-24 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void openDetail(detFormula.id, scaleKg)}
                    className="bravo-btn rounded-lg border px-2.5 py-1.5 text-xs font-bold"
                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  >
                    تطبيق
                  </button>
                </div>
              </div>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border p-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>الوزن المستهدف</div>
                <div className="font-num text-sm font-extrabold">{fmtNum(detScaled.targetWeightKg, 2)} kg ({fmtNum(detScaled.targetWeightGrams, 0)} g)</div>
              </div>
              <div className="rounded-xl border p-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>الحجم (وفق الكثافة {detScaled.formulaDensityGPerMl ? Number(detScaled.formulaDensityGPerMl).toFixed(3) : '—'})</div>
                <div className="font-num text-sm font-extrabold">{detScaled.targetVolumeLiters ? `${fmtNum(detScaled.targetVolumeLiters, 2)} L` : 'يتطلب كثافة'}</div>
              </div>
              <div className="rounded-xl border p-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>إجمالي تكلفة الدفعة</div>
                <div className="font-num text-sm font-extrabold text-amber-400">{fmtMoney(detScaled.totalIngredientCost)}</div>
              </div>
              <div className="rounded-xl border p-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>الكيلو / اللتر</div>
                <div className="font-num text-sm font-extrabold text-emerald-400">
                  {fmtMoney(detScaled.costPerKg)} / {detScaled.costPerLiter ? fmtMoney(detScaled.costPerLiter) : '—'}
                </div>
              </div>
            </div>

            {/* Scaled Ingredients Table */}
            <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-xs">
                <thead style={{ background: 'var(--bg-elevated)' }}>
                  <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <th className="px-3 py-2.5 text-start"># / الطور</th>
                    <th className="px-3 py-2.5 text-start">المادة الخام</th>
                    <th className="px-3 py-2.5 text-end">النسبة %</th>
                    <th className="px-3 py-2.5 text-end">بالجرام (g)</th>
                    <th className="px-3 py-2.5 text-end">بالكيلو (kg)</th>
                    <th className="px-3 py-2.5 text-end">الحجم (ml / L)</th>
                    <th className="px-3 py-2.5 text-end">الكثافة</th>
                    <th className="px-3 py-2.5 text-end">التكلفة</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {detScaled.ingredients.map((ing) => (
                    <tr key={ing.itemId}>
                      <td className="px-3 py-2 font-num font-bold">{ing.additionOrder} · {ing.phase}</td>
                      <td className="px-3 py-2">
                        <div className="font-bold">{ing.itemName}</div>
                        <div className="text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>{ing.itemCode}</div>
                      </td>
                      <td className="px-3 py-2 text-end font-num font-bold text-amber-400">{fmtNum(ing.percentage, 2)}%</td>
                      <td className="px-3 py-2 text-end font-num">{fmtNum(ing.qtyGrams, 1)}</td>
                      <td className="px-3 py-2 text-end font-num font-bold">{fmtNum(ing.qtyKg, 3)}</td>
                      <td className="px-3 py-2 text-end font-num">
                        {ing.qtyMl ? `${fmtNum(ing.qtyMl, 1)} ml (${fmtNum(ing.qtyLiters, 2)} L)` : '—'}
                      </td>
                      <td className="px-3 py-2 text-end font-num">{ing.densityGPerMl ? Number(ing.densityGPerMl).toFixed(3) : '—'}</td>
                      <td className="px-3 py-2 text-end font-num font-bold">{fmtMoney(ing.lineCost)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: 'var(--bg-elevated)' }} className="font-extrabold">
                    <td colSpan={2} className="px-3 py-2.5">الإجمالي</td>
                    <td className="px-3 py-2.5 text-end font-num text-emerald-400">{fmtNum(detScaled.totalPercentage, 2)}%</td>
                    <td className="px-3 py-2.5 text-end font-num">{fmtNum(detScaled.targetWeightGrams, 1)}</td>
                    <td className="px-3 py-2.5 text-end font-num">{fmtNum(detScaled.targetWeightKg, 3)}</td>
                    <td className="px-3 py-2.5 text-end font-num">{detScaled.targetVolumeLiters ? `${fmtNum(detScaled.targetVolumeLiters, 2)} L` : '—'}</td>
                    <td />
                    <td className="px-3 py-2.5 text-end font-num text-amber-400">{fmtMoney(detScaled.totalIngredientCost)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Preparation Steps & Safety */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border p-4 space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <h4 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  طريقة التحضير وترتيب الإضافة
                </h4>
                {detSteps.map((st) => (
                  <div key={st.id} className="rounded-lg p-2.5 text-xs space-y-1" style={{ background: 'var(--bg-elevated)' }}>
                    <div className="font-bold">{st.step_no}. {st.title}</div>
                    <p style={{ color: 'var(--text-muted)' }}>{st.instruction}</p>
                    <div className="flex flex-wrap gap-3 text-[10px] font-num pt-1 text-sky-400">
                      <span className="inline-flex items-center gap-1"><Icon3D name="clock" className="h-3.5 w-3.5" glow={false} /> {st.stirring_minutes} دقيقة</span>
                      <span>{st.stirring_rpm} RPM</span>
                      <span className="inline-flex items-center gap-1"><Icon3D name="thermometer" className="h-3.5 w-3.5" glow={false} /> {st.temperature_c}°C</span>
                      {st.equipment && <span>{st.equipment}</span>}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs space-y-1">
                  <div className="font-extrabold text-amber-300 flex items-center gap-1.5">
                    <Icon3D name="alert" className="h-4 w-4" /> احتياطات السلامة
                  </div>
                  <p className="text-amber-100/90 leading-relaxed">{detFormula.safety_precautions || '—'}</p>
                </div>
                <div className="rounded-xl border p-3.5 text-xs space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="font-extrabold">المعدات والمواصفات النهائية</div>
                  <p style={{ color: 'var(--text-muted)' }}><strong>المعدات:</strong> {detFormula.equipment_required || '—'}</p>
                  <p style={{ color: 'var(--text-muted)' }}><strong>المواصفات:</strong> {detFormula.final_specs || '—'}</p>
                </div>
              </div>
            </div>

            {/* Version History & Side-by-Side Diff */}
            <div className="rounded-xl border p-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold flex items-center gap-1.5">
                  <Icon3D name="compare" className="h-5 w-5" />
                  سجل الإصدارات ({detVersions.length})
                </h4>
                {detVersions.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => void runVersionDiff(detFormula.id, detVersions[1].version_no, detVersions[0].version_no)}
                    className="bravo-btn rounded-lg border px-2.5 py-1 text-xs font-bold"
                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  >
                    مقارنة v{detVersions[1].version_no} مع v{detVersions[0].version_no}
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {detVersions.map((v) => (
                  <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs" style={{ background: 'var(--bg-elevated)' }}>
                    <div className="flex items-center gap-2">
                      <span className="font-num font-extrabold">v{v.version_no}</span>
                      <StatusBadge status={v.status} />
                      <span>{v.change_summary}</span>
                    </div>
                    <div className="font-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {fmtMoney(v.cost_per_kg)}/kg · {v.approved_by || '—'}
                    </div>
                  </div>
                ))}
              </div>
              {diffResult && (
                <div className="rounded-xl border border-sky-500/35 bg-sky-500/5 p-3 space-y-2 text-xs">
                  <div className="font-extrabold flex items-center justify-between">
                    <span>مقارنة v{String(diffResult.fromVersion)} → v{String(diffResult.toVersion)}</span>
                    <span className="font-num text-amber-300">
                      فرق التكلفة/كجم: {fmtMoney(String(diffResult.deltaTotalCostPerKg))} ({String(diffResult.deltaCostPct)}%)
                    </span>
                  </div>
                  {((diffResult.lines as { itemId: string; itemName: string; status: string; oldPct: string; newPct: string; deltaPct: string }[]) || []).map((l) => (
                    <div key={l.itemId} className="flex items-center justify-between py-1 border-t border-white/10">
                      <span>{l.itemName} <em className="text-[10px] opacity-70">({l.status})</em></span>
                      <span className="font-num">
                        {fmtNum(l.oldPct, 2)}% → {fmtNum(l.newPct, 2)}% ({Number(l.deltaPct) >= 0 ? '+' : ''}{fmtNum(l.deltaPct, 2)}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create New Formulation Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={locale === 'ar' ? 'إنشاء تركيبة صناعية جديدة' : 'Create New Formulation'} maxWidth="max-w-3xl">
        <form onSubmit={handleCreateFormula} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">الكود</label>
              <input required value={newF.code} onChange={(e) => setNewF({ ...newF, code: e.target.value })} placeholder="FM-DET-105" dir="ltr" className="bravo-input w-full px-3 py-2" />
            </div>
            <div>
              <label className="font-bold block mb-1">القسم الرئيسي</label>
              <select
                value={newF.department}
                onChange={(e) => {
                  const dept = e.target.value as 'detergents' | 'cosmetics' | 'perfumes';
                  const firstSub = categories.find((c) => c.department === dept)?.code || 'general';
                  setNewF({ ...newF, department: dept, subcategory: firstSub });
                }}
                className="bravo-input w-full px-3 py-2"
              >
                <option value="detergents">قسم المنظفات</option>
                <option value="cosmetics">قسم مستحضرات التجميل</option>
                <option value="perfumes">قسم العطور</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">التصنيف الفرعي</label>
              <select value={newF.subcategory} onChange={(e) => setNewF({ ...newF, subcategory: e.target.value })} className="bravo-input w-full px-3 py-2">
                {categories.filter((c) => c.department === newF.department).map((c) => (
                  <option key={c.code} value={c.code}>{c.name_ar}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">الاسم بالعربية</label>
              <input required value={newF.nameAr} onChange={(e) => setNewF({ ...newF, nameAr: e.target.value })} className="bravo-input w-full px-3 py-2" placeholder="منظف أرضيات برائحة الصنوبر" />
            </div>
            <div>
              <label className="font-bold block mb-1">الاسم بالإنجليزية</label>
              <input required value={newF.nameEn} onChange={(e) => setNewF({ ...newF, nameEn: e.target.value })} dir="ltr" className="bravo-input w-full px-3 py-2" placeholder="Pine Ultra Floor Cleaner" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">وزن التشغيلة القياسية (كجم)</label>
              <input type="number" step="0.1" required value={newF.baseBatchSizeKg} onChange={(e) => setNewF({ ...newF, baseBatchSizeKg: e.target.value })} className="bravo-input font-num w-full px-3 py-2" />
            </div>
            <div>
              <label className="font-bold block mb-1">الكثافة g/ml (للتحويل إلى لتر)</label>
              <input type="number" step="0.001" value={newF.densityGPerMl} onChange={(e) => setNewF({ ...newF, densityGPerMl: e.target.value })} className="bravo-input font-num w-full px-3 py-2" />
            </div>
          </div>

          {/* Ingredients with live 100% check */}
          <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: Math.abs(totalPct - 100) <= 0.01 ? 'rgba(16,185,129,0.5)' : 'rgba(244,63,94,0.5)' }}>
            <div className="flex items-center justify-between">
              <span className="font-extrabold">المكونات (يجب أن يكون المجموع 100%)</span>
              <span className={`font-num font-extrabold ${Math.abs(totalPct - 100) <= 0.01 ? 'text-emerald-400' : 'text-rose-400'}`}>
                المجموع: {totalPct.toFixed(2)}%
              </span>
            </div>
            {newF.ingredients.map((ing, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={ing.itemId}
                  onChange={(e) => {
                    const arr = [...newF.ingredients];
                    arr[idx].itemId = e.target.value;
                    setNewF({ ...newF, ingredients: arr });
                  }}
                  className="bravo-input col-span-6 px-2 py-1.5"
                >
                  {rawItems.map((r) => (
                    <option key={r.id} value={r.id}>{r.code} — {r.name_ar}</option>
                  ))}
                </select>
                <input
                  value={ing.phase}
                  onChange={(e) => {
                    const arr = [...newF.ingredients];
                    arr[idx].phase = e.target.value;
                    setNewF({ ...newF, ingredients: arr });
                  }}
                  className="bravo-input col-span-2 px-2 py-1.5 text-center"
                  placeholder="A"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  value={ing.percentage}
                  onChange={(e) => {
                    const arr = [...newF.ingredients];
                    arr[idx].percentage = e.target.value;
                    setNewF({ ...newF, ingredients: arr });
                  }}
                  className="bravo-input font-num col-span-3 px-2 py-1.5 text-end"
                  placeholder="%"
                />
                <button
                  type="button"
                  onClick={() => newF.ingredients.length > 1 && setNewF({ ...newF, ingredients: newF.ingredients.filter((_, i) => i !== idx) })}
                  className="col-span-1 text-rose-400 hover:text-rose-300 flex justify-center"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setNewF({ ...newF, ingredients: [...newF.ingredients, { itemId: rawItems[0]?.id || '', additionOrder: newF.ingredients.length + 1, phase: 'B', percentage: String(Math.max(0, Number((100 - totalPct).toFixed(2)))), notes: '' }] })}
              className="bravo-btn rounded-lg border px-2.5 py-1 font-bold"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              + إضافة مكون
            </button>
          </div>

          <div>
            <label className="font-bold block mb-1">الوصف والمواصفات</label>
            <textarea value={newF.description} onChange={(e) => setNewF({ ...newF, description: e.target.value })} rows={2} className="bravo-input w-full px-3 py-2" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="bravo-btn rounded-xl border px-4 py-2 font-bold" style={{ borderColor: 'var(--border-subtle)' }}>إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">حفظ واعتماد التركيبة</button>
          </div>
        </form>
      </Modal>

      {/* New Version Modal */}
      <Modal open={versionOpen} onClose={() => setVersionOpen(false)} title="إنشاء واعتماد إصدار جديد للتركيبة" maxWidth="max-w-xl">
        <form onSubmit={handleCreateVersion} className="space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">ملخص التعديلات</label>
            <input required value={verSummary} onChange={(e) => setVerSummary(e.target.value)} className="bravo-input w-full px-3 py-2" placeholder="تحسين نسبة العطر وتقليل التكلفة" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between font-bold">
              <span>المكونات</span>
              <span className="font-num text-amber-400">
                المجموع: {verIngs.reduce((a, b) => a + Number(b.percentage || 0), 0).toFixed(2)}%
              </span>
            </div>
            {verIngs.map((ing, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <select
                  value={ing.itemId}
                  onChange={(e) => {
                    const c = [...verIngs];
                    c[idx].itemId = e.target.value;
                    setVerIngs(c);
                  }}
                  className="bravo-input col-span-8 px-2 py-1.5"
                >
                  {rawItems.map((r) => <option key={r.id} value={r.id}>{r.name_ar}</option>)}
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={ing.percentage}
                  onChange={(e) => {
                    const c = [...verIngs];
                    c[idx].percentage = e.target.value;
                    setVerIngs(c);
                  }}
                  className="bravo-input font-num col-span-4 px-2 py-1.5 text-end"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setVersionOpen(false)} className="bravo-btn rounded-xl border px-4 py-2 font-bold" style={{ borderColor: 'var(--border-subtle)' }}>إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2">اعتماد الإصدار الجديد</button>
          </div>
        </form>
      </Modal>

      {/* Custom Subcategory Modal */}
      <Modal open={catOpen} onClose={() => setCatOpen(false)} title="إضافة تصنيف فرعي جديد" maxWidth="max-w-md">
        <form onSubmit={handleAddCategory} className="space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">القسم الرئيسي</label>
            <select value={newCat.department} onChange={(e) => setNewCat({ ...newCat, department: e.target.value as 'detergents' | 'cosmetics' | 'perfumes' })} className="bravo-input w-full px-3 py-2">
              <option value="detergents">المنظفات</option>
              <option value="cosmetics">مستحضرات التجميل</option>
              <option value="perfumes">العطور</option>
            </select>
          </div>
          <div>
            <label className="font-bold block mb-1">الكود البرمجي</label>
            <input required dir="ltr" value={newCat.code} onChange={(e) => setNewCat({ ...newCat, code: e.target.value })} placeholder="car_shampoo" className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="font-bold block mb-1">الاسم بالعربية</label>
            <input required value={newCat.nameAr} onChange={(e) => setNewCat({ ...newCat, nameAr: e.target.value })} placeholder="شامبو سيارات بالفوم" className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="font-bold block mb-1">الاسم بالإنجليزية</label>
            <input required dir="ltr" value={newCat.nameEn} onChange={(e) => setNewCat({ ...newCat, nameEn: e.target.value })} placeholder="Snow Foam Car Shampoo" className="bravo-input w-full px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2">إضافة</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
