'use client';

import React, { useMemo, useState } from 'react';
import { Icon3D } from '../Icons3D';
import {
  UNIT_QUICK_TEMPLATES,
  convertUnit,
  type UnitCategory,
  type UnitDefinition,
  type UnitDimension,
  type UnitLabelDisplay,
} from '@bravo/core/client';
import { useApp, type TenantUnitRecord } from '../AppContext';
import { BravoSelect, Modal, StatusBadge } from '../ui';
import { matchesDigitAgnostic } from '@/lib/numeral-engine';

interface UnitFormState {
  id?: string;
  isCustom?: boolean;
  code: string;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  category: UnitCategory;
  dimension: UnitDimension;
  quickQty: string;
  quickBase: 'mg' | 'g' | 'kg' | 'ton' | 'ml' | 'l' | 'pcs' | 'm' | 'm2';
  factorToBase: string;
  netWeightG: string;
  netVolumeMl: string;
  unitsPerPack: string;
  innerUnitCode: string;
  tareWeightG: string;
  dimensionsCm: string;
  defaultCost: string;
  notes: string;
  isActive: boolean;
}

const EMPTY_FORM: UnitFormState = {
  code: '',
  nameAr: '',
  nameEn: '',
  nameFr: '',
  category: 'container',
  dimension: 'volume',
  quickQty: '500',
  quickBase: 'ml',
  factorToBase: '500',
  netWeightG: '500',
  netVolumeMl: '500',
  unitsPerPack: '',
  innerUnitCode: '',
  tareWeightG: '',
  dimensionsCm: '',
  defaultCost: '',
  notes: '',
  isActive: true,
};

const QUICK_BASE_MULTIPLIER: Record<UnitFormState['quickBase'], { dim: UnitDimension; mult: number; labelAr: string }> = {
  mg: { dim: 'mass', mult: 0.001, labelAr: 'ملليجرام (mg)' },
  g: { dim: 'mass', mult: 1, labelAr: 'جرام (g)' },
  kg: { dim: 'mass', mult: 1000, labelAr: 'كيلوجرام (kg)' },
  ton: { dim: 'mass', mult: 1000000, labelAr: 'طن (ton)' },
  ml: { dim: 'volume', mult: 1, labelAr: 'ملليلتر (ml)' },
  l: { dim: 'volume', mult: 1000, labelAr: 'لتر (L)' },
  pcs: { dim: 'count', mult: 1, labelAr: 'قطعة / وحدة (pcs)' },
  m: { dim: 'length', mult: 1, labelAr: 'متر (m)' },
  m2: { dim: 'area', mult: 1, labelAr: 'متر مربع (m²)' },
};

const DIM_LABELS: Record<UnitDimension, { ar: string; baseAr: string; baseCode: string }> = {
  mass: { ar: 'وزن', baseAr: 'جم', baseCode: 'g' },
  volume: { ar: 'حجم / سعة', baseAr: 'مل', baseCode: 'ml' },
  count: { ar: 'عدد / تعبئة', baseAr: 'قطعة', baseCode: 'pcs' },
  length: { ar: 'طول', baseAr: 'متر', baseCode: 'm' },
  area: { ar: 'مساحة', baseAr: 'م²', baseCode: 'm2' },
};

const CAT_META: Record<UnitCategory, { ar: string; badge: string; color: string }> = {
  measure: { ar: 'وحدة قياس', badge: 'قياس', color: '#0284c7' },
  container: { ar: 'عبوة / زجاجة / جركن', badge: 'عبوة', color: '#7c3aed' },
  carton: { ar: 'كرتونة / شرنك / باليتة', badge: 'كرتونة', color: '#059669' },
};

type TemplateGroup = 'all' | 'perfume_cosmetics' | 'detergents_bulk' | 'cartons';

const PERFUME_COSMETICS_CODES = new Set([
  'amp_10ml', 'btl_30ml', 'btl_50ml', 'btl_100ml', 'jar_50g', 'jar_200g', 'btl_250ml', 'btl_500ml',
]);
const DETERGENTS_BULK_CODES = new Set([
  'btl_1l', 'jrc_4l', 'jrc_5l', 'jrc_10l', 'jrc_20l', 'bag_1kg', 'sack_25kg', 'drum_200kg', 'ibc_1000l',
]);

function formatWeightCompact(grams: number, fmtNum: (v: number, d?: number) => string): string {
  if (grams >= 1_000_000) return `${fmtNum(grams / 1_000_000, 2)} طن`;
  if (grams >= 1000) return `${fmtNum(grams / 1000, grams % 1000 === 0 ? 0 : 2)} كجم`;
  return `${fmtNum(grams, grams % 1 === 0 ? 0 : 2)} جم`;
}

function formatVolumeCompact(ml: number, fmtNum: (v: number, d?: number) => string): string {
  if (ml >= 1000) return `${fmtNum(ml / 1000, ml % 1000 === 0 ? 0 : 2)} لتر`;
  return `${fmtNum(ml, ml % 1 === 0 ? 0 : 1)} مل`;
}

