'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  Plus,
  Printer,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BUILTIN_UNITS,
  INDUSTRIAL_DEPARTMENTS,
  UNIT_QUICK_TEMPLATES,
  type CostingEngineInput,
  type CostingEngineOutput,
  type FormulationQualityTier,
  type IndustrialDepartmentCode,
  type UnitDefinition,
} from '@bravo/core/client';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildCostingSheetBundle, deptLabel } from '@/lib/document-templates';
import { downloadXlsxFile } from '@/lib/print-engine';
import { WORLD_MAP, getWorldTitle, type IndustrialWorld } from '@/lib/worlds';
import { getCurrencyShortLabel } from '@/lib/currency-meta';
import {
  BravoSelect,
  type BravoSelectOption,
  ConfirmDeleteModal,
  FullFrameImage,
  Modal,
  QualityTierBadge,
  QualityTierSelector,
  QuickEditModal,
  RowActionButtons,
  SectionHeader,
} from '../ui';
import { buildAllMeasurementUnits, toBravoUnitOptions, unitToKg } from '@/lib/unit-options';

// ==================== TYPES ====================
type TabId = 'formula' | 'ingredients' | 'operating' | 'pricing' | 'summary' | 'analytics' | 'scenarios';
type OrderUnit = string;
type CustomOpMode = 'per_order' | 'per_unit' | 'per_carton' | 'per_kg' | 'per_liter' | 'pct_raw';
type SalePriceUnit = string;

interface CatalogUnit {
  code: string;
  nameAr: string;
  shortAr: string;
  dimension: UnitDefinition['dimension'];
  category: 'measure' | 'container' | 'carton';
  factorToBase: number;
  netWeightG: number | null;
  netVolumeMl: number | null;
  unitsPerPack: number | null;
  defaultCost: number | null;
  isCustom?: boolean;
}

interface FormulaRef {
  id: string;
  code: string;
  name_ar: string;
  name_en?: string;
  department?: string;
  subcategory?: string;
  quality_tier?: string;
  image_url?: string;
  base_batch_size_kg?: string;
  status?: string;
  description?: string;
  cost_per_kg?: string;
}

interface RawInvItem {
  id: string;
  code: string;
  name_ar: string;
  avg_cost: string;
  uom_code: string;
  item_type: string;
  department?: string | null;
}

interface IngRow {
  id: string;
  itemId?: string;
  name: string;
  percentage: number;
  pricePerKg: number;
  priceUnit?: string;
}

interface CustomOpItem {
  id: string;
  name: string;
  amount: number;
  mode: CustomOpMode;
}

interface OperatingCostsState {
  // Factory utilities & production (per order)
  electricity: number;
  water: number;
  labor: number;
  filling: number;
  depreciation: number;
  rentAdmin: number;
  shippingMarketing: number;
  otherOrder: number;
  // Packaging & wrapping (per unit + carton)
  bottlePerUnit: number;
  capPerUnit: number;
  labelPerUnit: number;
  shrinkBoxPerUnit: number;
  unitsPerCarton: number;
  cartonCost: number;
  // Waste & tax (%)
  wastePct: number;
  taxPct: number;
  // Extra custom lines
  customItems: CustomOpItem[];
}

interface SavedScenario {
  id: string;
  name: string;
  department?: string | null;
  input: CostingEngineInput;
  result: CostingEngineOutput;
  createdAt: string;
}

// ==================== CONSTANTS & HELPERS ====================
const STATUS_OPTIONS = [
  { value: 'draft', label: 'مسودة' },
  { value: 'review', label: 'قيد المراجعة' },
  { value: 'approved', label: 'معتمدة' },
  { value: 'archived', label: 'مؤرشفة' },
];

const BATCH_PRESETS = [5, 10, 25, 50, 100, 250, 500, 1000];
const UNIT_PRESETS_G = [30, 50, 100, 200, 250, 500, 1000];
const WASTE_PRESETS = [0, 1, 2, 3, 5];
const TAX_PRESETS = [0, 5, 14, 15];
const MARGIN_SUGGESTIONS = [15, 20, 25, 30, 35, 40, 50, 60];

// Solid, high-contrast section-aware palette
const SOLID_GREEN = 'linear-gradient(135deg, #059669 0%, #047857 100%)';
const SOLID_GREEN_DEEP = '#047857';
const SOLID_GREEN_CARD = '#065f46';
const SOLID_RED = 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)';
const SOLID_RED_DEEP = '#991b1b';
const SOLID_RED_CARD = '#7f1d1d';
const SOLID_AMBER = 'linear-gradient(135deg, #d97706 0%, #b45309 100%)';
const SOLID_AMBER_DEEP = '#b45309';
const SOLID_SKY = 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)';
const SOLID_SKY_DEEP = '#0369a1';
const SOLID_TEAL = 'linear-gradient(135deg, #0f766e 0%, #115e59 100%)';
const SOLID_TEAL_DEEP = '#115e59';
const SOLID_SLATE = 'linear-gradient(135deg, #334155 0%, #1e293b 100%)';
const SOLID_SLATE_DEEP = '#1e293b';
const ACCENT = 'var(--accent)';
const ACCENT_DEEP = 'var(--accent-deep)';
const ACCENT_GRAD = 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)';

const EMPTY_OP: OperatingCostsState = {
  electricity: 0,
  water: 0,
  labor: 0,
  filling: 0,
  depreciation: 0,
  rentAdmin: 0,
  shippingMarketing: 0,
  otherOrder: 0,
  bottlePerUnit: 0,
  capPerUnit: 0,
  labelPerUnit: 0,
  shrinkBoxPerUnit: 0,
  unitsPerCarton: 12,
  cartonCost: 0,
  wastePct: 0,
  taxPct: 0,
  customItems: [],
};

const SHORT_UNIT_LABELS: Record<string, string> = {
  mg: 'مجم',
  g: 'جم',
  kg: 'كجم',
  ton: 'طن',
  oz: 'أونصة',
  lb: 'رطل',
  ml: 'مل',
  cm3: 'سم³',
  l: 'لتر',
  fl_oz: 'أونصة س',
  gal: 'جالون',
  m3: 'م³',
  pcs: 'قطعة',
  pack: 'عبوة',
  bottle: 'زجاجة',
  jar: 'برطمان',
  tube: 'أنبوبة',
  ampoule: 'أمبول',
  jerrycan: 'جركن',
  bag: 'كيس',
  sack: 'شيكارة',
  box: 'علبة',
  drum: 'برميل',
  ibc: 'تانك IBC',
  dozen: 'دستة',
  shrink: 'شرنك',
  carton: 'كرتونة',
  pallet: 'باليتة',
};

const NON_WEIGHT_UNIT_CODES = new Set(['mm', 'cm', 'm', 'km', 'in', 'ft', 'yd', 'roll', 'cm2', 'm2', 'mm2', 'sqft']);

const UNIT_PRIORITY_ORDER: Record<string, number> = {
  kg: 1,
  g: 2,
  ton: 3,
  mg: 4,
  l: 5,
  ml: 6,
  oz: 7,
  lb: 8,
  fl_oz: 9,
  gal: 10,
  cm3: 11,
  m3: 12,
  pcs: 13,
  pack: 14,
  bottle: 15,
  jar: 16,
  tube: 17,
  ampoule: 18,
  jerrycan: 19,
  bag: 20,
  sack: 21,
  box: 22,
  drum: 23,
  ibc: 24,
  dozen: 25,
  shrink: 26,
  carton: 27,
  pallet: 28,
};

const DIM_GROUP_AR: Record<string, string> = {
  mass: 'وزن',
  volume: 'حجم',
  count: 'تعبئة / عدد',
};

function normalizeUnitCode(code: string | null | undefined, fallback = 'kg'): string {
  const low = String(code || '').trim().toLowerCase();
  if (!low) return fallback;
  if (low === 'liter' || low === 'litre' || low === 'lt') return 'l';
  if (low === 'gm' || low === 'gram' || low === 'gr') return 'g';
  if (low === 'kilogram' || low === 'kilo') return 'kg';
  if (low === 'pc' || low === 'piece' || low === 'unit' || low === 'ea') return 'pcs';
  if (low === 't' || low === 'mt' || low === 'tonne') return 'ton';
  if (low === 'ctn') return 'carton';
  if (low === 'btl') return 'bottle';
  return low;
}

function makeUid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function formatUnitHint(u: CatalogUnit): string {
  const parts: string[] = [];
  if (u.category === 'container') parts.push('عبوة');
  else if (u.category === 'carton') parts.push('تغليف جماعي');
  else parts.push(DIM_GROUP_AR[u.dimension] || 'وحدة');

  if (u.netWeightG && u.netWeightG > 0 && u.category !== 'measure') {
    parts.push(u.netWeightG >= 1000 ? `${+(u.netWeightG / 1000).toFixed(2)} كجم` : `${u.netWeightG} جم`);
  } else if (u.netVolumeMl && u.netVolumeMl > 0 && u.category !== 'measure') {
    parts.push(u.netVolumeMl >= 1000 ? `${+(u.netVolumeMl / 1000).toFixed(2)} لتر` : `${u.netVolumeMl} مل`);
  } else if (u.dimension === 'mass' && u.code !== 'g') {
    parts.push(u.factorToBase >= 1000 ? `${+(u.factorToBase / 1000).toFixed(3)} كجم` : `${u.factorToBase} جم`);
  } else if (u.dimension === 'volume' && u.code !== 'ml' && u.code !== 'cm3') {
    parts.push(u.factorToBase >= 1000 ? `${+(u.factorToBase / 1000).toFixed(3)} لتر` : `${u.factorToBase} مل`);
  } else if (u.unitsPerPack && u.unitsPerPack > 1) {
    parts.push(`${u.unitsPerPack} قطعة`);
  }
  return parts.join(' · ');
}

function unitToGrams(
  u: CatalogUnit | undefined,
  densityGPerMl: number,
  singleItemGrams: number,
  unitsPerCarton: number
): number | null {
  if (!u) return 1000;
  const dens = densityGPerMl > 0 ? densityGPerMl : 1;
  // Containers / cartons with explicit net weight or volume take precedence
  if (u.category !== 'measure') {
    if (u.netWeightG && u.netWeightG > 0) return u.netWeightG;
    if (u.netVolumeMl && u.netVolumeMl > 0) return u.netVolumeMl * dens;
  }
  if (u.dimension === 'mass') return u.factorToBase > 0 ? u.factorToBase : 1000;
  if (u.dimension === 'volume') return (u.factorToBase > 0 ? u.factorToBase : 1000) * dens;
  if (u.dimension === 'count') {
    const baseItemG = singleItemGrams > 0 ? singleItemGrams : 0;
    if (baseItemG <= 0) return null;
    if (u.code === 'carton') return unitsPerCarton * baseItemG;
    if (u.code === 'pallet') return unitsPerCarton * 40 * baseItemG;
    const cnt = u.unitsPerPack && u.unitsPerPack > 0 ? u.unitsPerPack : u.factorToBase > 0 ? u.factorToBase : 1;
    return cnt * baseItemG;
  }
  return null;
}

function getExampleForWorld(world: IndustrialWorld | null | undefined) {
  if (world === 'detergents') {
    return {
      name: 'سائل غسيل أطباق بالليمون المركز',
      code: 'FM-DET-101',
      section: 'سائل الأطباق',
      description: 'تركيبة عالية الرغوة وفعالة لإزالة الدهون بعطر الليمون الطبيعي',
      status: 'approved',
      qualityTier: 'medium' as FormulationQualityTier,
      orderUnit: 'kg' as OrderUnit,
      unitMeasureCode: 'g',
      productUnitCode: 'bottle',
      packUnitCode: 'ctn_12',
      density: 1.03,
      orderSize: 100,
      unitWeightG: 1000,
      sellingPrice: 65,
      ingredients: [
        { id: makeUid(), name: 'ماء منزوع الأيونات RO', percentage: 73, pricePerKg: 1.5, priceUnit: 'l' },
        { id: makeUid(), name: 'سلفونيك أسيد 96% LABSA', percentage: 11.5, pricePerKg: 84, priceUnit: 'kg' },
        { id: makeUid(), name: 'تكسابون SLES 70%', percentage: 9, pricePerKg: 92, priceUnit: 'kg' },
        { id: makeUid(), name: 'بيتايين معزز رغوة', percentage: 3, pricePerKg: 78, priceUnit: 'kg' },
        { id: makeUid(), name: 'صودا كاوية 99%', percentage: 1.5, pricePerKg: 48, priceUnit: 'kg' },
        { id: makeUid(), name: 'ملح صناعي', percentage: 1.2, pricePerKg: 6, priceUnit: 'kg' },
        { id: makeUid(), name: 'عطر ليمون مركز', percentage: 0.6, pricePerKg: 420, priceUnit: 'kg' },
        { id: makeUid(), name: 'مادة حافظة', percentage: 0.2, pricePerKg: 295, priceUnit: 'kg' },
      ],
      op: {
        ...EMPTY_OP,
        electricity: 280,
        water: 90,
        labor: 600,
        filling: 300,
        depreciation: 150,
        rentAdmin: 120,
        shippingMarketing: 180,
        bottlePerUnit: 5.5,
        capPerUnit: 1.5,
        labelPerUnit: 1.8,
        shrinkBoxPerUnit: 0.7,
        unitsPerCarton: 12,
        cartonCost: 14,
        wastePct: 2,
        taxPct: 0,
        customItems: [],
      } satisfies OperatingCostsState,
    };
  }
  if (world === 'cosmetics') {
    return {
      name: 'سيروم فيتامين سي والهيالورونيك',
      code: 'FM-COS-201',
      section: 'السيروم والأمبولات',
      description: 'سيروم إشراقة وترطيب عميق بفيتامين سي النقي وحمض الهيالورونيك',
      status: 'approved',
      qualityTier: 'medium' as FormulationQualityTier,
      orderUnit: 'kg' as OrderUnit,
      unitMeasureCode: 'ml',
      productUnitCode: 'bottle',
      packUnitCode: 'ctn_24',
      density: 1.0,
      orderSize: 10,
      unitWeightG: 50,
      sellingPrice: 95,
      ingredients: [
        { id: makeUid(), name: 'ماء مقطر معقم', percentage: 75, pricePerKg: 5, priceUnit: 'l' },
        { id: makeUid(), name: 'فيتامين سي مستقر', percentage: 12, pricePerKg: 4200, priceUnit: 'kg' },
        { id: makeUid(), name: 'حمض هيالورونيك 1%', percentage: 10, pricePerKg: 1450, priceUnit: 'kg' },
        { id: makeUid(), name: 'جلسرين نباتي + حافظ', percentage: 3, pricePerKg: 900, priceUnit: 'kg' },
      ],
      op: {
        ...EMPTY_OP,
        electricity: 220,
        water: 60,
        labor: 800,
        filling: 400,
        depreciation: 200,
        rentAdmin: 150,
        shippingMarketing: 350,
        bottlePerUnit: 12,
        capPerUnit: 4.5,
        labelPerUnit: 2.5,
        shrinkBoxPerUnit: 4,
        unitsPerCarton: 24,
        cartonCost: 18,
        wastePct: 2,
        taxPct: 0,
        customItems: [],
      } satisfies OperatingCostsState,
    };
  }
  return {
    name: 'عطر الورد الدمشقي أو دو بارفان',
    code: 'FM-PER-301',
    section: 'عطور شرقية وعود',
    description: 'ثبات عالٍ بمزيج الورد الدمشقي الطبيعي والمسك الأبيض النقي',
    status: 'approved',
    qualityTier: 'vip' as FormulationQualityTier,
    orderUnit: 'l' as OrderUnit,
    unitMeasureCode: 'ml',
    productUnitCode: 'bottle',
    packUnitCode: 'ctn_24',
    density: 0.86,
    orderSize: 10,
    unitWeightG: 50,
    sellingPrice: 120,
    ingredients: [
      { id: makeUid(), name: 'كحول عطري نقي 96%', percentage: 80, pricePerKg: 120, priceUnit: 'l' },
      { id: makeUid(), name: 'زيت الورد الدمشقي المركز', percentage: 15, pricePerKg: 3000, priceUnit: 'kg' },
      { id: makeUid(), name: 'مسك أبيض فاخر', percentage: 3, pricePerKg: 5000, priceUnit: 'kg' },
      { id: makeUid(), name: 'مثبت عطري طبيعي', percentage: 2, pricePerKg: 1500, priceUnit: 'kg' },
    ],
    op: {
      ...EMPTY_OP,
      electricity: 150,
      water: 40,
      labor: 700,
      filling: 350,
      depreciation: 180,
      rentAdmin: 200,
      shippingMarketing: 300,
      bottlePerUnit: 14,
      capPerUnit: 5,
      labelPerUnit: 3,
      shrinkBoxPerUnit: 6,
      unitsPerCarton: 20,
      cartonCost: 22,
      wastePct: 1.5,
      taxPct: 0,
      customItems: [],
    } satisfies OperatingCostsState,
  };
}

