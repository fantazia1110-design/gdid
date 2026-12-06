'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Loader2,
  Plus,
  Eye,
  Trash2,
} from 'lucide-react';
import { Icon3D } from '../Icons3D';
import { PRESET_SCALE_SIZES_KG } from '@bravo/core/client';
import { useApp } from '../AppContext';
import { assetUrl } from '@/lib/static-preview';
import { WORLD_MAP, type IndustrialWorld } from '@/lib/worlds';
import { DataTable, DeptBadge, Modal, SectionHeader, SegmentedTabs, SkeletonGrid, StatusBadge, ViewToggle, ZoomableThumb } from '../ui';

const PHASE_STYLES: Record<string, { color: string; bg: string; border: string; label: string }> = {
  A: { color: '#7dd3fc', bg: 'rgba(56,189,248,0.14)', border: 'rgba(56,189,248,0.38)', label: 'A' },
  B: { color: '#e9d5ff', bg: 'rgba(192,132,252,0.14)', border: 'rgba(192,132,252,0.38)', label: 'B' },
  C: { color: '#fde68a', bg: 'rgba(245,158,11,0.14)', border: 'rgba(245,158,11,0.38)', label: 'C' },
  D: { color: '#6ee7b7', bg: 'rgba(16,185,129,0.14)', border: 'rgba(16,185,129,0.38)', label: 'D' },
  E: { color: '#fecdd3', bg: 'rgba(251,113,133,0.14)', border: 'rgba(251,113,133,0.38)', label: 'E' },
};