export function UnitsPackagingStudio({ onUnitsChanged }: { onUnitsChanged?: () => void }) {
  const {
    apiFetch,
    toast,
    locale,
    units,
    activeUnits,
    setUnitsFromServer,
    unitLabelDisplay,
    setUnitLabelDisplay,
    unitBadgeShape,
    setUnitBadgeShape,
    fmtNum,
    fmtMoney,
    fmtUnit,
    parseNum,
    activeCurrency,
  } = useApp();

  const [catFilter, setCatFilter] = useState<'all' | UnitCategory | 'custom'>('all');
  const [search, setSearch] = useState('');
  const [tplGroup, setTplGroup] = useState<TemplateGroup>('all');
  const [addingTpl, setAddingTpl] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<UnitFormState>(EMPTY_FORM);

  // Instant unit/container/carton converter state
  const [convAmt, setConvAmt] = useState('1');
  const [convFrom, setConvFrom] = useState('kg');
  const [convTo, setConvTo] = useState('g');
  const [convDensity, setConvDensity] = useState('');

  const existingCodes = useMemo(() => new Set(units.map((u) => u.code.toLowerCase())), [units]);

  const counts = useMemo(() => {
    let measure = 0;
    let container = 0;
    let carton = 0;
    let custom = 0;
    for (const u of units) {
      if (u.category === 'container') container += 1;
      else if (u.category === 'carton') carton += 1;
      else measure += 1;
      if (u.is_custom) custom += 1;
    }
    return { total: units.length, measure, container, carton, custom };
  }, [units]);

  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      if (catFilter === 'custom' && !u.is_custom) return false;
      if (catFilter !== 'all' && catFilter !== 'custom' && u.category !== catFilter) return false;
      if (!search.trim()) return true;
      return (
        matchesDigitAgnostic(u.code, search) ||
        matchesDigitAgnostic(u.name_ar, search) ||
        matchesDigitAgnostic(u.name_en, search) ||
        matchesDigitAgnostic(u.name_fr, search) ||
        matchesDigitAgnostic(u.notes, search) ||
        matchesDigitAgnostic(u.dimensions_cm, search)
      );
    });
  }, [units, catFilter, search]);

  const visibleTemplates = useMemo(() => {
    return UNIT_QUICK_TEMPLATES.filter((t) => {
      if (tplGroup === 'all') return true;
      if (tplGroup === 'perfume_cosmetics') return PERFUME_COSMETICS_CODES.has(t.code);
      if (tplGroup === 'detergents_bulk') return DETERGENTS_BULK_CODES.has(t.code);
      return t.category === 'carton';
    });
  }, [tplGroup]);

  const syncUnitsFromApi = async () => {
    const res = await apiFetch<{ units?: Record<string, unknown>[] }>('/api/v1/settings?scope=global');
    if (Array.isArray(res.units)) {
      setUnitsFromServer(res.units);
    }
    onUnitsChanged?.();
  };

  const openCreateModal = (presetCat: UnitCategory = 'container') => {
    if (presetCat === 'carton') {
      setForm({
        ...EMPTY_FORM,
        category: 'carton',
        dimension: 'count',
        quickQty: '24',
        quickBase: 'pcs',
        factorToBase: '24',
        netWeightG: '',
        netVolumeMl: '',
        unitsPerPack: '24',
      });
    } else if (presetCat === 'measure') {
      setForm({
        ...EMPTY_FORM,
        category: 'measure',
        dimension: 'mass',
        quickQty: '100',
        quickBase: 'g',
        factorToBase: '100',
        netWeightG: '100',
        netVolumeMl: '',
      });
    } else {
      setForm({ ...EMPTY_FORM, category: 'container' });
    }
    setModalOpen(true);
  };

  const openEditModal = (u: TenantUnitRecord) => {
    const factorNum = parseNum(u.factor_to_base, 1);
    let quickBase: UnitFormState['quickBase'] = 'pcs';
    let quickQty = String(factorNum);
    if (u.dimension === 'mass') {
      if (factorNum >= 1_000_000 && factorNum % 1_000_000 === 0) { quickBase = 'ton'; quickQty = String(factorNum / 1_000_000); }
      else if (factorNum >= 1000 && factorNum % 1000 === 0) { quickBase = 'kg'; quickQty = String(factorNum / 1000); }
      else if (factorNum < 1) { quickBase = 'mg'; quickQty = String(factorNum * 1000); }
      else { quickBase = 'g'; }
    } else if (u.dimension === 'volume') {
      if (factorNum >= 1000 && factorNum % 1000 === 0) { quickBase = 'l'; quickQty = String(factorNum / 1000); }
      else { quickBase = 'ml'; }
    } else if (u.dimension === 'length') {
      quickBase = 'm';
    } else if (u.dimension === 'area') {
      quickBase = 'm2';
    }
    setForm({
      id: u.id,
      isCustom: u.is_custom,
      code: u.code,
      nameAr: u.name_ar,
      nameEn: u.name_en,
      nameFr: u.name_fr || '',
      category: u.category,
      dimension: u.dimension,
      quickQty,
      quickBase,
      factorToBase: String(Number(u.factor_to_base)),
      netWeightG: u.net_weight_g != null ? String(Number(u.net_weight_g)) : '',
      netVolumeMl: u.net_volume_ml != null ? String(Number(u.net_volume_ml)) : '',
      unitsPerPack: u.units_per_pack != null ? String(Number(u.units_per_pack)) : '',
      innerUnitCode: u.inner_unit_code || '',
      tareWeightG: u.tare_weight_g != null ? String(Number(u.tare_weight_g)) : '',
      dimensionsCm: u.dimensions_cm || '',
      defaultCost: u.default_cost != null ? String(Number(u.default_cost)) : '',
      notes: u.notes || '',
      isActive: u.is_active !== false,
    });
    setModalOpen(true);
  };

  const applyQuickCalc = (nextQtyStr: string, nextBase: UnitFormState['quickBase'], nextInnerCode?: string) => {
    const info = QUICK_BASE_MULTIPLIER[nextBase];
    const q = parseNum(nextQtyStr, 0);
    const factor = q > 0 ? Number((q * info.mult).toFixed(6)) : 0;
    const innerCode = nextInnerCode !== undefined ? nextInnerCode : form.innerUnitCode;
    const inner = innerCode ? units.find((u) => u.code === innerCode) : undefined;

    setForm((prev) => {
      const next: UnitFormState = {
        ...prev,
        quickQty: nextQtyStr,
        quickBase: nextBase,
        dimension: info.dim,
        factorToBase: factor > 0 ? String(factor) : prev.factorToBase,
        innerUnitCode: innerCode,
      };
      if (info.dim === 'mass' && factor > 0) {
        next.netWeightG = String(factor);
      } else if (info.dim === 'volume' && factor > 0) {
        next.netVolumeMl = String(factor);
        if (!prev.id && !prev.netWeightG) next.netWeightG = String(factor);
      } else if (info.dim === 'count' && q > 0) {
        next.unitsPerPack = String(q);
        if (inner) {
          const innerW = inner.net_weight_g ? parseNum(inner.net_weight_g, 0) : inner.dimension === 'mass' ? parseNum(inner.factor_to_base, 0) : 0;
          const innerV = inner.net_volume_ml ? parseNum(inner.net_volume_ml, 0) : inner.dimension === 'volume' ? parseNum(inner.factor_to_base, 0) : 0;
          if (innerW > 0) next.netWeightG = String(Number((innerW * q).toFixed(2)));
          if (innerV > 0) next.netVolumeMl = String(Number((innerV * q).toFixed(2)));
        }
      }
      return next;
    });
  };

  const suggestCode = () => {
    const prefix = form.category === 'carton' ? 'ctn' : form.category === 'container' ? (form.quickBase === 'l' && parseNum(form.quickQty, 0) >= 3 ? 'jrc' : 'btl') : 'uom';
    const cleanQty = String(parseNum(form.quickQty, 0)).replace('.', 'p');
    const candidate = `${prefix}_${cleanQty}${form.quickBase === 'pcs' ? '' : form.quickBase}`;
    setForm((prev) => ({ ...prev, code: candidate.toLowerCase() }));
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        action: form.id ? 'update_unit' : 'add_unit',
        ...(form.id ? { id: form.id } : {}),
        code: form.code.trim().toLowerCase(),
        nameAr: form.nameAr.trim(),
        nameEn: (form.nameEn.trim() || form.nameAr.trim()),
        nameFr: (form.nameFr.trim() || form.nameEn.trim() || form.nameAr.trim()),
        category: form.category,
        dimension: form.dimension,
        factorToBase: form.factorToBase,
        netWeightG: form.netWeightG.trim() === '' ? null : form.netWeightG.trim(),
        netVolumeMl: form.netVolumeMl.trim() === '' ? null : form.netVolumeMl.trim(),
        unitsPerPack: form.unitsPerPack.trim() === '' ? null : form.unitsPerPack.trim(),
        innerUnitCode: form.innerUnitCode.trim() || null,
        tareWeightG: form.tareWeightG.trim() === '' ? null : form.tareWeightG.trim(),
        dimensionsCm: form.dimensionsCm.trim() || null,
        defaultCost: form.defaultCost.trim() === '' ? null : form.defaultCost.trim(),
        notes: form.notes.trim() || null,
        isActive: form.isActive,
      };
      await apiFetch('/api/v1/settings', { method: 'POST', body: JSON.stringify(payload) });
      await syncUnitsFromApi();
      setModalOpen(false);
      toast(
        form.id
          ? `تم تحديث (${form.nameAr}) وتعميمه في كل البرنامج`
          : `تمت إضافة (${form.nameAr}) وتفعيلها فورًا في المخازن والتكاليف والتصنيع والمشتريات والمبيعات`,
        'success'
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر حفظ الوحدة', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addTemplate = async (tpl: UnitDefinition) => {
    if (existingCodes.has(tpl.code.toLowerCase())) return;
    setAddingTpl(tpl.code);
    try {
      await apiFetch('/api/v1/settings', {
        method: 'POST',
        body: JSON.stringify({
          action: 'add_unit',
          code: tpl.code,
          nameAr: tpl.nameAr,
          nameEn: tpl.nameEn,
          nameFr: tpl.nameFr,
          category: tpl.category ?? 'container',
          dimension: tpl.dimension,
          factorToBase: tpl.factorToBase,
          netWeightG: tpl.netWeightG ?? null,
          netVolumeMl: tpl.netVolumeMl ?? null,
          unitsPerPack: tpl.unitsPerPack ?? null,
          innerUnitCode: tpl.innerUnitCode ?? null,
          tareWeightG: tpl.tareWeightG ?? null,
          dimensionsCm: tpl.dimensionsCm ?? null,
          defaultCost: tpl.defaultCost ?? null,
          notes: tpl.notes ?? null,
        }),
      });
      await syncUnitsFromApi();
      toast(`تمت إضافة "${tpl.nameAr}" وتعميمها في كل البرنامج`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر إضافة القالب', 'error');
    } finally {
      setAddingTpl(null);
    }
  };

  const addAllVisibleTemplates = async () => {
    const missing = visibleTemplates.filter((t) => !existingCodes.has(t.code.toLowerCase()));
    if (missing.length === 0) {
      toast('جميع قوالب هذه الفئة مضافة بالفعل', 'info');
      return;
    }
    setAddingTpl('__bulk__');
    let added = 0;
    try {
      for (const tpl of missing) {
        try {
          await apiFetch('/api/v1/settings', {
            method: 'POST',
            body: JSON.stringify({
              action: 'add_unit',
              code: tpl.code,
              nameAr: tpl.nameAr,
              nameEn: tpl.nameEn,
              nameFr: tpl.nameFr,
              category: tpl.category ?? 'container',
              dimension: tpl.dimension,
              factorToBase: tpl.factorToBase,
              netWeightG: tpl.netWeightG ?? null,
              netVolumeMl: tpl.netVolumeMl ?? null,
              unitsPerPack: tpl.unitsPerPack ?? null,
              innerUnitCode: tpl.innerUnitCode ?? null,
              tareWeightG: tpl.tareWeightG ?? null,
              dimensionsCm: tpl.dimensionsCm ?? null,
              defaultCost: tpl.defaultCost ?? null,
              notes: tpl.notes ?? null,
            }),
          });
          added += 1;
        } catch {
          // skip duplicate if already created
        }
      }
      await syncUnitsFromApi();
      toast(`تمت إضافة ${added} وحدة / عبوة / كرتونة وتفعيلها في البرنامج كله`, 'success');
    } finally {
      setAddingTpl(null);
    }
  };

  const toggleActive = async (u: TenantUnitRecord) => {
    try {
      await apiFetch('/api/v1/settings', {
        method: 'POST',
        body: JSON.stringify({ action: 'update_unit', id: u.id, isActive: !u.is_active }),
      });
      await syncUnitsFromApi();
      toast(u.is_active ? `تم تعطيل (${u.name_ar})` : `تم تفعيل (${u.name_ar})`, 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر تحديث الحالة', 'error');
    }
  };

  const removeUnit = async (u: TenantUnitRecord) => {
    try {
      await apiFetch('/api/v1/settings', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete_unit', id: u.id }),
      });
      await syncUnitsFromApi();
      toast(`تم حذف (${u.name_ar}) من سجل الوحدات`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر حذف الوحدة', 'error');
    }
  };

  // Live conversion computation using all DB/custom units
  const unitDefs = useMemo<UnitDefinition[]>(
    () =>
      units.map((u) => ({
        code: u.code,
        nameAr: u.name_ar,
        nameEn: u.name_en,
        nameFr: u.name_fr,
        dimension: u.dimension,
        category: u.category,
        factorToBase: u.factor_to_base,
        netWeightG: u.net_weight_g,
        netVolumeMl: u.net_volume_ml,
        unitsPerPack: u.units_per_pack,
        innerUnitCode: u.inner_unit_code,
        tareWeightG: u.tare_weight_g,
        dimensionsCm: u.dimensions_cm,
        defaultCost: u.default_cost,
        notes: u.notes,
        isActive: u.is_active,
        isCustom: u.is_custom,
      })),
    [units]
  );

  const convResult = useMemo(() => {
    const val = parseNum(convAmt, Number.NaN);
    if (!Number.isFinite(val)) return { ok: false, message: 'أدخل رقمًا صالحًا' };
    try {
      const r = convertUnit(val, convFrom, convTo, {
        customUnits: unitDefs,
        densityGPerMl: convDensity.trim() ? parseNum(convDensity, 0) : null,
        decimals: 4,
      });
      return { ok: true, value: r.value.toNumber(), usedDensity: r.usedDensity };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر التحويل';
      if (msg.includes('density')) {
        return { ok: false, message: 'أدخل الكثافة (g/ml) للتحويل بين الوزن والحجم' };
      }
      return { ok: false, message: 'بُعدان مختلفان (أضف وزنًا/سعة صافية للعبوة أو الكرتونة للتحويل التلقائي)' };
    }
  }, [convAmt, convDensity, convFrom, convTo, parseNum, unitDefs]);

  const grossPreviewG = useMemo(() => {
    const net = form.netWeightG.trim() ? parseNum(form.netWeightG, 0) : 0;
    const tare = form.tareWeightG.trim() ? parseNum(form.tareWeightG, 0) : 0;
    return net + tare;
  }, [form.netWeightG, form.tareWeightG, parseNum]);

  const missingTplCount = visibleTemplates.filter((t) => !existingCodes.has(t.code.toLowerCase())).length;

  return (
    <div className="space-y-4 text-xs">
      {/* Hero Summary + Global Unit Label Display Control */}
      <div
        className="bravo-card relative overflow-hidden p-5 space-y-4"
        style={{
          background:
            'linear-gradient(135deg, color-mix(in srgb, var(--accent) 13%, var(--bg-surface)) 0%, var(--bg-surface) 60%, color-mix(in srgb, #059669 10%, var(--bg-surface)) 100%)',
          borderColor: 'color-mix(in srgb, var(--accent) 32%, var(--border-subtle))',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="bravo-icon-tile-3d h-11 w-11 rounded-2xl border-white/30 text-white"
                style={{ background: 'linear-gradient(145deg, #a78bfa 0%, #7c3aed 48%, #059669 100%)' }}
              >
                <Icon3D name="bottle" size="lg" glow={false} />
              </span>
              <div>
                <h3 className="text-sm font-black">
                  مركز إدارة وحدات القياس والعبوات والكراتين المركزي
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  أضف أي وحدة قياس أو زجاجة أو برطمان أو جركن أو برميل أو كرتونة بأي حجم ووزن وعدد قطع — وتظهر فورًا في المخازن، حاسبة التكاليف، التصنيع، المشتريات، المبيعات، ونقطة البيع.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openCreateModal('container')}
              className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Icon3D name="plus" size="sm" glow={false} />
              <span>+ عبوة / جركن / برميل</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('carton')}
              className="bravo-btn rounded-xl px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 text-white border border-white/20"
              style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
            >
              <Icon3D name="box" size="sm" glow={false} />
              <span>+ كرتونة / باليتة</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('measure')}
              className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-2 text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Icon3D name="scale" size="sm" glow={false} />
              <span>+ وحدة قياس</span>
            </button>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'إجمالي الوحدات', val: counts.total, color: '#0284c7' },
            { label: 'وحدات قياس أساسية', val: counts.measure, color: '#0891b2' },
            { label: 'عبوات وزجاجات وجراكن', val: counts.container, color: '#7c3aed' },
            { label: 'كراتين وشرنك وباليتات', val: counts.carton, color: '#059669' },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <span className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                {k.label}
              </span>
              <span className="font-num text-base font-black" style={{ color: k.color }}>
                {fmtNum(k.val, 0)}
              </span>
            </div>
          ))}
        </div>

        {/* Global Display Format Switcher */}
        <div
          className="space-y-2.5 pt-3 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Icon3D name="ruler" size="sm" glow={false} />
              <span className="text-[11px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                اسم عرض الوحدات في كل الشاشات:
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'auto', label: 'تلقائي حسب اللغة' },
                  { id: 'short_ar', label: 'عربي مختصر (كجم)' },
                  { id: 'name_ar', label: 'عربي كامل (كيلوجرام)' },
                  { id: 'name_en', label: 'إنجليزي (Kilogram)' },
                  { id: 'code', label: 'رمز (kg / L)' },
                  { id: 'both', label: 'الاسم + الرمز' },
                ] as { id: UnitLabelDisplay; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setUnitLabelDisplay(m.id)}
                  className={`bravo-btn rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold border ${
                    unitLabelDisplay === m.id ? 'bravo-btn-primary border-transparent' : ''
                  }`}
                  style={
                    unitLabelDisplay === m.id
                      ? undefined
                      : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
              شكل شارة الوحدة في كل الصفحات:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'plain', label: 'نص بسيط' },
                  { id: 'soft', label: 'شارة ناعمة' },
                  { id: 'pill', label: 'كبسولة' },
                  { id: 'outline', label: 'إطار محدد' },
                ] as const
              ).map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => setUnitBadgeShape(sh.id)}
                  className={`bravo-btn rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold border ${
                    unitBadgeShape === sh.id ? 'bravo-btn-primary border-transparent' : ''
                  }`}
                  style={
                    unitBadgeShape === sh.id
                      ? undefined
                      : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                  }
                >
                  {sh.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 1-Click Industrial Templates Library */}
      <div className="bravo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon3D name="sparkles" size="sm" glow={false} />
            <h4 className="font-extrabold text-xs">
              مكتبة القوالب الصناعية الجاهزة (إضافة بنقرة واحدة — {UNIT_QUICK_TEMPLATES.length} مقاس)
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'perfume_cosmetics', label: 'عطور وتجميل' },
                { id: 'detergents_bulk', label: 'منظفات وخامات' },
                { id: 'cartons', label: 'كراتين وباليتات' },
              ] as { id: TemplateGroup; label: string }[]
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setTplGroup(g.id)}
                className={`rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold border cursor-pointer ${
                  tplGroup === g.id ? 'bravo-btn-primary border-transparent' : ''
                }`}
                style={
                  tplGroup === g.id
                    ? undefined
                    : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                }
              >
                {g.label}
              </button>
            ))}
            {missingTplCount > 0 && (
              <button
                type="button"
                disabled={addingTpl !== null}
                onClick={() => void addAllVisibleTemplates()}
                className="bravo-btn rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold text-white hover:brightness-110"
                style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', borderColor: '#065f46', color: '#ffffff' }}
              >
                {addingTpl === '__bulk__' ? 'جاري الإضافة...' : `+ إضافة الكل (${missingTplCount})`}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2">
          {visibleTemplates.map((tpl) => {
            const exists = existingCodes.has(tpl.code.toLowerCase());
            const busy = addingTpl === tpl.code;
            const cm = CAT_META[tpl.category ?? 'container'];
            return (
              <button
                key={tpl.code}
                type="button"
                disabled={exists || addingTpl !== null}
                onClick={() => void addTemplate(tpl)}
                className={`rounded-xl border p-2.5 text-start transition-colors flex flex-col justify-between gap-1.5 ${
                  exists ? 'opacity-70 cursor-default' : 'cursor-pointer hover:border-[var(--accent)]'
                }`}
                style={{
                  background: exists
                    ? 'color-mix(in srgb, #10b981 10%, var(--bg-elevated))'
                    : 'var(--bg-elevated)',
                  borderColor: exists ? 'rgba(16,185,129,0.4)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[9px] font-extrabold text-white"
                    style={{ background: cm.color }}
                  >
                    {cm.badge}
                  </span>
                  {exists ? (
                    <span className="inline-flex items-center gap-0.5 text-[9.5px] font-extrabold text-emerald-400">
                      <Icon3D name="check" size="xs" glow={false} /> مضافة
                    </span>
                  ) : (
                    <span className="text-[9.5px] font-extrabold text-amber-400">
                      {busy ? '...' : '+ إضافة'}
                    </span>
                  )}
                </div>
                <div>
                  <div className="font-extrabold text-[11px] truncate">{tpl.nameAr}</div>
                  <div className="text-[9.5px] font-num truncate" style={{ color: 'var(--text-muted)' }}>
                    {tpl.code}
                    {tpl.unitsPerPack ? ` · ${fmtNum(Number(tpl.unitsPerPack), 0)} قطعة` : ''}
                    {tpl.netVolumeMl && !tpl.unitsPerPack ? ` · ${formatVolumeCompact(Number(tpl.netVolumeMl), fmtNum)}` : ''}
                    {tpl.netWeightG && !tpl.netVolumeMl && !tpl.unitsPerPack ? ` · ${formatWeightCompact(Number(tpl.netWeightG), fmtNum)}` : ''}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Search & Category Filters + Units Grid */}
      <div className="bravo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `الكل (${counts.total})` },
                { id: 'measure', label: `قياس (${counts.measure})` },
                { id: 'container', label: `عبوات (${counts.container})` },
                { id: 'carton', label: `كراتين (${counts.carton})` },
                { id: 'custom', label: `مخصصة (${counts.custom})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCatFilter(tab.id)}
                className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold border cursor-pointer ${
                  catFilter === tab.id ? 'bravo-btn-primary border-transparent' : ''
                }`}
                style={
                  catFilter === tab.id
                    ? undefined
                    : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px] flex-1 sm:flex-initial">
            <Icon3D name="search" size="sm" glow={false} className="absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو الكود أو المقاس..."
              className="bravo-input w-full ps-8 pe-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredUnits.map((u) => {
            const cm = CAT_META[u.category] || CAT_META.measure;
            const dm = DIM_LABELS[u.dimension] || DIM_LABELS.count;
            const netG = u.net_weight_g != null ? Number(u.net_weight_g) : null;
            const netMl = u.net_volume_ml != null ? Number(u.net_volume_ml) : null;
            const tareG = u.tare_weight_g != null ? Number(u.tare_weight_g) : null;
            const grossG = netG !== null && tareG !== null ? netG + tareG : null;
            const upp = u.units_per_pack != null ? Number(u.units_per_pack) : null;
            const cost = u.default_cost != null ? Number(u.default_cost) : null;
            const factorNum = Number(u.factor_to_base);

            return (
              <div
                key={u.id}
                className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                  u.is_active ? '' : 'opacity-60'
                }`}
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: u.is_custom
                    ? `color-mix(in srgb, ${cm.color} 38%, var(--border-subtle))`
                    : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold text-white"
                        style={{ background: cm.color }}
                      >
                        {cm.badge}
                      </span>
                      <span className="bravo-code-chip text-[10px]" dir="ltr">
                        {u.code}
                      </span>
                      {u.is_custom ? (
                        <span
                          className="rounded-md text-white border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-extrabold shadow-xs"
                          style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' }}
                        >
                          مخصصة
                        </span>
                      ) : (
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[9px] font-bold"
                          style={{ background: 'var(--surface-pill)', color: 'var(--text-muted)' }}
                        >
                          أساسية
                        </span>
                      )}
                    </div>
                    <div className="font-black text-[13px] truncate pt-0.5">
                      {locale === 'ar' ? u.name_ar : locale === 'fr' ? u.name_fr || u.name_en : u.name_en}
                    </div>
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {u.name_en}
                      {u.name_fr && u.name_fr !== u.name_en ? ` · ${u.name_fr}` : ''}
                    </div>
                  </div>
                  <StatusBadge status={u.is_active ? 'approved' : 'suspended'} label={u.is_active ? 'نشطة' : 'معطّلة'} />
                </div>

                {/* Spec Pills */}
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  <span
                    className="rounded-lg border px-2 py-0.5 font-bold"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                  >
                    {dm.ar}: <strong className="font-num">{fmtNum(factorNum, factorNum % 1 === 0 ? 0 : 3)}</strong> {dm.baseAr}
                  </span>
                  {netG !== null && netG > 0 && (
                    <span
                      className="rounded-lg border border-sky-400/50 text-white px-2 py-0.5 font-extrabold shadow-xs"
                      style={{ background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' }}
                    >
                      صافي: <strong className="font-num">{formatWeightCompact(netG, fmtNum)}</strong>
                    </span>
                  )}
                  {netMl !== null && netMl > 0 && (
                    <span
                      className="rounded-lg border border-violet-400/50 text-white px-2 py-0.5 font-extrabold shadow-xs"
                      style={{ background: 'linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%)' }}
                    >
                      سعة: <strong className="font-num">{formatVolumeCompact(netMl, fmtNum)}</strong>
                    </span>
                  )}
                  {upp !== null && upp > 0 && (
                    <span
                      className="rounded-lg border border-emerald-400/50 text-white px-2 py-0.5 font-extrabold shadow-xs"
                      style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                    >
                      تحتوي: <strong className="font-num">{fmtNum(upp, 0)}</strong>{' '}
                      {u.inner_unit_code ? fmtUnit(u.inner_unit_code) : 'قطعة'}
                    </span>
                  )}
                  {tareG !== null && tareG > 0 && (
                    <span
                      className="rounded-lg border px-2 py-0.5 font-semibold"
                      style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      فارغ: <span className="font-num">{formatWeightCompact(tareG, fmtNum)}</span>
                      {grossG !== null ? ` · قائم: ${formatWeightCompact(grossG, fmtNum)}` : ''}
                    </span>
                  )}
                  {u.dimensions_cm && (
                    <span
                      className="rounded-lg border px-2 py-0.5 font-semibold"
                      style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {u.dimensions_cm}
                    </span>
                  )}
                  {cost !== null && cost > 0 && (
                    <span
                      className="rounded-lg border border-amber-400/50 px-2 py-0.5 font-extrabold text-white shadow-xs"
                      style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' }}
                    >
                      تكلفة: {fmtMoney(cost)}
                    </span>
                  )}
                </div>

                {u.notes && (
                  <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {u.notes}
                  </p>
                )}

                <div
                  className="flex items-center justify-between gap-2 pt-2 border-t"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    العرض: <strong style={{ color: 'var(--text-primary)' }}>{fmtUnit(u.code)}</strong>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-extrabold text-white inline-flex items-center gap-1 hover:brightness-110"
                      style={{ background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)', borderColor: '#075985', color: '#ffffff' }}
                    >
                      <Icon3D name="edit" size="xs" glow={false} /> تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleActive(u)}
                      className="bravo-btn bravo-btn-ghost rounded-lg px-2 py-1 text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
                      title={u.is_active ? 'تعطيل من القوائم' : 'إعادة التفعيل'}
                    >
                      <Icon3D name="power" size="xs" glow={false} />
                      <span>{u.is_active ? 'تعطيل' : 'تفعيل'}</span>
                    </button>
                    {u.is_custom && (
                      <button
                        type="button"
                        onClick={() => void removeUnit(u)}
                        className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-extrabold text-white inline-flex items-center gap-1 whitespace-nowrap hover:brightness-110"
                        style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)', borderColor: '#9f1239', color: '#ffffff' }}
                        title="حذف الوحدة المخصصة"
                      >
                        <Icon3D name="trash" size="xs" glow={false} />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Instant Unit / Container / Carton Converter */}
      <div className="bravo-card p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h4 className="font-extrabold text-xs inline-flex items-center gap-1.5">
            <Icon3D name="exchange" size="sm" glow={false} />
            <span>محوّل الوحدات والعبوات والكراتين الفوري (يدعم كل المقاسات المضافة)</span>
          </h4>
          <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            مثال: 5 كراتين ← قطع · 3 جركن 4 لتر ← لتر أو كجم (بالكثافة)
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
          <div className="md:col-span-2">
            <label className="text-[10.5px] font-bold block mb-1">الكمية</label>
            <input
              type="number"
              step="any"
              value={convAmt}
              onChange={(e) => setConvAmt(e.target.value)}
              className="bravo-input font-num font-bold w-full px-3 py-2 text-xs"
            />
          </div>
          <div className="md:col-span-3">
            <label className="text-[10.5px] font-bold block mb-1">من وحدة / عبوة</label>
            <BravoSelect
              value={convFrom}
              onChange={(e) => setConvFrom(e.target.value)}
              className="bravo-input w-full px-3 py-2 text-xs"
              searchable
            >
              {activeUnits.map((u) => (
                <option key={u.code} value={u.code}>
                  {fmtUnit(u.code)}
                </option>
              ))}
            </BravoSelect>
          </div>
          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setConvFrom(convTo);
                setConvTo(convFrom);
              }}
              className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-2 inline-flex items-center gap-1.5 text-[11px] font-extrabold whitespace-nowrap"
              title="عكس الوحدتين"
            >
              <Icon3D name="exchange" size="xs" glow={false} />
              <span>عكس</span>
            </button>
          </div>
          <div className="md:col-span-3">
            <label className="text-[10.5px] font-bold block mb-1">إلى وحدة / عبوة</label>
            <BravoSelect
              value={convTo}
              onChange={(e) => setConvTo(e.target.value)}
              className="bravo-input w-full px-3 py-2 text-xs"
              searchable
            >
              {activeUnits.map((u) => (
                <option key={u.code} value={u.code}>
                  {fmtUnit(u.code)}
                </option>
              ))}
            </BravoSelect>
          </div>
          <div className="md:col-span-3">
            <label className="text-[10.5px] font-bold block mb-1">الكثافة g/ml (وزن ↔ حجم)</label>
            <input
              type="number"
              step="0.001"
              placeholder="مثال: 0.85 أو 1.04"
              value={convDensity}
              onChange={(e) => setConvDensity(e.target.value)}
              className="bravo-input font-num w-full px-3 py-2 text-xs"
            />
          </div>
        </div>
        <div
          className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
          style={{
            background: convResult.ok
              ? 'color-mix(in srgb, #10b981 10%, var(--bg-elevated))'
              : 'color-mix(in srgb, #f59e0b 10%, var(--bg-elevated))',
            borderColor: convResult.ok ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.35)',
          }}
        >
          {convResult.ok ? (
            <div className="font-extrabold text-sm flex flex-wrap items-center gap-2">
              <span className="font-num">{fmtNum(parseNum(convAmt, 0), 2)}</span>
              <span>{fmtUnit(convFrom)}</span>
              <span>=</span>
              <span className="font-num text-emerald-300 text-base">
                {fmtNum(convResult.value ?? 0, (convResult.value ?? 0) % 1 === 0 ? 0 : 4)}
              </span>
              <span className="text-emerald-300">{fmtUnit(convTo)}</span>
              {convResult.usedDensity && (
                <span className="text-[10.5px] font-normal" style={{ color: 'var(--text-muted)' }}>
                  (بكثافة {fmtNum(Number(convResult.usedDensity), 3)} g/ml)
                </span>
              )}
            </div>
          ) : (
            <span className="text-amber-300 font-bold">{convResult.message}</span>
          )}
        </div>
      </div>

      {/* Add / Edit Unit / Container / Carton Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? `تعديل: ${form.nameAr} (${form.code})` : 'إضافة وحدة قياس / عبوة / كرتونة جديدة'}
        subtitle="ستظهر تلقائيًا في المخازن، حاسبة التكاليف، أوامر التصنيع، المشتريات، المبيعات، ومحوّل الوحدات"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={submitForm} className="space-y-4 text-xs">
          {/* Category Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                { id: 'measure', label: 'وحدة قياس', sub: 'وزن · حجم · عدد', icon: 'scale' },
                { id: 'container', label: 'عبوة / جركن / برميل', sub: 'زجاجة · برطمان · شيكارة', icon: 'bottle' },
                { id: 'carton', label: 'كرتونة / شرنك / باليتة', sub: 'تجميع قطع أو عبوات', icon: 'box' },
              ] as const
            ).map((c) => {
              const active = form.category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    if (c.id === 'carton' && !form.id) {
                      setForm((prev) => ({
                        ...prev,
                        category: 'carton',
                        dimension: 'count',
                        quickBase: 'pcs',
                        quickQty: prev.unitsPerPack || '12',
                        unitsPerPack: prev.unitsPerPack || '12',
                        factorToBase: prev.unitsPerPack || '12',
                      }));
                    } else {
                      setForm((prev) => ({ ...prev, category: c.id }));
                    }
                  }}
                  className={`rounded-xl border p-2.5 text-start cursor-pointer transition-all ${
                    active ? 'bravo-btn-primary border-transparent' : ''
                  }`}
                  style={
                    active
                      ? undefined
                      : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                  }
                >
                  <div className="flex items-center gap-1.5 font-extrabold">
                    <Icon3D name={c.icon} size="sm" glow={false} />
                    <span className="truncate">{c.label}</span>
                  </div>
                  <div className="text-[9.5px] opacity-80 mt-0.5 truncate">{c.sub}</div>
                </button>
              );
            })}
          </div>

          {/* Names & Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">الاسم العربي *</label>
              <input
                type="text"
                required
                placeholder="مثال: جركن 4 لتر أو كرتونة 24 عبوة"
                value={form.nameAr}
                onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold">الكود المختصر (إنجليزي) *</label>
                {!form.id && (
                  <button
                    type="button"
                    onClick={suggestCode}
                    className="bravo-btn bravo-btn-ghost rounded-md px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                  >
                    اقتراح كود تلقائي
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                disabled={Boolean(form.id)}
                dir="ltr"
                placeholder="jrc_4l / btl_250ml / ctn_24"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="bravo-input font-num w-full px-3 py-2 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">الاسم الإنجليزي</label>
              <input
                type="text"
                dir="ltr"
                placeholder="Jerrycan 4 L / Carton 24 pcs"
                value={form.nameEn}
                onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">الاسم الفرنسي (اختياري)</label>
              <input
                type="text"
                dir="ltr"
                placeholder="Bidon 4 L / Carton 24 pcs"
                value={form.nameFr}
                onChange={(e) => setForm({ ...form, nameFr: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              />
            </div>
          </div>

          {/* Smart Auto Factor Calculator */}
          <div
            className="rounded-xl border p-3.5 space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
          >
            <div className="font-extrabold text-[11px] flex items-center justify-between gap-2">
              <span>حاسبة الحجم والوزن ومعامل التحويل التلقائية</span>
              <span className="font-num text-[10px] text-amber-400">
                1 {form.code || 'وحدة'} = {fmtNum(parseNum(form.factorToBase, 1), 3)}{' '}
                {DIM_LABELS[form.dimension].baseAr}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-[10.5px] font-bold block mb-1">
                  {form.category === 'carton' ? 'عدد القطع / العبوات' : 'المقاس / الكمية'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  disabled={Boolean(form.id && !form.isCustom)}
                  value={form.quickQty}
                  onChange={(e) => applyQuickCalc(e.target.value, form.quickBase)}
                  className="bravo-input font-num w-full px-3 py-1.5"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-bold block mb-1">وحدة القياس المرجعية</label>
                <BravoSelect
                  value={form.quickBase}
                  disabled={Boolean(form.id && !form.isCustom)}
                  onChange={(e) => applyQuickCalc(form.quickQty, e.target.value as UnitFormState['quickBase'])}
                  className="bravo-input w-full px-3 py-1.5 text-xs"
                >
                  {(Object.keys(QUICK_BASE_MULTIPLIER) as UnitFormState['quickBase'][]).map((k) => (
                    <option key={k} value={k}>
                      {QUICK_BASE_MULTIPLIER[k].labelAr}
                    </option>
                  ))}
                </BravoSelect>
              </div>
              <div>
                <label className="text-[10.5px] font-bold block mb-1">
                  العبوة الداخلية (للكراتين/الباليتات)
                </label>
                <BravoSelect
                  value={form.innerUnitCode}
                  onChange={(e) => applyQuickCalc(form.quickQty, form.quickBase, e.target.value)}
                  className="bravo-input w-full px-3 py-1.5 text-xs"
                  searchable
                >
                  <option value="">— بدون (قطعة عامة) —</option>
                  {units
                    .filter((u) => u.code !== form.code)
                    .map((u) => (
                      <option key={u.code} value={u.code}>
                        {fmtUnit(u.code)}
                      </option>
                    ))}
                </BravoSelect>
              </div>
            </div>
          </div>

          {/* Physical Specs & Default Packaging Cost */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">الوزن الصافي (جم)</label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="مثال: 500 أو 4000"
                value={form.netWeightG}
                onChange={(e) => setForm({ ...form, netWeightG: e.target.value })}
                className="bravo-input font-num w-full px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">السعة / الحجم (مل)</label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="مثال: 100 أو 4000"
                value={form.netVolumeMl}
                onChange={(e) => setForm({ ...form, netVolumeMl: e.target.value })}
                className="bravo-input font-num w-full px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">عدد القطع بالكرتونة</label>
              <input
                type="number"
                step="1"
                min="0"
                placeholder="مثال: 12 أو 24"
                value={form.unitsPerPack}
                onChange={(e) => setForm({ ...form, unitsPerPack: e.target.value })}
                className="bravo-input font-num w-full px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">وزن الفارغ Tare (جم)</label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="وزن الزجاجة/الكرتونة فارغة"
                value={form.tareWeightG}
                onChange={(e) => setForm({ ...form, tareWeightG: e.target.value })}
                className="bravo-input font-num w-full px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">الأبعاد (طول×عرض×ارتفاع)</label>
              <input
                type="text"
                placeholder="مثال: 46×32×28 سم"
                value={form.dimensionsCm}
                onChange={(e) => setForm({ ...form, dimensionsCm: e.target.value })}
                className="bravo-input w-full px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">
                التكلفة الافتراضية ({activeCurrency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="تُستخدم في حاسبة التكاليف"
                value={form.defaultCost}
                onChange={(e) => setForm({ ...form, defaultCost: e.target.value })}
                className="bravo-input font-num w-full px-3 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="font-bold block mb-1">ملاحظات الخامة / المواصفة</label>
              <input
                type="text"
                placeholder="مثال: HDPE مقوى مقاوم للأحماض · غطاء أمان · كرتون 5 طبقات"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="bravo-input w-full px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">
                معامل التحويل الأساسي ({DIM_LABELS[form.dimension].baseCode})
              </label>
              <input
                type="number"
                step="any"
                min="0.000001"
                required
                disabled={Boolean(form.id && !form.isCustom)}
                value={form.factorToBase}
                onChange={(e) => setForm({ ...form, factorToBase: e.target.value })}
                className="bravo-input font-num w-full px-3 py-1.5 disabled:opacity-60"
              />
            </div>
          </div>

          {grossPreviewG > 0 && (
            <div
              className="rounded-xl border px-3 py-2 text-[11px] flex flex-wrap items-center gap-3"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <span>
                الوزن الصافي: <strong className="font-num">{formatWeightCompact(parseNum(form.netWeightG, 0), fmtNum)}</strong>
              </span>
              {form.tareWeightG.trim() && (
                <span>
                  الفارغ: <strong className="font-num">{formatWeightCompact(parseNum(form.tareWeightG, 0), fmtNum)}</strong>
                </span>
              )}
              <span className="text-emerald-400 font-extrabold">
                الوزن القائم (Gross): <span className="font-num">{formatWeightCompact(grossPreviewG, fmtNum)}</span>
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-2 font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2 font-extrabold"
            >
              {saving ? 'جاري الحفظ...' : form.id ? 'حفظ التعديلات وتعميمها' : 'إضافة وتفعيل في كل البرنامج'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