// ==================== COMPONENT ====================
export function CostingView() {
  const {
    apiFetch,
    openPrintPreview,
    user,
    locale,
    fmtMoney,
    fmtMoneyText,
    fmtNum,
    fmtUnit,
    activeCurrency,
    currencyDisplayLocale,
    activeUnits,
    openSettingsTab,
    toast,
    tenantSwitchCounter,
    activeWorld,
    visual,
  } = useApp();

  const isLightTheme = visual.theme === 'light_professional';
  const chartTooltipStyle: React.CSSProperties = isLightTheme
    ? {
        background: '#ffffff',
        border: '1.5px solid #94a3b8',
        borderRadius: 12,
        color: '#020617',
        fontSize: 12,
        fontWeight: 700,
        boxShadow: '0 12px 28px -10px rgba(15, 23, 42, 0.2)',
      }
    : {
        background: '#0f172a',
        border: '1px solid #334155',
        borderRadius: 12,
        color: '#ffffff',
        fontSize: 12,
        fontWeight: 700,
      };
  const chartTooltipTextStyle: React.CSSProperties = {
    color: isLightTheme ? '#020617' : '#f8fafc',
    fontWeight: 700,
  };
  const chartGridStroke = isLightTheme ? '#cbd5e1' : '#334155';
  const chartAxisPrimaryFill = isLightTheme ? '#0f172a' : '#cbd5e1';
  const chartAxisMutedFill = isLightTheme ? '#334155' : '#94a3b8';
  const currSym = getCurrencyShortLabel(activeCurrency, currencyDisplayLocale);
  const worldCfg = activeWorld ? WORLD_MAP[activeWorld] : null;
  const defaultImg = worldCfg?.img || '/images/dept-perfumes.jpg?v=4';
  const defaultUnit: OrderUnit = activeWorld === 'perfumes' ? 'l' : 'kg';
  const defaultSmallUnit: string = activeWorld === 'perfumes' ? 'ml' : 'g';
  const defaultSectionLabel = '';
  const deptIconName = activeWorld === 'cosmetics' ? 'cosmetics' : activeWorld === 'detergents' ? 'detergents' : 'perfumes';

  // ==================== FULL UNIFIED UNITS CATALOG (TENANT + BUILTIN + PACKAGING TEMPLATES) ====================
  const unitCatalog = useMemo<CatalogUnit[]>(() => {
    const map = new Map<string, CatalogUnit>();
    const add = (u: CatalogUnit) => {
      const k = normalizeUnitCode(u.code);
      if (!k || map.has(k)) return;
      if (u.dimension === 'length' || u.dimension === 'area' || NON_WEIGHT_UNIT_CODES.has(k)) return;
      map.set(k, { ...u, code: k });
    };
    // 1. Live tenant active units first (custom costs / capacities override defaults)
    for (const u of activeUnits || []) {
      const k = normalizeUnitCode(u.code);
      add({
        code: k,
        nameAr: u.name_ar || u.name_en || u.code,
        shortAr: SHORT_UNIT_LABELS[k] || u.name_ar || u.code,
        dimension: u.dimension,
        category: u.category || 'measure',
        factorToBase: Number(u.factor_to_base) || 1,
        netWeightG: u.net_weight_g != null && Number(u.net_weight_g) > 0 ? Number(u.net_weight_g) : null,
        netVolumeMl: u.net_volume_ml != null && Number(u.net_volume_ml) > 0 ? Number(u.net_volume_ml) : null,
        unitsPerPack: u.units_per_pack != null && Number(u.units_per_pack) > 0 ? Number(u.units_per_pack) : null,
        defaultCost: u.default_cost != null && Number(u.default_cost) > 0 ? Number(u.default_cost) : null,
        isCustom: Boolean(u.is_custom),
      });
    }
    // 2. Full built-in industrial units (mass, volume, containers & packaging — no length/area)
    for (const u of BUILTIN_UNITS) {
      const k = normalizeUnitCode(u.code);
      add({
        code: k,
        nameAr: u.nameAr,
        shortAr: SHORT_UNIT_LABELS[k] || u.nameAr,
        dimension: u.dimension,
        category: u.category || 'measure',
        factorToBase: Number(u.factorToBase) || 1,
        netWeightG: u.netWeightG != null && Number(u.netWeightG) > 0 ? Number(u.netWeightG) : null,
        netVolumeMl: u.netVolumeMl != null && Number(u.netVolumeMl) > 0 ? Number(u.netVolumeMl) : null,
        unitsPerPack: u.unitsPerPack != null && Number(u.unitsPerPack) > 0 ? Number(u.unitsPerPack) : null,
        defaultCost: u.defaultCost != null && Number(u.defaultCost) > 0 ? Number(u.defaultCost) : null,
      });
    }
    // 3. Standard industrial container & carton templates (bottles, jars, jerrycans, drums, cartons, pallets)
    for (const u of UNIT_QUICK_TEMPLATES) {
      const k = normalizeUnitCode(u.code);
      add({
        code: k,
        nameAr: u.nameAr,
        shortAr: u.nameAr,
        dimension: u.dimension,
        category: u.category || 'container',
        factorToBase: Number(u.factorToBase) || 1,
        netWeightG: u.netWeightG != null && Number(u.netWeightG) > 0 ? Number(u.netWeightG) : null,
        netVolumeMl: u.netVolumeMl != null && Number(u.netVolumeMl) > 0 ? Number(u.netVolumeMl) : null,
        unitsPerPack: u.unitsPerPack != null && Number(u.unitsPerPack) > 0 ? Number(u.unitsPerPack) : null,
        defaultCost: u.defaultCost != null && Number(u.defaultCost) > 0 ? Number(u.defaultCost) : null,
      });
    }
    return Array.from(map.values()).sort((a, b) => {
      const pa = UNIT_PRIORITY_ORDER[a.code] ?? (a.category === 'measure' ? 50 : a.category === 'container' ? 70 : 90);
      const pb = UNIT_PRIORITY_ORDER[b.code] ?? (b.category === 'measure' ? 50 : b.category === 'container' ? 70 : 90);
      return pa - pb;
    });
  }, [activeUnits]);

  const unitByCode = useMemo(() => {
    const m = new Map<string, CatalogUnit>();
    for (const u of unitCatalog) m.set(u.code, u);
    return m;
  }, [unitCatalog]);

  const getUnitShort = (code: string | null | undefined): string => {
    const k = normalizeUnitCode(code, 'kg');
    return unitByCode.get(k)?.shortAr || SHORT_UNIT_LABELS[k] || String(code || 'كجم');
  };

  const getUnitFull = (code: string | null | undefined): string => {
    const k = normalizeUnitCode(code, 'kg');
    return unitByCode.get(k)?.nameAr || SHORT_UNIT_LABELS[k] || String(code || 'كيلوجرام');
  };

  // Helper kept concise across component
  const unitAr = (code: string): string => getUnitShort(code);

  // Full searchable dropdown options covering EVERY unit type
  const allUnitOptions = useMemo<BravoSelectOption[]>(
    () =>
      unitCatalog.map((u) => ({
        value: u.code,
        label: u.nameAr,
        hint: formatUnitHint(u),
      })),
    [unitCatalog]
  );

  // Measure units + sized containers for raw material price/unit dropdown
  const ingredientUnitOptions = useMemo<BravoSelectOption[]>(
    () =>
      unitCatalog.map((u) => ({
        value: u.code,
        label: u.shortAr === u.nameAr ? u.nameAr : `${u.nameAr} (${u.shortAr})`,
        hint: formatUnitHint(u),
      })),
    [unitCatalog]
  );

  // Mass & volume units (for single product weight/volume input)
  const itemMeasureUnitOptions = useMemo<BravoSelectOption[]>(
    () =>
      unitCatalog
        .filter((u) => u.category === 'measure' && (u.dimension === 'mass' || u.dimension === 'volume'))
        .map((u) => ({
          value: u.code,
          label: u.nameAr,
          hint: formatUnitHint(u),
        })),
    [unitCatalog]
  );

  // Container / final product unit dropdown (pieces, bottles, jars, jerrycans, bags, drums, cartons, + mass/volume)
  const containerSelectOptions = useMemo<BravoSelectOption[]>(
    () =>
      unitCatalog
        .filter((u) => u.category === 'container' || u.dimension === 'count' || u.code === 'kg' || u.code === 'l' || u.code === 'g' || u.code === 'ml' || u.code === 'ton')
        .map((u) => ({
          value: u.code,
          label: u.nameAr,
          hint: u.defaultCost ? `${formatUnitHint(u)} · ${fmtMoneyText(u.defaultCost)}` : formatUnitHint(u),
        })),
    [unitCatalog, fmtMoneyText]
  );

  // Bulk outer packaging dropdown (cartons, shrinks, dozens, pallets)
  const packSelectOptions = useMemo<BravoSelectOption[]>(
    () =>
      unitCatalog
        .filter((u) => u.category === 'carton')
        .map((u) => ({
          value: u.code,
          label: u.nameAr,
          hint: u.defaultCost ? `${formatUnitHint(u)} · ${fmtMoneyText(u.defaultCost)}` : formatUnitHint(u),
        })),
    [unitCatalog, fmtMoneyText]
  );

  // ==================== REFERENCE DATA ====================
  const [formulas, setFormulas] = useState<FormulaRef[]>([]);
  const [deptCategories, setDeptCategories] = useState<
    Array<{ code: string; department: string; name_ar: string; name_en?: string; is_custom?: boolean }>
  >([]);
  const [rawInventory, setRawInventory] = useState<RawInvItem[]>([]);
  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [saving, setSaving] = useState(false);
  const [syncingPrices, setSyncingPrices] = useState(false);

  // Modals for import & scenarios edit/delete
  const [importOpen, setImportOpen] = useState(false);
  const [importSearch, setImportSearch] = useState('');
  const [editScen, setEditScen] = useState<SavedScenario | null>(null);
  const [delScen, setDelScen] = useState<SavedScenario | null>(null);

  // ==================== OPEN FREE-NAVIGATION TABS ====================
  const [activeTab, setActiveTab] = useState<TabId>('formula');

  // ==================== TAB 1: FORMULA & DATA ====================
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [sectionLabel, setSectionLabel] = useState(defaultSectionLabel);
  const [status, setStatus] = useState('draft');
  const [description, setDescription] = useState('');
  const [qualityTier, setQualityTier] = useState<FormulationQualityTier>('medium');
  const [imageUrl, setImageUrl] = useState(defaultImg);
  const [customImageName, setCustomImageName] = useState('');
  const [importedFormulaId, setImportedFormulaId] = useState<string | null>(null);
  const [importedBadge, setImportedBadge] = useState<{ name: string; code: string; section: string } | null>(null);

  // ==================== TAB 2: INGREDIENTS ====================
  const [ingredients, setIngredients] = useState<IngRow[]>(() => [
    { id: makeUid(), name: '', percentage: 0, pricePerKg: 0, priceUnit: defaultUnit },
  ]);

  // ==================== TAB 3: OPERATING COSTS & WASTE ====================
  const [op, setOp] = useState<OperatingCostsState>({ ...EMPTY_OP, customItems: [] });
  const [productUnitCode, setProductUnitCode] = useState<string>('pcs');
  const [packUnitCode, setPackUnitCode] = useState<string>('carton');

  // ==================== TAB 4: ORDER SIZE, UNITS & PRICING ====================
  const [orderUnit, setOrderUnit] = useState<OrderUnit>(defaultUnit);
  const [density, setDensity] = useState<number>(1);
  const [orderSize, setOrderSize] = useState<number>(0);
  const [unitWeightG, setUnitWeightG] = useState<number>(0);
  const [unitMeasureCode, setUnitMeasureCode] = useState<string>(defaultSmallUnit);
  const [countMode, setCountMode] = useState<'auto' | 'manual'>('auto');
  const [manualUnits, setManualUnits] = useState<number>(0);
  const [sellingPrice, setSellingPrice] = useState<number>(0);
  const [salePriceUnit, setSalePriceUnit] = useState<SalePriceUnit>('unit');

  // Smart target profit helpers (both % and money amount!)
  const [pctMode, setPctMode] = useState<'margin' | 'markup'>('margin');
  const [targetPct, setTargetPct] = useState<number>(30);
  const [amountScope, setAmountScope] = useState<'order' | 'unit'>('order');
  const [targetMoney, setTargetMoney] = useState<number>(0);

  // Strict single-department isolation sequence guard (prevents stale cross-department responses)
  const loadSeqRef = useRef(0);

  // Load reference lists strictly scoped to activeWorld (formulas, categories, inventory raw items, saved scenarios)
  const loadRefs = async () => {
    const seq = ++loadSeqRef.current;
    const expectedWorld = activeWorld;
    try {
      const [fRes, sRes, invRes] = await Promise.all([
        apiFetch<{
          formulations: FormulaRef[];
          categories?: Array<{ code: string; department: string; name_ar: string; name_en?: string; is_custom?: boolean }>;
        }>('/api/v1/formulations'),
        apiFetch<{ scenarios: SavedScenario[] }>('/api/v1/costing'),
        apiFetch<{ items: RawInvItem[] }>('/api/v1/inventory'),
      ]);
      if (seq !== loadSeqRef.current) return;
      setFormulas(
        (fRes.formulations || []).filter((f) => !expectedWorld || !f.department || f.department === expectedWorld)
      );
      setDeptCategories(
        (fRes.categories || []).filter((c) => !expectedWorld || c.department === expectedWorld)
      );
      setScenarios(
        (sRes.scenarios || []).filter((s) => !expectedWorld || !s.department || s.department === expectedWorld)
      );
      setRawInventory(
        (invRes.items || []).filter(
          (i) =>
            ['raw_material', 'oil', 'fragrance', 'chemical'].includes(i.item_type) &&
            (!expectedWorld || !i.department || i.department === expectedWorld)
        )
      );
    } catch {
      // keep working offline cleanly
    }
  };

  useEffect(() => {
    void loadRefs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter, activeWorld]);

  // Strict single-department subcategories dropdown (each department is a completely isolated program)
  const activeDeptCode: IndustrialDepartmentCode =
    activeWorld === 'detergents' || activeWorld === 'cosmetics' || activeWorld === 'perfumes'
      ? activeWorld
      : 'detergents';

  const activeDeptShortAr =
    activeDeptCode === 'perfumes'
      ? 'العطور'
      : activeDeptCode === 'cosmetics'
      ? 'مستحضرات التجميل'
      : 'المنظفات';

  const { subcategoryOptions, resolveSubcategoryLabel } = useMemo(() => {
    const codeToLabel = new Map<string, string>();
    const byName = new Map<string, BravoSelectOption>();
    const deptObj = INDUSTRIAL_DEPARTMENTS[activeDeptCode];

    // Map ONLY this department's built-in subcategories (never leak another department's subcategories)
    for (const sub of deptObj.defaultSubcategories) {
      codeToLabel.set(sub.code.toLowerCase(), sub.nameAr);
    }
    for (const c of deptCategories) {
      if (c.department !== activeDeptCode) continue;
      if (c.code && c.name_ar) codeToLabel.set(c.code.toLowerCase(), c.name_ar);
    }

    const pushOpt = (label: string, hint?: string) => {
      const clean = label.trim();
      if (!clean || byName.has(clean)) return;
      byName.set(clean, hint ? { value: clean, label: clean, hint } : { value: clean, label: clean });
    };

    for (const sub of deptObj.defaultSubcategories) {
      pushOpt(sub.nameAr);
    }
    // Merge ONLY tenant custom subcategories belonging strictly to this department
    for (const c of deptCategories) {
      if (c.department !== activeDeptCode) continue;
      pushOpt(c.name_ar || c.code, c.is_custom ? 'مخصص' : undefined);
    }

    // Preserve any existing imported label belonging to this department
    const cur = sectionLabel.trim();
    if (cur && !byName.has(cur)) {
      const mapped = codeToLabel.get(cur.toLowerCase());
      if (mapped && byName.has(mapped)) {
        // already in list under its Arabic label
      } else {
        byName.set(cur, { value: cur, label: mapped || cur });
      }
    }

    const resolve = (raw?: string | null): string => {
      const v = String(raw || '').trim();
      if (!v) return '';
      return codeToLabel.get(v.toLowerCase()) || v;
    };

    return {
      subcategoryOptions: Array.from(byName.values()),
      resolveSubcategoryLabel: resolve,
    };
  }, [activeDeptCode, deptCategories, sectionLabel]);

  // Reset cleanly to Tab 1 and immediately purge prior department data when switching active department world
  const prevWorldRef = useRef<IndustrialWorld | null | undefined>(undefined);
  useEffect(() => {
    if (prevWorldRef.current === undefined) {
      prevWorldRef.current = activeWorld;
      return;
    }
    if (prevWorldRef.current !== activeWorld) {
      prevWorldRef.current = activeWorld;
      const nextImg = (activeWorld ? WORLD_MAP[activeWorld]?.img : null) || '/images/dept-perfumes.jpg?v=4';
      const nextUnit: OrderUnit = activeWorld === 'perfumes' ? 'l' : 'kg';
      const nextSmall = activeWorld === 'perfumes' ? 'ml' : 'g';
      setFormulas([]);
      setDeptCategories([]);
      setScenarios([]);
      setRawInventory([]);
      setActiveTab('formula');
      setName('');
      setCode('');
      setSectionLabel('');
      setStatus('draft');
      setDescription('');
      setQualityTier('medium');
      setImageUrl(nextImg);
      setCustomImageName('');
      setImportedFormulaId(null);
      setImportedBadge(null);
      setIngredients([{ id: makeUid(), name: '', percentage: 0, pricePerKg: 0, priceUnit: nextUnit }]);
      setOp({ ...EMPTY_OP, customItems: [] });
      setProductUnitCode('pcs');
      setPackUnitCode('carton');
      setOrderUnit(nextUnit);
      setDensity(1);
      setOrderSize(0);
      setUnitWeightG(0);
      setUnitMeasureCode(nextSmall);
      setCountMode('auto');
      setManualUnits(0);
      setSellingPrice(0);
      setSalePriceUnit('unit');
      setTargetPct(30);
      setTargetMoney(0);
    }
  }, [activeWorld]);

  // ==================== REAL-TIME UNIFIED COSTING ENGINE (FULL MULTI-UNIT) ====================
  const safeDensity = Math.max(0.05, Number(density) || 1);
  const safeOrderSize = Math.max(0, Number(orderSize) || 0);
  const safeUnitWeightInput = Math.max(0, Number(unitWeightG) || 0);
  const wastePct = Math.min(90, Math.max(0, Number(op.wastePct) || 0));
  const taxPct = Math.min(100, Math.max(0, Number(op.taxPct) || 0));
  const unitsPerCarton = Math.max(1, Math.round(Number(op.unitsPerCarton) || 1));

  const orderUnitObj = unitByCode.get(normalizeUnitCode(orderUnit, 'kg'));
  const itemMeasureObj = unitByCode.get(normalizeUnitCode(unitMeasureCode, 'g'));
  const productUnitLabel = getUnitShort(productUnitCode);
  const packUnitLabel = getUnitShort(packUnitCode);
  const itemMeasureLabel = getUnitShort(unitMeasureCode);

  // Single finished unit weight converted to grams (using density for volume units)
  const unitWeightGramsEquiv = useMemo(() => {
    if (safeUnitWeightInput <= 0) return 0;
    const u = itemMeasureObj;
    if (!u) return safeUnitWeightInput;
    if (u.dimension === 'mass') return safeUnitWeightInput * u.factorToBase;
    if (u.dimension === 'volume') return safeUnitWeightInput * u.factorToBase * safeDensity;
    return safeUnitWeightInput;
  }, [safeUnitWeightInput, itemMeasureObj, safeDensity]);

  const safeUnitWeightG = unitWeightGramsEquiv;

  // Order total converted to grams, kg & liters regardless of selected order unit (ton, kg, g, mg, lb, oz, l, ml, gal, m3, pcs, bottle, carton, drum, sack, pallet...)
  const totalOrderGrams = useMemo(() => {
    if (safeOrderSize <= 0) return 0;
    const perUnitG = unitToGrams(orderUnitObj, safeDensity, unitWeightGramsEquiv, unitsPerCarton);
    if (perUnitG && perUnitG > 0) return safeOrderSize * perUnitG;
    // Fallback if order unit is count-based without an item weight yet
    return 0;
  }, [safeOrderSize, orderUnitObj, safeDensity, unitWeightGramsEquiv, unitsPerCarton]);

  const totalOrderKg = totalOrderGrams / 1000;
  const totalOrderLiters = totalOrderGrams / (1000 * safeDensity);
  const previewBatchSize = safeOrderSize > 0 ? safeOrderSize : 0;

  // Base unit grams for "cost per 1 <orderUnit>" display inside Tab 2
  const baseOrderUnitGrams = useMemo(() => {
    const g = unitToGrams(orderUnitObj, safeDensity, unitWeightGramsEquiv > 0 ? unitWeightGramsEquiv : 1000, unitsPerCarton);
    return g && g > 0 ? g : 1000;
  }, [orderUnitObj, safeDensity, unitWeightGramsEquiv, unitsPerCarton]);

  // Direct count when order unit itself is a pure count / carton / pallet without fixed bulk weight
  const directOrderCount = useMemo(() => {
    if (safeOrderSize <= 0 || !orderUnitObj) return 0;
    const hasExplicitNet =
      orderUnitObj.category !== 'measure' &&
      ((orderUnitObj.netWeightG && orderUnitObj.netWeightG > 0) ||
        (orderUnitObj.netVolumeMl && orderUnitObj.netVolumeMl > 0));
    if (orderUnitObj.dimension === 'count' && !hasExplicitNet) {
      if (orderUnitObj.code === 'carton') return Math.floor(safeOrderSize * unitsPerCarton);
      if (orderUnitObj.code === 'pallet') return Math.floor(safeOrderSize * unitsPerCarton * 40);
      const cnt = orderUnitObj.unitsPerPack && orderUnitObj.unitsPerPack > 0 ? orderUnitObj.unitsPerPack : orderUnitObj.factorToBase;
      return Math.floor(safeOrderSize * cnt);
    }
    return 0;
  }, [safeOrderSize, orderUnitObj, unitsPerCarton]);

  // Units calculation
  const theoreticalUnits =
    directOrderCount > 0
      ? directOrderCount
      : totalOrderGrams > 0 && unitWeightGramsEquiv > 0
        ? Math.floor(totalOrderGrams / unitWeightGramsEquiv + 1e-9)
        : 0;
  const wasteUnits =
    countMode === 'auto' && theoreticalUnits > 0
      ? Math.floor((theoreticalUnits * wastePct) / 100)
      : 0;
  const autoNetUnits =
    theoreticalUnits > 0 ? Math.max(1, theoreticalUnits - wasteUnits) : 0;
  const netUnits =
    countMode === 'auto' ? autoNetUnits : Math.max(0, Math.round(Number(manualUnits) || 0));
  const safeDivUnits = Math.max(1, netUnits);
  const cartonsCount = netUnits > 0 ? Math.ceil(netUnits / unitsPerCarton) : 0;

  // Ingredients calculation (each row converted from its own priceUnit to per-kg & per-orderUnit automatically!)
  const ingCalc = useMemo(() => {
    const baseKg = baseOrderUnitGrams / 1000;
    const rows = ingredients.map((row) => {
      const pct = Math.max(0, Number(row.percentage) || 0);
      const rawPrice = Math.max(0, Number(row.pricePerKg) || 0);
      const pCode = normalizeUnitCode(row.priceUnit || orderUnit, 'kg');
      const pObj = unitByCode.get(pCode);
      const pGrams = unitToGrams(
        pObj,
        safeDensity,
        unitWeightGramsEquiv > 0 ? unitWeightGramsEquiv : 1000,
        unitsPerCarton
      );
      // Price normalized to 1 kg equivalent
      const priceEquivPerKg = pGrams && pGrams > 0 ? (rawPrice * 1000) / pGrams : rawPrice;
      const qtyKgPerBase = (baseKg * pct) / 100;
      const costPerBaseUnit = qtyKgPerBase * priceEquivPerKg;
      const qtyForOrderKg = (totalOrderKg * pct) / 100;
      const qtyForOrderInUnit = (previewBatchSize * pct) / 100;
      const costForOrder = qtyForOrderKg * priceEquivPerKg;
      return {
        ...row,
        priceUnit: pCode,
        pct,
        price: rawPrice,
        priceEquivPerKg,
        costPerBaseUnit,
        qtyForOrderKg,
        qtyForOrder: qtyForOrderInUnit,
        costForOrder,
      };
    });
    const totalPct = rows.reduce((a, r) => a + r.pct, 0);
    const rawCostPerOrderUnit = rows.reduce((a, r) => a + r.costPerBaseUnit, 0);
    const rawCostPerKg = rows.reduce((a, r) => a + (r.pct / 100) * r.priceEquivPerKg, 0);
    const totalRawCost = rows.reduce((a, r) => a + r.costForOrder, 0);
    return { rows, totalPct, rawCostPerKg, rawCostPerOrderUnit, totalRawCost };
  }, [ingredients, orderUnit, unitByCode, safeDensity, unitWeightGramsEquiv, unitsPerCarton, baseOrderUnitGrams, totalOrderKg, previewBatchSize]);

  const isPctBalanced = Math.abs(ingCalc.totalPct - 100) <= 0.05;
  const allIngsValid =
    ingCalc.rows.length > 0 &&
    ingCalc.rows.every((r) => r.name.trim().length > 0 && r.pct > 0);

  // Operating, packaging, wrapping, waste & tax calculation
  const opCalc = useMemo(() => {
    const electricity = Math.max(0, Number(op.electricity) || 0);
    const water = Math.max(0, Number(op.water) || 0);
    const labor = Math.max(0, Number(op.labor) || 0);
    const filling = Math.max(0, Number(op.filling) || 0);
    const depreciation = Math.max(0, Number(op.depreciation) || 0);
    const rentAdmin = Math.max(0, Number(op.rentAdmin) || 0);
    const shippingMarketing = Math.max(0, Number(op.shippingMarketing) || 0);
    const otherOrder = Math.max(0, Number(op.otherOrder) || 0);

    const factoryTotal =
      electricity +
      water +
      labor +
      filling +
      depreciation +
      rentAdmin +
      shippingMarketing +
      otherOrder;

    const bottlePerUnit = Math.max(0, Number(op.bottlePerUnit) || 0);
    const capPerUnit = Math.max(0, Number(op.capPerUnit) || 0);
    const labelPerUnit = Math.max(0, Number(op.labelPerUnit) || 0);
    const shrinkBoxPerUnit = Math.max(0, Number(op.shrinkBoxPerUnit) || 0);
    const packPerUnit = bottlePerUnit + capPerUnit + labelPerUnit + shrinkBoxPerUnit;

    const bottlesTotal = bottlePerUnit * netUnits;
    const capsTotal = capPerUnit * netUnits;
    const labelsTotal = labelPerUnit * netUnits;
    const shrinkTotal = shrinkBoxPerUnit * netUnits;
    const packagingTotal = packPerUnit * netUnits;

    const cartonUnitPrice = Math.max(0, Number(op.cartonCost) || 0);
    const cartonsTotal = cartonsCount * cartonUnitPrice;

    const customRows = op.customItems.map((it) => {
      const amt = Math.max(0, Number(it.amount) || 0);
      const total =
        it.mode === 'per_order'
          ? amt
          : it.mode === 'per_unit'
            ? amt * netUnits
            : it.mode === 'per_carton'
              ? amt * cartonsCount
              : it.mode === 'per_kg'
                ? amt * totalOrderKg
                : it.mode === 'per_liter'
                  ? amt * totalOrderLiters
                  : (ingCalc.totalRawCost * amt) / 100;
      return { ...it, computed: total };
    });
    const customTotal = customRows.reduce((a, r) => a + r.computed, 0);

    // Waste value estimate (portion of raw materials lost to waste %)
    const wasteCost = (ingCalc.totalRawCost * wastePct) / 100;

    // Fixed portion (for break-even chart) vs variable portion per unit
    const fixedCosts =
      electricity +
      water +
      labor +
      filling +
      depreciation +
      rentAdmin +
      shippingMarketing +
      otherOrder +
      customRows.filter((r) => r.mode === 'per_order').reduce((a, r) => a + r.computed, 0);

    const totalOperatingAndPack = factoryTotal + packagingTotal + cartonsTotal + customTotal;
    const subtotalBeforeTax = ingCalc.totalRawCost + wasteCost + totalOperatingAndPack;
    const taxAmount = (subtotalBeforeTax * taxPct) / 100;
    const grandTotalCost = subtotalBeforeTax + taxAmount;

    return {
      electricity,
      water,
      labor,
      filling,
      depreciation,
      rentAdmin,
      shippingMarketing,
      otherOrder,
      factoryTotal,
      bottlePerUnit,
      capPerUnit,
      labelPerUnit,
      shrinkBoxPerUnit,
      packPerUnit,
      bottlesTotal,
      capsTotal,
      labelsTotal,
      shrinkTotal,
      packagingTotal,
      cartonUnitPrice,
      cartonsTotal,
      customRows,
      customTotal,
      wasteCost,
      fixedCosts,
      totalOperatingAndPack,
      subtotalBeforeTax,
      taxAmount,
      grandTotalCost,
    };
  }, [op, netUnits, cartonsCount, totalOrderKg, totalOrderLiters, ingCalc.totalRawCost, wastePct, taxPct]);

  // Unit & Order profitability
  const unitCost = netUnits > 0 ? opCalc.grandTotalCost / safeDivUnits : 0;
  const rawCostPerUnit = netUnits > 0 ? ingCalc.totalRawCost / safeDivUnits : 0;
  const opCostPerUnit = netUnits > 0 ? (opCalc.totalOperatingAndPack + opCalc.wasteCost) / safeDivUnits : 0;
  const taxPerUnit = netUnits > 0 ? opCalc.taxAmount / safeDivUnits : 0;
  const costPerKgFull = totalOrderKg > 0 ? opCalc.grandTotalCost / totalOrderKg : ingCalc.rawCostPerKg;
  const costPerOrderUnitFull = safeOrderSize > 0 ? opCalc.grandTotalCost / safeOrderSize : ingCalc.rawCostPerOrderUnit;

  const allSalePriceMeasureUnits = useMemo(
    () => buildAllMeasurementUnits(activeUnits, { scalableOnly: true }),
    [activeUnits]
  );

  // Sale price display factor (allows entering price per piece, carton, dozen, 100g, 100ml, or ANY mass/volume/container unit)
  const salePriceFactor = useMemo(() => {
    if (salePriceUnit === 'unit') return 1;
    if (salePriceUnit === 'carton') return unitsPerCarton;
    if (salePriceUnit === 'dozen') return 12;
    if (salePriceUnit === 'g100') return unitWeightGramsEquiv > 0 ? 100 / unitWeightGramsEquiv : 1;
    if (salePriceUnit === 'ml100') return unitWeightGramsEquiv > 0 ? (100 * safeDensity) / unitWeightGramsEquiv : 1;
    const matched = allSalePriceMeasureUnits.find((u) => u.code === salePriceUnit.toLowerCase());
    if (matched && unitWeightGramsEquiv > 0) {
      const gramsOfOneUnit = unitToKg(1, matched, safeDensity) * 1000;
      return gramsOfOneUnit > 0 ? gramsOfOneUnit / unitWeightGramsEquiv : 1;
    }
    return 1;
  }, [salePriceUnit, unitsPerCarton, unitWeightGramsEquiv, safeDensity, allSalePriceMeasureUnits]);

  const safeSellingPrice = Math.max(0, Number(sellingPrice) || 0);
  const displayedSellingPrice = safeSellingPrice > 0 ? Number((safeSellingPrice * salePriceFactor).toFixed(2)) : 0;
  const totalRevenue = safeSellingPrice * netUnits;
  const netProfit = totalRevenue - opCalc.grandTotalCost;
  const unitProfit = safeSellingPrice - unitCost;
  const marginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
  const markupPct = opCalc.grandTotalCost > 0 ? (netProfit / opCalc.grandTotalCost) * 100 : 0;

  // Break-even units (full recovery: total order cost / selling price)
  const breakEvenUnits =
    safeSellingPrice > 0 && opCalc.grandTotalCost > 0
      ? Math.ceil(opCalc.grandTotalCost / safeSellingPrice)
      : 0;
  const breakEvenPctOfOrder =
    netUnits > 0 && breakEvenUnits > 0 ? Math.min(999, (breakEvenUnits / netUnits) * 100) : 0;

  // Variable cost per unit (for contribution curve)
  const variableTotalCost = Math.max(0, opCalc.grandTotalCost - opCalc.fixedCosts);
  const variableCostPerUnit = netUnits > 0 ? variableTotalCost / safeDivUnits : 0;

  // Smart price calculators (from target % and from target money!)
  const priceFromTargetPct = useMemo(() => {
    if (unitCost <= 0) return 0;
    const p = Math.max(0, Number(targetPct) || 0);
    if (pctMode === 'margin') {
      const clamped = Math.min(95, p);
      return unitCost / (1 - clamped / 100);
    }
    return unitCost * (1 + p / 100);
  }, [unitCost, targetPct, pctMode]);

  const profitFromTargetPctOrder = Math.max(0, (priceFromTargetPct - unitCost) * netUnits);

  const priceFromTargetMoney = useMemo(() => {
    if (unitCost <= 0) return 0;
    const m = Math.max(0, Number(targetMoney) || 0);
    if (amountScope === 'order') {
      return netUnits > 0 ? (opCalc.grandTotalCost + m) / safeDivUnits : 0;
    }
    return unitCost + m;
  }, [unitCost, targetMoney, amountScope, netUnits, opCalc.grandTotalCost, safeDivUnits]);

  const marginFromTargetMoney =
    priceFromTargetMoney > 0
      ? ((priceFromTargetMoney - unitCost) / priceFromTargetMoney) * 100
      : 0;

  // Outcome state for dynamic green/red theming on Tab 5 (Summary)
  const outcome: 'profit' | 'loss' | 'even' =
    netProfit > 0.005 ? 'profit' : netProfit < -0.005 ? 'loss' : 'even';

  const summaryTheme =
    outcome === 'profit'
      ? {
          grad: SOLID_GREEN,
          deep: SOLID_GREEN_DEEP,
          card: SOLID_GREEN_CARD,
          border: '#059669',
          text: isLightTheme ? '#047857' : '#34d399',
          subText: '#d1fae5',
          badgeLabel: 'الطلبية رابحة',
          headline: 'صافي الربح المتوقع على الطلبية',
          unitLabel: 'ربح القطعة الواحدة',
        }
      : outcome === 'loss'
        ? {
            grad: SOLID_RED,
            deep: SOLID_RED_DEEP,
            card: SOLID_RED_CARD,
            border: '#dc2626',
            text: isLightTheme ? '#b91c1c' : '#f87171',
            subText: '#fee2e2',
            badgeLabel: 'تنبيه: الطلبية خاسرة',
            headline: 'صافي الخسارة المتوقعة على الطلبية',
            unitLabel: 'خسارة القطعة الواحدة',
          }
        : {
            grad: SOLID_SLATE,
            deep: SOLID_SLATE_DEEP,
            card: '#0f172a',
            border: '#475569',
            text: isLightTheme ? '#334155' : '#cbd5e1',
            subText: '#e2e8f0',
            badgeLabel: 'نقطة تعادل',
            headline: 'لا ربح ولا خسارة على الطلبية',
            unitLabel: 'صافي القطعة الواحدة',
          };

  // ==================== LIVE COMPLETION INDICATORS (ALL TABS ALWAYS OPEN) ====================
  const step1Valid = name.trim().length > 0;
  const step2Valid = allIngsValid && isPctBalanced && ingCalc.rawCostPerKg > 0;
  const step3Valid = true; // Operating costs are optional (may be 0)
  const hasOperatingEntered =
    opCalc.factoryTotal + opCalc.packPerUnit + opCalc.cartonUnitPrice + opCalc.customTotal + wastePct + taxPct > 0;
  const step4Valid = safeOrderSize > 0 && safeUnitWeightG > 0 && netUnits > 0 && safeSellingPrice > 0;
  const hasCalculatedOutcome = netUnits > 0 && safeSellingPrice > 0 && opCalc.grandTotalCost > 0;
  const isAllReady = step1Valid && step2Valid && step4Valid;

  const step1Done = step1Valid;
  const step2Done = step2Valid;
  const step3Done = hasOperatingEntered;
  const step4Done = step4Valid;

  const completedCount = [step1Done, step2Done, step3Done, step4Done, isAllReady].filter(Boolean).length;

  const goToNextTab = (stepNo: 1 | 2 | 3 | 4) => {
    const nextMap: Record<1 | 2 | 3 | 4, TabId> = {
      1: 'ingredients',
      2: 'operating',
      3: 'pricing',
      4: 'summary',
    };
    setActiveTab(nextMap[stepNo]);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ==================== ACTIONS ====================
  const resetAll = () => {
    setActiveTab('formula');
    setName('');
    setCode('');
    setSectionLabel(defaultSectionLabel);
    setStatus('draft');
    setDescription('');
    setQualityTier('medium');
    setImageUrl(defaultImg);
    setCustomImageName('');
    setImportedFormulaId(null);
    setImportedBadge(null);
    setIngredients([{ id: makeUid(), name: '', percentage: 0, pricePerKg: 0, priceUnit: defaultUnit }]);
    setOp({ ...EMPTY_OP, customItems: [] });
    setProductUnitCode('pcs');
    setPackUnitCode('carton');
    setOrderUnit(defaultUnit);
    setDensity(1);
    setOrderSize(0);
    setUnitWeightG(0);
    setUnitMeasureCode(defaultSmallUnit);
    setCountMode('auto');
    setManualUnits(0);
    setSellingPrice(0);
    setSalePriceUnit('unit');
    setTargetPct(30);
    setTargetMoney(0);
    toast('تم تفريغ الحاسبة لبدء حساب جديد', 'info');
  };

  const loadExample = () => {
    const ex = getExampleForWorld(activeWorld);
    setName(ex.name);
    setCode(ex.code);
    setSectionLabel(ex.section);
    setStatus(ex.status);
    setDescription(ex.description);
    setQualityTier(ex.qualityTier);
    setImageUrl(defaultImg);
    setCustomImageName('');
    setImportedFormulaId(null);
    setImportedBadge(null);
    setIngredients(ex.ingredients);
    setOp(ex.op);
    setProductUnitCode(ex.productUnitCode);
    setPackUnitCode(ex.packUnitCode);
    setOrderUnit(ex.orderUnit);
    setDensity(ex.density);
    setOrderSize(ex.orderSize);
    setUnitWeightG(ex.unitWeightG);
    setUnitMeasureCode(ex.unitMeasureCode);
    setCountMode('auto');
    setManualUnits(0);
    setSellingPrice(ex.sellingPrice);
    setSalePriceUnit('unit');
    setTargetPct(30);
    setTargetMoney(0);
    toast(`تم تعبئة مثال «${ex.name}» — يمكنك التنقل بحرية بين جميع التابات`, 'success');
  };

  const importFormula = async (f: FormulaRef) => {
    try {
      const d = await apiFetch<{
        formula: {
          id: string;
          code: string;
          name_ar: string;
          description?: string;
          department: string;
          subcategory?: string;
          quality_tier?: string;
          image_url?: string;
          status?: string;
          base_batch_size_kg: string;
        };
        ingredients: { item_id: string; item_name_ar: string; percentage: string; live_avg_cost: string }[];
      }>(`/api/v1/formulations/${f.id}`);
      const fm = d.formula;
      const dw = WORLD_MAP[fm.department as IndustrialWorld];
      const u: OrderUnit = fm.department === 'perfumes' ? 'l' : 'kg';
      const sm = fm.department === 'perfumes' ? 'ml' : 'g';
      const batch = Math.max(0.1, Number(fm.base_batch_size_kg) || 10);
      const unitW = fm.department === 'cosmetics' ? 50 : fm.department === 'perfumes' ? 50 : 1000;
      const qt: FormulationQualityTier =
        fm.quality_tier === 'vip' || fm.quality_tier === 'economy' || fm.quality_tier === 'medium'
          ? fm.quality_tier
          : 'medium';
      const sec = resolveSubcategoryLabel(fm.subcategory) || (dw ? getWorldTitle(dw.id, 'ar') : fm.department);

      setName(fm.name_ar);
      setCode(fm.code);
      setSectionLabel(sec);
      setStatus(fm.status || 'approved');
      setDescription(fm.description || '');
      setQualityTier(qt);
      setImageUrl(fm.image_url || dw?.img || defaultImg);
      setCustomImageName('');
      setImportedFormulaId(fm.id);
      setImportedBadge({ name: fm.name_ar, code: fm.code, section: sec });
      setIngredients(
        (d.ingredients || []).map((i) => {
          const invMatch = rawInventory.find((r) => r.id === i.item_id);
          return {
            id: makeUid(),
            itemId: i.item_id,
            name: i.item_name_ar,
            percentage: Number(i.percentage) || 0,
            pricePerKg: Number(i.live_avg_cost) || 0,
            priceUnit: normalizeUnitCode(invMatch?.uom_code, 'kg'),
          };
        })
      );
      setOrderUnit(u);
      setUnitMeasureCode(sm);
      setProductUnitCode(fm.department === 'detergents' || fm.department === 'perfumes' ? 'bottle' : 'pack');
      setOrderSize(batch);
      setUnitWeightG(unitW);
      setCountMode('auto');
      setSellingPrice(0);
      setSalePriceUnit('unit');
      setImportOpen(false);
      toast(`تم استيراد «${fm.name_ar}» بأسعار المخزون الحية — يمكنك التنقل بين جميع التابات`, 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'تعذر استيراد التركيبة', 'error');
    }
  };

  const handleImageUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast('يرجى اختيار ملف صورة صالح (JPG / PNG / WebP)', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast('الحد الأقصى لحجم الصورة 5 ميجابايت', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageUrl(String(reader.result));
      setCustomImageName(file.name);
      toast('تم رفع صورة المنتج بنجاح', 'success');
    };
    reader.readAsDataURL(file);
  };

  // Ingredient CRUD
  const addIng = () =>
    setIngredients((prev) => [
      ...prev,
      { id: makeUid(), name: '', percentage: 0, pricePerKg: 0, priceUnit: normalizeUnitCode(orderUnit, 'kg') },
    ]);

  const updateIng = (id: string, patch: Partial<IngRow>) =>
    setIngredients((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const duplicateIng = (row: IngRow) =>
    setIngredients((prev) => {
      const idx = prev.findIndex((r) => r.id === row.id);
      const copy: IngRow = { ...row, id: makeUid(), name: row.name ? `${row.name} (نسخة)` : '' };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });

  const removeIng = (id: string) =>
    setIngredients((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)));

  const balanceTo100 = () => {
    const sum = ingredients.reduce((a, r) => a + Math.max(0, Number(r.percentage) || 0), 0);
    if (sum <= 0) {
      const eq = Number((100 / Math.max(1, ingredients.length)).toFixed(2));
      setIngredients((prev) =>
        prev.map((r, i) => ({
          ...r,
          percentage: i === 0 ? Number((100 - eq * (prev.length - 1)).toFixed(2)) : eq,
        }))
      );
      toast('تم توزيع النسب بالتساوي إلى 100%', 'success');
      return;
    }
    const scaled = ingredients.map((r) => ({
      ...r,
      percentage: Number(((Math.max(0, Number(r.percentage) || 0) / sum) * 100).toFixed(2)),
    }));
    const newSum = scaled.reduce((a, r) => a + r.percentage, 0);
    const diff = Number((100 - newSum).toFixed(2));
    if (Math.abs(diff) > 0 && scaled.length > 0) {
      let maxIdx = 0;
      scaled.forEach((r, i) => {
        if (r.percentage > scaled[maxIdx].percentage) maxIdx = i;
      });
      scaled[maxIdx].percentage = Number((scaled[maxIdx].percentage + diff).toFixed(2));
    }
    setIngredients(scaled);
    toast('تمت موازنة النسب تلقائياً إلى 100.00%', 'success');
  };

  const syncInventoryPrices = async () => {
    setSyncingPrices(true);
    try {
      const invRes = await apiFetch<{ items: RawInvItem[] }>('/api/v1/inventory');
      const items = invRes.items || [];
      setRawInventory(items.filter((i) => ['raw_material', 'oil', 'fragrance', 'chemical'].includes(i.item_type)));
      let updated = 0;
      setIngredients((prev) =>
        prev.map((row) => {
          const match =
            (row.itemId && items.find((i) => i.id === row.itemId)) ||
            items.find((i) => i.name_ar.trim().toLowerCase() === row.name.trim().toLowerCase());
          if (match && Number(match.avg_cost) > 0) {
            updated += 1;
            return {
              ...row,
              itemId: match.id,
              pricePerKg: Number(match.avg_cost),
              priceUnit: normalizeUnitCode(match.uom_code, row.priceUnit || 'kg'),
            };
          }
          return row;
        })
      );
      toast(
        updated > 0
          ? `تم تحديث أسعار ${fmtNum(updated, 0)} خامة من المخزون الحي`
          : 'لم يتم العثور على خامات مطابقة في المخزون',
        updated > 0 ? 'success' : 'info'
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : 'تعذر مزامنة أسعار المخزون', 'error');
    } finally {
      setSyncingPrices(false);
    }
  };

  // Custom operating line CRUD
  const addCustomOp = () =>
    setOp((prev) => ({
      ...prev,
      customItems: [...prev.customItems, { id: makeUid(), name: '', amount: 0, mode: 'per_order' }],
    }));

  const updateCustomOp = (id: string, patch: Partial<CustomOpItem>) =>
    setOp((prev) => ({
      ...prev,
      customItems: prev.customItems.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));

  const removeCustomOp = (id: string) =>
    setOp((prev) => ({
      ...prev,
      customItems: prev.customItems.filter((it) => it.id !== id),
    }));

  // Build CostingEngineInput payload for saving to /api/v1/costing (normalized to kg / g / unit)
  const buildBackendPayload = (): CostingEngineInput => ({
    scenarioName: `${name.trim() || 'سيناريو تسعير'} — ${safeOrderSize} ${unitAr(orderUnit)}`,
    orderWeightKg: Math.max(0.01, Number((totalOrderKg > 0 ? totalOrderKg : safeOrderSize).toFixed(4))),
    unitWeightGrams: Math.max(0.1, Number((unitWeightGramsEquiv > 0 ? unitWeightGramsEquiv : safeUnitWeightInput).toFixed(4))),
    explicitUnits: countMode === 'manual' ? netUnits : null,
    wastePct,
    ingredients: ingCalc.rows.map((r) => ({
      itemId: r.itemId,
      name: r.name.trim() || 'خامة',
      percentage: r.pct,
      pricePerKg: Number(r.priceEquivPerKg.toFixed(4)),
    })),
    laborCost: opCalc.labor,
    electricityCost: opCalc.electricity,
    waterCost: opCalc.water,
    depreciationCost: opCalc.depreciation,
    fillingCost: opCalc.filling,
    extraExpenses:
      opCalc.rentAdmin + opCalc.shippingMarketing + opCalc.otherOrder + opCalc.customTotal,
    bottleCostPerUnit: opCalc.bottlePerUnit,
    capCostPerUnit: opCalc.capPerUnit,
    labelCostPerUnit: opCalc.labelPerUnit,
    extraPackagingPerUnit: opCalc.shrinkBoxPerUnit,
    unitsPerCarton,
    cartonCost: opCalc.cartonUnitPrice,
    taxPct,
    sellingPricePerUnit: safeSellingPrice,
    desiredMarginPct: Number(marginPct.toFixed(2)) > 0 ? Number(marginPct.toFixed(2)) : targetPct,
  });

  const saveScenario = async () => {
    if (!isAllReady) {
      toast('أدخل اسم التركيبة والخامات (100%) وحجم الطلبية ووزن القطعة وسعر البيع قبل الحفظ', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/v1/costing', {
        method: 'POST',
        body: JSON.stringify({
          ...buildBackendPayload(),
          formulationId: importedFormulaId || null,
          pullLiveInventoryPrices: false,
          saveScenario: true,
        }),
      });
      toast('تم حفظ السيناريو في قائمة المقارنة بنجاح', 'success');
      const sRes = await apiFetch<{ scenarios: SavedScenario[] }>('/api/v1/costing');
      setScenarios(sRes.scenarios || []);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'تعذر حفظ السيناريو', 'error');
    } finally {
      setSaving(false);
    }
  };

  const loadScenario = (s: SavedScenario) => {
    const inp = s.input;
    setName(s.name || inp.scenarioName || 'سيناريو محفوظ');
    setCode('');
    setDescription('');
    setImportedFormulaId(null);
    setImportedBadge(null);
    setIngredients(
      (inp.ingredients || []).length > 0
        ? inp.ingredients.map((r) => ({
            id: makeUid(),
            itemId: r.itemId,
            name: r.name,
            percentage: Number(r.percentage) || 0,
            pricePerKg: Number(r.pricePerKg) || 0,
          }))
        : [{ id: makeUid(), name: '', percentage: 0, pricePerKg: 0 }]
    );
    setOp({
      electricity: Number(inp.electricityCost) || 0,
      water: Number(inp.waterCost) || 0,
      labor: Number(inp.laborCost) || 0,
      filling: Number(inp.fillingCost) || 0,
      depreciation: Number(inp.depreciationCost) || 0,
      rentAdmin: 0,
      shippingMarketing: 0,
      otherOrder: Number(inp.extraExpenses) || 0,
      bottlePerUnit: Number(inp.bottleCostPerUnit) || 0,
      capPerUnit: Number(inp.capCostPerUnit) || 0,
      labelPerUnit: Number(inp.labelCostPerUnit) || 0,
      shrinkBoxPerUnit: Number(inp.extraPackagingPerUnit) || 0,
      unitsPerCarton: Math.max(1, Number(inp.unitsPerCarton) || 12),
      cartonCost: Number(inp.cartonCost) || 0,
      wastePct: Number(inp.wastePct) || 0,
      taxPct: Number(inp.taxPct) || 0,
      customItems: [],
    });
    setOrderUnit('kg');
    setUnitMeasureCode('g');
    setProductUnitCode('pcs');
    setPackUnitCode('carton');
    setDensity(1);
    setOrderSize(Number(inp.orderWeightKg) || 0);
    setUnitWeightG(Number(inp.unitWeightGrams) || 0);
    setSalePriceUnit('unit');
    if (inp.explicitUnits && inp.explicitUnits > 0) {
      setCountMode('manual');
      setManualUnits(inp.explicitUnits);
    } else {
      setCountMode('auto');
      setManualUnits(0);
    }
    setSellingPrice(
      Number(inp.sellingPricePerUnit || s.result?.effectiveSellingPrice || s.result?.suggestedSellingPrice || 0)
    );
    setTargetPct(Number(inp.desiredMarginPct) || 30);
    setActiveTab('summary');
    toast(`تم تحميل السيناريو «${s.name}» — يمكنك مراجعة أو تعديل أي تاب`, 'success');
  };

  const deleteScenario = async (id: string) => {
    try {
      await apiFetch(`/api/v1/costing?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      setScenarios((prev) => prev.filter((s) => s.id !== id));
      toast('تم حذف السيناريو بنجاح', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'تعذر حذف السيناريو', 'error');
    }
  };

  // Copy & CSV Export
  const copySummaryText = async () => {
    const lines = [
      `ملخص تكلفة وتسعير: ${name || 'تركيبة صناعية'}${code ? ` (${code})` : ''}`,
      `حجم الطلبية: ${fmtNum(safeOrderSize, 2)} ${unitAr(orderUnit)} (${fmtNum(totalOrderKg, 2)} كجم) | ${productUnitLabel}: ${fmtNum(safeUnitWeightInput, 0)} ${itemMeasureLabel} | الصافي: ${fmtNum(netUnits, 0)} ${productUnitLabel} (${fmtNum(cartonsCount, 0)} ${packUnitLabel})`,
      `تكلفة الخامات: ${fmtMoneyText(ingCalc.totalRawCost)} | تكلفة التشغيل والتغليف: ${fmtMoneyText(opCalc.totalOperatingAndPack)} | الهادر (${fmtNum(wastePct, 1)}%): ${fmtMoneyText(opCalc.wasteCost)} | الضريبة (${fmtNum(taxPct, 1)}%): ${fmtMoneyText(opCalc.taxAmount)}`,
      `إجمالي تكلفة الطلبية: ${fmtMoneyText(opCalc.grandTotalCost)} | تكلفة القطعة: ${fmtMoneyText(unitCost)}`,
      `سعر البيع للقطعة: ${fmtMoneyText(safeSellingPrice)} | إجمالي المبيعات: ${fmtMoneyText(totalRevenue)}`,
      `الحالة: ${summaryTheme.badgeLabel} | ${summaryTheme.unitLabel}: ${fmtMoneyText(unitProfit)} | صافي الطلبية: ${fmtMoneyText(netProfit)} | هامش الربح: ${fmtNum(marginPct, 2)}% | نقطة التعادل: ${fmtNum(breakEvenUnits, 0)} قطعة`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast('تم نسخ ملخص التكلفة والتسعير بنجاح', 'success');
    } catch {
      toast('تعذر النسخ التلقائي — يرجى استخدام الطباعة أو التصدير', 'error');
    }
  };

  const makeCostingBundle = () =>
    buildCostingSheetBundle(
      {
        code: code || undefined,
        name: name || 'دراسة تكلفة وتسعير',
        orderSizeLabel: `${fmtNum(safeOrderSize, 2)} ${unitAr(orderUnit)}`,
        totalOrderKg,
        unitMeasureLabel: `${fmtNum(safeUnitWeightInput, 0)} ${itemMeasureLabel}`,
        netUnits,
        cartonsCount,
        productUnitLabel,
        packUnitLabel,
        totalRawCost: ingCalc.totalRawCost,
        totalOperatingAndPack: opCalc.totalOperatingAndPack,
        wastePct,
        wasteCost: opCalc.wasteCost,
        taxPct,
        taxAmount: opCalc.taxAmount,
        unitCost,
        grandTotalCost: opCalc.grandTotalCost,
        sellingPrice: safeSellingPrice,
        totalRevenue,
        unitProfit,
        netProfit,
        marginPct,
        breakEvenUnits,
        outcome: outcome === 'loss' ? 'loss' : outcome === 'profit' ? 'profit' : 'breakeven',
        badgeLabel: summaryTheme.badgeLabel,
        breakdown: detailedBreakdown.map((b) => ({
          label: b.label,
          group: b.group,
          amount: b.amount,
        })),
        ingredients: ingCalc.rows.map((r) => ({
          name: r.name,
          pct: r.pct,
          qtyForOrderKg: r.qtyForOrderKg,
          price: r.price,
          priceUnitLabel: getUnitFull(r.priceUnit),
          priceEquivPerKg: r.priceEquivPerKg,
          costForOrder: r.costForOrder,
        })),
      },
      {
        companyName: user?.companyName || 'BRAVO ERP 2027',
        tenantSlug: user?.tenantSlug,
        printedBy: user?.fullName,
        departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
        currencyCode: activeCurrency,
        locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
        fmtMoneyText,
        fmtNum,
      }
    );

  const openCostingPrint = () => {
    openPrintPreview(makeCostingBundle());
  };

  const exportCsv = () => {
    const b = makeCostingBundle();
    if (b.xlsxSheets) {
      downloadXlsxFile(b.doc.fileName, b.xlsxSheets, {
        title: b.doc.title,
        company: user?.companyName || 'BRAVO ERP 2027',
        creator: user?.fullName || 'BRAVO ERP 2027',
      });
      toast('تم تصدير دراسة التكلفة إلى Excel أصلي (.xlsx — ورقتا عمل)', 'success');
    }
  };

  // ==================== BREAKDOWN & CHARTS DATA ====================
  const detailedBreakdown = useMemo(
    () =>
      [
        { key: 'raw', label: 'المواد الخام (التركيبة)', group: 'خامات', amount: ingCalc.totalRawCost, color: '#0284c7' },
        { key: 'labor', label: 'العمالة وأجور التصنيع', group: 'تشغيل', amount: opCalc.labor, color: '#ea580c' },
        { key: 'electricity', label: 'الكهرباء والطاقة', group: 'تشغيل', amount: opCalc.electricity, color: '#f97316' },
        { key: 'water', label: 'المياه', group: 'تشغيل', amount: opCalc.water, color: '#0ea5e9' },
        { key: 'filling', label: 'التعبئة والخلط والتشغيل', group: 'تشغيل', amount: opCalc.filling, color: '#c2410c' },
        { key: 'depreciation', label: 'إهلاك المعدات والصيانة', group: 'تشغيل', amount: opCalc.depreciation, color: '#64748b' },
        { key: 'rentAdmin', label: 'إيجار ومصاريف إدارية', group: 'تشغيل', amount: opCalc.rentAdmin, color: '#475569' },
        { key: 'shipping', label: 'نقل وشحن وتسويق', group: 'تشغيل', amount: opCalc.shippingMarketing, color: '#0f766e' },
        { key: 'bottles', label: 'العبوات / الزجاجات', group: 'تغليف', amount: opCalc.bottlesTotal, color: '#d97706' },
        { key: 'caps', label: 'الأغطية / البخاخات / المضخات', group: 'تغليف', amount: opCalc.capsTotal, color: '#b45309' },
        { key: 'labels', label: 'الاستيكر / الليبل', group: 'تغليف', amount: opCalc.labelsTotal, color: '#ca8a04' },
        { key: 'shrink', label: 'شرنك / سلوفان / علبة خارجية', group: 'تغليف', amount: opCalc.shrinkTotal, color: '#a16207' },
        { key: 'cartons', label: `الكراتين (${fmtNum(cartonsCount, 0)} كرتونة)`, group: 'تغليف', amount: opCalc.cartonsTotal, color: '#0d9488' },
        { key: 'other', label: 'مصاريف تشغيل أخرى', group: 'تشغيل', amount: opCalc.otherOrder, color: '#78716c' },
        ...opCalc.customRows.map((c) => ({
          key: `custom-${c.id}`,
          label: c.name.trim() || 'بند تشغيل مخصص',
          group: 'مخصص',
          amount: c.computed,
          color: '#14b8a6',
        })),
        { key: 'waste', label: `الهادر / الهالك (${fmtNum(wastePct, 1)}%)`, group: 'هادر', amount: opCalc.wasteCost, color: '#dc2626' },
        { key: 'tax', label: `الضريبة (${fmtNum(taxPct, 1)}%)`, group: 'ضريبة', amount: opCalc.taxAmount, color: '#334155' },
      ].filter((r) => r.amount > 0 || r.key === 'raw'),
    [ingCalc.totalRawCost, opCalc, cartonsCount, wastePct, taxPct, fmtNum]
  );

  // Donut groups
  const donutData = useMemo(
    () =>
      [
        { name: 'المواد الخام', value: Number(ingCalc.totalRawCost.toFixed(2)), color: '#0284c7' },
        {
          name: 'تشغيل ومرافق وعمالة',
          value: Number((opCalc.factoryTotal + opCalc.customTotal).toFixed(2)),
          color: '#ea580c',
        },
        { name: 'عبوات وأغطية واستيكر', value: Number(opCalc.packagingTotal.toFixed(2)), color: '#d97706' },
        { name: 'كراتين التغليف', value: Number(opCalc.cartonsTotal.toFixed(2)), color: '#0f766e' },
        { name: 'الهادر / الهالك', value: Number(opCalc.wasteCost.toFixed(2)), color: '#dc2626' },
        { name: 'الضريبة', value: Number(opCalc.taxAmount.toFixed(2)), color: '#475569' },
      ].filter((d) => d.value > 0),
    [ingCalc.totalRawCost, opCalc]
  );

  // Revenue vs Cost vs Net Profit chart
  const comparisonChartData = useMemo(
    () => [
      { name: 'إجمالي التكلفة', value: Number(opCalc.grandTotalCost.toFixed(2)), color: '#ea580c' },
      { name: 'إجمالي المبيعات', value: Number(totalRevenue.toFixed(2)), color: '#0284c7' },
      {
        name: outcome === 'loss' ? 'صافي الخسارة' : 'صافي الربح',
        value: Number(Math.abs(netProfit).toFixed(2)),
        raw: Number(netProfit.toFixed(2)),
        color: outcome === 'loss' ? '#dc2626' : '#059669',
      },
    ],
    [opCalc.grandTotalCost, totalRevenue, netProfit, outcome]
  );

  // Break-even curve
  const breakEvenChartData = useMemo(() => {
    const maxUnits = Math.max(netUnits, breakEvenUnits > 0 && breakEvenUnits <= netUnits * 2 ? breakEvenUnits : netUnits, 10);
    const points = 10;
    const arr: { units: number; revenue: number; cost: number }[] = [];
    for (let i = 0; i <= points; i++) {
      const u = Math.round((maxUnits * i) / points);
      arr.push({
        units: u,
        revenue: Number((u * safeSellingPrice).toFixed(2)),
        cost: Number((opCalc.fixedCosts + u * variableCostPerUnit).toFixed(2)),
      });
    }
    return arr;
  }, [netUnits, breakEvenUnits, safeSellingPrice, opCalc.fixedCosts, variableCostPerUnit]);

  // Top raw materials chart
  const topIngredientsChart = useMemo(
    () =>
      [...ingCalc.rows]
        .filter((r) => r.costForOrder > 0)
        .sort((a, b) => b.costForOrder - a.costForOrder)
        .slice(0, 8)
        .map((r) => ({
          name: r.name.length > 18 ? `${r.name.slice(0, 18)}…` : r.name,
          fullName: r.name,
          cost: Number(r.costForOrder.toFixed(2)),
          pct: Number(r.pct.toFixed(2)),
        })),
    [ingCalc.rows]
  );

  // Margin sensitivity simulation
  const marginSensitivityData = useMemo(
    () =>
      [10, 15, 20, 25, 30, 35, 40, 50, 60].map((m) => {
        const p = unitCost > 0 ? unitCost / (1 - m / 100) : 0;
        const prof = (p - unitCost) * netUnits;
        return {
          margin: `${m}%`,
          price: Number(p.toFixed(2)),
          profit: Number(prof.toFixed(2)),
          isNearCurrent: Math.abs(marginPct - m) <= 2.5,
        };
      }),
    [unitCost, netUnits, marginPct]
  );

  // Best scenario badges
  const bestProfitId = useMemo(() => {
    if (scenarios.length < 2) return null;
    return scenarios.reduce((best, s) =>
      Number(s.result?.orderProfit || 0) > Number(best.result?.orderProfit || 0) ? s : best
    ).id;
  }, [scenarios]);

  const bestMarginId = useMemo(() => {
    if (scenarios.length < 2) return null;
    return scenarios.reduce((best, s) =>
      Number(s.result?.profitMarginPct || 0) > Number(best.result?.profitMarginPct || 0) ? s : best
    ).id;
  }, [scenarios]);

  // ==================== TABS META (ALL TABS OPEN) ====================
  const tabsMeta: {
    id: TabId;
    stepNo?: number;
    label: string;
    shortSub: string;
    done: boolean;
    icon: React.ReactNode;
    badge?: string;
    isOutcomeTab?: boolean;
  }[] = [
    {
      id: 'formula',
      stepNo: 1,
      label: 'التركيبة والبيانات',
      shortSub: 'الاسم والصورة والجودة',
      done: step1Done,
      icon: <FlaskConical className="h-3.5 w-3.5" />,
    },
    {
      id: 'ingredients',
      stepNo: 2,
      label: 'المكونات والخامات',
      shortSub: 'النسب والأسعار والتكلفة',
      done: step2Done,
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: 'operating',
      stepNo: 3,
      label: 'تكاليف التشغيل',
      shortSub: 'مرافق وعبوات والهادر',
      done: step3Done,
      icon: <Wrench className="h-3.5 w-3.5" />,
    },
    {
      id: 'pricing',
      stepNo: 4,
      label: 'الطلبية والتسعير',
      shortSub: 'الحجم والقطع والربح',
      done: step4Done,
      icon: <Tag className="h-3.5 w-3.5" />,
    },
    {
      id: 'summary',
      stepNo: 5,
      label: 'الملخص والنتيجة',
      shortSub: hasCalculatedOutcome ? summaryTheme.badgeLabel : 'الربح أو الخسارة',
      done: hasCalculatedOutcome,
      icon: outcome === 'loss' ? <TrendingDown className="h-3.5 w-3.5" /> : <TrendingUp className="h-3.5 w-3.5" />,
      isOutcomeTab: true,
    },
    {
      id: 'analytics',
      label: 'الإحصائيات والرسوم',
      shortSub: 'رسوم بيانية تفاعلية',
      done: false,
      icon: <BarChart3 className="h-3.5 w-3.5" />,
    },
    {
      id: 'scenarios',
      label: 'السيناريوهات',
      shortSub: 'مقارنة المحفوظة',
      done: false,
      icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
      badge: fmtNum(scenarios.length, 0),
    },
  ];

  // Shared solid step navigation footer (always unlocked)
  const renderStepFooter = (
    stepNo: 1 | 2 | 3 | 4,
    nextLabel: string,
    valid: boolean,
    done: boolean,
    checks: { label: string; ok: boolean }[],
    prevTab?: TabId
  ) => (
    <div
      className="rounded-2xl border-2 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 no-print"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: done ? SOLID_GREEN_DEEP : valid ? ACCENT : 'var(--border-subtle)',
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
          حالة التاب:
        </span>
        {checks.map((c, i) => (
          <span
            key={i}
            className="font-num inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10.5px] font-extrabold text-white shadow-xs"
            style={
              c.ok
                ? { background: SOLID_GREEN, borderColor: SOLID_GREEN_DEEP }
                : { background: SOLID_AMBER, borderColor: SOLID_AMBER_DEEP }
            }
          >
            {c.ok ? (
              <Check className="h-3 w-3 stroke-[3] text-white" />
            ) : (
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
            )}
            <span>{c.label}</span>
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {prevTab && (
          <button
            type="button"
            onClick={() => setActiveTab(prevTab)}
            className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>السابق</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => goToNextTab(stepNo)}
          className="bravo-btn rounded-xl border px-4 py-2 text-xs font-extrabold inline-flex items-center gap-2 text-white shadow-md hover:brightness-110 cursor-pointer transition-all"
          style={{
            background: done ? SOLID_GREEN : ACCENT_GRAD,
            borderColor: done ? SOLID_GREEN_DEEP : ACCENT_DEEP,
          }}
        >
          <span>التالي: {nextLabel}</span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  // Filtered formulas for import modal
  const filteredFormulas = formulas.filter((f) => {
    const q = importSearch.trim().toLowerCase();
    if (!q) return true;
    return `${f.code} ${f.name_ar} ${f.name_en || ''} ${f.subcategory || ''}`.toLowerCase().includes(q);
  });

  // Operating numeric field helper
  const renderOpField = (
    label: string,
    hint: string,
    value: number,
    onChange: (v: number) => void,
    unitSuffix: string = currSym
  ) => (
    <div
      className="rounded-xl border p-3 space-y-1.5"
      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center justify-between gap-1">
        <label className="text-[11.5px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
          {label}
        </label>
        <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
          {hint}
        </span>
      </div>
      <div className="bravo-input-group">
        <input
          type="number"
          min="0"
          step="0.5"
          placeholder="0"
          value={value || ''}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
          className="bravo-input-bare font-num font-extrabold"
        />
        <span className="bravo-input-unit">{unitSuffix}</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* ==================== PAGE HEADER ==================== */}
      <SectionHeader
        title="حاسبة التكاليف والتسعير"
        subtitle="احسب تكلفة التركيبة والتشغيل والتغليف والهادر وهامش الربح خطوة بخطوة بدون تكرار"
        icon={<Icon3D name="costing" size="md" />}
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <span
              className="font-num inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold text-white shadow-xs"
              style={
                hasCalculatedOutcome
                  ? { background: summaryTheme.grad, borderColor: summaryTheme.deep }
                  : { background: ACCENT_GRAD, borderColor: ACCENT_DEEP }
              }
            >
              {isAllReady && <Check className="h-3.5 w-3.5 stroke-[3]" />}
              <span>
                {fmtNum(completedCount, 0)} / {fmtNum(5, 0)} مكتملة
              </span>
            </span>
            <button
              type="button"
              onClick={resetAll}
              className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>جديد</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveScenario()}
              className="bravo-btn rounded-xl border px-3.5 py-1.5 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 shadow-xs"
              style={{ background: ACCENT_GRAD, borderColor: ACCENT_DEEP }}
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ كسيناريو'}</span>
            </button>
            <button
              type="button"
              onClick={openCostingPrint}
              className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>PDF / طباعة</span>
            </button>
          </div>
        }
      />

      {/* ==================== UNIFIED OPEN TABS BAR (SINGLE SOURCE) ==================== */}
      <div
        className="bravo-card p-3 sm:p-4 space-y-3 no-print"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Thin Solid Progress Bar */}
        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg-surface)' }}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${(completedCount / 5) * 100}%`,
              background: hasCalculatedOutcome ? summaryTheme.grad : ACCENT_GRAD,
            }}
          />
        </div>

        {/* 7 Clean Solid Open Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
          {tabsMeta.map((t) => {
            const isActive = activeTab === t.id;
            const isOutcomeColored = Boolean(t.isOutcomeTab && hasCalculatedOutcome);
            const activeBg = isOutcomeColored ? summaryTheme.grad : ACCENT_GRAD;
            const activeBorder = isOutcomeColored ? summaryTheme.deep : ACCENT_DEEP;

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                title={t.label}
                className="rounded-xl border-2 px-2.5 py-2.5 text-start transition-all flex items-start gap-2 cursor-pointer hover:brightness-105"
                style={
                  isActive
                    ? { background: activeBg, borderColor: activeBorder, color: '#ffffff' }
                    : isOutcomeColored
                      ? { background: 'var(--bg-surface)', borderColor: summaryTheme.border, color: 'var(--text-primary)' }
                      : t.done
                        ? { background: 'var(--bg-surface)', borderColor: SOLID_GREEN_DEEP, color: 'var(--text-primary)' }
                        : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                }
              >
                <span
                  className="font-num h-6 w-6 shrink-0 rounded-lg inline-flex items-center justify-center text-[11px] font-black border mt-0.5"
                  style={
                    isActive
                      ? { background: '#0f172a', borderColor: '#ffffff', color: '#ffffff' }
                      : isOutcomeColored
                        ? { background: summaryTheme.grad, borderColor: summaryTheme.deep, color: '#ffffff' }
                        : t.done
                          ? { background: SOLID_GREEN, borderColor: SOLID_GREEN_DEEP, color: '#ffffff' }
                          : { background: ACCENT_GRAD, borderColor: ACCENT_DEEP, color: '#ffffff' }
                  }
                >
                  {t.done && !t.isOutcomeTab ? (
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  ) : t.stepNo ? (
                    fmtNum(t.stepNo, 0)
                  ) : (
                    t.icon
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1">
                    <span
                      className="block text-[11px] font-extrabold leading-tight truncate"
                      style={{ color: isActive ? '#ffffff' : 'var(--text-primary)' }}
                    >
                      {t.label}
                    </span>
                    {t.badge !== undefined && (
                      <span
                        className="font-num rounded-md px-1.5 py-0.5 text-[9.5px] font-black shrink-0"
                        style={
                          isActive
                            ? { background: '#0f172a', color: '#ffffff' }
                            : { background: ACCENT_GRAD, color: '#ffffff' }
                        }
                      >
                        {t.badge}
                      </span>
                    )}
                  </span>
                  <span
                    className="block text-[9.5px] leading-snug mt-0.5 truncate font-semibold"
                    style={{
                      color: isActive
                        ? '#f8fafc'
                        : isOutcomeColored
                          ? summaryTheme.text
                          : t.done
                            ? (isLightTheme ? '#047857' : '#34d399')
                            : 'var(--text-muted)',
                    }}
                  >
                    {t.shortSub}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== TAB 1: التركيبة والبيانات ==================== */}
      {activeTab === 'formula' && (
        <div className="bravo-card p-5 sm:p-6 space-y-5 no-print">
          {/* Quick Start Toolbar */}
          <div
            className="rounded-2xl border px-4 py-3.5 space-y-2.5"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="h-9 w-9 rounded-xl border inline-flex items-center justify-center shrink-0 text-white"
                  style={{ background: ACCENT_GRAD, borderColor: ACCENT_DEEP }}
                >
                  <FlaskConical className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    بدء سريع — اختر تركيبة جاهزة أو أنشئ حساباً جديداً
                  </div>
                  <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    الاستيراد يعبّئ الاسم والخامات وأسعار المخزون الحية تلقائياً وتقدر تعدّل أي شيء
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setImportSearch('');
                    setImportOpen(true);
                  }}
                  className="bravo-btn rounded-xl border px-3.5 py-2 text-[11.5px] font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 shadow-xs"
                  style={{ background: ACCENT_GRAD, borderColor: ACCENT_DEEP }}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>اختيار تركيبة جاهزة</span>
                </button>
                <button
                  type="button"
                  onClick={loadExample}
                  className="bravo-btn rounded-xl border px-3.5 py-2 text-[11.5px] font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 shadow-xs"
                  style={{ background: SOLID_SKY, borderColor: SOLID_SKY_DEEP }}
                >
                  <Icon3D name="sparkles" size="xs" glow={false} />
                  <span>مثال تجريبي</span>
                </button>
                {(name.trim().length > 0 || code.trim().length > 0 || description.trim().length > 0 || Boolean(importedBadge)) && (
                  <button
                    type="button"
                    onClick={resetAll}
                    className="bravo-btn rounded-xl border px-3 py-2 text-[11.5px] font-extrabold text-white inline-flex items-center gap-1 cursor-pointer hover:brightness-110 shadow-xs"
                    style={{ background: SOLID_RED, borderColor: SOLID_RED_DEEP }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>تفريغ</span>
                  </button>
                )}
              </div>
            </div>

            {importedBadge && (
              <div
                className="rounded-xl border-2 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                style={{ background: 'var(--bg-surface)', borderColor: ACCENT }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="rounded-md px-2 py-0.5 text-[10px] font-extrabold text-white shrink-0"
                    style={{ background: ACCENT_GRAD }}
                  >
                    مستوردة
                  </span>
                  <span className="font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                    {importedBadge.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="rounded-md border px-2 py-0.5 text-[10px] font-bold"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    {importedBadge.section}
                  </span>
                  {importedBadge.code && (
                    <span className="bravo-code-chip" dir="ltr">
                      {importedBadge.code}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setImportedFormulaId(null);
                      setImportedBadge(null);
                      toast('تم إلغاء الربط — البيانات متاحة للتعديل الحر', 'info');
                    }}
                    className="bravo-btn rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold text-white cursor-pointer hover:brightness-110"
                    style={{ background: SOLID_RED, borderColor: '#9f1239', color: '#ffffff' }}
                  >
                    إلغاء الربط
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Balanced 2-Column Layout: Data (7) + Image & Quality (5) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left/Start Data Column */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              {/* Required Card */}
              <div
                className="rounded-2xl border-2 p-4 space-y-3"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: step1Valid ? SOLID_GREEN_DEEP : ACCENT,
                }}
              >
                <div
                  className="flex items-center justify-between gap-2 pb-2 border-b"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    البيانات الأساسية
                  </span>
                  <span
                    className="text-[10px] font-extrabold rounded-full px-2.5 py-0.5 text-white"
                    style={{ background: step1Valid ? SOLID_GREEN : ACCENT_GRAD }}
                  >
                    {step1Valid ? 'مكتملة' : 'مطلوب'}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <label className="flex items-center justify-between font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                    <span>
                      اسم التركيبة / المنتج <span className="text-rose-400">*</span>
                    </span>
                    {step1Valid && <Check className="h-4 w-4 text-emerald-400 stroke-[3]" />}
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      activeWorld === 'perfumes'
                        ? 'مثال: عطر عود ملكي فاخر (رجالي / حريمي)'
                        : activeWorld === 'detergents'
                        ? 'مثال: سائل أطباق مركز بالليمون'
                        : 'مثال: سيروم فيتامين سي والهيالورونيك'
                    }
                    className="bravo-input w-full px-3.5 py-2.5 font-bold text-sm"
                  />
                </div>
              </div>

              {/* Optional Details Card */}
              <div
                className="rounded-2xl border p-4 space-y-3.5 flex-1"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div
                  className="flex items-center justify-between gap-2 pb-2 border-b"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    التصنيف والتفاصيل
                  </span>
                  <span
                    className="text-[10px] font-bold rounded-full px-2.5 py-0.5 border"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    اختياري
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="space-y-1.5">
                    <label className="font-bold block" style={{ color: 'var(--text-secondary)' }}>
                      قسم {activeDeptShortAr} الفرعي
                    </label>
                    <BravoSelect
                      searchable
                      value={resolveSubcategoryLabel(sectionLabel)}
                      onValueChange={(val) => setSectionLabel(val)}
                      placeholder={
                        activeDeptCode === 'perfumes'
                          ? 'اختر: عطور حريمي، رجالي...'
                          : activeDeptCode === 'detergents'
                          ? 'اختر: سائل أطباق، جل غسيل...'
                          : 'اختر: كريمات بشرة، سيروم...'
                      }
                      searchPlaceholder={`ابحث في أقسام ${activeDeptShortAr}...`}
                      options={subcategoryOptions}
                      menuMinWidth={260}
                      className="bravo-input w-full px-2.5 py-2 font-bold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-bold block" style={{ color: 'var(--text-secondary)' }}>الكود</label>
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      dir="ltr"
                      placeholder="FM-201"
                      className="bravo-input font-num w-full px-3 py-2"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-bold block" style={{ color: 'var(--text-secondary)' }}>الحالة</label>
                    <BravoSelect value={status} onChange={(e) => setStatus(e.target.value)} className="bravo-input w-full px-2.5 py-2">
                      {STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </BravoSelect>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs">
                  <label className="font-bold block" style={{ color: 'var(--text-secondary)' }}>وصف التركيبة وملاحظات</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="وصف مختصر للمنتج، القوام، الرائحة، أو الاستخدام..."
                    className="bravo-input w-full px-3.5 py-2 resize-none leading-relaxed"
                  />
                </div>
              </div>
            </div>

            {/* Right/End Media + Quality Column */}
            <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
              <div
                className="rounded-2xl border p-4 space-y-3 flex-1 flex flex-col"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-7 w-7 rounded-lg border inline-flex items-center justify-center shrink-0"
                      style={{ background: 'var(--bg-surface)', borderColor: ACCENT }}
                    >
                      <Icon3D name={deptIconName} size="xs" glow={false} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        صورة المنتج
                      </div>
                      <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                        تظهر كاملة في الملخص والتصدير والطباعة
                      </div>
                    </div>
                  </div>
                  {imageUrl !== defaultImg && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl(defaultImg);
                        setCustomImageName('');
                      }}
                      className="bravo-btn rounded-lg border px-2.5 py-1 text-[10px] font-bold shrink-0 cursor-pointer"
                      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      افتراضي
                    </button>
                  )}
                </div>

                <div
                  className="relative aspect-[16/9] w-full flex-1 min-h-[160px] overflow-hidden rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <FullFrameImage
                    src={imageUrl || defaultImg}
                    alt={name || 'صورة المنتج'}
                    zoomable
                    className="absolute inset-0 h-full w-full"
                  />
                </div>

                <label
                  className="bravo-btn w-full cursor-pointer rounded-xl border px-3 py-2 text-[11.5px] font-extrabold text-white inline-flex items-center justify-center gap-1.5 hover:brightness-110 shadow-xs"
                  style={{ background: ACCENT_GRAD, borderColor: ACCENT_DEEP }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{customImageName ? 'تغيير الصورة' : 'رفع صورة مخصصة'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                {customImageName && (
                  <div className="text-[10px] truncate font-medium px-0.5 -mt-1.5" style={{ color: 'var(--text-muted)' }} dir="ltr">
                    {customImageName}
                  </div>
                )}
              </div>

              {/* Single Unified Quality Tier Dropdown (NOT duplicated anywhere else!) */}
              <div
                className="rounded-2xl border p-4 min-w-0"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <QualityTierSelector
                  value={qualityTier}
                  onChange={setQualityTier}
                  headerLabel="درجة الجودة"
                />
              </div>
            </div>
          </div>

          {renderStepFooter(1, 'المكونات والخامات', step1Valid, step1Done, [
            { label: 'اسم التركيبة', ok: step1Valid },
          ])}
        </div>
      )}

      {/* ==================== TAB 2: المكونات والخامات ==================== */}
      {activeTab === 'ingredients' && (
        <div className="bravo-card p-5 sm:p-6 space-y-5 no-print">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                المكونات والمواد الخام — {name || 'تركيبة جديدة'}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                أدخل أسماء الخامات ونسبها (المجموع {fmtNum(100, 0)}%) وسعر كل {unitAr(orderUnit)} — يتم تحديد حجم الطلبية الفعلي في التاب 4
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncingPrices}
                onClick={() => void syncInventoryPrices()}
                className="bravo-btn rounded-xl border px-3 py-1.5 text-[11px] font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 shadow-xs"
                style={{ background: SOLID_SKY, borderColor: SOLID_SKY_DEEP }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{syncingPrices ? 'جاري التحديث...' : 'سحب أسعار المخزون'}</span>
              </button>
              {!isPctBalanced && (
                <button
                  type="button"
                  onClick={balanceTo100}
                  className="bravo-btn rounded-xl border px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer hover:brightness-110 shadow-xs"
                  style={{ background: SOLID_AMBER, borderColor: SOLID_AMBER_DEEP }}
                >
                  موازنة {fmtNum(100, 0)}%
                </button>
              )}
              <button
                type="button"
                onClick={addIng}
                className="bravo-btn rounded-xl border px-3.5 py-1.5 text-[11px] font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 shadow-xs"
                style={{ background: ACCENT_GRAD, borderColor: ACCENT_DEEP }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة خامة</span>
              </button>
            </div>
          </div>

          <datalist id="costing-raw-inv">
            {rawInventory.map((r) => (
              <option key={r.id} value={r.name_ar} />
            ))}
          </datalist>

          {/* Ingredients Table */}
          <div className="bravo-table-shell">
            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="w-10">#</th>
                    <th className="min-w-[190px]">المادة الخام</th>
                    <th className="w-24">النسبة %</th>
                    <th className="w-28">السعر ({currSym})</th>
                    <th className="w-40">وحدة السعر</th>
                    <th className="w-32">تكلفة لكل 1 {unitAr(orderUnit)}</th>
                    {previewBatchSize > 0 && (
                      <>
                        <th className="w-32">الكمية ({fmtNum(previewBatchSize, 0)} {unitAr(orderUnit)})</th>
                        <th className="w-32">تكلفة الطلبية</th>
                      </>
                    )}
                    <th className="w-28">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {ingCalc.rows.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="font-num font-bold text-xs">{fmtNum(idx + 1, 0)}</td>
                      <td>
                        <input
                          list="costing-raw-inv"
                          value={row.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            const found = rawInventory.find(
                              (i) => i.name_ar.trim().toLowerCase() === val.trim().toLowerCase()
                            );
                            updateIng(row.id, {
                              name: val,
                              ...(found
                                ? {
                                    itemId: found.id,
                                    pricePerKg: Number(found.avg_cost) || row.pricePerKg,
                                    priceUnit: normalizeUnitCode(found.uom_code, row.priceUnit || 'kg'),
                                  }
                                : {}),
                            });
                          }}
                          placeholder="اسم الخامة (أو اختر من المخزون)..."
                          className="bravo-input w-full px-2.5 py-1.5 text-xs font-bold"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          placeholder="0"
                          value={row.percentage || ''}
                          onChange={(e) => updateIng(row.id, { percentage: Math.max(0, Number(e.target.value) || 0) })}
                          className="bravo-input font-num w-full px-2 py-1.5 text-xs font-extrabold text-center"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="0"
                          value={row.pricePerKg || ''}
                          onChange={(e) => updateIng(row.id, { pricePerKg: Math.max(0, Number(e.target.value) || 0) })}
                          className="bravo-input font-num w-full px-2 py-1.5 text-xs font-extrabold text-center"
                        />
                      </td>
                      <td>
                        <BravoSelect
                          searchable
                          searchPlaceholder="كجم، جم، طن، لتر، برميل..."
                          value={row.priceUnit}
                          onValueChange={(val) => updateIng(row.id, { priceUnit: val })}
                          options={ingredientUnitOptions}
                          menuMinWidth={240}
                          className="bravo-input w-full px-2 py-1.5 text-[11px] font-bold"
                        />
                      </td>
                      <td className="font-num text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        {fmtMoney(row.costPerBaseUnit)}
                      </td>
                      {previewBatchSize > 0 && (
                        <>
                          <td className="font-num text-xs font-bold">
                            {row.qtyForOrderKg > 0 && row.qtyForOrderKg < 1
                              ? `${fmtNum(row.qtyForOrderKg * 1000, 1)} جم`
                              : `${fmtNum(row.qtyForOrderKg, 2)} كجم`}
                          </td>
                          <td className="font-num text-xs font-extrabold" style={{ color: ACCENT }}>
                            {fmtMoney(row.costForOrder)}
                          </td>
                        </>
                      )}
                      <td>
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => duplicateIng(row)}
                            title="تكرار"
                            className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-extrabold cursor-pointer"
                            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                          >
                            تكرار
                          </button>
                          <button
                            type="button"
                            disabled={ingredients.length <= 1}
                            onClick={() => removeIng(row.id)}
                            title="حذف"
                            className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-extrabold text-white hover:brightness-110 disabled:opacity-40 cursor-pointer"
                            style={{ background: SOLID_RED, borderColor: SOLID_RED_DEEP }}
                          >
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2} className="font-extrabold text-xs">الإجمالي</td>
                    <td
                      className="font-num font-black text-xs"
                      style={{
                        color: isPctBalanced
                          ? (isLightTheme ? '#047857' : '#34d399')
                          : (isLightTheme ? '#be123c' : '#f87171'),
                      }}
                    >
                      {fmtNum(ingCalc.totalPct, 2)}%
                    </td>
                    <td colSpan={2} className="text-[11px] font-bold">
                      {fmtMoney(ingCalc.rawCostPerKg)} / كجم
                    </td>
                    <td className="font-num font-black text-xs">{fmtMoney(ingCalc.rawCostPerOrderUnit)}</td>
                    {previewBatchSize > 0 && (
                      <>
                        <td className="font-num font-black text-xs">
                          {fmtNum(totalOrderKg, 2)} كجم
                        </td>
                        <td className="font-num font-black text-xs" style={{ color: ACCENT }}>
                          {fmtMoney(ingCalc.totalRawCost)}
                        </td>
                      </>
                    )}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* 4 Solid Summary Tiles (Section Accent + Sky + Green/Red + Amber — solid opaque palette) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div
              className="rounded-2xl border p-3.5 text-center text-white shadow-sm"
              style={{ background: ACCENT_GRAD, borderColor: ACCENT_DEEP }}
            >
              <div className="text-[11px] font-bold text-white">عدد المواد الخام</div>
              <div className="font-num text-base font-black mt-1 text-white">
                {fmtNum(ingCalc.rows.length, 0)} مادة
              </div>
            </div>
            <div
              className="rounded-2xl border p-3.5 text-center text-white shadow-sm"
              style={
                isPctBalanced
                  ? { background: SOLID_GREEN, borderColor: SOLID_GREEN_DEEP }
                  : { background: SOLID_RED, borderColor: SOLID_RED_DEEP }
              }
            >
              <div className="text-[11px] font-bold text-white">إجمالي النسب</div>
              <div className="font-num text-base font-black mt-1 text-white">
                {fmtNum(ingCalc.totalPct, 2)}%
              </div>
            </div>
            <div
              className="rounded-2xl border p-3.5 text-center text-white shadow-sm"
              style={{ background: SOLID_SKY, borderColor: SOLID_SKY_DEEP }}
            >
              <div className="text-[11px] font-bold text-white">
                تكلفة الـ{unitAr(orderUnit)} الواحد
              </div>
              <div className="font-num text-base font-black mt-1 text-white">
                {fmtMoney(ingCalc.rawCostPerOrderUnit)}
              </div>
            </div>
            <div
              className="rounded-2xl border p-3.5 text-center text-white shadow-sm"
              style={{ background: SOLID_AMBER, borderColor: SOLID_AMBER_DEEP }}
            >
              <div className="text-[11px] font-bold text-white">
                {previewBatchSize > 0
                  ? `تكلفة خامات (${fmtNum(previewBatchSize, 0)} ${unitAr(orderUnit)})`
                  : 'حجم الطلبية يُحدّد بالتاب 4'}
              </div>
              <div className="font-num text-base font-black mt-1 text-white">
                {previewBatchSize > 0 ? fmtMoney(ingCalc.totalRawCost) : fmtMoney(ingCalc.rawCostPerKg * 100) + ` / ${fmtNum(100, 0)}`}
              </div>
            </div>
          </div>

          {renderStepFooter(
            2,
            'تكاليف التشغيل',
            step2Valid,
            step2Done,
            [
              { label: 'أسماء ونسب الخامات', ok: allIngsValid },
              { label: `مجموع النسب = ${fmtNum(100, 0)}% (${fmtNum(ingCalc.totalPct, 2)}%)`, ok: isPctBalanced },
              { label: `تكلفة الخامات > ${fmtNum(0, 0)}`, ok: ingCalc.rawCostPerKg > 0 },
            ],
            'formula'
          )}
        </div>
      )}

      {/* ==================== TAB 3: تكاليف التشغيل والتغليف والهادر ==================== */}
      {activeTab === 'operating' && (
        <div className="bravo-card p-5 sm:p-6 space-y-5 no-print">
          {/* Solid Grand Strip */}
          <div
            className="rounded-2xl border p-4 text-white shadow-sm grid grid-cols-2 lg:grid-cols-5 gap-3 items-center"
            style={{ background: ACCENT_GRAD, borderColor: ACCENT_DEEP }}
          >
            <div className="col-span-2 lg:col-span-1">
              <div className="text-xs font-black text-white">إجمالي التشغيل والعبوات</div>
              <div className="text-[10.5px] text-white mt-0.5">
                {netUnits > 0
                  ? `محسوب على ${fmtNum(netUnits, 0)} قطعة`
                  : 'تكلفة القطعة تتحدّث بالتاب 4'}
              </div>
            </div>
            <div
              className="rounded-xl border px-3 py-2 text-center"
              style={{ background: '#7c2d12', borderColor: '#ea580c' }}
            >
              <div className="text-[10px] font-extrabold" style={{ color: '#ffedd5' }}>تشغيل ومرافق</div>
              <div className="font-num text-sm font-black mt-0.5 text-white">{fmtMoney(opCalc.factoryTotal + opCalc.customTotal)}</div>
            </div>
            <div
              className="rounded-xl border px-3 py-2 text-center"
              style={{ background: '#7c2d12', borderColor: '#ea580c' }}
            >
              <div className="text-[10px] font-extrabold" style={{ color: '#ffedd5' }}>تغليف / {productUnitLabel}</div>
              <div className="font-num text-sm font-black mt-0.5 text-white">{fmtMoney(opCalc.packPerUnit)}</div>
            </div>
            <div
              className="rounded-xl border px-3 py-2 text-center"
              style={{ background: '#7c2d12', borderColor: '#ea580c' }}
            >
              <div className="text-[10px] font-extrabold" style={{ color: '#ffedd5' }}>نسبة الهادر</div>
              <div className="font-num text-sm font-black mt-0.5 text-white">{fmtNum(wastePct, 1)}%</div>
            </div>
            <div
              className="rounded-xl border px-3 py-2 text-center"
              style={{ background: '#7c2d12', borderColor: '#ea580c' }}
            >
              <div className="text-[10px] font-extrabold" style={{ color: '#ffedd5' }}>الضريبة</div>
              <div className="font-num text-sm font-black mt-0.5 text-white">{fmtNum(taxPct, 1)}%</div>
            </div>
          </div>

          {/* Group A: Factory Utilities & Production Costs (per order) */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <span
                  className="font-num h-6 w-6 rounded-lg text-[11px] font-black text-white inline-flex items-center justify-center"
                  style={{ background: ACCENT_GRAD }}
                >
                  أ
                </span>
                <h3 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  مرافق المصنع والعمالة والتشغيل (للطلبية كاملة)
                </h3>
              </div>
              <span
                className="font-num rounded-full px-3 py-1 text-[11px] font-extrabold text-white"
                style={{ background: ACCENT_GRAD }}
              >
                {fmtMoney(opCalc.factoryTotal)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {renderOpField('الكهرباء والطاقة', 'للطلبية', op.electricity, (v) => setOp({ ...op, electricity: v }))}
              {renderOpField('المياه', 'للطلبية', op.water, (v) => setOp({ ...op, water: v }))}
              {renderOpField('العمالة والأجور', 'للطلبية', op.labor, (v) => setOp({ ...op, labor: v }))}
              {renderOpField('التعبئة والخلط والتشغيل', 'للطلبية', op.filling, (v) => setOp({ ...op, filling: v }))}
              {renderOpField('إهلاك المعدات والصيانة', 'للطلبية', op.depreciation, (v) => setOp({ ...op, depreciation: v }))}
              {renderOpField('إيجار ومصاريف إدارية', 'للطلبية', op.rentAdmin, (v) => setOp({ ...op, rentAdmin: v }))}
              {renderOpField('نقل وشحن وتسويق', 'للطلبية', op.shippingMarketing, (v) => setOp({ ...op, shippingMarketing: v }))}
              {renderOpField('مصاريف تشغيل أخرى', 'للطلبية', op.otherOrder, (v) => setOp({ ...op, otherOrder: v }))}
            </div>
          </div>

          {/* Group B: Containers, Caps, Labels, Shrink & Cartons */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <span
                  className="font-num h-6 w-6 rounded-lg text-[11px] font-black text-white inline-flex items-center justify-center"
                  style={{ background: SOLID_AMBER }}
                >
                  ب
                </span>
                <h3 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  العبوات والأغطية والاستيكر والتعبئة والتغليف والكراتين
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openSettingsTab('units')}
                  className="bravo-btn rounded-lg border px-2.5 py-1 text-[10.5px] font-bold cursor-pointer"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  إدارة العبوات
                </button>
                <span
                  className="font-num rounded-full px-3 py-1 text-[11px] font-extrabold text-white"
                  style={{ background: SOLID_AMBER }}
                >
                  {fmtMoney(opCalc.packPerUnit)} / {productUnitLabel}
                </span>
              </div>
            </div>

            {/* Searchable dropdown selectors for Container Unit & Bulk Carton/Pallet Unit */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border p-3 space-y-1.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <label className="text-[11.5px] font-extrabold block" style={{ color: 'var(--text-primary)' }}>
                  نوع / وحدة العبوة الأساسية (زجاجة، برطمان، جركن، كيس، برميل...)
                </label>
                <BravoSelect
                  searchable
                  searchPlaceholder="ابحث عن عبوة أو حجم..."
                  value={normalizeUnitCode(productUnitCode, 'pcs')}
                  onValueChange={(val) => {
                    setProductUnitCode(val);
                    const u = unitByCode.get(val);
                    if (u) {
                      if (u.defaultCost && u.defaultCost > 0) setOp((prev) => ({ ...prev, bottlePerUnit: u.defaultCost! }));
                      if (u.netVolumeMl && u.netVolumeMl > 0) {
                        setUnitWeightG(u.netVolumeMl);
                        setUnitMeasureCode('ml');
                      } else if (u.netWeightG && u.netWeightG > 0) {
                        setUnitWeightG(u.netWeightG);
                        setUnitMeasureCode('g');
                      }
                      toast(`تم اختيار وحدة العبوة: «${u.nameAr}»`, 'info');
                    }
                  }}
                  options={containerSelectOptions}
                  menuMinWidth={280}
                  className="bravo-input w-full px-3 py-2 font-bold"
                />
              </div>
              <div className="rounded-xl border p-3 space-y-1.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <label className="text-[11.5px] font-extrabold block" style={{ color: 'var(--text-primary)' }}>
                  وحدة التغليف الجماعي (كرتونة، شرنك، دستة، باليتة...)
                </label>
                <BravoSelect
                  searchable
                  searchPlaceholder="ابحث عن كرتونة، شرنك، دستة، باليتة..."
                  value={normalizeUnitCode(packUnitCode, 'carton')}
                  onValueChange={(val) => {
                    setPackUnitCode(val);
                    const c = unitByCode.get(val);
                    if (c) {
                      const cnt = Math.max(1, Math.round(Number(c.unitsPerPack || c.factorToBase || 12)));
                      setOp((prev) => ({
                        ...prev,
                        unitsPerCarton: cnt,
                        ...(c.defaultCost && c.defaultCost > 0 ? { cartonCost: c.defaultCost } : {}),
                      }));
                      toast(`تم اختيار «${c.nameAr}» (${fmtNum(cnt, 0)} ${productUnitLabel})`, 'info');
                    }
                  }}
                  options={packSelectOptions}
                  menuMinWidth={280}
                  className="bravo-input w-full px-3 py-2 font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {renderOpField('العبوة / الزجاجة / البرطمان', `لكل ${productUnitLabel}`, op.bottlePerUnit, (v) => setOp({ ...op, bottlePerUnit: v }))}
              {renderOpField('الغطاء / البخاخ / المضخة', `لكل ${productUnitLabel}`, op.capPerUnit, (v) => setOp({ ...op, capPerUnit: v }))}
              {renderOpField('الاستيكر / الليبل', `لكل ${productUnitLabel}`, op.labelPerUnit, (v) => setOp({ ...op, labelPerUnit: v }))}
              {renderOpField('شرنك / سلوفان / علبة خارجية', `لكل ${productUnitLabel}`, op.shrinkBoxPerUnit, (v) => setOp({ ...op, shrinkBoxPerUnit: v }))}
              {renderOpField(`عدد الـ${productUnitLabel} في الـ${packUnitLabel}`, `${productUnitLabel} / ${packUnitLabel}`, op.unitsPerCarton, (v) => setOp({ ...op, unitsPerCarton: Math.max(1, Math.round(v) || 1) }), productUnitLabel)}
              {renderOpField(`سعر الـ${packUnitLabel} الفارغة`, `لكل ${packUnitLabel}`, op.cartonCost, (v) => setOp({ ...op, cartonCost: v }))}
            </div>
          </div>

          {/* Group C: Waste (الهالك/الهادر), Tax & Custom Extra Lines */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div
              className="lg:col-span-5 rounded-2xl border p-4 space-y-3"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <span
                  className="font-num h-6 w-6 rounded-lg text-[11px] font-black text-white inline-flex items-center justify-center"
                  style={{ background: SOLID_RED }}
                >
                  ج
                </span>
                <h3 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  الهادر (الهالك) والضريبة
                </h3>
              </div>

              {/* Waste % */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-extrabold" style={{ color: 'var(--text-primary)' }}>نسبة الهادر / الهالك (%)</label>
                  <span className="font-num text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    يُخصم من القطع ويُضاف للتكلفة
                  </span>
                </div>
                <div className="bravo-input-group">
                  <input
                    type="number"
                    min="0"
                    max="90"
                    step="0.1"
                    placeholder="0"
                    value={op.wastePct || ''}
                    onChange={(e) => setOp({ ...op, wastePct: Math.min(90, Math.max(0, Number(e.target.value) || 0)) })}
                    className="bravo-input-bare font-num font-extrabold"
                  />
                  <span className="bravo-input-unit">%</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WASTE_PRESETS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setOp({ ...op, wastePct: w })}
                      className="font-num rounded-lg border px-2 py-0.5 text-[10.5px] font-extrabold cursor-pointer"
                      style={
                        Math.abs(wastePct - w) < 0.01
                          ? { background: SOLID_RED, borderColor: SOLID_RED_DEEP, color: '#ffffff' }
                          : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                      }
                    >
                      {fmtNum(w, 0)}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Tax % */}
              <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <label className="text-xs font-extrabold block" style={{ color: 'var(--text-primary)' }}>
                  نسبة الضريبة / القيمة المضافة (%)
                </label>
                <div className="bravo-input-group">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    placeholder="0"
                    value={op.taxPct || ''}
                    onChange={(e) => setOp({ ...op, taxPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                    className="bravo-input-bare font-num font-extrabold"
                  />
                  <span className="bravo-input-unit">%</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TAX_PRESETS.map((tx) => (
                    <button
                      key={tx}
                      type="button"
                      onClick={() => setOp({ ...op, taxPct: tx })}
                      className="font-num rounded-lg border px-2 py-0.5 text-[10.5px] font-extrabold cursor-pointer"
                      style={
                        Math.abs(taxPct - tx) < 0.01
                          ? { background: SOLID_SLATE, borderColor: SOLID_SLATE_DEEP, color: '#ffffff' }
                          : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                      }
                    >
                      {fmtNum(tx, 0)}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Custom Operating Items */}
            <div
              className="lg:col-span-7 rounded-2xl border p-4 space-y-3"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  بنود تشغيل وتغليف إضافية مخصصة (اختياري)
                </h3>
                <button
                  type="button"
                  onClick={addCustomOp}
                  className="bravo-btn rounded-lg border px-3 py-1 text-[11px] font-extrabold text-white inline-flex items-center gap-1 cursor-pointer hover:brightness-110"
                  style={{ background: SOLID_TEAL, borderColor: SOLID_TEAL_DEEP }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة بند</span>
                </button>
              </div>
              {op.customItems.length === 0 ? (
                <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                  يمكنك إضافة أي مصروف خاص آخر (مثل: طباعة باركود، تحليل معملي، عمولة مندوب، غاز، تغليف هدايا...)
                </p>
              ) : (
                <div className="space-y-2">
                  {op.customItems.map((it) => (
                    <div
                      key={it.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border p-2.5"
                      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                    >
                      <input
                        value={it.name}
                        onChange={(e) => updateCustomOp(it.id, { name: e.target.value })}
                        placeholder="اسم البند..."
                        className="bravo-input sm:col-span-5 px-2.5 py-1.5 text-xs font-bold"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        placeholder="0"
                        value={it.amount || ''}
                        onChange={(e) => updateCustomOp(it.id, { amount: Math.max(0, Number(e.target.value) || 0) })}
                        className="bravo-input font-num sm:col-span-3 px-2.5 py-1.5 text-xs font-extrabold text-center"
                      />
                      <BravoSelect
                        value={it.mode}
                        onChange={(e) => updateCustomOp(it.id, { mode: e.target.value as CustomOpMode })}
                        className="bravo-input sm:col-span-3 px-2 py-1.5 text-[11px] font-bold"
                      >
                        <option value="per_order">للطلبية ({currSym})</option>
                        <option value="per_unit">لكل {productUnitLabel} ({currSym})</option>
                        <option value="per_carton">لكل {packUnitLabel} ({currSym})</option>
                        <option value="per_kg">لكل كجم ({currSym})</option>
                        <option value="per_liter">لكل لتر ({currSym})</option>
                        <option value="pct_raw">% من الخامات</option>
                      </BravoSelect>
                      <button
                        type="button"
                        onClick={() => removeCustomOp(it.id)}
                        title="حذف البند"
                        className="bravo-btn sm:col-span-1 h-8 px-2 gap-1 rounded-lg border text-[10.5px] font-extrabold text-white inline-flex items-center justify-center whitespace-nowrap cursor-pointer hover:brightness-110"
                        style={{ background: SOLID_RED, borderColor: '#9f1239', color: '#ffffff' }}
                      >
                        <Trash2 className="h-3 w-3 shrink-0" />
                        <span>حذف</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {renderStepFooter(
            3,
            'الطلبية والتسعير',
            step3Valid,
            step3Done,
            [
              {
                label:
                  opCalc.factoryTotal + opCalc.packPerUnit + opCalc.customTotal + wastePct > 0
                    ? `تم إدخال تكاليف التشغيل (${fmtMoneyText(opCalc.factoryTotal + opCalc.customTotal)} + ${fmtMoneyText(opCalc.packPerUnit)}/ق)`
                    : `جاهز (يمكن المتابعة حتى لو المصاريف ${fmtNum(0, 0)})`,
                ok: true,
              },
            ],
            'ingredients'
          )}
        </div>
      )}

      {/* ==================== TAB 4: الطلبية والتسعير ==================== */}
      {activeTab === 'pricing' && (
        <div className="bravo-card p-5 sm:p-6 space-y-5 no-print">
          {/* Section A: Order Size, Unit Weight & Unit Count */}
          <div
            className="rounded-2xl border-2 p-4 sm:p-5 space-y-4"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: safeOrderSize > 0 && safeUnitWeightG > 0 && netUnits > 0 ? SOLID_GREEN_DEEP : ACCENT,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h3 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                1. حجم التركيبة / الطلبية ووحدة القياس وعدد الـ{productUnitLabel}
              </h3>
              <span
                className="font-num rounded-full px-3 py-1 text-[11px] font-extrabold text-white"
                style={{ background: ACCENT_GRAD }}
              >
                {netUnits > 0
                  ? `${fmtNum(netUnits, 0)} ${productUnitLabel} صافية · ${fmtNum(cartonsCount, 0)} ${packUnitLabel}`
                  : `أدخل حجم التركيبة ووزن الـ${productUnitLabel}`}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              {/* Order Weight / Volume + Measurement Unit Dropdown */}
              <div className="rounded-xl border p-3.5 space-y-2" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <label className="font-extrabold flex items-center justify-between" style={{ color: 'var(--text-primary)' }}>
                  <span>حجم التركيبة / الطلبية ووحدة القياس <span className="text-rose-400">*</span></span>
                  {safeOrderSize > 0 && <Check className="h-3.5 w-3.5 text-emerald-400 stroke-[3]" />}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0.01"
                    step="0.5"
                    placeholder="مثال: 100"
                    value={orderSize || ''}
                    onChange={(e) => setOrderSize(Math.max(0, Number(e.target.value) || 0))}
                    className="bravo-input font-num flex-1 min-w-0 px-3 py-2 text-sm font-black"
                  />
                  <BravoSelect
                    searchable
                    searchPlaceholder="ابحث: كيلو، جرام، طن، لتر، مل، قطعة، كرتونة..."
                    value={normalizeUnitCode(orderUnit, 'kg')}
                    onValueChange={(val) => {
                      setOrderUnit(val);
                      const uObj = unitByCode.get(val);
                      if (uObj?.dimension === 'volume' && uObj.category === 'measure') {
                        setUnitMeasureCode('ml');
                      } else if (uObj?.dimension === 'mass' && uObj.category === 'measure') {
                        setUnitMeasureCode('g');
                      }
                    }}
                    options={allUnitOptions}
                    menuMinWidth={260}
                    className="bravo-input w-36 shrink-0 px-2.5 py-2 font-extrabold"
                  />
                </div>
                {totalOrderKg > 0 && (
                  <div className="font-num text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    المكافئ: {totalOrderKg >= 1000 ? `${fmtNum(totalOrderKg / 1000, 3)} طن · ` : ''}{fmtNum(totalOrderKg, 2)} كجم · {fmtNum(totalOrderLiters, 2)} لتر
                  </div>
                )}
                <div className="flex flex-wrap gap-1">
                  {BATCH_PRESETS.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setOrderSize(sz)}
                      className="font-num rounded-md border px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                      style={
                        Math.abs(safeOrderSize - sz) < 0.001
                          ? { background: ACCENT_GRAD, borderColor: ACCENT_DEEP, color: '#ffffff' }
                          : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                      }
                    >
                      {fmtNum(sz, 0)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Unit Weight / Volume with FULL Unit Dropdown */}
              <div className="rounded-xl border p-3.5 space-y-2" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <label className="font-extrabold flex items-center justify-between" style={{ color: 'var(--text-primary)' }}>
                  <span>وزن / سعة الـ{productUnitLabel} <span className="text-rose-400">*</span></span>
                  {safeUnitWeightG > 0 && <Check className="h-3.5 w-3.5 text-emerald-400 stroke-[3]" />}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0.01"
                    step="1"
                    placeholder="مثال: 50"
                    value={unitWeightG || ''}
                    onChange={(e) => setUnitWeightG(Math.max(0, Number(e.target.value) || 0))}
                    className="bravo-input font-num flex-1 min-w-0 px-3 py-2 text-sm font-black"
                  />
                  <BravoSelect
                    searchable
                    searchPlaceholder="جم، مجم، كجم، مل، لتر، أونصة..."
                    value={normalizeUnitCode(unitMeasureCode, 'g')}
                    onValueChange={(val) => setUnitMeasureCode(val)}
                    options={itemMeasureUnitOptions}
                    menuMinWidth={230}
                    className="bravo-input w-32 shrink-0 px-2.5 py-2 font-extrabold"
                  />
                </div>
                {unitWeightGramsEquiv > 0 && (
                  <div className="font-num text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    = {fmtNum(unitWeightGramsEquiv, unitWeightGramsEquiv < 10 ? 2 : 0)} جم · {fmtNum(unitWeightGramsEquiv / safeDensity, 1)} مل ({getUnitFull(unitMeasureCode)})
                  </div>
                )}
                <div className="flex flex-wrap gap-1">
                  {UNIT_PRESETS_G.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setUnitWeightG(g)}
                      className="font-num rounded-md border px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                      style={
                        Math.abs(safeUnitWeightInput - g) < 0.001
                          ? { background: ACCENT_GRAD, borderColor: ACCENT_DEEP, color: '#ffffff' }
                          : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                      }
                    >
                      {fmtNum(g, 0)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Net Unit Count (Auto / Manual) + Final Product Unit Dropdown */}
              <div className="rounded-xl border p-3.5 space-y-2" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between gap-1">
                  <label className="font-extrabold" style={{ color: 'var(--text-primary)' }}>العدد الصافي ووحدة المنتج</label>
                  <div className="inline-flex rounded-lg border p-0.5 text-[10px] font-extrabold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    {(['auto', 'manual'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setCountMode(m);
                          if (m === 'manual' && manualUnits === 0) setManualUnits(autoNetUnits);
                        }}
                        className="rounded-md px-2 py-0.5 cursor-pointer"
                        style={
                          countMode === m
                            ? { background: ACCENT_GRAD, color: '#ffffff' }
                            : { color: 'var(--text-muted)' }
                        }
                      >
                        {m === 'auto' ? 'تلقائي' : 'يدوي'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-1.5 items-stretch">
                  {countMode === 'auto' ? (
                    <div
                      className="flex-1 min-w-0 rounded-xl border px-3 py-2 text-center font-num text-base font-black text-white flex items-center justify-center"
                      style={{ background: netUnits > 0 ? SOLID_SKY : SOLID_SLATE, borderColor: netUnits > 0 ? SOLID_SKY_DEEP : SOLID_SLATE_DEEP }}
                    >
                      {fmtNum(netUnits, 0)} {productUnitLabel}
                    </div>
                  ) : (
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="أدخل العدد"
                      value={manualUnits || ''}
                      onChange={(e) => setManualUnits(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                      className="bravo-input font-num flex-1 min-w-0 px-3 py-2 text-sm font-black"
                    />
                  )}
                  <BravoSelect
                    searchable
                    searchPlaceholder="قطعة، عبوة، زجاجة، جركن..."
                    value={normalizeUnitCode(productUnitCode, 'pcs')}
                    onValueChange={(val) => {
                      setProductUnitCode(val);
                      const u = unitByCode.get(val);
                      if (u?.netVolumeMl && u.netVolumeMl > 0) {
                        setUnitWeightG(u.netVolumeMl);
                        setUnitMeasureCode('ml');
                      } else if (u?.netWeightG && u.netWeightG > 0) {
                        setUnitWeightG(u.netWeightG);
                        setUnitMeasureCode('g');
                      }
                      if (u?.defaultCost && u.defaultCost > 0) {
                        setOp((prev) => ({ ...prev, bottlePerUnit: u.defaultCost! }));
                      }
                    }}
                    options={containerSelectOptions}
                    menuMinWidth={240}
                    className="bravo-input w-28 shrink-0 px-2 py-2 text-[11px] font-extrabold"
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  <span className="font-num">نظري: {fmtNum(theoreticalUnits, 0)}</span>
                  <span className="font-num">هادر: {fmtNum(wasteUnits, 0)}</span>
                  <span className="font-num">كراتين: {fmtNum(cartonsCount, 0)}</span>
                </div>
              </div>
            </div>

            {/* Instant Unit Cost Reference Bar */}
            {netUnits > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-white">
                <div className="rounded-xl p-2.5" style={{ background: SOLID_SKY }}>
                  <div className="text-[10px] font-bold">خامات الطلبية</div>
                  <div className="font-num text-sm font-black mt-0.5">{fmtMoney(ingCalc.totalRawCost)}</div>
                </div>
                <div className="rounded-xl p-2.5" style={{ background: SOLID_AMBER }}>
                  <div className="text-[10px] font-bold">تشغيل وتغليف وهادر</div>
                  <div className="font-num text-sm font-black mt-0.5">{fmtMoney(opCalc.totalOperatingAndPack + opCalc.wasteCost)}</div>
                </div>
                <div className="rounded-xl p-2.5" style={{ background: ACCENT_GRAD }}>
                  <div className="text-[10px] font-bold">إجمالي تكلفة الطلبية</div>
                  <div className="font-num text-sm font-black mt-0.5">{fmtMoney(opCalc.grandTotalCost)}</div>
                </div>
                <div className="rounded-xl p-2.5" style={{ background: SOLID_SLATE }}>
                  <div className="text-[10px] font-bold">تكلفة القطعة (سعر التعادل)</div>
                  <div className="font-num text-sm font-black mt-0.5">{fmtMoney(unitCost)}</div>
                </div>
              </div>
            )}
          </div>

          {/* Section B: Smart Automatic Pricing — Direct Price + Target % + Target Money! */}
          <div
            className="rounded-2xl border-2 p-4 sm:p-5 space-y-4"
            style={{ background: 'var(--bg-elevated)', borderColor: safeSellingPrice > 0 ? SOLID_GREEN_DEEP : 'var(--border-subtle)' }}
          >
            <h3 className="text-xs sm:text-sm font-extrabold pb-2 border-b" style={{ color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }}>
              2. تحديد سعر البيع أو هدف الربح التلقائي (بالنسبة % أو بالمبلغ)
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              {/* Method 1: Direct Selling Price with Unit Selector */}
              <div className="rounded-xl border-2 p-3.5 space-y-2.5" style={{ background: 'var(--bg-surface)', borderColor: safeSellingPrice > 0 ? ACCENT : 'var(--border-subtle)' }}>
                <div className="font-extrabold flex items-center justify-between gap-1" style={{ color: 'var(--text-primary)' }}>
                  <span>سعر البيع ({currSym}) <span className="text-rose-400">*</span></span>
                  <span className="rounded-md px-1.5 py-0.5 text-[9.5px] font-black text-white" style={{ background: ACCENT_GRAD }}>
                    مباشر
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="أدخل السعر"
                    value={displayedSellingPrice || ''}
                    onChange={(e) => {
                      const entered = Math.max(0, Number(e.target.value) || 0);
                      setSellingPrice(salePriceFactor > 0 ? entered / salePriceFactor : entered);
                    }}
                    className="bravo-input font-num flex-1 min-w-0 px-3 py-2 text-base font-black"
                  />
                  <BravoSelect
                    searchable
                    value={salePriceUnit}
                    onValueChange={(v) => setSalePriceUnit(v as SalePriceUnit)}
                    searchPlaceholder="ابحث في كل الوحدات..."
                    className="bravo-input w-36 shrink-0 px-2 py-2 text-[11px] font-extrabold"
                    options={[
                      { value: 'unit', label: `لكل ${productUnitLabel}`, hint: 'عبوة' },
                      { value: 'carton', label: `لكل ${packUnitLabel} (${unitsPerCarton})`, hint: 'كرتونة' },
                      { value: 'dozen', label: 'لكل دستة (12)', hint: 'عدد' },
                      { value: 'g100', label: 'لكل 100 جم', hint: 'وزن' },
                      { value: 'ml100', label: 'لكل 100 مل', hint: 'حجم' },
                      ...toBravoUnitOptions(allSalePriceMeasureUnits, 'ar', fmtUnit).map((o) => ({
                        ...o,
                        label: `لكل ${o.label}`,
                      })),
                    ]}
                    menuMinWidth={255}
                  />
                </div>
                <p className="text-[10.5px] flex flex-wrap items-center justify-between gap-1" style={{ color: 'var(--text-muted)' }}>
                  <span>
                    التعادل/{productUnitLabel}: <strong className="font-num" style={{ color: 'var(--text-primary)' }}>{fmtMoney(unitCost)}</strong>
                  </span>
                  {safeSellingPrice > 0 && (
                    <span className="font-num">
                      {productUnitLabel}: <strong style={{ color: 'var(--text-primary)' }}>{fmtMoney(safeSellingPrice)}</strong> · {packUnitLabel}: <strong style={{ color: 'var(--text-primary)' }}>{fmtMoney(safeSellingPrice * unitsPerCarton)}</strong>
                    </span>
                  )}
                </p>
              </div>

              {/* Method 2: Target Profit % */}
              <div className="rounded-xl border p-3.5 space-y-2.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-extrabold" style={{ color: 'var(--text-primary)' }}>عايز تكسب كام %؟</span>
                  <div className="inline-flex rounded-lg border p-0.5 text-[9.5px] font-extrabold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => setPctMode('margin')}
                      className="rounded-md px-1.5 py-0.5 cursor-pointer"
                      style={pctMode === 'margin' ? { background: SOLID_GREEN, color: '#fff' } : { color: 'var(--text-muted)' }}
                    >
                      هامش بيع
                    </button>
                    <button
                      type="button"
                      onClick={() => setPctMode('markup')}
                      className="rounded-md px-1.5 py-0.5 cursor-pointer"
                      style={pctMode === 'markup' ? { background: SOLID_GREEN, color: '#fff' } : { color: 'var(--text-muted)' }}
                    >
                      على التكلفة
                    </button>
                  </div>
                </div>
                <div className="bravo-input-group">
                  <input
                    type="number"
                    min="0"
                    max={pctMode === 'margin' ? 95 : 500}
                    step="1"
                    value={targetPct || ''}
                    onChange={(e) => setTargetPct(Math.max(0, Number(e.target.value) || 0))}
                    className="bravo-input-bare font-num text-sm font-black"
                  />
                  <span className="bravo-input-unit">%</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    السعر: <strong className="font-num" style={{ color: 'var(--text-primary)' }}>{fmtMoney(priceFromTargetPct)}</strong>
                    {netUnits > 0 && (
                      <span className="block font-num text-[10px]">ربح الطلبية: {fmtMoney(profitFromTargetPctOrder)}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={priceFromTargetPct <= 0}
                    onClick={() => {
                      setSellingPrice(Number(priceFromTargetPct.toFixed(2)));
                      toast(`تم تطبيق سعر البيع ${fmtMoneyText(priceFromTargetPct)} لتحقيق ${fmtNum(targetPct, 0)}%`, 'success');
                    }}
                    className="bravo-btn rounded-lg border px-2.5 py-1.5 text-[10.5px] font-extrabold text-white cursor-pointer hover:brightness-110 disabled:opacity-40 shrink-0"
                    style={{ background: SOLID_GREEN, borderColor: SOLID_GREEN_DEEP }}
                  >
                    تطبيق السعر
                  </button>
                </div>
              </div>

              {/* Method 3: Target Profit in Money (Order or Unit!) */}
              <div className="rounded-xl border p-3.5 space-y-2.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-extrabold" style={{ color: 'var(--text-primary)' }}>عايز تكسب كام فلوس؟</span>
                  <div className="inline-flex rounded-lg border p-0.5 text-[9.5px] font-extrabold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => setAmountScope('order')}
                      className="rounded-md px-1.5 py-0.5 cursor-pointer"
                      style={amountScope === 'order' ? { background: SOLID_TEAL, color: '#fff' } : { color: 'var(--text-muted)' }}
                    >
                      للطلبية
                    </button>
                    <button
                      type="button"
                      onClick={() => setAmountScope('unit')}
                      className="rounded-md px-1.5 py-0.5 cursor-pointer"
                      style={amountScope === 'unit' ? { background: SOLID_TEAL, color: '#fff' } : { color: 'var(--text-muted)' }}
                    >
                      للقطعة
                    </button>
                  </div>
                </div>
                <div className="bravo-input-group">
                  <input
                    type="number"
                    min="0"
                    step="10"
                    placeholder={amountScope === 'order' ? 'مثال: 5000' : 'مثال: 25'}
                    value={targetMoney || ''}
                    onChange={(e) => setTargetMoney(Math.max(0, Number(e.target.value) || 0))}
                    className="bravo-input-bare font-num text-sm font-black"
                  />
                  <span className="bravo-input-unit">{currSym}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    السعر: <strong className="font-num" style={{ color: 'var(--text-primary)' }}>{fmtMoney(priceFromTargetMoney)}</strong>
                    {priceFromTargetMoney > 0 && (
                      <span className="block font-num text-[10px]">الهامش الناتج: {fmtNum(marginFromTargetMoney, 1)}%</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={priceFromTargetMoney <= 0 || targetMoney <= 0}
                    onClick={() => {
                      setSellingPrice(Number(priceFromTargetMoney.toFixed(2)));
                      toast(
                        `تم ضبط السعر على ${fmtMoneyText(priceFromTargetMoney)} لتحقيق ربح ${fmtMoneyText(targetMoney)}`,
                        'success'
                      );
                    }}
                    className="bravo-btn rounded-lg border px-2.5 py-1.5 text-[10.5px] font-extrabold text-white cursor-pointer hover:brightness-110 disabled:opacity-40 shrink-0"
                    style={{ background: SOLID_TEAL, borderColor: SOLID_TEAL_DEEP }}
                  >
                    تطبيق السعر
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Margin Suggestions Grid */}
            {unitCost > 0 && netUnits > 0 && (
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                  اقتراحات سريعة لهامش الربح (اضغط لتطبيق السعر فوراً):
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                  {MARGIN_SUGGESTIONS.map((m) => {
                    const p = unitCost / (1 - m / 100);
                    const ordProf = (p - unitCost) * netUnits;
                    const active = safeSellingPrice > 0 && Math.abs(safeSellingPrice - p) < 0.05;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setSellingPrice(Number(p.toFixed(2)));
                          setPctMode('margin');
                          setTargetPct(m);
                        }}
                        className="rounded-xl border-2 p-2 text-center cursor-pointer transition-all hover:brightness-105"
                        style={
                          active
                            ? { background: SOLID_GREEN, borderColor: SOLID_GREEN_DEEP, color: '#ffffff' }
                            : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                        }
                      >
                        <div className="font-num text-[10px] font-extrabold" style={{ color: active ? '#d1fae5' : ACCENT }}>
                          هامش {fmtNum(m, 0)}%
                        </div>
                        <div className="font-num text-xs font-black mt-0.5">{fmtMoney(p)}</div>
                        <div className="font-num text-[9.5px] mt-0.5 truncate" style={{ color: active ? '#d1fae5' : 'var(--text-muted)' }}>
                          +{fmtMoney(ordProf)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Compact Live Outcome Preview Strip (Solid Green if Profit / Solid Red if Loss!) */}
          {netUnits > 0 && safeSellingPrice > 0 && (
            <div
              className="rounded-2xl border p-4 text-white shadow-sm flex flex-wrap items-center justify-between gap-4"
              style={{ background: summaryTheme.grad, borderColor: summaryTheme.deep }}
            >
              <div className="flex items-center gap-3">
                <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center" style={{ background: summaryTheme.card }}>
                  {outcome === 'loss' ? <TrendingDown className="h-5 w-5" /> : <TrendingUp className="h-5 w-5" />}
                </span>
                <div>
                  <div className="text-[11px] font-extrabold" style={{ color: summaryTheme.subText }}>
                    {summaryTheme.badgeLabel} — معاينة فورية
                  </div>
                  <div className="font-num text-xl font-black text-white">
                    {fmtMoney(netProfit)} <span className="text-xs font-bold">({fmtNum(marginPct, 1)}% هامش)</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-center">
                <div className="rounded-xl px-3 py-1.5" style={{ background: summaryTheme.card }}>
                  <div className="text-[9.5px]" style={{ color: summaryTheme.subText }}>{summaryTheme.unitLabel}</div>
                  <div className="font-num text-sm font-black">{fmtMoney(unitProfit)}</div>
                </div>
                <div className="rounded-xl px-3 py-1.5" style={{ background: summaryTheme.card }}>
                  <div className="text-[9.5px]" style={{ color: summaryTheme.subText }}>إجمالي المبيعات</div>
                  <div className="font-num text-sm font-black">{fmtMoney(totalRevenue)}</div>
                </div>
                <div className="rounded-xl px-3 py-1.5" style={{ background: summaryTheme.card }}>
                  <div className="text-[9.5px]" style={{ color: summaryTheme.subText }}>نقطة التعادل</div>
                  <div className="font-num text-sm font-black">{fmtNum(breakEvenUnits, 0)} قطعة</div>
                </div>
              </div>
            </div>
          )}

          {renderStepFooter(
            4,
            'الملخص والنتيجة',
            step4Valid,
            step4Done,
            [
              { label: `حجم الطلبية > ${fmtNum(0, 0)}`, ok: safeOrderSize > 0 },
              { label: `وزن القطعة > ${fmtNum(0, 0)}`, ok: safeUnitWeightG > 0 },
              { label: `عدد القطع > ${fmtNum(0, 0)}`, ok: netUnits > 0 },
              { label: `سعر البيع > ${fmtNum(0, 0)}`, ok: safeSellingPrice > 0 },
            ],
            'operating'
          )}
        </div>
      )}

      {/* ==================== TAB 5: الملخص والنتيجة (DYNAMIC ALL-GREEN PROFIT / ALL-RED LOSS!) ==================== */}
      <div className={activeTab === 'summary' ? 'space-y-5' : 'hidden print:block space-y-5'}>
        {!isAllReady && (
          <div
            className="rounded-2xl border-2 px-4 py-3 text-white flex flex-wrap items-center justify-between gap-3 text-xs no-print"
            style={{ background: SOLID_AMBER, borderColor: SOLID_AMBER_DEEP }}
          >
            <div className="font-extrabold">
              بعض البيانات الأساسية لم تكتمل بعد — ستتحدّث أرقام الملخص ولون الربح/الخسارة تلقائياً فور إدخالها:
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {!step1Valid && (
                <button
                  type="button"
                  onClick={() => setActiveTab('formula')}
                  className="rounded-lg bg-white text-amber-950 px-2.5 py-1 text-[11px] font-black cursor-pointer hover:brightness-95"
                >
                  1. اسم التركيبة
                </button>
              )}
              {!step2Valid && (
                <button
                  type="button"
                  onClick={() => setActiveTab('ingredients')}
                  className="rounded-lg bg-white text-amber-950 px-2.5 py-1 text-[11px] font-black cursor-pointer hover:brightness-95"
                >
                  2. الخامات (100%)
                </button>
              )}
              {!step4Valid && (
                <button
                  type="button"
                  onClick={() => setActiveTab('pricing')}
                  className="rounded-lg bg-white text-amber-950 px-2.5 py-1 text-[11px] font-black cursor-pointer hover:brightness-95"
                >
                  4. الطلبية وسعر البيع
                </button>
              )}
              <button
                type="button"
                onClick={loadExample}
                className="rounded-lg px-2.5 py-1 text-[11px] font-black text-white border border-white cursor-pointer hover:brightness-110"
                style={{ background: '#0f172a' }}
              >
                تعبئة مثال تجريبي
              </button>
            </div>
          </div>
        )}
          {/* Hero Outcome Banner — ALL GREEN when profit, ALL RED when loss */}
          <div
            className="rounded-3xl border-2 p-5 sm:p-6 text-white shadow-lg space-y-5"
            style={{ background: summaryTheme.grad, borderColor: summaryTheme.deep }}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black text-white border border-white"
                    style={{ background: summaryTheme.card }}
                  >
                    {outcome === 'loss' ? <TrendingDown className="h-3.5 w-3.5" /> : <TrendingUp className="h-3.5 w-3.5" />}
                    <span>{summaryTheme.badgeLabel}</span>
                  </span>
                  <QualityTierBadge tier={qualityTier} size="xs" />
                  {code && (
                    <span className="font-num rounded-md px-2 py-0.5 text-[11px] font-extrabold text-white" style={{ background: summaryTheme.card }} dir="ltr">
                      {code}
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-lg sm:text-xl font-black text-white">{name || 'تركيبة بدون اسم'}</h2>
                  <p className="text-xs mt-0.5" style={{ color: summaryTheme.subText }}>
                    {summaryTheme.headline} ·{' '}
                    <span className="font-num font-extrabold text-white">
                      {fmtNum(safeOrderSize, safeOrderSize % 1 === 0 ? 0 : 2)} {unitAr(orderUnit)}
                    </span>{' '}
                    ({fmtNum(totalOrderKg, 2)} كجم) ={' '}
                    <span className="font-num font-extrabold text-white">
                      {fmtNum(netUnits, 0)} {productUnitLabel} صافية
                    </span>{' '}
                    ({fmtNum(safeUnitWeightInput, safeUnitWeightInput % 1 === 0 ? 0 : 2)} {itemMeasureLabel} / {productUnitLabel} · {fmtNum(cartonsCount, 0)} {packUnitLabel})
                  </p>
                </div>

                <div className="flex flex-wrap items-baseline gap-4 pt-1">
                  <div className="font-num text-3xl sm:text-5xl font-black text-white tracking-tight">
                    {netProfit > 0 ? '+' : ''}
                    {fmtMoney(netProfit)}
                  </div>
                  <div className="space-y-0.5 text-xs font-extrabold" style={{ color: summaryTheme.subText }}>
                    <div className="font-num">هامش الربح من المبيعات: <strong className="text-white">{fmtNum(marginPct, 2)}%</strong></div>
                    <div className="font-num">العائد على التكلفة (ROI): <strong className="text-white">{fmtNum(markupPct, 2)}%</strong></div>
                  </div>
                </div>

                {/* If loss, show actionable solid fix button */}
                {outcome === 'loss' && (
                  <div
                    className="rounded-xl border border-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs no-print"
                    style={{ background: summaryTheme.card }}
                  >
                    <span>
                      سعر البيع أقل من تكلفة القطعة بمقدار{' '}
                      <strong className="font-num text-white">{fmtMoney(Math.abs(unitProfit))}</strong>. ارفع السعر إلى{' '}
                      <strong className="font-num text-white">{fmtMoney(unitCost)}</strong> على الأقل للتعادل.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const safe30 = Number((unitCost / 0.75).toFixed(2));
                        setSellingPrice(safe30);
                        toast(`تم تعديل السعر إلى ${fmtMoneyText(safe30)} (هامش 25% ربح)`, 'success');
                      }}
                      className="bravo-btn rounded-lg bg-white text-red-900 px-3 py-1.5 text-[11px] font-black cursor-pointer hover:brightness-95 shrink-0"
                    >
                      ارفع السعر لهامش {fmtNum(25, 0)}%
                    </button>
                  </div>
                )}
              </div>

              {/* Full-Bleed Responsive Product Photo */}
              <div
                className="relative w-full sm:w-72 lg:w-80 xl:w-96 aspect-[16/9] rounded-2xl overflow-hidden border-2 border-white shrink-0 shadow-md"
              >
                <FullFrameImage src={imageUrl || defaultImg} alt={name} zoomable className="absolute inset-0 h-full w-full" />
              </div>
            </div>

            {/* 8 Outcome-Colored Solid KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'إجمالي المبيعات (الإيراد)', val: fmtMoney(totalRevenue), sub: `${fmtMoneyText(safeSellingPrice)} × ${fmtNum(netUnits, 0)} ${productUnitLabel}` },
                { label: 'إجمالي تكلفة الطلبية', val: fmtMoney(opCalc.grandTotalCost), sub: `${fmtMoneyText(costPerOrderUnitFull)} / ${unitAr(orderUnit)} · ${fmtMoneyText(costPerKgFull)} / كجم` },
                { label: outcome === 'loss' ? 'صافي خسارة الطلبية' : 'صافي ربح الطلبية', val: `${netProfit > 0 ? '+' : ''}${fmtMoneyText(netProfit)}`, sub: `هامش ${fmtNum(marginPct, 1)}%` },
                { label: `${outcome === 'loss' ? 'خسارة' : 'ربح'} الـ${productUnitLabel}`, val: `${unitProfit > 0 ? '+' : ''}${fmtMoneyText(unitProfit)}`, sub: `${packUnitLabel}: ${fmtMoneyText(unitProfit * unitsPerCarton)}` },
                { label: 'تكلفة الخامات (الطلبية)', val: fmtMoney(ingCalc.totalRawCost), sub: `${fmtMoneyText(rawCostPerUnit)} / ${productUnitLabel}` },
                { label: 'التشغيل والتغليف والهادر', val: fmtMoney(opCalc.totalOperatingAndPack + opCalc.wasteCost), sub: `${fmtMoneyText(opCostPerUnit)} / ${productUnitLabel}` },
                { label: `تكلفة الـ${productUnitLabel} الواحدة`, val: fmtMoney(unitCost), sub: `${packUnitLabel}: ${fmtMoneyText(unitCost * unitsPerCarton)}${taxPct > 0 ? ` · ضريبة ${fmtMoneyText(taxPerUnit)}` : ''}` },
                { label: 'نقطة التعادل', val: `${fmtNum(breakEvenUnits, 0)} ${productUnitLabel}`, sub: breakEvenUnits <= netUnits ? `${fmtNum(breakEvenPctOfOrder, 1)}% من الطلبية` : 'تتجاوز حجم الطلبية!' },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-2xl border border-white px-3.5 py-3 text-center"
                  style={{ background: summaryTheme.card }}
                >
                  <div className="text-[10.5px] font-bold" style={{ color: summaryTheme.subText }}>
                    {k.label}
                  </div>
                  <div className="font-num text-base sm:text-lg font-black text-white mt-1">
                    {k.val}
                  </div>
                  <div className="font-num text-[10px] mt-0.5 truncate" style={{ color: summaryTheme.subText }}>
                    {k.sub}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Comprehensive Cost Breakdown Table (bordered with outcome green/red!) */}
          <div
            className="bravo-table-shell border-2"
            style={{ borderColor: summaryTheme.border }}
          >
            <div
              className="bravo-table-bar flex flex-wrap items-center justify-between gap-2 text-white"
              style={{ background: summaryTheme.grad }}
            >
              <div>
                <h3 className="text-sm font-black text-white">تفصيل التكلفة الشامل — للقطعة وللطلبية كاملة</h3>
                <p className="text-[11px]" style={{ color: summaryTheme.subText }}>
                  كل بند ظاهر بمبلغه للقطعة وللطلبية ونسبته من إجمالي التكلفة
                </p>
              </div>
              <span
                className="font-num rounded-full px-3 py-1 text-xs font-black text-white border border-white"
                style={{ background: summaryTheme.card }}
              >
                {fmtNum(detailedBreakdown.length, 0)} بند
              </span>
            </div>
            <div className="bravo-table-scroll">
              <table className="bravo-table">
                <thead>
                  <tr>
                    <th className="w-10">#</th>
                    <th>البند</th>
                    <th className="w-24">الفئة</th>
                    <th className="w-36">للقطعة الواحدة</th>
                    <th className="w-36">للطلبية كاملة</th>
                    <th className="w-28">النسبة %</th>
                  </tr>
                </thead>
                <tbody>
                  {detailedBreakdown.map((b, i) => {
                    const share = opCalc.grandTotalCost > 0 ? (b.amount / opCalc.grandTotalCost) * 100 : 0;
                    return (
                      <tr key={b.key}>
                        <td className="font-num font-bold text-xs">{fmtNum(i + 1, 0)}</td>
                        <td className="font-bold text-xs">{b.label}</td>
                        <td>
                          <span
                            className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
                            style={{ background: summaryTheme.grad }}
                          >
                            {b.group}
                          </span>
                        </td>
                        <td className="font-num font-bold text-xs">{fmtMoney(b.amount / safeDivUnits)}</td>
                        <td className="font-num font-extrabold text-xs">{fmtMoney(b.amount)}</td>
                        <td className="font-num font-bold text-xs">{fmtNum(share, 1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="font-black text-xs">إجمالي تكلفة الطلبية</td>
                    <td className="font-num font-black text-xs">{fmtMoney(unitCost)}</td>
                    <td className="font-num font-black text-xs">{fmtMoney(opCalc.grandTotalCost)}</td>
                    <td className="font-num font-black text-xs">{fmtNum(100, 0)}%</td>
                  </tr>
                  <tr>
                    <td colSpan={3} className="font-black text-xs">إجمالي المبيعات (الإيراد)</td>
                    <td className="font-num font-black text-xs">{fmtMoney(safeSellingPrice)}</td>
                    <td className="font-num font-black text-xs">{fmtMoney(totalRevenue)}</td>
                    <td className="font-num font-bold text-xs">—</td>
                  </tr>
                  <tr style={{ background: summaryTheme.grad, color: '#ffffff' }}>
                    <td colSpan={3} className="font-black text-sm text-white">
                      {outcome === 'loss' ? 'صافي الخسارة' : outcome === 'profit' ? 'صافي الربح' : 'التعادل (صفر)'}
                    </td>
                    <td className="font-num font-black text-sm text-white">
                      {unitProfit > 0 ? '+' : ''}
                      {fmtMoney(unitProfit)}
                    </td>
                    <td className="font-num font-black text-sm text-white">
                      {netProfit > 0 ? '+' : ''}
                      {fmtMoney(netProfit)}
                    </td>
                    <td className="font-num font-black text-sm text-white">{fmtNum(marginPct, 2)}%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Outcome-colored Action Bar */}
          <div
            className="rounded-2xl border-2 p-4 flex flex-wrap items-center justify-between gap-3 no-print"
            style={{ background: 'var(--bg-elevated)', borderColor: summaryTheme.border }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('pricing')}
                className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>تعديل السعر / الطلبية</span>
              </button>
              <button
                type="button"
                onClick={() => void copySummaryText()}
                className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--bg-surface)', borderColor: summaryTheme.border, color: 'var(--text-primary)' }}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>نسخ الملخص</span>
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110"
                style={{ background: summaryTheme.grad, borderColor: summaryTheme.deep }}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>تصدير Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={openCostingPrint}
                className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110"
                style={{ background: summaryTheme.card, borderColor: summaryTheme.deep }}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>طباعة PDF</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveScenario()}
                className="bravo-btn rounded-xl border px-4 py-2 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 shadow-sm"
                style={{ background: summaryTheme.grad, borderColor: summaryTheme.deep }}
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'جاري الحفظ...' : 'حفظ كسيناريو'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('analytics')}
                className="bravo-btn rounded-xl border px-4 py-2 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 shadow-sm"
                style={{ background: ACCENT_GRAD, borderColor: ACCENT_DEEP }}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>عرض الإحصائيات والرسوم</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
      </div>

      {/* ==================== TAB 6: الإحصائيات والرسوم البيانية ==================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-5 no-print">
          {!hasCalculatedOutcome && (
            <div
              className="rounded-2xl border-2 px-4 py-3 text-white flex flex-wrap items-center justify-between gap-3 text-xs"
              style={{ background: SOLID_AMBER, borderColor: SOLID_AMBER_DEEP }}
            >
              <span className="font-extrabold">
                أدخل الخامات وحجم الطلبية وسعر البيع لتظهر الرسوم البيانية بالكامل، أو جرّب مثالاً سريعاً:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('pricing')}
                  className="rounded-lg bg-white text-amber-950 px-2.5 py-1 text-[11px] font-black cursor-pointer hover:brightness-95"
                >
                  الطلبية والتسعير
                </button>
                <button
                  type="button"
                  onClick={loadExample}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-black text-white border border-white cursor-pointer hover:brightness-110"
                  style={{ background: '#0f172a' }}
                >
                  تعبئة مثال تجريبي
                </button>
              </div>
            </div>
          )}
          {/* Top 4 Quick Ratio Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-white text-center">
            <div className="rounded-2xl p-4 shadow-sm" style={{ background: SOLID_SKY }}>
              <div className="text-[11px] font-bold">نسبة الخامات من التكلفة</div>
              <div className="font-num text-xl font-black mt-1">
                {fmtNum(opCalc.grandTotalCost > 0 ? (ingCalc.totalRawCost / opCalc.grandTotalCost) * 100 : 0, 1)}%
              </div>
              <div className="font-num text-[10.5px] mt-0.5">{fmtMoney(ingCalc.totalRawCost)}</div>
            </div>
            <div className="rounded-2xl p-4 shadow-sm" style={{ background: ACCENT_GRAD }}>
              <div className="text-[11px] font-bold">نسبة التشغيل والعبوات</div>
              <div className="font-num text-xl font-black mt-1">
                {fmtNum(opCalc.grandTotalCost > 0 ? (opCalc.totalOperatingAndPack / opCalc.grandTotalCost) * 100 : 0, 1)}%
              </div>
              <div className="font-num text-[10.5px] mt-0.5">{fmtMoney(opCalc.totalOperatingAndPack)}</div>
            </div>
            <div className="rounded-2xl p-4 shadow-sm" style={{ background: SOLID_AMBER }}>
              <div className="text-[11px] font-bold">الهادر + الضريبة</div>
              <div className="font-num text-xl font-black mt-1">
                {fmtNum(opCalc.grandTotalCost > 0 ? ((opCalc.wasteCost + opCalc.taxAmount) / opCalc.grandTotalCost) * 100 : 0, 1)}%
              </div>
              <div className="font-num text-[10.5px] mt-0.5">{fmtMoney(opCalc.wasteCost + opCalc.taxAmount)}</div>
            </div>
            <div className="rounded-2xl p-4 shadow-sm" style={{ background: summaryTheme.grad }}>
              <div className="text-[11px] font-bold">{outcome === 'loss' ? 'نسبة الخسارة' : 'هامش الربح الصافي'}</div>
              <div className="font-num text-xl font-black mt-1">{fmtNum(marginPct, 1)}%</div>
              <div className="font-num text-[10.5px] mt-0.5">{fmtMoney(netProfit)}</div>
            </div>
          </div>

          {/* Row 1: Donut Cost Structure + Revenue vs Cost vs Net Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Chart 1: Donut Cost Breakdown */}
            <div className="bravo-card p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  توزيع هيكل التكلفة
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  حصة كل مجموعة رئيسية من إجمالي تكلفة الطلبية ({fmtMoneyText(opCalc.grandTotalCost)})
                </p>
              </div>
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={92}
                      paddingAngle={2}
                    >
                      {donutData.map((d) => (
                        <Cell key={d.name} fill={d.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => fmtMoneyText(val)}
                      contentStyle={chartTooltipStyle}
                      itemStyle={chartTooltipTextStyle}
                      labelStyle={chartTooltipTextStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                {donutData.map((d) => {
                  const pct = opCalc.grandTotalCost > 0 ? (d.value / opCalc.grandTotalCost) * 100 : 0;
                  return (
                    <div
                      key={d.name}
                      className="rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: d.color }} />
                        <span className="truncate font-bold">{d.name}</span>
                      </span>
                      <span className="font-num font-black shrink-0">{fmtNum(pct, 1)}%</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 2: Cost vs Revenue vs Net Profit/Loss */}
            <div className="bravo-card p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  مقارنة التكلفة بالمبيعات والصافي
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  مقارنة مباشرة على مستوى الطلبية كاملة ({fmtNum(netUnits, 0)} قطعة)
                </p>
              </div>
              <div className="h-72 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonChartData} margin={{ top: 16, right: 16, left: 10, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                    <XAxis dataKey="name" tick={{ fill: chartAxisPrimaryFill, fontSize: 11, fontWeight: 700 }} />
                    <YAxis tick={{ fill: chartAxisMutedFill, fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: number, _name, item) => {
                        const raw = (item?.payload as { raw?: number } | undefined)?.raw;
                        return fmtMoneyText(raw !== undefined ? raw : val);
                      }}
                      contentStyle={chartTooltipStyle}
                      itemStyle={chartTooltipTextStyle}
                      labelStyle={chartTooltipTextStyle}
                    />
                    <Bar dataKey="value" radius={[10, 10, 0, 0]} maxBarSize={72}>
                      {comparisonChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 2: Break-Even Area Curve + Top Raw Materials */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Chart 3: Break-Even Curve */}
            <div className="bravo-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    منحنى نقطة التعادل (Break-Even)
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    الإيراد التراكمي مقابل التكلفة التراكمية حسب عدد القطع المباعة
                  </p>
                </div>
                <span
                  className="font-num rounded-full px-2.5 py-1 text-[10.5px] font-black text-white"
                  style={{ background: summaryTheme.grad }}
                >
                  التعادل: {fmtNum(breakEvenUnits, 0)} قطعة
                </span>
              </div>
              <div className="h-72 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={breakEvenChartData} margin={{ top: 14, right: 16, left: 10, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                    <XAxis dataKey="units" tick={{ fill: chartAxisPrimaryFill, fontSize: 11 }} />
                    <YAxis tick={{ fill: chartAxisMutedFill, fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: number, key: string) => [
                        fmtMoneyText(val),
                        key === 'revenue' ? 'الإيراد التراكمي' : 'التكلفة التراكمية',
                      ]}
                      labelFormatter={(u) => `${u} قطعة`}
                      contentStyle={chartTooltipStyle}
                      itemStyle={chartTooltipTextStyle}
                      labelStyle={chartTooltipTextStyle}
                    />
                    <Area type="monotone" dataKey="cost" stroke="#ea580c" strokeWidth={2.5} fill="#ea580c" fillOpacity={0.22} />
                    <Area type="monotone" dataKey="revenue" stroke="#059669" strokeWidth={2.5} fill="#059669" fillOpacity={0.22} />
                    {breakEvenUnits > 0 && breakEvenUnits <= (breakEvenChartData[breakEvenChartData.length - 1]?.units || 0) && (
                      <ReferenceLine x={breakEvenUnits} stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={2} />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> الإيراد التراكمي</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> التكلفة التراكمية</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> نقطة التعادل</span>
              </div>
            </div>

            {/* Chart 4: Top Raw Materials Cost */}
            <div className="bravo-card p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  أعلى المواد الخام تكلفةً
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  ترتيب الخامات حسب تأثيرها على تكلفة الطلبية
                </p>
              </div>
              <div className="h-72 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topIngredientsChart} layout="vertical" margin={{ top: 8, right: 20, left: 10, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                    <XAxis type="number" tick={{ fill: chartAxisMutedFill, fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={120} tick={{ fill: chartAxisPrimaryFill, fontSize: 10.5, fontWeight: 700 }} />
                    <Tooltip
                      formatter={(val: number) => [fmtMoneyText(val), 'التكلفة']}
                      contentStyle={chartTooltipStyle}
                      itemStyle={chartTooltipTextStyle}
                      labelStyle={chartTooltipTextStyle}
                    />
                    <Bar dataKey="cost" fill="#0284c7" radius={[0, 8, 8, 0]} maxBarSize={26} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 3: Margin Sensitivity Simulation */}
          <div className="bravo-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  محاكاة حساسية هامش الربح ({fmtNum(10, 0)}% ← {fmtNum(60, 0)}%)
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  صافي ربح الطلبية المتوقع عند كل هامش ربح — العمود الأخضر الأقرب لهامشك الحالي ({fmtNum(marginPct, 1)}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('summary')}
                className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer hover:brightness-110"
                style={{ background: summaryTheme.grad, borderColor: summaryTheme.deep }}
              >
                العودة للملخص
              </button>
            </div>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={marginSensitivityData} margin={{ top: 12, right: 16, left: 10, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                  <XAxis dataKey="margin" tick={{ fill: chartAxisPrimaryFill, fontSize: 11, fontWeight: 700 }} />
                  <YAxis tick={{ fill: chartAxisMutedFill, fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: number, _k, item) => {
                      const p = (item?.payload as { price?: number } | undefined)?.price ?? 0;
                      return [`${fmtMoneyText(val)} (سعر القطعة: ${fmtMoneyText(p)})`, 'صافي ربح الطلبية'];
                    }}
                    contentStyle={chartTooltipStyle}
                    itemStyle={chartTooltipTextStyle}
                    labelStyle={chartTooltipTextStyle}
                  />
                  <Bar dataKey="profit" radius={[8, 8, 0, 0]} maxBarSize={52}>
                    {marginSensitivityData.map((d) => (
                      <Cell key={d.margin} fill={d.isNearCurrent ? '#059669' : '#ea580c'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 7: السيناريوهات المحفوظة ==================== */}
      {activeTab === 'scenarios' && (
        <div className="bravo-table-shell no-print">
          <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold">السيناريوهات المحفوظة والمقارنة</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                حمّل أي سيناريو لتعديله في التابات، أو عدّل اسمه وسعره، أو احذفه
              </p>
            </div>
            <span
              className="font-num rounded-full px-3 py-1 text-xs font-black text-white"
              style={{ background: ACCENT_GRAD }}
            >
              {fmtNum(scenarios.length, 0)} سيناريو
            </span>
          </div>
          <div className="bravo-table-scroll">
            <table className="bravo-table">
              <thead>
                <tr>
                  <th className="w-10">#</th>
                  <th className="min-w-[200px]">اسم السيناريو</th>
                  <th>الوزن</th>
                  <th>القطع</th>
                  <th>تكلفة القطعة</th>
                  <th>سعر البيع</th>
                  <th>ربح القطعة</th>
                  <th>التعادل</th>
                  <th>الهامش %</th>
                  <th>صافي الطلبية</th>
                  <th>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center">
                      <div className="space-y-2 max-w-sm mx-auto">
                        <div className="text-sm font-extrabold">لا توجد سيناريوهات محفوظة بعد</div>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          أكمل حساب أي تركيبة في التابات ثم اضغط «حفظ كسيناريو» لمقارنتها هنا.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  scenarios.map((s, idx) => {
                    const ordProfit = Number(s.result?.orderProfit || 0);
                    const isLoss = ordProfit < 0;
                    const isBestP = bestProfitId === s.id;
                    const isBestM = bestMarginId === s.id;
                    return (
                      <tr key={s.id}>
                        <td className="font-num font-bold text-xs">{fmtNum(idx + 1, 0)}</td>
                        <td className="font-bold text-xs">
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            <span>{s.name}</span>
                            {isBestP && (
                              <span className="rounded-full px-2 py-0.5 text-[9.5px] font-black text-white" style={{ background: SOLID_GREEN }}>
                                أعلى ربح
                              </span>
                            )}
                            {isBestM && (
                              <span className="rounded-full px-2 py-0.5 text-[9.5px] font-black text-white" style={{ background: SOLID_SKY }}>
                                أفضل هامش
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="font-num text-xs">{fmtNum(Number(s.input?.orderWeightKg || 0), 1)}</td>
                        <td className="font-num text-xs">{fmtNum(Number(s.result?.expectedUnitsAfterWaste || 0), 0)}</td>
                        <td className="font-num text-xs">{fmtMoney(s.result?.unitCost || 0)}</td>
                        <td className="font-num text-xs font-bold">{fmtMoney(s.result?.effectiveSellingPrice || s.result?.suggestedSellingPrice || 0)}</td>
                        <td
                          className="font-num text-xs font-extrabold"
                          style={{
                            color: isLoss
                              ? (isLightTheme ? '#be123c' : '#f87171')
                              : (isLightTheme ? '#047857' : '#34d399'),
                          }}
                        >
                          {fmtMoney(s.result?.unitProfit || 0)}
                        </td>
                        <td className="font-num text-xs">{fmtNum(Number(s.result?.breakEvenUnits || 0), 0)}</td>
                        <td>
                          <span
                            className="font-num inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-black text-white"
                            style={{ background: isLoss ? SOLID_RED : SOLID_GREEN }}
                          >
                            {fmtNum(Number(s.result?.profitMarginPct || 0), 1)}%
                          </span>
                        </td>
                        <td
                          className="font-num text-xs font-black"
                          style={{
                            color: isLoss
                              ? (isLightTheme ? '#be123c' : '#f87171')
                              : (isLightTheme ? '#047857' : '#34d399'),
                          }}
                        >
                          {fmtMoney(ordProfit)}
                        </td>
                        <td>
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => loadScenario(s)}
                              className="bravo-btn rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold text-white cursor-pointer hover:brightness-110"
                              style={{ background: SOLID_SKY, borderColor: SOLID_SKY_DEEP }}
                            >
                              تحميل
                            </button>
                            <RowActionButtons
                              size="xs"
                              onEdit={() => setEditScen(s)}
                              onDelete={() => setDelScen(s)}
                            />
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
      )}

      {/* ==================== IMPORT FORMULA MODAL ==================== */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="استيراد تركيبة جاهزة"
        subtitle="اختر تركيبة لسحب اسمها ومكوناتها وأسعار المخزون الحية تلقائياً"
        icon={<Icon3D name="formulations" className="h-5 w-5" glow={false} />}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3 text-xs">
          <input
            value={importSearch}
            onChange={(e) => setImportSearch(e.target.value)}
            placeholder="ابحث بالاسم أو الكود أو التصنيف..."
            className="bravo-input w-full px-3.5 py-2"
          />
          <div className="max-h-96 overflow-y-auto space-y-2 pe-1">
            {filteredFormulas.length === 0 ? (
              <p className="text-center py-8" style={{ color: 'var(--text-muted)' }}>
                لا توجد تركيبات مطابقة في القسم الحالي.
              </p>
            ) : (
              filteredFormulas.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => void importFormula(f)}
                  className="w-full rounded-xl border p-3 text-start flex items-center gap-3 hover:brightness-110 transition-all cursor-pointer"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="relative w-20 sm:w-24 aspect-[16/9] rounded-lg overflow-hidden border shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
                    <FullFrameImage src={f.image_url || defaultImg} alt={f.name_ar} className="absolute inset-0 h-full w-full" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                        {f.name_ar}
                      </span>
                      {f.quality_tier && <QualityTierBadge tier={f.quality_tier} size="xs" />}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="bravo-code-chip" dir="ltr">{f.code}</span>
                      {f.subcategory && <span>{resolveSubcategoryLabel(f.subcategory)}</span>}
                      {f.base_batch_size_kg && (
                        <span className="font-num">{fmtNum(Number(f.base_batch_size_kg), 0)} كجم</span>
                      )}
                    </div>
                  </div>
                  <span
                    className="rounded-lg px-3 py-1.5 text-[11px] font-extrabold text-white shrink-0"
                    style={{ background: ACCENT_GRAD }}
                  >
                    استيراد
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* ==================== EDIT / DELETE SCENARIO MODALS ==================== */}
      <QuickEditModal
        open={Boolean(editScen)}
        onClose={() => setEditScen(null)}
        title={`تعديل السيناريو: ${editScen?.name || ''}`}
        initialValues={{
          name: editScen?.name || '',
          targetMarginPct: editScen ? Number(editScen.input?.desiredMarginPct ?? 30) : 30,
          sellingPrice: editScen
            ? Number(editScen.input?.sellingPricePerUnit ?? editScen.result?.effectiveSellingPrice ?? 0)
            : 0,
        }}
        fields={[
          { key: 'name', label: 'اسم السيناريو', required: true, fullWidth: true },
          { key: 'targetMarginPct', label: 'هامش الربح المستهدف (%)', type: 'number', step: '0.1' },
          { key: 'sellingPrice', label: `سعر البيع للقطعة (${currSym})`, type: 'number', step: '0.01' },
        ]}
        onSave={async (v) => {
          if (!editScen) return;
          try {
            await apiFetch('/api/v1/costing', {
              method: 'PATCH',
              body: JSON.stringify({ id: editScen.id, ...v }),
            });
            const sRes = await apiFetch<{ scenarios: SavedScenario[] }>('/api/v1/costing');
            setScenarios(sRes.scenarios || []);
            toast('تم تحديث السيناريو بنجاح', 'success');
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delScen)}
        onClose={() => setDelScen(null)}
        itemName={delScen?.name}
        onConfirm={async () => {
          if (!delScen) return;
          await deleteScenario(delScen.id);
          setDelScen(null);
        }}
      />
    </div>
  );
}