function getPhaseStyle(phase: string) {
  const key = (phase || 'A').trim().toUpperCase().charAt(0);
  return PHASE_STYLES[key] || PHASE_STYLES.A;
}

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
  const { apiFetch, locale, rtl, fmtMoney, fmtNum, tr, toast, viewModes, tenantSwitchCounter, globalSearch, focusDepartment, setFocusDepartment, activeWorld } = useApp();
  const isAr = locale === 'ar';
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

  // Full-Page Detail & Auto-Scaling state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [scalingBusy, setScalingBusy] = useState(false);
  const [scaleInput, setScaleInput] = useState<string>('100');
  const [scaleUnit, setScaleUnit] = useState<'kg' | 'L'>('kg');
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
    setSelectedId(null);
    setDetail(null);
    setDiffResult(null);
    setScaleUnit('kg');
    if (activeWorld) setDeptFilter(activeWorld);
  }, [activeWorld, tenantSwitchCounter]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deptFilter, tenantSwitchCounter, globalSearch]);

  const openDetail = async (id: string, customScale?: number, unitOverride?: 'kg' | 'L') => {
    const isRescale = selectedId === id && detail !== null;
    const effectiveUnit = unitOverride ?? (isRescale ? scaleUnit : 'kg');
    if (!isRescale && !unitOverride) setScaleUnit('kg');
    setSelectedId(id);
    setDiffResult(null);
    if (isRescale) setScalingBusy(true);
    else setDetailLoading(true);
    try {
      const url = customScale && customScale > 0
        ? `/api/v1/formulations/${id}?scaleKg=${encodeURIComponent(String(customScale))}`
        : `/api/v1/formulations/${id}`;
      const res = await apiFetch<Record<string, unknown>>(url);
      setDetail(res);
      const scaled = res.scaled as { targetWeightKg: string; targetVolumeLiters: string | null };
      const nextKg = Number(scaled.targetWeightKg);
      setScaleKg(nextKg);
      if (effectiveUnit === 'L' && scaled.targetVolumeLiters) {
        setScaleInput(Number(scaled.targetVolumeLiters).toFixed(2).replace(/\.00$/, ''));
      } else {
        setScaleInput(Number(nextKg.toFixed(3)).toString());
      }
      if (!isRescale && typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Failed', 'error');
    } finally {
      setDetailLoading(false);
      setScalingBusy(false);
    }
  };

  const closeDetail = () => {
    setSelectedId(null);
    setDetail(null);
    setDiffResult(null);
    setScaleUnit('kg');
  };

  const applyCustomScale = () => {
    if (!detFormula) return;
    const raw = Number(scaleInput);
    if (!Number.isFinite(raw) || raw <= 0) {
      toast(isAr ? 'أدخل كمية صحيحة أكبر من صفر' : 'Enter a valid positive quantity', 'error');
      return;
    }
    const dens = detScaled?.formulaDensityGPerMl ? Number(detScaled.formulaDensityGPerMl) : null;
    const targetKg = scaleUnit === 'L' && dens && dens > 0 ? Number((raw * dens).toFixed(4)) : raw;
    void openDetail(detFormula.id, targetKg);
  };

  const exportScaledCsv = () => {
    if (!detFormula || !detScaled) return;
    const esc = (v: string | number) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = isAr
      ? ['الترتيب', 'الطور', 'كود المادة', 'المادة الخام', 'النسبة %', 'الوزن (جم)', 'الوزن (كجم)', 'الحجم (مل)', 'الحجم (لتر)', 'الكثافة', 'التكلفة']
      : ['Order', 'Phase', 'Code', 'Material', 'Ratio %', 'Weight (g)', 'Weight (kg)', 'Volume (ml)', 'Volume (L)', 'Density', 'Cost'];
    const dataRows = detScaled.ingredients.map((i) => [
      i.additionOrder,
      i.phase,
      i.itemCode,
      i.itemName,
      Number(i.percentage).toFixed(2),
      Number(i.qtyGrams).toFixed(1),
      Number(i.qtyKg).toFixed(3),
      i.qtyMl ? Number(i.qtyMl).toFixed(1) : '',
      i.qtyLiters ? Number(i.qtyLiters).toFixed(2) : '',
      i.densityGPerMl ? Number(i.densityGPerMl).toFixed(3) : '',
      Number(i.lineCost).toFixed(2),
    ]);
    dataRows.push([
      '',
      '',
      '',
      isAr ? 'الإجمالي' : 'Total',
      Number(detScaled.totalPercentage).toFixed(2),
      Number(detScaled.targetWeightGrams).toFixed(1),
      Number(detScaled.targetWeightKg).toFixed(3),
      '',
      detScaled.targetVolumeLiters ? Number(detScaled.targetVolumeLiters).toFixed(2) : '',
      detScaled.formulaDensityGPerMl ? Number(detScaled.formulaDensityGPerMl).toFixed(3) : '',
      Number(detScaled.totalIngredientCost).toFixed(2),
    ]);
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...dataRows.map((r) => r.map(esc).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${detFormula.code}_v${detFormula.current_version}_${Number(detScaled.targetWeightKg).toFixed(0)}kg.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(isAr ? 'تم تصدير ورقة التشغيلة المعدّلة (CSV)' : 'Exported scaled batch sheet (CSV)', 'success');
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
      setNewCat({ code: '', department: (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes', nameAr: '', nameEn: '' });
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
      densityGPerMl: string | null; unitCostPerKg: string; lineCost: string; notes?: string;
    }[];
  } | undefined;
  const detVersions = (detail?.versions as { id: string; version_no: number; change_summary: string; status: string; cost_per_kg: string; approved_by: string; created_at: string }[]) || [];
  const detSteps = (detail?.steps as { id: string; step_no: number; title: string; instruction: string; stirring_minutes: number; stirring_rpm: number; temperature_c: string; equipment: string }[]) || [];

  const detWorld = detFormula?.department && WORLD_MAP[detFormula.department as IndustrialWorld]
    ? WORLD_MAP[detFormula.department as IndustrialWorld]
    : activeWorld
      ? WORLD_MAP[activeWorld]
      : null;
  const activeAccent = detWorld?.hex || 'var(--accent)';
  const activeAccentBright = detWorld?.hexBright || 'var(--accent-bright)';
  const uniquePhases = detScaled
    ? Array.from(new Set(detScaled.ingredients.map((i) => (i.phase || 'A').trim().toUpperCase().charAt(0))))
    : [];
  const totalIngCostNum = detScaled ? Math.max(0.0001, Number(detScaled.totalIngredientCost)) : 1;
  const equipmentList = detFormula?.equipment_required
    ? detFormula.equipment_required.split(/[،,]+/).map((s) => s.trim()).filter(Boolean)
    : [];
  const specsList = detFormula?.final_specs
    ? detFormula.final_specs.split('|').map((s) => {
        const part = s.trim();
        const idx = part.indexOf(':');
        return idx > 0
          ? { key: part.slice(0, idx).trim(), value: part.slice(idx + 1).trim() }
          : { key: '', value: part };
      }).filter((x) => x.value)
    : [];

  const isDetailPage = Boolean(selectedId);

  return (
    <div className="space-y-6">
      {!isDetailPage ? (
        <>
          <SectionHeader
            title={isAr ? 'محرك التركيبات الصناعية' : 'Industrial Formulation Engine'}
            subtitle={
              activeWorld
                ? isAr
                  ? `تركيبات ${WORLD_MAP[activeWorld].shortAr} فقط — تغيير حجم الدفعة تلقائيًا، تحويل الكتلة والحجم بالكثافة، وإدارة الإصدارات`
                  : `${WORLD_MAP[activeWorld].shortEn} formulations only — auto-scaling, density mass↔volume & version history`
                : isAr
                  ? 'تكبير تلقائي للدفعات، تحويل الكتلة والحجم بالكثافة، وإدارة الإصدارات'
                  : 'Auto-scaling, density-aware mass↔volume & version diff'
            }
            icon={<Icon3D name="formulations" className="h-7 w-7" />}
            actions={
              <>
                <ViewToggle sectionCode="formulations" />
                <button
                  type="button"
                  onClick={() => setCatOpen(true)}
                  className="bravo-btn rounded-xl border h-9 px-3 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-white/5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <Icon3D name="folder_plus" className="h-4 w-4" glow={false} />
                  {isAr ? 'تصنيف فرعي' : 'Add Category'}
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="bravo-btn bravo-btn-primary rounded-xl h-9 px-3.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  {isAr ? 'تركيبة جديدة' : 'New Formula'}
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
            { key: 'code', header: 'الكود', sortValue: (r) => r.code, render: (r) => <span className="bravo-code-chip" dir="ltr">{r.code}</span> },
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
            {
              key: 'ver', header: 'الإصدار', align: 'center',
              render: (r) => (
                <span
                  className="font-num inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-[11px] font-extrabold"
                  style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  v{r.current_version}
                </span>
              ),
            },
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
        </>
      ) : (
        /* Dedicated Full-Page Formulation Sheet & Auto-Scaling Studio */
        <div className="space-y-6">
          {/* Top Navigation Bar & Page Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b no-print" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={closeDetail}
                className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3.5 text-xs font-extrabold inline-flex items-center gap-2"
              >
                {rtl ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
                <span>{isAr ? 'العودة إلى التركيبات' : 'Back to Formulations'}</span>
              </button>
              {detFormula && (
                <div className="hidden sm:flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span className="opacity-40">/</span>
                  <span className="font-num font-bold" style={{ color: activeAccentBright }}>
                    {detFormula.code}
                  </span>
                </div>
              )}
              {rows.length > 1 && detFormula && (
                <select
                  value={detFormula.id}
                  onChange={(e) => void openDetail(e.target.value)}
                  aria-label="Switch formulation"
                  className="bravo-input h-9 px-3 text-xs font-bold ms-1 max-w-[210px] truncate"
                >
                  {rows.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {isAr ? r.name_ar : r.name_en}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {detFormula && detScaled && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVerIngs(
                      detScaled.ingredients.map((i) => ({
                        itemId: i.itemId,
                        additionOrder: i.additionOrder,
                        phase: i.phase,
                        percentage: String(Number(i.percentage)),
                      }))
                    );
                    setVerSummary('');
                    setVersionOpen(true);
                  }}
                  className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3.5 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isAr ? 'إصدار جديد' : 'New Version'}</span>
                </button>
                <button
                  type="button"
                  onClick={exportScaledCsv}
                  className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3.5 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bravo-btn bravo-btn-primary rounded-xl h-9 px-4 text-xs inline-flex items-center gap-1.5"
                >
                  <Icon3D name="printer" className="h-4 w-4" glow={false} />
                  <span>{isAr ? 'طباعة PDF' : 'Print PDF'}</span>
                </button>
              </div>
            )}
          </div>

          {detailLoading || !detFormula || !detScaled ? (
            <SkeletonGrid count={4} />
          ) : (
            <div className="space-y-6">
              {/* 1. Formula Identity Hero Card */}
              <div
                className="bravo-card relative overflow-hidden p-5 sm:p-6"
                style={{
                  background: `linear-gradient(145deg, color-mix(in srgb, ${activeAccent} 12%, var(--bg-elevated)), var(--bg-surface))`,
                  borderColor: `color-mix(in srgb, ${activeAccent} 34%, var(--border-subtle))`,
                }}
              >
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                  style={{ background: `linear-gradient(90deg, transparent, ${activeAccentBright}, transparent)` }}
                />

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="flex items-start gap-4 min-w-0">
                    <div
                      className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-2xl overflow-hidden border bg-black shadow-lg"
                      style={{ borderColor: `color-mix(in srgb, ${activeAccent} 45%, transparent)` }}
                    >
                      <ZoomableThumb
                        src={assetUrl(detFormula.image_url || detWorld?.img || '/images/hero-lab.png')}
                        alt={isAr ? detFormula.name_ar : detFormula.name_en}
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <DeptBadge department={detFormula.department} />
                        <span
                          className="font-num inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
                          style={{
                            background: `color-mix(in srgb, ${activeAccent} 15%, var(--bg-surface))`,
                            borderColor: `color-mix(in srgb, ${activeAccent} 38%, transparent)`,
                            color: `color-mix(in srgb, ${activeAccentBright} 88%, var(--text-primary))`,
                          }}
                        >
                          {detFormula.code}
                        </span>
                        <span
                          className="font-num inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
                          style={{
                            background: 'var(--surface-pill)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          v{detFormula.current_version}
                        </span>
                        <StatusBadge status={detFormula.status} />
                      </div>

                      <div>
                        <h1 className="text-xl sm:text-2xl lg:text-[27px] font-extrabold tracking-tight leading-snug">
                          {isAr ? detFormula.name_ar : detFormula.name_en}
                        </h1>
                        {isAr && detFormula.name_en && (
                          <p dir="ltr" className="text-xs font-medium mt-0.5 text-end sm:text-start" style={{ color: 'var(--text-muted)' }}>
                            {detFormula.name_en}
                          </p>
                        )}
                      </div>

                      {detFormula.description && (
                        <p className="text-xs sm:text-[13px] leading-relaxed max-w-3xl" style={{ color: 'var(--text-secondary)' }}>
                          {detFormula.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quick Baseline Meta Strip */}
                  <div
                    className="grid grid-cols-3 rounded-2xl border overflow-hidden shrink-0 lg:min-w-[290px]"
                    style={{
                      background: 'color-mix(in srgb, var(--bg-surface) 80%, transparent)',
                      borderColor: `color-mix(in srgb, ${activeAccent} 24%, var(--border-subtle))`,
                    }}
                  >
                    <div className="px-3.5 py-3 text-center space-y-0.5">
                      <div className="font-num text-base font-black" style={{ color: 'var(--text-primary)' }}>
                        {fmtNum(detFormula.base_batch_size_kg, 0)}
                      </div>
                      <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        {isAr ? 'الدفعة الأساسية (كجم)' : 'Base (kg)'}
                      </div>
                    </div>
                    <div
                      className="px-3.5 py-3 text-center space-y-0.5"
                      style={{ borderInlineStart: `1px solid color-mix(in srgb, ${activeAccent} 18%, var(--border-subtle))` }}
                    >
                      <div className="font-num text-base font-black" style={{ color: 'var(--text-primary)' }}>
                        {detScaled.formulaDensityGPerMl ? Number(detScaled.formulaDensityGPerMl).toFixed(3) : '—'}
                      </div>
                      <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        {isAr ? 'الكثافة (جم/مل)' : 'Density'}
                      </div>
                    </div>
                    <div
                      className="px-3.5 py-3 text-center space-y-0.5"
                      style={{ borderInlineStart: `1px solid color-mix(in srgb, ${activeAccent} 18%, var(--border-subtle))` }}
                    >
                      <div className="font-num text-base font-black" style={{ color: 'var(--text-primary)' }}>
                        {fmtNum(detScaled.ingredients.length, 0)}
                      </div>
                      <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        {isAr ? 'عدد المكونات' : 'Materials'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Full-Width Interactive Auto-Scaling Engine */}
              <div
                className="bravo-card p-5 space-y-4 no-print"
                style={{ borderColor: `color-mix(in srgb, ${activeAccent} 30%, var(--border-subtle))` }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                      style={{
                        background: `color-mix(in srgb, ${activeAccent} 16%, var(--bg-elevated))`,
                        borderColor: `color-mix(in srgb, ${activeAccent} 38%, transparent)`,
                      }}
                    >
                      <Icon3D name="scale" className="h-5 w-5" glow={false} />
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-[15px] font-extrabold tracking-tight flex items-center gap-2">
                        <span>{isAr ? 'تغيير حجم التركيبة تلقائيًا' : 'Auto-Scale Batch Engine'}</span>
                        {scalingBusy && <Loader2 className="h-3.5 w-3.5 animate-spin opacity-75" />}
                      </h2>
                      <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {isAr
                          ? 'اختر وزنًا جاهزًا أو أدخل الكمية المطلوبة لإعادة حساب الأوزان والأحجام والتكاليف بدقة النسب'
                          : 'Pick a preset or enter a custom target to recalculate weights, volumes, and costs exactly'}
                      </p>
                    </div>
                  </div>

                  {/* Quick kg / L unit selector when formula density exists */}
                  {detScaled.formulaDensityGPerMl && (
                    <div
                      className="inline-flex items-center rounded-xl border p-1 text-xs font-bold self-start sm:self-auto"
                      style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}
                    >
                      {(['kg', 'L'] as const).map((u) => {
                        const active = scaleUnit === u;
                        return (
                          <button
                            key={u}
                            type="button"
                            onClick={() => {
                              setScaleUnit(u);
                              if (u === 'L' && detScaled.targetVolumeLiters) {
                                setScaleInput(Number(detScaled.targetVolumeLiters).toFixed(2).replace(/\.00$/, ''));
                              } else {
                                setScaleInput(Number(Number(detScaled.targetWeightKg).toFixed(3)).toString());
                              }
                            }}
                            className="rounded-lg px-3 py-1 transition-colors cursor-pointer"
                            style={{
                              background: active ? activeAccent : 'transparent',
                              color: active ? (detWorld?.contrast || 'var(--accent-contrast)') : 'var(--text-muted)',
                            }}
                          >
                            {u === 'kg' ? (isAr ? 'بالكيلو (كجم)' : 'By Weight (kg)') : isAr ? 'باللتر (L)' : 'By Volume (L)'}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                  {/* Preset Batch Weight Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    {PRESET_SCALE_SIZES_KG.map((sz) => {
                      const active = Math.abs(Number(scaleKg) - sz) < 0.001;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => {
                            setScaleUnit('kg');
                            setScaleInput(String(sz));
                            void openDetail(detFormula.id, sz, 'kg');
                          }}
                          className="bravo-btn inline-flex items-center gap-1 rounded-xl border h-10 px-3.5 text-xs font-extrabold transition-all"
                          style={
                            active
                              ? {
                                  background: detWorld?.gradient || 'var(--accent)',
                                  color: detWorld?.contrast || 'var(--accent-contrast)',
                                  borderColor: 'transparent',
                                  boxShadow: detWorld ? `0 8px 20px -10px ${detWorld.glow}` : undefined,
                                }
                              : {
                                  background: 'color-mix(in srgb, var(--bg-elevated) 75%, transparent)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-primary)',
                                }
                          }
                        >
                          <span className="font-num">{fmtNum(sz, 0)}</span>
                          <span className="text-[11px] opacity-85">{isAr ? 'كجم' : 'kg'}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Target Input + Apply */}
                  <div className="flex items-center gap-2">
                    <div
                      className="flex items-center rounded-xl border h-10 overflow-hidden"
                      style={{ background: 'var(--bg-surface)', borderColor: `color-mix(in srgb, ${activeAccent} 36%, var(--border-subtle))` }}
                    >
                      <input
                        type="number"
                        min={0.1}
                        step="any"
                        value={scaleInput}
                        onChange={(e) => setScaleInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && applyCustomScale()}
                        aria-label="Custom batch target"
                        className="font-num bg-transparent w-28 px-3 text-sm font-extrabold outline-none text-center"
                        style={{ color: 'var(--text-primary)' }}
                      />
                      <span
                        className="px-3 h-full flex items-center text-[11px] font-bold border-s"
                        style={{
                          background: 'var(--surface-pill)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {scaleUnit === 'kg' ? (isAr ? 'كجم' : 'kg') : isAr ? 'لتر' : 'L'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={applyCustomScale}
                      disabled={scalingBusy}
                      className="bravo-btn bravo-btn-primary rounded-xl h-10 px-5 text-xs font-extrabold shrink-0"
                    >
                      {isAr ? 'تطبيق' : 'Apply'}
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. Four Harmonized Batch Summary KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{
                    background: `linear-gradient(155deg, color-mix(in srgb, ${activeAccent} 14%, var(--bg-elevated)), color-mix(in srgb, ${activeAccent} 4%, var(--bg-surface)))`,
                    borderColor: `color-mix(in srgb, ${activeAccent} 34%, transparent)`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: `color-mix(in srgb, ${activeAccentBright} 86%, var(--text-primary))` }}>
                      {isAr ? 'الوزن المستهدف' : 'Target Weight'}
                    </span>
                    <Icon3D name="scale" className="h-5 w-5" glow={false} />
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-num text-2xl font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                      {fmtNum(detScaled.targetWeightKg, 2)}
                    </span>
                    <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                      {isAr ? 'كجم' : 'kg'}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium pt-1.5 border-t flex items-center justify-between" style={{ color: 'var(--text-muted)', borderColor: `color-mix(in srgb, ${activeAccent} 20%, transparent)` }}>
                    <span>{isAr ? 'بالجرام' : 'In grams'}</span>
                    <span className="font-num font-bold" style={{ color: 'var(--text-secondary)' }}>
                      {fmtNum(detScaled.targetWeightGrams, 0)} {isAr ? 'جم' : 'g'}
                    </span>
                  </div>
                </div>

                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{
                    background: 'linear-gradient(155deg, color-mix(in srgb, #14b8a6 13%, var(--bg-elevated)), color-mix(in srgb, #14b8a6 4%, var(--bg-surface)))',
                    borderColor: 'color-mix(in srgb, #14b8a6 32%, transparent)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: 'color-mix(in srgb, #5eead4 86%, var(--text-primary))' }}>
                      {isAr ? 'الحجم المحسوب' : 'Calculated Volume'}
                    </span>
                    <Icon3D name="inventory" className="h-5 w-5" glow={false} />
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-num text-2xl font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                      {detScaled.targetVolumeLiters ? fmtNum(detScaled.targetVolumeLiters, 2) : '—'}
                    </span>
                    {detScaled.targetVolumeLiters && (
                      <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                        {isAr ? 'لتر' : 'L'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-medium pt-1.5 border-t flex items-center justify-between" style={{ color: 'var(--text-muted)', borderColor: 'color-mix(in srgb, #14b8a6 20%, transparent)' }}>
                    <span>{isAr ? 'كثافة التركيبة' : 'Formula density'}</span>
                    <span className="font-num font-bold" style={{ color: 'var(--text-secondary)' }}>
                      {detScaled.formulaDensityGPerMl ? `${Number(detScaled.formulaDensityGPerMl).toFixed(3)} g/ml` : isAr ? 'غير محددة' : 'N/A'}
                    </span>
                  </div>
                </div>

                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{
                    background: 'linear-gradient(155deg, color-mix(in srgb, #f59e0b 13%, var(--bg-elevated)), color-mix(in srgb, #f59e0b 4%, var(--bg-surface)))',
                    borderColor: 'color-mix(in srgb, #f59e0b 32%, transparent)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: 'color-mix(in srgb, #fde68a 86%, var(--text-primary))' }}>
                      {isAr ? 'إجمالي تكلفة الدفعة' : 'Total Batch Cost'}
                    </span>
                    <Icon3D name="costing" className="h-5 w-5" glow={false} />
                  </div>
                  <div className="font-num text-2xl font-black tracking-tight text-amber-300 truncate">
                    {fmtMoney(detScaled.totalIngredientCost)}
                  </div>
                  <div className="text-[11px] font-medium pt-1.5 border-t flex items-center justify-between" style={{ color: 'var(--text-muted)', borderColor: 'color-mix(in srgb, #f59e0b 20%, transparent)' }}>
                    <span>{isAr ? 'مجموع النسب' : 'Total ratio'}</span>
                    <span className="font-num font-bold text-emerald-400">
                      {fmtNum(detScaled.totalPercentage, 2)}%
                    </span>
                  </div>
                </div>

                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{
                    background: 'linear-gradient(155deg, color-mix(in srgb, #10b981 14%, var(--bg-elevated)), color-mix(in srgb, #10b981 4%, var(--bg-surface)))',
                    borderColor: 'color-mix(in srgb, #10b981 34%, transparent)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: 'color-mix(in srgb, #6ee7b7 86%, var(--text-primary))' }}>
                      {isAr ? 'تكلفة الكيلو' : 'Cost per kg'}
                    </span>
                    <Icon3D name="profit" className="h-5 w-5" glow={false} />
                  </div>
                  <div className="font-num text-2xl font-black tracking-tight text-emerald-400 truncate">
                    {fmtMoney(detScaled.costPerKg)}
                  </div>
                  <div className="text-[11px] font-medium pt-1.5 border-t flex items-center justify-between" style={{ color: 'var(--text-muted)', borderColor: 'color-mix(in srgb, #10b981 20%, transparent)' }}>
                    <span>{isAr ? 'تكلفة اللتر' : 'Cost per liter'}</span>
                    <span className="font-num font-bold" style={{ color: '#6ee7b7' }}>
                      {detScaled.costPerLiter ? fmtMoney(detScaled.costPerLiter) : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4. Full-Width Unified Scaled Ingredients Table + Visual Phase Bar */}
              <div
                className="bravo-table-shell"
                style={{ '--table-accent': activeAccent } as React.CSSProperties}
              >
                <div className="bravo-table-bar p-5 pb-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-[15.5px] font-extrabold tracking-tight">
                          {isAr ? 'جدول المكونات والأوزان المُعدّلة' : 'Scaled Ingredients Bill of Materials'}
                        </h3>
                        <span
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                          style={{
                            background: 'var(--surface-pill)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <span className="font-num font-extrabold" style={{ color: activeAccentBright }}>
                            {detScaled.ingredients.length}
                          </span>
                          <span>{isAr ? 'مادة' : 'items'}</span>
                        </span>
                      </div>
                      <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        {isAr ? (
                          <>
                            مرتّب حسب تسلسل الإضافة والطور لتشغيلة وزنها{' '}
                            <span className="font-num font-bold" style={{ color: 'var(--text-secondary)' }}>
                              {fmtNum(detScaled.targetWeightKg, 2)}
                            </span>{' '}
                            كجم
                          </>
                        ) : (
                          <>
                            Ordered by addition sequence &amp; phase for a{' '}
                            <span className="font-num font-bold" style={{ color: 'var(--text-secondary)' }}>
                              {fmtNum(detScaled.targetWeightKg, 2)}
                            </span>{' '}
                            kg batch
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {uniquePhases.map((ph) => {
                        const ps = getPhaseStyle(ph);
                        const phaseSum = detScaled.ingredients
                          .filter((x) => (x.phase || 'A').trim().toUpperCase().charAt(0) === ph)
                          .reduce((acc, x) => acc + Number(x.percentage), 0);
                        return (
                          <span
                            key={ph}
                            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold"
                            style={{ background: ps.bg, borderColor: ps.border, color: ps.color }}
                          >
                            <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: ps.color }} />
                            <span>{isAr ? `الطور ${ph}` : `Phase ${ph}`}</span>
                            <span className="opacity-45">·</span>
                            <span className="font-num text-[10.5px]">{fmtNum(phaseSum, 1)}%</span>
                          </span>
                        );
                      })}
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        <span className="font-num">{fmtNum(detScaled.totalPercentage, 2)}%</span>
                        <span>{isAr ? 'متوازنة' : 'Balanced'}</span>
                      </span>
                    </div>
                  </div>

                  {/* Proportional Composition Visual Bar */}
                  <div
                    className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 p-0.5 border"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                  >
                    {detScaled.ingredients.map((ing) => {
                      const ps = getPhaseStyle(ing.phase);
                      const pct = Math.max(0.6, Number(ing.percentage));
                      return (
                        <div
                          key={ing.itemId}
                          title={`${ing.itemName} (${ing.phase}) — ${fmtNum(ing.percentage, 2)}% · ${fmtNum(ing.qtyKg, 3)} kg`}
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            background: ps.color,
                            opacity: 0.9,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Mobile Touch Cards (<768px) */}
                <div className="p-3.5 space-y-2.5 md:hidden print:hidden">
                  {detScaled.ingredients.map((ing) => {
                    const ps = getPhaseStyle(ing.phase);
                    const pctVal = Number(ing.percentage);
                    const costShareExact = (Number(ing.lineCost) / totalIngCostNum) * 100;
                    const costShareLabel =
                      costShareExact > 0 && costShareExact < 1
                        ? `${costShareExact.toFixed(1)}%`
                        : `${Math.round(costShareExact)}%`;
                    const isMajorCost = costShareExact >= 25;
                    return (
                      <div
                        key={ing.itemId}
                        className="rounded-2xl border p-3.5 space-y-3"
                        style={{
                          background: 'color-mix(in srgb, var(--bg-elevated) 62%, transparent)',
                          borderColor: 'var(--border-subtle)',
                          boxShadow: `inset ${rtl ? '-3px' : '3px'} 0 0 ${ps.color}`,
                        }}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className="font-num inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-md border px-1 text-[10.5px] font-extrabold"
                                style={{
                                  background: 'var(--surface-pill)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {ing.additionOrder}
                              </span>
                              <span
                                className="inline-flex h-5 items-center justify-center rounded-md border px-1.5 text-[10px] font-extrabold"
                                style={{ background: ps.bg, borderColor: ps.border, color: ps.color }}
                              >
                                {isAr ? `الطور ${ing.phase}` : `Phase ${ing.phase}`}
                              </span>
                              <span className="bravo-code-chip">{ing.itemCode}</span>
                            </div>
                            <div className="text-[13px] font-extrabold leading-snug">{ing.itemName}</div>
                          </div>
                          <div className="text-end shrink-0">
                            <div className="font-num text-sm font-black" style={{ color: ps.color }}>
                              {fmtNum(ing.percentage, 2)}%
                            </div>
                            <div className="mt-1 h-1 w-14 ms-auto rounded-full overflow-hidden" style={{ background: 'var(--surface-pill)' }}>
                              <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(4, pctVal))}%`, background: ps.color }} />
                            </div>
                          </div>
                        </div>

                        <div
                          className="grid grid-cols-2 gap-2 text-xs pt-2.5 border-t"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <div
                            className="rounded-xl border px-2.5 py-2"
                            style={{
                              background: `color-mix(in srgb, ${activeAccent} 8%, transparent)`,
                              borderColor: `color-mix(in srgb, ${activeAccent} 24%, var(--border-subtle))`,
                            }}
                          >
                            <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {isAr ? 'بالكيلو' : 'Kilograms'}
                            </div>
                            <div className="mt-0.5 font-extrabold">
                              <span className="font-num">{fmtNum(ing.qtyKg, 3)}</span>
                              <span className="bravo-unit-tag">{isAr ? 'كجم' : 'kg'}</span>
                            </div>
                          </div>
                          <div className="rounded-xl border px-2.5 py-2" style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}>
                            <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {isAr ? 'بالجرام' : 'Grams'}
                            </div>
                            <div className="mt-0.5 font-bold" style={{ color: 'var(--text-secondary)' }}>
                              <span className="font-num">{fmtNum(ing.qtyGrams, 1)}</span>
                              <span className="bravo-unit-tag">{isAr ? 'جم' : 'g'}</span>
                            </div>
                          </div>
                          <div className="rounded-xl border px-2.5 py-2" style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}>
                            <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {isAr ? 'الحجم' : 'Volume'}
                            </div>
                            <div className="mt-0.5 font-bold">
                              {ing.qtyMl ? (
                                <>
                                  <span className="font-num">{fmtNum(ing.qtyLiters, 2)}</span>
                                  <span className="bravo-unit-tag">{isAr ? 'لتر' : 'L'}</span>
                                  <div className="text-[10px] font-normal" style={{ color: 'var(--text-muted)' }}>
                                    <span className="font-num">{fmtNum(ing.qtyMl, 1)}</span> {isAr ? 'مل' : 'ml'}
                                  </div>
                                </>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )}
                            </div>
                          </div>
                          <div className="rounded-xl border px-2.5 py-2" style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)' }}>
                            <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {isAr ? 'الكثافة (g/ml)' : 'Density'}
                            </div>
                            <div className="mt-0.5 font-num font-bold" style={{ color: 'var(--text-secondary)' }}>
                              {ing.densityGPerMl ? Number(ing.densityGPerMl).toFixed(3) : '—'}
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center justify-between gap-2 pt-2 border-t text-xs"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="text-[11px] font-semibold" style={{ color: isMajorCost ? '#fbbf24' : 'var(--text-muted)' }}>
                            <span className="font-num font-bold">{costShareLabel}</span> {isAr ? 'من التكلفة' : 'of cost'}
                          </span>
                          <span className="font-num font-extrabold text-[13px]">{fmtMoney(ing.lineCost)}</span>
                        </div>
                      </div>
                    );
                  })}

                  {/* Mobile Grand Total Card */}
                  <div
                    className="rounded-2xl border-2 p-4 space-y-2.5"
                    style={{
                      background: `color-mix(in srgb, ${activeAccent} 10%, var(--bg-elevated))`,
                      borderColor: `color-mix(in srgb, ${activeAccent} 38%, var(--border-medium))`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold">{isAr ? 'الإجمالي الكلي للتشغيلة' : 'Total Batch Sum'}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-num font-bold">{detScaled.ingredients.length}</span>{' '}
                          {isAr ? 'مواد' : 'items'} · <span className="font-num font-bold">{uniquePhases.length}</span>{' '}
                          {isAr ? 'أطوار' : 'phases'}
                        </div>
                      </div>
                      <span className="font-num text-sm font-black text-emerald-400">
                        {fmtNum(detScaled.totalPercentage, 2)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{isAr ? 'الوزن' : 'Weight'}</div>
                        <div className="font-extrabold">
                          <span className="font-num">{fmtNum(detScaled.targetWeightKg, 3)}</span>
                          <span className="bravo-unit-tag">{isAr ? 'كجم' : 'kg'}</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{isAr ? 'الحجم' : 'Volume'}</div>
                        <div className="font-extrabold">
                          {detScaled.targetVolumeLiters ? (
                            <>
                              <span className="font-num">{fmtNum(detScaled.targetVolumeLiters, 2)}</span>
                              <span className="bravo-unit-tag">{isAr ? 'لتر' : 'L'}</span>
                            </>
                          ) : (
                            '—'
                          )}
                        </div>
                      </div>
                      <div className="text-end">
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{isAr ? 'التكلفة' : 'Cost'}</div>
                        <div className="font-num font-extrabold text-amber-300">{fmtMoney(detScaled.totalIngredientCost)}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Desktop & Print Unified Full Table */}
                <div className="hidden md:block print:block bravo-table-scroll">
                  <table className="bravo-table">
                    <thead>
                      <tr>
                        <th className="w-14 text-center">#</th>
                        <th className="w-20 text-center">{isAr ? 'الطور' : 'Phase'}</th>
                        <th className="text-start min-w-[230px]">{isAr ? 'المادة الخام' : 'Raw Material'}</th>
                        <th className="text-end w-28">
                          {isAr ? 'النسبة %' : 'Ratio %'}
                          <span className="bravo-th-sub">{isAr ? 'الوزنية' : 'w/w %'}</span>
                        </th>
                        <th className="text-end">
                          {isAr ? 'بالجرام' : 'Grams'}
                          <span className="bravo-th-sub">{isAr ? 'جم (g)' : 'g'}</span>
                        </th>
                        <th className="text-end bravo-col-emphasis">
                          {isAr ? 'بالكيلو' : 'Kilograms'}
                          <span className="bravo-th-sub">{isAr ? 'كجم (kg)' : 'kg'}</span>
                        </th>
                        <th className="text-end">
                          {isAr ? 'الحجم' : 'Volume'}
                          <span className="bravo-th-sub">{isAr ? 'لتر / مل' : 'L / ml'}</span>
                        </th>
                        <th className="text-center w-24">
                          {isAr ? 'الكثافة' : 'Density'}
                          <span className="bravo-th-sub font-num">g/ml</span>
                        </th>
                        <th className="text-end min-w-[148px]">
                          {isAr ? 'التكلفة' : 'Cost'}
                          <span className="bravo-th-sub">{isAr ? 'وحصة التشغيلة' : '& share'}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {detScaled.ingredients.map((ing, idx) => {
                        const ps = getPhaseStyle(ing.phase);
                        const prevPhase = idx > 0 ? detScaled.ingredients[idx - 1].phase : ing.phase;
                        const isNewPhase = idx > 0 && prevPhase !== ing.phase;
                        const pctVal = Number(ing.percentage);
                        const costShareExact = (Number(ing.lineCost) / totalIngCostNum) * 100;
                        const costShareLabel =
                          costShareExact > 0 && costShareExact < 1
                            ? `${costShareExact.toFixed(1)}%`
                            : `${Math.round(costShareExact)}%`;
                        const isMajorCost = costShareExact >= 25;
                        return (
                          <tr
                            key={ing.itemId}
                            className={isNewPhase ? 'bravo-row-group-start' : undefined}
                            style={
                              isNewPhase
                                ? ({ '--row-group-border': ps.border } as React.CSSProperties)
                                : undefined
                            }
                          >
                            {/* # Index with subtle leading phase indicator stripe */}
                            <td
                              className="text-center whitespace-nowrap"
                              style={{
                                boxShadow: `inset ${rtl ? '-3px' : '3px'} 0 0 ${ps.color}`,
                              }}
                            >
                              <span
                                className="font-num inline-flex h-6 min-w-[1.6rem] items-center justify-center rounded-lg border px-1.5 text-[11.5px] font-extrabold"
                                style={{
                                  background: 'var(--surface-pill)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {ing.additionOrder}
                              </span>
                            </td>

                            {/* Dedicated Phase Badge Column */}
                            <td className="text-center whitespace-nowrap">
                              <span
                                className="font-num inline-flex h-7 min-w-[2.1rem] items-center justify-center rounded-lg border px-2 text-xs font-black tracking-wide"
                                style={{
                                  background: ps.bg,
                                  borderColor: ps.border,
                                  color: ps.color,
                                }}
                              >
                                {ing.phase}
                              </span>
                            </td>

                            {/* Raw Material Name + Code Chip */}
                            <td>
                              <div className="font-bold text-[13.5px] leading-snug" style={{ color: 'var(--text-primary)' }}>
                                {ing.itemName}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span className="bravo-code-chip" dir="ltr">{ing.itemCode}</span>
                                {ing.notes ? (
                                  <span className="text-[11px] truncate max-w-[240px]" style={{ color: 'var(--text-muted)' }}>
                                    {ing.notes}
                                  </span>
                                ) : null}
                              </div>
                            </td>

                            {/* Percentage + Proportional Bar */}
                            <td className="text-end whitespace-nowrap">
                              <div className="font-num text-[13px] font-extrabold" style={{ color: ps.color }}>
                                {fmtNum(ing.percentage, 2)}%
                              </div>
                              <div
                                className="ms-auto mt-1.5 h-1.5 w-20 rounded-full overflow-hidden"
                                style={{ background: 'var(--surface-pill)' }}
                              >
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${Math.min(100, Math.max(4, pctVal))}%`,
                                    background: ps.color,
                                  }}
                                />
                              </div>
                            </td>

                            {/* Grams */}
                            <td className="text-end whitespace-nowrap">
                              <span className="font-num font-semibold text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                                {fmtNum(ing.qtyGrams, 1)}
                              </span>
                              <span className="bravo-unit-tag">{isAr ? 'جم' : 'g'}</span>
                            </td>

                            {/* Kilograms (Primary Emphasized Weighing Column) */}
                            <td className="text-end whitespace-nowrap bravo-col-emphasis">
                              <span className="font-num font-black text-[13.5px]" style={{ color: 'var(--text-primary)' }}>
                                {fmtNum(ing.qtyKg, 3)}
                              </span>
                              <span
                                className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold ms-1.5"
                                style={{
                                  background: `color-mix(in srgb, ${activeAccent} 14%, transparent)`,
                                  color: activeAccentBright,
                                }}
                              >
                                {isAr ? 'كجم' : 'kg'}
                              </span>
                            </td>

                            {/* Volume (L / ml) */}
                            <td className="text-end whitespace-nowrap">
                              {ing.qtyMl ? (
                                <div className="space-y-0.5">
                                  <div>
                                    <span className="font-num font-bold text-[13px]" style={{ color: 'var(--text-primary)' }}>
                                      {fmtNum(ing.qtyLiters, 2)}
                                    </span>
                                    <span className="bravo-unit-tag">{isAr ? 'لتر' : 'L'}</span>
                                  </div>
                                  <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                    <span className="font-num">{fmtNum(ing.qtyMl, 1)}</span>
                                    <span className="ms-1">{isAr ? 'مل' : 'ml'}</span>
                                  </div>
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )}
                            </td>

                            {/* Density */}
                            <td className="text-center whitespace-nowrap">
                              {ing.densityGPerMl ? (
                                <span
                                  className="font-num inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-[11.5px] font-semibold"
                                  style={{
                                    background: 'var(--surface-pill)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  {Number(ing.densityGPerMl).toFixed(3)}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )}
                            </td>

                            {/* Line Cost + Share Bar */}
                            <td className="text-end whitespace-nowrap">
                              <div className="font-num text-[13.5px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                                {fmtMoney(ing.lineCost)}
                              </div>
                              <div className="mt-1 flex items-center justify-end gap-1.5 text-[10.5px]">
                                <span style={{ color: isMajorCost ? '#fbbf24' : 'var(--text-muted)' }}>
                                  <span className="font-num font-bold">{costShareLabel}</span>{' '}
                                  <span>{isAr ? 'من التكلفة' : 'of cost'}</span>
                                </span>
                              </div>
                              <div
                                className="ms-auto mt-1 h-1 w-20 rounded-full overflow-hidden"
                                style={{ background: 'var(--surface-pill)' }}
                              >
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${Math.min(100, Math.max(2, costShareExact))}%`,
                                    background: isMajorCost ? '#f59e0b' : activeAccent,
                                    opacity: isMajorCost ? 0.95 : 0.6,
                                  }}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={3} className="text-start">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13.5px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                              {isAr ? 'الإجمالي الكلي للتشغيلة' : 'Total Batch Sum'}
                            </span>
                            <span
                              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold"
                              style={{
                                background: 'var(--surface-pill)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <span className="font-num">{detScaled.ingredients.length}</span>
                              <span>{isAr ? 'مواد' : 'items'}</span>
                              <span className="opacity-40">·</span>
                              <span className="font-num">{uniquePhases.length}</span>
                              <span>{isAr ? 'أطوار' : 'phases'}</span>
                            </span>
                          </div>
                        </td>
                        <td className="text-end whitespace-nowrap">
                          <span className="font-num text-[13.5px] font-black text-emerald-400">
                            {fmtNum(detScaled.totalPercentage, 2)}%
                          </span>
                        </td>
                        <td className="text-end whitespace-nowrap">
                          <span className="font-num text-[13px] font-extrabold">
                            {fmtNum(detScaled.targetWeightGrams, 1)}
                          </span>
                          <span className="bravo-unit-tag">{isAr ? 'جم' : 'g'}</span>
                        </td>
                        <td className="text-end whitespace-nowrap bravo-col-emphasis">
                          <span className="font-num text-[14px] font-black" style={{ color: activeAccentBright }}>
                            {fmtNum(detScaled.targetWeightKg, 3)}
                          </span>
                          <span className="bravo-unit-tag" style={{ color: activeAccentBright }}>
                            {isAr ? 'كجم' : 'kg'}
                          </span>
                        </td>
                        <td className="text-end whitespace-nowrap">
                          {detScaled.targetVolumeLiters ? (
                            <div className="space-y-0.5">
                              <div>
                                <span className="font-num text-[13px] font-extrabold">
                                  {fmtNum(detScaled.targetVolumeLiters, 2)}
                                </span>
                                <span className="bravo-unit-tag">{isAr ? 'لتر' : 'L'}</span>
                              </div>
                              <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                <span className="font-num">
                                  {fmtNum(Number(detScaled.targetVolumeLiters) * 1000, 1)}
                                </span>{' '}
                                {isAr ? 'مل' : 'ml'}
                              </div>
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                        <td className="text-center whitespace-nowrap">
                          {detScaled.formulaDensityGPerMl ? (
                            <span
                              className="font-num inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-[11.5px] font-bold"
                              style={{
                                background: 'var(--surface-pill)',
                                borderColor: 'var(--border-medium)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {Number(detScaled.formulaDensityGPerMl).toFixed(3)}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                        <td className="text-end whitespace-nowrap">
                          <div className="font-num text-[14.5px] font-black text-amber-300">
                            {fmtMoney(detScaled.totalIngredientCost)}
                          </div>
                          <div className="text-[10px] font-semibold mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            <span className="font-num">100%</span> {isAr ? 'من التكلفة' : 'of cost'}
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* 5. Preparation Timeline & Safety / Equipment / Quality Specs */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Preparation Steps Timeline */}
                <div className="bravo-card p-5 sm:p-6 xl:col-span-7 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-xl border"
                        style={{
                          background: `color-mix(in srgb, ${activeAccent} 16%, var(--bg-elevated))`,
                          borderColor: `color-mix(in srgb, ${activeAccent} 36%, transparent)`,
                        }}
                      >
                        <Icon3D name="manufacturing" className="h-5 w-5" glow={false} />
                      </span>
                      <div>
                        <h3 className="text-sm font-extrabold">
                          {isAr ? 'طريقة التحضير وترتيب الإضافة' : 'Preparation Procedure & Sequence'}
                        </h3>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? `${fmtNum(detSteps.length, 0)} خطوات قياسية للتنفيذ داخل المعمل` : `${fmtNum(detSteps.length, 0)} standard lab steps`}
                        </p>
                      </div>
                    </div>
                  </div>

                  {detSteps.length === 0 ? (
                    <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                      {isAr ? 'لا توجد خطوات تحضير مسجّلة بعد.' : 'No preparation steps recorded yet.'}
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {detSteps.map((st, sIdx) => (
                        <div key={st.id} className="relative flex items-start gap-3.5">
                          {/* Step Number & Vertical Line */}
                          <div className="flex flex-col items-center shrink-0">
                            <span
                              className="font-num flex h-8 w-8 items-center justify-center rounded-full border text-xs font-black"
                              style={{
                                background: `color-mix(in srgb, ${activeAccent} 18%, var(--bg-elevated))`,
                                borderColor: `color-mix(in srgb, ${activeAccent} 48%, transparent)`,
                                color: `color-mix(in srgb, ${activeAccentBright} 90%, var(--text-primary))`,
                              }}
                            >
                              {st.step_no}
                            </span>
                            {sIdx < detSteps.length - 1 && (
                              <span
                                className="w-px flex-1 min-h-[28px] mt-1.5"
                                style={{ background: `color-mix(in srgb, ${activeAccent} 28%, var(--border-subtle))` }}
                              />
                            )}
                          </div>

                          {/* Step Card */}
                          <div
                            className="flex-1 rounded-2xl border p-4 space-y-2.5"
                            style={{
                              background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <div className="text-[13.5px] font-extrabold leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {st.title}
                            </div>
                            <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                              {st.instruction}
                            </p>

                            {/* Clearly Separated Parameter Chips */}
                            <div className="flex flex-wrap items-center gap-2 pt-1.5">
                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-300">
                                <Icon3D name="clock" className="h-3.5 w-3.5" glow={false} />
                                <span className="font-num">{fmtNum(st.stirring_minutes, 0)}</span>
                                <span>{isAr ? 'دقيقة' : 'min'}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-purple-500/10 px-2.5 py-1 text-[11px] font-bold text-purple-200">
                                <span className="font-num">{fmtNum(st.stirring_rpm, 0)}</span>
                                <span className="font-num text-[10px] opacity-85">RPM</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                                <Icon3D name="thermometer" className="h-3.5 w-3.5" glow={false} />
                                <span className="font-num">{Number(st.temperature_c).toFixed(1)}°C</span>
                              </span>
                              {st.equipment && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold"
                                  style={{
                                    background: 'var(--surface-pill)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  {st.equipment}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Column: Safety + Equipment + Final Quality Specs */}
                <div className="xl:col-span-5 space-y-4">
                  {/* Safety Precautions */}
                  <div
                    className="rounded-2xl border p-5 space-y-2.5"
                    style={{
                      background: 'linear-gradient(155deg, color-mix(in srgb, #f59e0b 14%, var(--bg-elevated)), color-mix(in srgb, #f59e0b 5%, var(--bg-surface)))',
                      borderColor: 'color-mix(in srgb, #f59e0b 36%, transparent)',
                    }}
                  >
                    <div className="flex items-center gap-2 text-sm font-extrabold text-amber-300">
                      <Icon3D name="alert" className="h-5 w-5" glow={false} />
                      <span>{isAr ? 'احتياطات السلامة (GMP)' : 'Safety Precautions (GMP)'}</span>
                    </div>
                    <p className="text-xs sm:text-[13px] leading-7" style={{ color: 'var(--text-primary)' }}>
                      {detFormula.safety_precautions || '—'}
                    </p>
                  </div>

                  {/* Equipment Required */}
                  <div className="bravo-card p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold">
                      <Icon3D name="layers" className="h-4 w-4" glow={false} />
                      <span>{isAr ? 'المعدات المطلوبة' : 'Required Equipment'}</span>
                    </div>
                    {equipmentList.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {equipmentList.map((eq) => (
                          <span
                            key={eq}
                            className="rounded-xl border px-3 py-1.5 text-xs font-bold"
                            style={{
                              background: 'var(--surface-pill)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {eq}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>—</p>
                    )}
                  </div>

                  {/* Final Quality Specifications */}
                  <div className="bravo-card p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold">
                      <Icon3D name="qc" className="h-4 w-4" glow={false} />
                      <span>{isAr ? 'المواصفات النهائية للجودة' : 'Final Quality Specifications'}</span>
                    </div>
                    {specsList.length > 0 ? (
                      <div className="divide-y rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                        {specsList.map((sp, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                            style={{ background: idx % 2 === 0 ? 'color-mix(in srgb, var(--bg-elevated) 55%, transparent)' : 'transparent' }}
                          >
                            {sp.key ? (
                              <>
                                <span className="font-bold" style={{ color: 'var(--text-muted)' }}>{sp.key}</span>
                                <span className="font-extrabold text-end" style={{ color: 'var(--text-primary)' }}>{sp.value}</span>
                              </>
                            ) : (
                              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>{sp.value}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>—</p>
                    )}
                  </div>
                </div>
              </div>

              {/* 6. Version History & Side-by-Side Diff */}
              <div className="bravo-card p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center gap-2.5">
                    <Icon3D name="compare" className="h-5 w-5" glow={false} />
                    <h3 className="text-sm font-extrabold">
                      {isAr ? 'سجل الإصدارات' : 'Version History'}
                    </h3>
                    <span
                      className="font-num rounded-full border px-2 py-0.5 text-[11px] font-extrabold"
                      style={{
                        background: 'var(--surface-pill)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {detVersions.length}
                    </span>
                  </div>
                  {detVersions.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => void runVersionDiff(detFormula.id, detVersions[1].version_no, detVersions[0].version_no)}
                      className="bravo-btn rounded-xl border h-8 px-3 text-xs font-bold"
                      style={{ borderColor: activeAccent, color: activeAccentBright }}
                    >
                      {isAr
                        ? `مقارنة v${detVersions[1].version_no} مع v${detVersions[0].version_no}`
                        : `Compare v${detVersions[1].version_no} vs v${detVersions[0].version_no}`}
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {detVersions.map((v) => (
                    <div
                      key={v.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-[13px]"
                      style={{
                        background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        <span
                          className="font-num inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-black shrink-0"
                          style={{
                            background: `color-mix(in srgb, ${activeAccent} 16%, var(--bg-surface))`,
                            borderColor: `color-mix(in srgb, ${activeAccent} 38%, transparent)`,
                            color: `color-mix(in srgb, ${activeAccentBright} 90%, var(--text-primary))`,
                          }}
                        >
                          v{v.version_no}
                        </span>
                        <StatusBadge status={v.status} />
                        <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {v.change_summary}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
                        <span className="font-num font-extrabold text-emerald-400">
                          {fmtMoney(v.cost_per_kg)} / {isAr ? 'كجم' : 'kg'}
                        </span>
                        {v.approved_by && (
                          <>
                            <span className="opacity-30">·</span>
                            <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                              {v.approved_by}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {diffResult && (
                  <div className="rounded-2xl border border-sky-500/35 bg-sky-500/8 p-4 space-y-2.5 text-xs">
                    <div className="font-extrabold flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {isAr ? 'مقارنة الإصدارات:' : 'Version Diff:'}{' '}
                        <span className="font-num">v{String(diffResult.fromVersion)} → v{String(diffResult.toVersion)}</span>
                      </span>
                      <span className="font-num text-amber-300">
                        {isAr ? 'فرق التكلفة/كجم:' : 'Delta/kg:'} {fmtMoney(String(diffResult.deltaTotalCostPerKg))} ({String(diffResult.deltaCostPct)}%)
                      </span>
                    </div>
                    {((diffResult.lines as { itemId: string; itemName: string; status: string; oldPct: string; newPct: string; deltaPct: string }[]) || []).map((l) => (
                      <div key={l.itemId} className="flex items-center justify-between gap-3 py-1.5 border-t border-white/10">
                        <span className="font-bold">
                          {l.itemName} <span className="text-[10.5px] opacity-65 font-normal">({l.status})</span>
                        </span>
                        <span className="font-num font-bold">
                          {fmtNum(l.oldPct, 2)}% → {fmtNum(l.newPct, 2)}% ({Number(l.deltaPct) >= 0 ? '+' : ''}{fmtNum(l.deltaPct, 2)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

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
