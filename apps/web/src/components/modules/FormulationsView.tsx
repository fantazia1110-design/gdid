'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Beaker, Check, ChevronDown, ChevronUp, ClipboardList, DollarSign, ListOrdered, Loader2, Percent } from 'lucide-react';
import { Icon3D } from '../Icons3D';
import {
  FORMULATION_QUALITY_TIERS,
  INDUSTRIAL_DEPARTMENTS,
  convertUnitCost,
  type UnitDefinition,
  normalizeQualityTier,
  type FormulationQualityTier,
  type IndustrialDepartmentCode,
} from '@bravo/core/client';
import { useApp } from '../AppContext';
import { buildFormulationBatchBundle, deptLabel } from '@/lib/document-templates';
import { downloadXlsxFile } from '@/lib/print-engine';
import { assetUrl } from '@/lib/static-preview';
import {
  batchUnitMetrics,
  targetWeightForBatchUnit,
  buildAllMeasurementUnits,
  formatCleanQtyInput,
  getPresetsForUnit,
  kgToUnit,
  toBravoUnitOptions,
  unitToKg,
} from '@/lib/unit-options';
import { WORLD_MAP, type IndustrialWorld } from '@/lib/worlds';
import { SECTION_THEMES } from '@/lib/section-themes';

const FORMULA_IMG_VERSION = '2';
const FORMULA_TIER_COLORS: Record<FormulationQualityTier, string> = { vip: '#92550b', medium: '#075d98', economy: '#08744f' };
const FORMULA_TIER_GRADIENTS: Record<FormulationQualityTier, string> = {
  vip: 'linear-gradient(135deg, #c2831a 0%, #a16207 52%, #713f12 100%)',
  medium: 'linear-gradient(135deg, #0284c7 0%, #0369a1 52%, #075985 100%)',
  economy: 'linear-gradient(135deg, #059669 0%, #047857 52%, #065f46 100%)',
};
const FORMULA_TIER_ICONS = { vip: 'award', medium: 'star', economy: 'layers' } as const;
const FORMULA_INGREDIENT_BADGES: Record<'material' | 'quantity' | 'ratio' | 'price' | 'cost', React.CSSProperties> = {
  material: { background: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent) 54%, var(--accent-deep) 100%)', borderColor: 'color-mix(in srgb, var(--accent) 54%, #ffffff)', boxShadow: 'inset 0 2px 0 #ffffff70, 0 6px 11px color-mix(in srgb, var(--accent) 28%, transparent)' },
  quantity: { background: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent) 54%, var(--accent-deep) 100%)', borderColor: 'color-mix(in srgb, var(--accent) 54%, #ffffff)', boxShadow: 'inset 0 2px 0 #ffffff70, 0 6px 11px color-mix(in srgb, var(--accent) 28%, transparent)' },
  ratio: { background: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent) 54%, var(--accent-deep) 100%)', borderColor: 'color-mix(in srgb, var(--accent) 54%, #ffffff)', boxShadow: 'inset 0 2px 0 #ffffff70, 0 6px 11px color-mix(in srgb, var(--accent) 28%, transparent)' },
  price: { background: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent) 54%, var(--accent-deep) 100%)', borderColor: 'color-mix(in srgb, var(--accent) 54%, #ffffff)', boxShadow: 'inset 0 2px 0 #ffffff70, 0 6px 11px color-mix(in srgb, var(--accent) 28%, transparent)' },
  cost: { background: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent) 54%, var(--accent-deep) 100%)', borderColor: 'color-mix(in srgb, var(--accent) 54%, #ffffff)', boxShadow: 'inset 0 2px 0 #ffffff80, 0 6px 11px color-mix(in srgb, var(--accent) 28%, transparent)' },
};

const SEEDED_FORMULA_IMAGES: Record<string, string> = {
  'FM-DET-101': `/images/fm-det-101.jpg?v=${FORMULA_IMG_VERSION}`,
  'FM-DET-102': `/images/fm-det-102.jpg?v=${FORMULA_IMG_VERSION}`,
  'FM-DET-103': `/images/fm-det-103.jpg?v=${FORMULA_IMG_VERSION}`,
  'FM-COS-201': `/images/fm-cos-201.jpg?v=${FORMULA_IMG_VERSION}`,
  'FM-COS-202': `/images/fm-cos-202.jpg?v=${FORMULA_IMG_VERSION}`,
  'FM-COS-203': `/images/fm-cos-203.jpg?v=${FORMULA_IMG_VERSION}`,
  'FM-PER-301': `/images/fm-per-301.jpg?v=${FORMULA_IMG_VERSION}`,
  'FM-PER-302': `/images/fm-per-302.jpg?v=${FORMULA_IMG_VERSION}`,
  'FM-PER-303': `/images/fm-per-303.jpg?v=${FORMULA_IMG_VERSION}`,
};

const GENERIC_DEPT_IMG_RE = /^(\/gdid)?\/images\/dept-(detergents|cosmetics|perfumes)\.jpg(\?.*)?$/i;
const SEEDED_FM_IMG_RE = /^(\/gdid)?\/images\/(fm-[a-z]{3}-\d{3}\.jpg)(\?.*)?$/i;

function resolveFormulaImage(f: { code?: string | null; department?: string | null; image_url?: string | null }): string {
  const raw = (f.image_url || '').trim();
  if (raw && !GENERIC_DEPT_IMG_RE.test(raw)) {
    const fmMatch = raw.match(SEEDED_FM_IMG_RE);
    if (fmMatch) {
      return assetUrl(`/images/${fmMatch[2]}?v=${FORMULA_IMG_VERSION}`);
    }
    return assetUrl(raw);
  }
  const codeKey = (f.code || '').trim().toUpperCase();
  if (codeKey && SEEDED_FORMULA_IMAGES[codeKey]) {
    return assetUrl(SEEDED_FORMULA_IMAGES[codeKey]);
  }
  const dept = f.department as IndustrialWorld | undefined;
  return (dept && WORLD_MAP[dept]?.img) || assetUrl('/images/hero-lab.png');
}

const BOUTIQUE_TIER_PILL: Record<
  FormulationQualityTier,
  { ar: string; en: string; lightBg: string; lightText: string; darkBg: string; darkText: string }
> = {
  vip: {
    ar: 'فاخر VIP',
    en: 'VIP',
    lightBg: '#fdf2dc',
    lightText: '#7c4a03',
    darkBg: '#92550b',
    darkText: '#ffffff',
  },
  medium: {
    ar: 'قياسي',
    en: 'Standard',
    lightBg: '#e4eefc',
    lightText: '#1e3a8a',
    darkBg: '#075d98',
    darkText: '#ffffff',
  },
  economy: {
    ar: 'تجاري',
    en: 'Economy',
    lightBg: '#def5e9',
    lightText: '#075e40',
    darkBg: '#08744f',
    darkText: '#ffffff',
  },
};
import { ConfirmDeleteModal, DataTable, DeptBadge, FullFrameImage, Modal, QualityTierBadge, QualityTierFilterDropdown, QualityTierSelector, RowActionButtons, SectionHeader, SegmentedTabs, SkeletonGrid, StatusBadge, ViewToggle, ZoomableThumb, BravoSelect, solidGradientFor } from '../ui';

interface DraftPrepStep {
  stepNo: number;
  title: string;
  instruction: string;
  stirringMinutes: number;
  stirringRpm: number;
  temperatureC: number;
  equipment: string;
}

const DEFAULT_PREP_STEP: DraftPrepStep = {
  stepNo: 1,
  title: 'تحضير وخلط المرحلة A',
  instruction: 'يتم الخلط تدريجيًا حتى تمام التجانس.',
  stirringMinutes: 25,
  stirringRpm: 300,
  temperatureC: 25,
  equipment: 'خلاط ستانلس 316L',
};

const PREP_STEP_TEMPLATES: {
  id: string;
  department: 'detergents' | 'cosmetics' | 'perfumes';
  labelAr: string;
  labelEn: string;
  bg: string;
  steps: DraftPrepStep[];
}[] = [
  // === DETERGENTS SOP TEMPLATES ===
  {
    id: 'det-liquid',
    department: 'detergents',
    labelAr: 'سائل أطباق / جل غسيل (3 خطوات)',
    labelEn: 'Liquid Detergent SOP (3 steps)',
    bg: 'linear-gradient(135deg, #0284c7, #0369a1)',
    steps: [
      {
        stepNo: 1,
        title: 'إذابة المواد الفعالة (الطور A)',
        instruction: 'شحن 70% من الماء RO في الخزان ثم إضافة المادة الفعالة تدريجيًا مع تقليب بطيء لتفادي الرغوة الزائدة.',
        stirringMinutes: 20,
        stirringRpm: 180,
        temperatureC: 25,
        equipment: 'خلاط ستانلس 316L بريشة بطيئة',
      },
      {
        stepNo: 2,
        title: 'التعادل وضبط الـ pH (الطور B)',
        instruction: 'إضافة الصودا الكاوية/مادة التعادل ببطء مع قياس درجة الحموضة حتى pH 6.8–7.2 وترك الخليط يهدأ.',
        stirringMinutes: 15,
        stirringRpm: 220,
        temperatureC: 28,
        equipment: 'مقياس pH رقمي + خلاط 316L',
      },
      {
        stepNo: 3,
        title: 'العطر واللون واللزوجة (الطور C)',
        instruction: 'إضافة المادة الحافظة ثم العطر واللون المذاب مسبقًا، وضبط اللزوجة بالملح الصناعي واستكمال باقي الماء حتى 100%.',
        stirringMinutes: 25,
        stirringRpm: 150,
        temperatureC: 25,
        equipment: 'خلاط 316L + مقياس لزوجة',
      },
    ],
  },
  {
    id: 'det-disinfectant',
    department: 'detergents',
    labelAr: 'مطهر ومنظف أسطح (2 خطوة)',
    labelEn: 'Surface Disinfectant (2 steps)',
    bg: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
    steps: [
      {
        stepNo: 1,
        title: 'إذابة العامل المطهّر والمذيب',
        instruction: 'خلط الماء المنزوع الأيونات مع المادة الفعالة المطهّرة والمذيب على البارد حتى تمام الشفافية.',
        stirringMinutes: 18,
        stirringRpm: 200,
        temperatureC: 24,
        equipment: 'خزان خلط PVC/316L مقاوم للتآكل',
      },
      {
        stepNo: 2,
        title: 'العطر والترشيح والفحص',
        instruction: 'إضافة العطر الصنوبري/الليموني المذوب في مستحلب غير أيوني ثم قياس الـ pH والصفاء قبل التعبئة.',
        stirringMinutes: 15,
        stirringRpm: 140,
        temperatureC: 24,
        equipment: 'فلتر شبكي 50 ميكرون + مقياس pH',
      },
    ],
  },
  // === COSMETICS SOP TEMPLATES ===
  {
    id: 'cos-emulsion',
    department: 'cosmetics',
    labelAr: 'مستحلب كريم / لوشن GMP (4 خطوات)',
    labelEn: 'Cosmetic Emulsion GMP (4 steps)',
    bg: 'linear-gradient(135deg, #db2777, #9d174d)',
    steps: [
      {
        stepNo: 1,
        title: 'تسخين الطور المائي (A)',
        instruction: 'إذابة المرطبات والغليسرين والمكثف في الماء المعقم وتسخين الخليط حتى 72°C مع تقليب مستمر.',
        stirringMinutes: 15,
        stirringRpm: 350,
        temperatureC: 72,
        equipment: 'خزان مزدوج الجدار 316L',
      },
      {
        stepNo: 2,
        title: 'صهر الطور الزيتي (B)',
        instruction: 'صهر الزيوت والشموع والمستحلبات في وعاء منفصل حتى 72°C حتى تمام الذوبان والصفاء.',
        stirringMinutes: 15,
        stirringRpm: 250,
        temperatureC: 72,
        equipment: 'غلاية طور زيتي معقمة',
      },
      {
        stepNo: 3,
        title: 'الاستحلاب والتجانس (A + B)',
        instruction: 'إضافة الطور الزيتي ببطء إلى الطور المائي تحت سرعة تجنيس عالية لمدة 10 دقائق ثم التبريد التدريجي.',
        stirringMinutes: 20,
        stirringRpm: 2400,
        temperatureC: 70,
        equipment: 'هوموجينيزر فاكيوم (High Shear)',
      },
      {
        stepNo: 4,
        title: 'الإضافات الحساسة للحرارة (الطور C)',
        instruction: 'عند انخفاض الحرارة تحت 40°C تُضاف الفيتامينات والمواد الحافظة ثم فحص الـ pH والميكروبيولوجي.',
        stirringMinutes: 15,
        stirringRpm: 200,
        temperatureC: 35,
        equipment: 'خلاط كاشط + مقياس pH',
      },
    ],
  },
  {
    id: 'cos-serum',
    department: 'cosmetics',
    labelAr: 'سيروم مائي بارد (3 خطوات)',
    labelEn: 'Cold Aqueous Serum (3 steps)',
    bg: 'linear-gradient(135deg, #ec4899, #be185d)',
    steps: [
      {
        stepNo: 1,
        title: 'تشتيت الهيالورونيك في الجلسرين',
        instruction: 'خلط البوليمر المرطب مع الجلسرين أولًا ثم صبّه ببطء في الماء المعقم لتجنّب التكتل.',
        stirringMinutes: 20,
        stirringRpm: 800,
        temperatureC: 25,
        equipment: 'هوموجينايزر فراغي GMP',
      },
      {
        stepNo: 2,
        title: 'إضافة الفيتامينات النشطة',
        instruction: 'إذابة النياسيناميد أو الفيتامينات الذائبة في الماء وإضافتها تدريجيًا مع ضبط الـ pH عند 5.2–5.6.',
        stirringMinutes: 25,
        stirringRpm: 500,
        temperatureC: 28,
        equipment: 'ميزان حساس 0.01 جم + pH Meter',
      },
      {
        stepNo: 3,
        title: 'الحفظ وإزالة الفقاعات',
        instruction: 'إضافة الفينوكسي إيثانول ثم تفريغ الهواء (Degassing) قبل التعبئة المعقمة في القطارات.',
        stirringMinutes: 15,
        stirringRpm: 150,
        temperatureC: 24,
        equipment: 'وحدة تفريغ هواء ISO 22716',
      },
    ],
  },
  // === PERFUMES SOP TEMPLATES ===
  {
    id: 'per-maceration',
    department: 'perfumes',
    labelAr: 'عطر EDP وتعتيق بارد (3 خطوات)',
    labelEn: 'EDP Cold Maceration (3 steps)',
    bg: 'linear-gradient(135deg, #d97706, #92400e)',
    steps: [
      {
        stepNo: 1,
        title: 'مزج الزيت العطري مع الإيثانول',
        instruction: 'إضافة التركيبة العطرية والمثبت DPG إلى كحول إيثيلي نقي 96% داخل وعاء محكم مقاوم للشرر (ATEX).',
        stirringMinutes: 30,
        stirringRpm: 160,
        temperatureC: 20,
        equipment: 'خلاط هوائي مضاد للشرر ATEX',
      },
      {
        stepNo: 2,
        title: 'التعتيق البارد (Maceration)',
        instruction: 'إضافة الماء المقطر ببطء ثم إغلاق الوعاء وتخزينه في خزنة مظلمة باردة لمدة 2–4 أسابيع لاندماج النوتات.',
        stirringMinutes: 15,
        stirringRpm: 100,
        temperatureC: 12,
        equipment: 'خزان تعتيق ستانلس محكم',
      },
      {
        stepNo: 3,
        title: 'التبريد والترشيح الدقيق',
        instruction: 'تبريد العطر إلى 2°C ثم الترشيح عبر فلتر سليلوز 1 ميكرون لضمان الصفاء ومنع التعكير قبل التعبئة.',
        stirringMinutes: 40,
        stirringRpm: 0,
        temperatureC: 2,
        equipment: 'وحدة تبريد + فلتر 1 ميكرون',
      },
    ],
  },
  {
    id: 'per-oil',
    department: 'perfumes',
    labelAr: 'زيت عطري / مخمرية فاخرة (2 خطوة)',
    labelEn: 'Extrait Oil Blend (2 steps)',
    bg: 'linear-gradient(135deg, #b45309, #78350f)',
    steps: [
      {
        stepNo: 1,
        title: 'موازنة الهرم العطري والمثبت',
        instruction: 'وزن نوتات القاعدة والقلب والقمة بدقة ودمجها مع المثبت (DPG/IPM) بعيدًا عن الضوء المباشر.',
        stirringMinutes: 35,
        stirringRpm: 140,
        temperatureC: 22,
        equipment: 'ميزان تحليلي + وعاء زجاجي عنبري',
      },
      {
        stepNo: 2,
        title: 'التهدئة والفحص الحسي (IFRA)',
        instruction: 'ترك المزيج يرتاح 72 ساعة في درجة حرارة ثابتة ثم فحص الصفاء ومطابقة النوتة الشمّية.',
        stirringMinutes: 10,
        stirringRpm: 0,
        temperatureC: 18,
        equipment: 'كبينة فحص شمّي',
      },
    ],
  },
];

const DEPT_BADGE_META: Record<'detergents' | 'cosmetics' | 'perfumes', { ar: string; en: string; bg: string }> = {
  detergents: { ar: 'المنظفات', en: 'Detergents', bg: 'linear-gradient(135deg, #0284c7, #0369a1)' },
  cosmetics: { ar: 'مستحضرات التجميل', en: 'Cosmetics', bg: 'linear-gradient(135deg, #db2777, #9d174d)' },
  perfumes: { ar: 'العطور', en: 'Perfumes', bg: 'linear-gradient(135deg, #d97706, #92400e)' },
};

function PrepStepsEditor({
  steps,
  onChange,
  isAr,
  title,
  department,
  simplified = false,
}: {
  steps: DraftPrepStep[];
  onChange: (next: DraftPrepStep[]) => void;
  isAr: boolean;
  title?: string;
  department?: 'detergents' | 'cosmetics' | 'perfumes';
  simplified?: boolean;
}) {
  const visibleTemplates = department
    ? PREP_STEP_TEMPLATES.filter((t) => t.department === department)
    : PREP_STEP_TEMPLATES;
  const totalMins = steps.reduce((acc, s) => acc + (Number(s.stirringMinutes) || 0), 0);
  const maxRpm = steps.reduce((acc, s) => Math.max(acc, Number(s.stirringRpm) || 0), 0);
  const temps = steps.map((s) => Number(s.temperatureC)).filter((n) => Number.isFinite(n));
  const minT = temps.length ? Math.min(...temps) : null;
  const maxT = temps.length ? Math.max(...temps) : null;

  const updateStep = (idx: number, patch: Partial<DraftPrepStep>) => {
    const next = steps.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange(next);
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange(next.map((s, i) => ({ ...s, stepNo: i + 1 })));
  };

  const duplicateStep = (idx: number) => {
    const copy = { ...steps[idx], title: `${steps[idx].title} ${isAr ? '(نسخة)' : '(Copy)'}` };
    const next = [...steps];
    next.splice(idx + 1, 0, copy);
    onChange(next.map((s, i) => ({ ...s, stepNo: i + 1 })));
  };

  const addStep = () => {
    const n = steps.length + 1;
    onChange([
      ...steps,
      {
        stepNo: n,
        title: isAr ? `الخطوة ${n}: إضافة وخلط` : `Step ${n}: Addition & Mixing`,
        instruction: '',
        stirringMinutes: 15,
        stirringRpm: 250,
        temperatureC: 25,
        equipment: steps[steps.length - 1]?.equipment || 'خلاط ستانلس 316L',
      },
    ]);
  };

  const removeStep = (idx: number) => {
    onChange(steps.filter((_, i) => i !== idx).map((s, i) => ({ ...s, stepNo: i + 1 })));
  };

  const stepAccent = department && WORLD_MAP[department] ? WORLD_MAP[department].hex : 'var(--accent)';

  return (
    <div className="bravo-table-shell">
      {/* Header Bar — Unified Calm Palette */}
      <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{
              background: `color-mix(in srgb, ${stepAccent} 14%, var(--bg-surface))`,
              borderColor: `color-mix(in srgb, ${stepAccent} 35%, var(--border-subtle))`,
              color: stepAccent,
            }}
          >
            <Icon3D name="wrench" size="sm" glow={false} />
          </span>
          <div>
            <div className="font-extrabold text-xs leading-tight" style={{ color: 'var(--text-primary)' }}>
              {title || (isAr ? 'طريقة التحضير وترتيب الإضافة (خطوات SOP)' : 'Preparation Procedure & SOP Steps')}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {isAr
                ? 'رتّب الإضافة وسجّل ظروف الخلط المهمة.'
                : 'Order additions and record key mixing conditions.'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-num text-[10.5px] font-bold"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {steps.length} {isAr ? (steps.length === 1 ? 'خطوة' : steps.length === 2 ? 'خطوتان' : 'خطوات') : 'steps'}
          </span>
          {steps.length > 0 && (
            <>
              <span
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-num text-[10.5px] font-bold"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <Icon3D name="clock" size="xs" glow={false} /> {totalMins} {isAr ? 'د' : 'm'}
              </span>
              {!simplified && (
                <>
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-num text-[10.5px] font-bold" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <Icon3D name="gauge" size="xs" glow={false} /> {maxRpm} RPM
                  </span>
                  {minT !== null && maxT !== null && (
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-num text-[10.5px] font-bold" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                      <Icon3D name="thermometer" size="xs" glow={false} /> {minT === maxT ? `${minT}°C` : `${minT}°–${maxT}°C`}
                    </span>
                  )}
                </>
              )}
            </>
          )}
          <button
            type="button"
            onClick={addStep}
            className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <Icon3D name="plus" size="xs" glow={false} />
            <span>{isAr ? 'إضافة خطوة' : 'Add Step'}</span>
          </button>
        </div>
      </div>

      {/* Quick SOP Templates Strip — Calm Uniform Pills */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center gap-1.5 text-[10.5px]"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
      >
        <span className="font-bold me-1" style={{ color: 'var(--text-muted)' }}>
          {isAr ? 'قوالب سريعة:' : 'Quick templates:'}
        </span>
        {visibleTemplates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => onChange(tpl.steps.map((s, i) => ({ ...s, stepNo: i + 1 })))}
            className="rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition-colors hover:bg-white/5 cursor-pointer"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {isAr ? tpl.labelAr : tpl.labelEn}
          </button>
        ))}
      </div>

      {/* Steps List */}
      <div className="p-3 space-y-2.5" style={{ background: 'var(--bg-surface)' }}>
        {steps.length === 0 ? (
          <div
            className="rounded-xl border border-dashed p-5 text-center space-y-2"
            style={{ borderColor: 'var(--border-medium)', color: 'var(--text-muted)' }}
          >
            <div className="text-xs font-bold">
              {isAr ? 'لا توجد خطوات تحضير بعد — اضغط "إضافة خطوة" أو اختر قالبًا جاهزًا بالأعلى.' : 'No preparation steps yet — click "Add Step" or choose a quick template above.'}
            </div>
            {!simplified && (
              <button type="button" onClick={addStep} className="bravo-btn bravo-btn-primary rounded-lg px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1">
                <Icon3D name="plus" size="sm" glow={false} />
                <span>{isAr ? 'إضافة أول خطوة تحضير' : 'Add First Step'}</span>
              </button>
            )}
          </div>
        ) : (
          steps.map((st, idx) => (
            <div
              key={idx}
              className="rounded-xl border p-3 space-y-2.5 transition-all"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {/* Step Row Header: Badge + Title + Reorder/Copy/Delete */}
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-num text-xs font-extrabold border"
                  style={{
                    background: `color-mix(in srgb, ${stepAccent} 14%, var(--bg-surface))`,
                    borderColor: `color-mix(in srgb, ${stepAccent} 38%, var(--border-subtle))`,
                    color: stepAccent,
                  }}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <input
                  required
                  value={st.title}
                  onChange={(e) => updateStep(idx, { title: e.target.value })}
                  placeholder={isAr ? `عنوان الخطوة ${idx + 1} (مثال: إذابة الطور المائي A)` : `Step ${idx + 1} title`}
                  className="bravo-input bravo-input-cell flex-1 font-extrabold text-xs"
                />
                <div className="flex flex-wrap items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveStep(idx, -1)}
                    title={isAr ? 'تحريك لأعلى' : 'Move up'}
                    aria-label={isAr ? 'تحريك الخطوة لأعلى' : 'Move step up'}
                    className="bravo-btn bravo-btn-ghost inline-flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-35"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === steps.length - 1}
                    onClick={() => moveStep(idx, 1)}
                    title={isAr ? 'تحريك لأسفل' : 'Move down'}
                    aria-label={isAr ? 'تحريك الخطوة لأسفل' : 'Move step down'}
                    className="bravo-btn bravo-btn-ghost inline-flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-35"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateStep(idx)}
                    title={isAr ? 'تكرار الخطوة' : 'Duplicate step'}
                    aria-label={isAr ? 'تكرار الخطوة' : 'Duplicate step'}
                    className="bravo-btn bravo-btn-ghost inline-flex h-8 w-8 items-center justify-center rounded-lg"
                  >
                    <Icon3D name="copy" size="xs" glow={false} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStep(idx)}
                    title={isAr ? 'حذف الخطوة' : 'Remove step'}
                    aria-label={isAr ? 'حذف الخطوة' : 'Remove step'}
                    className="bravo-btn bravo-btn-danger inline-flex h-8 w-8 items-center justify-center rounded-lg"
                  >
                    <Icon3D name="trash" size="xs" glow={false} />
                  </button>
                </div>
              </div>

              {/* Instruction Textarea */}
              <div>
                <textarea
                  required
                  rows={2}
                  value={st.instruction}
                  onChange={(e) => updateStep(idx, { instruction: e.target.value })}
                  placeholder={
                    isAr
                      ? 'اشرح طريقة التحضير وترتيب إضافة الخامات والملاحظات الحرجة (مثال: تُضاف المادة الفعالة ببطء مع تقليب مستمر لتجنب الرغوة)...'
                      : 'Describe preparation procedure, order of addition, and critical observations...'
                  }
                  className="bravo-input w-full px-3 py-2 text-xs leading-relaxed"
                />
              </div>

              {/* Process Parameters: Duration / RPM / Temp / Equipment */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-[10px] font-bold mb-0.5 flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                    <Icon3D name="clock" size="xs" glow={false} /> {isAr ? 'مدة الخلط' : 'Duration'}
                  </label>
                  <div className="bravo-input-group bravo-input-group-sm">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={st.stirringMinutes}
                      onChange={(e) => updateStep(idx, { stirringMinutes: Math.max(0, Number(e.target.value) || 0) })}
                      className="bravo-input-bare font-num text-end"
                    />
                    <span className="bravo-input-unit">{isAr ? 'دقيقة' : 'min'}</span>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-bold mb-0.5 flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                    <Icon3D name="gauge" size="xs" glow={false} /> {isAr ? 'سرعة التقليب' : 'Speed'}
                  </label>
                  <div className="bravo-input-group bravo-input-group-sm">
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={st.stirringRpm}
                      onChange={(e) => updateStep(idx, { stirringRpm: Math.max(0, Number(e.target.value) || 0) })}
                      className="bravo-input-bare font-num text-end"
                    />
                    <span className="bravo-input-unit">RPM</span>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-bold mb-0.5 flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                    <Icon3D name="thermometer" size="xs" glow={false} /> {isAr ? 'درجة الحرارة' : 'Temp'}
                  </label>
                  <div className="bravo-input-group bravo-input-group-sm">
                    <input
                      type="number"
                      min={-20}
                      max={300}
                      step={1}
                      value={st.temperatureC}
                      onChange={(e) => updateStep(idx, { temperatureC: Number(e.target.value) || 0 })}
                      className="bravo-input-bare font-num text-end"
                    />
                    <span className="bravo-input-unit">°C</span>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-bold mb-0.5 flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                    <Icon3D name="wrench" size="xs" glow={false} /> {isAr ? 'المعدة / الخلاط' : 'Equipment'}
                  </label>
                  <input
                    value={st.equipment}
                    onChange={(e) => updateStep(idx, { equipment: e.target.value })}
                    placeholder={isAr ? 'خلاط 316L' : '316L Mixer'}
                    className="bravo-input bravo-input-cell w-full text-xs"
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

const PHASE_STYLES: Record<string, { color: string; bar: string; bg: string; border: string; label: string }> = {
  A: {
    color: 'color-mix(in srgb, #0284c7 68%, var(--text-primary))',
    bar: '#0284c7',
    bg: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #0369a1 100%)',
    border: '#0ea5e9',
    label: 'A',
  },
  B: {
    color: 'color-mix(in srgb, #7c3aed 68%, var(--text-primary))',
    bar: '#7c3aed',
    bg: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 55%, #5b21b6 100%)',
    border: '#8b5cf6',
    label: 'B',
  },
  C: {
    color: 'color-mix(in srgb, #d97706 72%, var(--text-primary))',
    bar: '#d97706',
    bg: 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #92400e 100%)',
    border: '#d97706',
    label: 'C',
  },
  D: {
    color: 'color-mix(in srgb, #059669 70%, var(--text-primary))',
    bar: '#059669',
    bg: 'linear-gradient(135deg, #059669 0%, #047857 55%, #065f46 100%)',
    border: '#059669',
    label: 'D',
  },
  E: {
    color: 'color-mix(in srgb, #e11d48 68%, var(--text-primary))',
    bar: '#e11d48',
    bg: 'linear-gradient(135deg, #e11d48 0%, #be123c 55%, #9f1239 100%)',
    border: '#e11d48',
    label: 'E',
  },
};

interface DeptPalette {
  kpi: [
    { bg: string; border: string; shadow: string },
    { bg: string; border: string; shadow: string },
    { bg: string; border: string; shadow: string },
    { bg: string; border: string; shadow: string },
  ];
  sop: [
    { bg: string; border: string },
    { bg: string; border: string },
    { bg: string; border: string },
  ];
  phases: Record<string, { color: string; bg: string; border: string; label: string }>;
  highlightHex: string;
  softBg: string;
  softBorder: string;
  softTextDark: string;
  softTextLight: string;
}

const DEPT_PALETTES: Record<IndustrialWorld, DeptPalette> = {
  detergents: {
    kpi: [
      {
        bg: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #075985 100%)',
        border: 'rgba(125, 211, 252, 0.55)',
        shadow: '0 14px 30px -16px rgba(14, 165, 233, 0.55), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 55%, #155e75 100%)',
        border: 'rgba(103, 232, 249, 0.5)',
        shadow: '0 14px 30px -16px rgba(6, 182, 212, 0.5), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 55%, #1e3a8a 100%)',
        border: 'rgba(147, 197, 253, 0.5)',
        shadow: '0 14px 30px -16px rgba(37, 99, 235, 0.5), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #0369a1 0%, #0c4a6e 55%, #082f49 100%)',
        border: 'rgba(56, 189, 248, 0.45)',
        shadow: '0 14px 30px -16px rgba(3, 105, 161, 0.55), inset 0 1px 0 rgba(255,255,255,0.26)',
      },
    ],
    sop: [
      { bg: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #075985 100%)', border: 'rgba(125,211,252,0.5)' },
      { bg: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 55%, #155e75 100%)', border: 'rgba(103,232,249,0.5)' },
      { bg: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 55%, #1e3a8a 100%)', border: 'rgba(147,197,253,0.5)' },
    ],
    phases: {
      A: { color: '#0284c7', bg: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)', border: '#0ea5e9', label: 'A' },
      B: { color: '#0891b2', bg: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)', border: '#06b6d4', label: 'B' },
      C: { color: '#2563eb', bg: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', border: '#3b82f6', label: 'C' },
      D: { color: '#4f46e5', bg: 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)', border: '#6366f1', label: 'D' },
      E: { color: '#0369a1', bg: 'linear-gradient(135deg, #0369a1 0%, #0c4a6e 100%)', border: '#0369a1', label: 'E' },
    },
    highlightHex: '#0284c7',
    softBg: 'rgba(14, 165, 233, 0.11)',
    softBorder: 'rgba(14, 165, 233, 0.30)',
    softTextDark: '#7dd3fc',
    softTextLight: '#0369a1',
  },
  cosmetics: {
    kpi: [
      {
        bg: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 55%, #4c1d95 100%)',
        border: 'rgba(196, 181, 253, 0.55)',
        shadow: '0 14px 30px -16px rgba(139, 92, 246, 0.55), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #a855f7 0%, #9333ea 55%, #581c87 100%)',
        border: 'rgba(216, 180, 254, 0.5)',
        shadow: '0 14px 30px -16px rgba(168, 85, 247, 0.5), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #c026d3 0%, #a21caf 55%, #701a75 100%)',
        border: 'rgba(240, 171, 252, 0.5)',
        shadow: '0 14px 30px -16px rgba(192, 38, 211, 0.5), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #db2777 0%, #be185d 55%, #831843 100%)',
        border: 'rgba(249, 168, 212, 0.48)',
        shadow: '0 14px 30px -16px rgba(219, 39, 119, 0.5), inset 0 1px 0 rgba(255,255,255,0.26)',
      },
    ],
    sop: [
      { bg: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 55%, #4c1d95 100%)', border: 'rgba(196,181,253,0.5)' },
      { bg: 'linear-gradient(135deg, #c026d3 0%, #a21caf 55%, #701a75 100%)', border: 'rgba(240,171,252,0.5)' },
      { bg: 'linear-gradient(135deg, #db2777 0%, #be185d 55%, #831843 100%)', border: 'rgba(249,168,212,0.5)' },
    ],
    phases: {
      A: { color: '#7c3aed', bg: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)', border: '#8b5cf6', label: 'A' },
      B: { color: '#9333ea', bg: 'linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)', border: '#a855f7', label: 'B' },
      C: { color: '#a21caf', bg: 'linear-gradient(135deg, #c026d3 0%, #86198f 100%)', border: '#c026d3', label: 'C' },
      D: { color: '#be185d', bg: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)', border: '#ec4899', label: 'D' },
      E: { color: '#6d28d9', bg: 'linear-gradient(135deg, #6366f1 0%, #4c1d95 100%)', border: '#6366f1', label: 'E' },
    },
    highlightHex: '#7c3aed',
    softBg: 'rgba(139, 92, 246, 0.11)',
    softBorder: 'rgba(139, 92, 246, 0.30)',
    softTextDark: '#ddd6fe',
    softTextLight: '#6d28d9',
  },
  perfumes: {
    kpi: [
      {
        bg: 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #78350f 100%)',
        border: 'rgba(253, 230, 138, 0.55)',
        shadow: '0 14px 30px -16px rgba(217, 119, 6, 0.55), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #c2831a 0%, #925d0b 55%, #5c3704 100%)',
        border: 'rgba(252, 211, 77, 0.5)',
        shadow: '0 14px 30px -16px rgba(194, 131, 26, 0.5), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #b45309 0%, #9a3412 55%, #62220b 100%)',
        border: 'rgba(253, 186, 116, 0.5)',
        shadow: '0 14px 30px -16px rgba(180, 83, 9, 0.5), inset 0 1px 0 rgba(255,255,255,0.28)',
      },
      {
        bg: 'linear-gradient(135deg, #78521b 0%, #5b3b10 55%, #3b2406 100%)',
        border: 'rgba(217, 155, 38, 0.45)',
        shadow: '0 14px 30px -16px rgba(120, 82, 27, 0.55), inset 0 1px 0 rgba(255,255,255,0.24)',
      },
    ],
    sop: [
      { bg: 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #78350f 100%)', border: 'rgba(253,230,138,0.5)' },
      { bg: 'linear-gradient(135deg, #c2831a 0%, #925d0b 55%, #5c3704 100%)', border: 'rgba(252,211,77,0.5)' },
      { bg: 'linear-gradient(135deg, #b45309 0%, #9a3412 55%, #62220b 100%)', border: 'rgba(253,186,116,0.5)' },
    ],
    phases: {
      A: { color: '#b45309', bg: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)', border: '#d97706', label: 'A' },
      B: { color: '#925d0b', bg: 'linear-gradient(135deg, #ca8a04 0%, #925d0b 100%)', border: '#ca8a04', label: 'B' },
      C: { color: '#9a3412', bg: 'linear-gradient(135deg, #c2410c 0%, #9a3412 100%)', border: '#c2410c', label: 'C' },
      D: { color: '#78350f', bg: 'linear-gradient(135deg, #92400e 0%, #78350f 100%)', border: '#92400e', label: 'D' },
      E: { color: '#5b3b10', bg: 'linear-gradient(135deg, #78521b 0%, #5b3b10 100%)', border: '#78521b', label: 'E' },
    },
    highlightHex: '#b45309',
    softBg: 'rgba(217, 119, 6, 0.12)',
    softBorder: 'rgba(217, 119, 6, 0.32)',
    softTextDark: '#fde68a',
    softTextLight: '#92400e',
  },
};

function getDeptPalette(worldId?: string | null): DeptPalette {
  if (worldId === 'cosmetics') return DEPT_PALETTES.cosmetics;
  if (worldId === 'perfumes') return DEPT_PALETTES.perfumes;
  return DEPT_PALETTES.detergents;
}

function getPhaseStyle(phase: string, worldId?: string | null) {
  const key = (phase || 'A').trim().toUpperCase().charAt(0);
  if (worldId === 'detergents' || worldId === 'cosmetics' || worldId === 'perfumes') {
    const dp = DEPT_PALETTES[worldId].phases;
    return dp[key] || dp.A;
  }
  return PHASE_STYLES[key] || PHASE_STYLES.A;
}

// Clearly differentiated, opaque phase colours.
function getFormulaPhaseStyle(phase: string) {
  const key = (phase || 'A').trim().toUpperCase().charAt(0);
  const colors: Record<string, string> = { A: '#075aa6', B: '#08734d', C: '#a44a09', D: '#7627a3', E: '#126a70' };
  const color = colors[key] || colors.A;
  return { color, bg: color, border: color, label: key };
}

function buildTierVariantPercentages(
  ingredients: { itemId: string; itemName: string; percentage: number }[],
  nativeTier: FormulationQualityTier,
  targetTier: FormulationQualityTier
): number[] {
  const basePcts = ingredients.map((i) => Math.max(0, Number(i.percentage) || 0));
  if (nativeTier === targetTier || ingredients.length < 2) return basePcts;

  const ratio = TIER_CONCENTRATION_FACTOR[targetTier] / TIER_CONCENTRATION_FACTOR[nativeTier];
  // Classify fixed additives (preservatives incl. phenoxyethanol, chelators, dyes) & viscosity modifiers FIRST
  // so names like "فينوكسي إيثانول" (Phenoxyethanol) are NEVER misclassified as ethanol solvent!
  const fixedRx = /حافظ|preserv|فينوكسي|phenoxy|بنزوات|benzoate|سوربات|sorbate|ايديتا|edta|لون|dye|color|pigment|ملون/i;
  const viscosityRx = /ملح|nacl|كلوريد الصوديوم|salt|مغلظ|thickener|زانتان|xanthan|كاربومير|carbomer|تايلوز|tylose/i;
  const carrierRx = /ماء|water|aqua|إيثانول|إيثيلي|ethanol|كحول|alcohol|مذيب|solvent|قاعدة|base|زيت ناقل|carrier/i;

  const fixedIdx = new Set<number>();
  const viscIdx = new Set<number>();
  const carrierIndices: number[] = [];
  ingredients.forEach((ing, idx) => {
    if (fixedRx.test(ing.itemName)) fixedIdx.add(idx);
    else if (viscosityRx.test(ing.itemName)) viscIdx.add(idx);
    else if (carrierRx.test(ing.itemName)) carrierIndices.push(idx);
  });
  carrierIndices.sort((a, b) => basePcts[b] - basePcts[a]);

  let primaryCarrierIdx = carrierIndices[0] ?? -1;
  if (primaryCarrierIdx < 0) {
    primaryCarrierIdx = basePcts.reduce(
      (best, p, idx) => (!fixedIdx.has(idx) && p > basePcts[best] ? idx : best),
      0
    );
  }
  const secondaryCarrierIdx = carrierIndices.length > 1 ? carrierIndices[1] : -1;
  fixedIdx.delete(primaryCarrierIdx);
  viscIdx.delete(primaryCarrierIdx);

  const activeIndices = ingredients
    .map((_, idx) => idx)
    .filter((idx) => idx !== primaryCarrierIdx && idx !== secondaryCarrierIdx && !fixedIdx.has(idx) && !viscIdx.has(idx));

  const next = [...basePcts];
  const viscScale = Math.max(0.55, Math.min(1.35, 1 + (ratio - 1) * 0.25));
  let fixedAndViscSum = 0;
  for (const idx of fixedIdx) fixedAndViscSum += next[idx];
  for (const idx of viscIdx) {
    next[idx] = Math.max(0.05, basePcts[idx] * viscScale);
    fixedAndViscSum += next[idx];
  }

  // Scale all actives (including neutralizers like NaOH proportionally with LABSA to preserve pH 7.0)
  let rawActiveSum = 0;
  for (const idx of activeIndices) {
    const scaledVal = Math.max(0.05, basePcts[idx] * ratio);
    next[idx] = scaledVal;
    rawActiveSum += scaledVal;
  }

  const minCarrierReserve = secondaryCarrierIdx >= 0 ? 12 : 8;
  const maxActiveBudget = Math.max(1, 100 - minCarrierReserve - fixedAndViscSum);
  if (rawActiveSum > maxActiveBudget && rawActiveSum > 0) {
    const clampScale = maxActiveBudget / rawActiveSum;
    for (const idx of activeIndices) next[idx] = next[idx] * clampScale;
  }

  const origCarriersSum = basePcts[primaryCarrierIdx] + (secondaryCarrierIdx >= 0 ? basePcts[secondaryCarrierIdx] : 0);
  const nonCarrierRawSum = fixedAndViscSum + activeIndices.reduce((s, idx) => s + next[idx], 0);
  const newCarriersSum = Math.max(0, 100 - nonCarrierRawSum);
  const deltaCarrier = newCarriersSum - origCarriersSum;

  if (secondaryCarrierIdx >= 0) {
    // Perfumes (e.g. ethanol + distilled water): split delta realistically across water (55%) & ethanol (45%)
    const secProposed = Math.max(1.5, Math.min(newCarriersSum - 5, basePcts[secondaryCarrierIdx] + deltaCarrier * 0.55));
    next[secondaryCarrierIdx] = secProposed;
    next[primaryCarrierIdx] = Math.max(0, newCarriersSum - secProposed);
  } else {
    next[primaryCarrierIdx] = newCarriersSum;
  }

  // Round cleanly to 2 decimals with exact residual absorbed into primary carrier => always exact 100.00%
  let roundedOthers = 0;
  for (let idx = 0; idx < next.length; idx++) {
    if (idx === primaryCarrierIdx) continue;
    next[idx] = Number(next[idx].toFixed(2));
    roundedOthers += next[idx];
  }
  next[primaryCarrierIdx] = Number(Math.max(0, 100 - roundedOthers).toFixed(2));
  return next;
}

interface FormulaRow {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  department: 'detergents' | 'cosmetics' | 'perfumes';
  subcategory: string;
  quality_tier: FormulationQualityTier;
  description: string;
  image_url: string;
  base_batch_size_kg: string;
  current_version: number;
  status: string;
  cost_per_kg: string;
  ingredient_count: string;
}

interface ItemOption {
  id: string;
  code: string;
  name_ar: string;
  avg_cost: string;
  uom_code: string;
  item_type: string;
}

interface ScaledIngredientRow {
  itemId: string;
  itemCode: string;
  itemName: string;
  additionOrder: number;
  phase: string;
  percentage: string;
  qtyGrams: string;
  qtyKg: string;
  unitCostPerKg: string;
  lineCost: string;
  notes?: string;
}

interface ScaledFormulaData {
  targetWeightKg: string;
  targetWeightGrams: string;
  totalPercentage: string;
  totalIngredientCost: string;
  costPerKg: string;
  ingredients: ScaledIngredientRow[];
}

interface SavedTierVariantRecord {
  isCustom: true;
  qualityTier: FormulationQualityTier;
  notes: string;
  updatedBy?: string;
  updatedAt?: string;
  ingredients?: Array<{
    item_id: string;
    addition_order: number;
    phase: string;
    percentage: string;
    notes: string;
    item_code?: string;
    item_name_ar?: string;
  }>;
  scaled: ScaledFormulaData;
}

interface DraftIngredientRow {
  itemId: string;
  additionOrder: number;
  phase: string;
  percentage: string;
  notes: string;
}

interface DraftTierVariant {
  notes: string;
  ingredients: DraftIngredientRow[];
}

type TierDataSource = 'base' | 'saved' | 'auto';

const TIER_ORDER: FormulationQualityTier[] = ['vip', 'medium', 'economy'];

const TIER_CONCENTRATION_FACTOR: Record<FormulationQualityTier, number> = {
  vip: 1.0,
  medium: 0.68,
  economy: 0.42,
};

const TIER_FIXED_RX = /حافظ|preserv|فينوكسي|phenoxy|بنزوات|benzoate|سوربات|sorbate|ايديتا|edta|لون|dye|color|pigment|ملون/i;
const TIER_VISCOSITY_RX = /ملح|nacl|كلوريد الصوديوم|salt|مغلظ|thickener|زانتان|xanthan|كاربومير|carbomer|تايلوز|tylose/i;
const TIER_CARRIER_RX = /ماء|water|aqua|إيثانول|إيثيلي|ethanol|كحول|alcohol|مذيب|solvent|قاعدة|base|زيت ناقل|carrier/i;

function computeActiveConcentrationPct(
  ingredients: { itemName: string; percentage: string | number }[]
): number {
  let active = 0;
  for (const ing of ingredients) {
    const pct = Math.max(0, Number(ing.percentage) || 0);
    if (TIER_FIXED_RX.test(ing.itemName)) continue;
    if (TIER_VISCOSITY_RX.test(ing.itemName)) continue;
    if (TIER_CARRIER_RX.test(ing.itemName)) continue;
    active += pct;
  }
  return Number(active.toFixed(1));
}

function scaleSavedTierFormula(
  base: ScaledFormulaData,
  targetKgInput: number
): ScaledFormulaData {
  const targetKg =
    Number.isFinite(targetKgInput) && targetKgInput > 0
      ? targetKgInput
      : Math.max(0.001, Number(base.targetWeightKg) || 1);

  let totalCost = 0;
  let totalPct = 0;
  const ingredients: ScaledIngredientRow[] = base.ingredients.map((ing) => {
    const pct = Math.max(0, Number(ing.percentage) || 0);
    totalPct += pct;
    const qtyKg = targetKg * (pct / 100);
    const qtyGrams = qtyKg * 1000;
    const unitCost = Number(ing.unitCostPerKg) || 0;
    const lineCost = qtyKg * unitCost;
    totalCost += lineCost;
    return {
      ...ing,
      percentage: pct.toFixed(2),
      qtyKg: qtyKg.toFixed(4),
      qtyGrams: qtyGrams.toFixed(2),
      lineCost: lineCost.toFixed(2),
    };
  });

  return {
    targetWeightKg: targetKg.toFixed(4),
    targetWeightGrams: (targetKg * 1000).toFixed(2),
    totalPercentage: totalPct.toFixed(2),
    totalIngredientCost: totalCost.toFixed(2),
    costPerKg: (targetKg > 0 ? totalCost / targetKg : 0).toFixed(2),
    ingredients,
  };
}

function resolveTierFormula(
  raw: ScaledFormulaData,
  savedVariants: Partial<Record<FormulationQualityTier, SavedTierVariantRecord>> | undefined,
  nativeTier: FormulationQualityTier,
  targetTier: FormulationQualityTier,
  targetKgInput: number
): { scaled: ScaledFormulaData; source: TierDataSource; notes: string; updatedBy?: string } {
  if (targetTier === nativeTier) {
    return { scaled: scaleSavedTierFormula(raw, targetKgInput), source: 'base', notes: '' };
  }
  const custom = savedVariants?.[targetTier];
  if (custom?.scaled && custom.scaled.ingredients?.length > 0) {
    return {
      scaled: scaleSavedTierFormula(custom.scaled, targetKgInput),
      source: 'saved',
      notes: custom.notes || '',
      updatedBy: custom.updatedBy,
    };
  }
  return {
    scaled: computeLiveScaledFormula(raw, nativeTier, targetTier, targetKgInput),
    source: 'auto',
    notes: '',
  };
}

function computeLiveScaledFormula(
  raw: ScaledFormulaData,
  nativeTier: FormulationQualityTier,
  activeTier: FormulationQualityTier,
  targetKgInput: number
): ScaledFormulaData {
  const targetKg = Number.isFinite(targetKgInput) && targetKgInput > 0 ? targetKgInput : Math.max(0.001, Number(raw.targetWeightKg) || 1);
  const pcts = buildTierVariantPercentages(
    raw.ingredients.map((i) => ({ itemId: i.itemId, itemName: i.itemName, percentage: Number(i.percentage) || 0 })),
    nativeTier,
    activeTier
  );

  let totalCost = 0;
  let totalPct = 0;
  const ingredients: ScaledIngredientRow[] = raw.ingredients.map((ing, idx) => {
    const pct = pcts[idx];
    totalPct += pct;
    const qtyKg = targetKg * (pct / 100);
    const qtyGrams = qtyKg * 1000;
    const unitCost = Number(ing.unitCostPerKg) || 0;
    const lineCost = qtyKg * unitCost;
    totalCost += lineCost;
    return {
      ...ing,
      percentage: pct.toFixed(2),
      qtyKg: qtyKg.toFixed(4),
      qtyGrams: qtyGrams.toFixed(2),
      lineCost: lineCost.toFixed(2),
    };
  });

  return {
    targetWeightKg: targetKg.toFixed(4),
    targetWeightGrams: (targetKg * 1000).toFixed(2),
    totalPercentage: totalPct.toFixed(2),
    totalIngredientCost: totalCost.toFixed(2),
    costPerKg: (targetKg > 0 ? totalCost / targetKg : 0).toFixed(2),
    ingredients,
  };
}

export function FormulationsView() {
  const { apiFetch, openPrintPreview, user, activeCurrency, locale, rtl, fmtMoney, fmtMoneyText, fmtNum, fmtUnit, units, tr, toast, viewModes, tenantSwitchCounter, globalSearch, focusDepartment, setFocusDepartment, activeWorld, visual } = useApp();
  const unitKg = fmtUnit('kg');
  const unitG = fmtUnit('g');
  const isLightTheme = visual.theme === 'light_professional';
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
  const [qualityFilter, setQualityFilter] = useState<'all' | FormulationQualityTier>('all');
  const [tierCounts, setTierCounts] = useState({ all: 0, vip: 0, medium: 0, economy: 0 });
  const [detailTab, setDetailTab] = useState<'ingredients' | 'tiers' | 'sop' | 'safety_qc' | 'versions'>('ingredients');
  const previousDetailTab = useRef<'ingredients' | 'sop' | 'safety_qc' | 'versions'>('ingredients');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [exportMenuOpen]);
  const [rows, setRows] = useState<FormulaRow[]>([]);
  const [subcatFilter, setSubcatFilter] = useState<string>('all');
  const [categories, setCategories] = useState<{ id: string; code: string; department: string; name_ar: string; name_en: string }[]>([]);
  const [rawItems, setRawItems] = useState<ItemOption[]>([]);
  const pricingUnitDefinitions = useMemo<UnitDefinition[]>(
    () => units.map((unit) => ({
      code: unit.code,
      nameAr: unit.name_ar,
      nameEn: unit.name_en,
      nameFr: unit.name_fr,
      dimension: unit.dimension,
      category: unit.category,
      factorToBase: unit.factor_to_base,
      netWeightG: unit.net_weight_g,
      netVolumeMl: unit.net_volume_ml,
      unitsPerPack: unit.units_per_pack,
      innerUnitCode: unit.inner_unit_code,
      tareWeightG: unit.tare_weight_g,
      dimensionsCm: unit.dimensions_cm,
      defaultCost: unit.default_cost,
      notes: unit.notes,
      isActive: unit.is_active,
      isCustom: unit.is_custom,
    })),
    [units]
  );
  const inventoryPricePerKg = useMemo(() => {
    const prices = new Map<string, string | null>();
    for (const item of rawItems) {
      try {
        prices.set(
          item.id,
          convertUnitCost(item.avg_cost, item.uom_code, 'kg', {
            customUnits: pricingUnitDefinitions,
          }).toFixed(4)
        );
      } catch {
        prices.set(item.id, null);
      }
    }
    return prices;
  }, [pricingUnitDefinitions, rawItems]);
  const [loading, setLoading] = useState(true);
  const loadSeqRef = useRef(0);

  // Full-Page Detail & Instant Live Auto-Scaling state (zero Apply button needed)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [scalingBusy, setScalingBusy] = useState(false);
  const [scaleInput, setScaleInput] = useState<string>('100');
  const [scaleUnit, setScaleUnit] = useState<string>('kg');
  const [scaleKg, setScaleKg] = useState<number>(100);
  const [previewTierOverride, setPreviewTierOverride] = useState<FormulationQualityTier | null>(null);
  const [diffResult, setDiffResult] = useState<Record<string, unknown> | null>(null);

  const allScalableUnits = useMemo(
    () => buildAllMeasurementUnits(units, { scalableOnly: true }),
    [units]
  );
  const allScalableUnitOptions = useMemo(
    () => toBravoUnitOptions(allScalableUnits, locale, fmtUnit),
    [allScalableUnits, locale, fmtUnit]
  );
  const activeScaleUnitObj = useMemo(
    () => allScalableUnits.find((u) => u.code === scaleUnit.toLowerCase()) || allScalableUnits.find((u) => u.code === 'kg') || allScalableUnits[0],
    [allScalableUnits, scaleUnit]
  );


  // Create / Full Edit Formula Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [activeEditorStep, setActiveEditorStep] = useState(0);
  const [savingFormula, setSavingFormula] = useState(false);
  const [editingFormulaId, setEditingFormulaId] = useState<string | null>(null);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
  const [modalIngTierTab, setModalIngTierTab] = useState<FormulationQualityTier>('medium');
  const [tierVariantDrafts, setTierVariantDrafts] = useState<Partial<Record<FormulationQualityTier, DraftTierVariant>>>({});
  const [showTierGuide, setShowTierGuide] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'formula' | 'version' | 'category';
    id: string;
    parentId?: string;
    name: string;
    warning?: string;
  } | null>(null);
  const [newFImageFile, setNewFImageFile] = useState<{ dataUrl: string; fileName: string; mimeType: string } | null>(null);
  const buildEmptyFormula = (dept: 'detergents' | 'cosmetics' | 'perfumes', firstSub?: string, firstRawId?: string) => ({
    code: '',
    nameAr: '',
    nameEn: '',
    department: dept,
    subcategory: firstSub || (dept === 'cosmetics' ? 'serums' : dept === 'perfumes' ? 'women_perfumes' : 'dish_liquid'),
    qualityTier: 'medium' as FormulationQualityTier,
    status: 'approved',
    imageUrl: '',
    changeSummary: isAr ? 'الإصدار الأول المعتمد' : 'Initial approved version',
    baseBatchSizeKg: '100',
    targetPh: dept === 'cosmetics' ? '5.5 – 6.2' : dept === 'detergents' ? '6.8 – 7.4' : '',
    targetViscosity: dept === 'cosmetics' ? '2500 – 4500 cP' : dept === 'detergents' ? '800 – 1500 cP' : '',
    appearanceAndScent: '',
    shelfLifeMonths: '24',
    storageConditions: dept === 'perfumes' ? 'مكان بارد ومظلم أقل من 20°C بعيداً عن اللهب' : 'مكان بارد وجاف أقل من 25°C بعيداً عن الشمس',
    suggestedPackaging: dept === 'cosmetics' ? 'عبوة Airless 50–100 مل' : dept === 'perfumes' ? 'زجاجة بخاخ 50–100 مل' : 'جركن HDPE 1–4 لتر',
    description: '',
    safetyPrecautions: 'ارتداء القفازات والنظارة الواقية وتهوية منطقة الخلط.',
    equipmentRequired: 'خلاط ستانلس 316L، مقياس pH رقمي',
    finalSpecs: 'مظهر متجانس خالٍ من الشوائب والترسيب',
    notes: '',
    ingredients: [{ itemId: firstRawId || '', additionOrder: 1, phase: 'A', percentage: '100', notes: '' }],
    steps: [{ ...DEFAULT_PREP_STEP }] as DraftPrepStep[],
  });
  const [newF, setNewF] = useState(() => buildEmptyFormula((activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes'));

  const closeCreateModal = () => {
    if (savingFormula) {
      toast(isAr ? 'جارٍ حفظ التركيبة، يرجى الانتظار.' : 'The formulation is still saving. Please wait.', 'info');
      return;
    }
    setCreateOpen(false);
    setEditingFormulaId(null);
    setNewFImageFile(null);
    setActiveEditorStep(0);
  };

  const openCreateModal = () => {
    setActiveEditorStep(0);
    setEditingFormulaId(null);
    setNewFImageFile(null);
    const dept = (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes';
    const matchingSub = categories.find((c) => c.department === dept)?.code;
    const empty = buildEmptyFormula(dept, matchingSub, rawItems[0]?.id);
    setNewF(empty);
    setTierVariantDrafts({});
    setModalIngTierTab(normalizeQualityTier(empty.qualityTier));
    setCreateOpen(true);
  };

  const openEditFormula = async (formulaId: string) => {
    setLoadingEditId(formulaId);
    try {
      const det =
        selectedId === formulaId && detail
          ? (detail as Record<string, unknown>)
          : await apiFetch<Record<string, unknown>>(`/api/v1/formulations/${formulaId}`);
      const fm = (det.formula || {}) as Record<string, unknown>;
      const av = (det.activeVersion || {}) as Record<string, unknown>;
      const ings = ((det.ingredients || []) as Array<Record<string, unknown>>).map((i, idx) => ({
        itemId: String(i.item_id ?? ''),
        additionOrder: Number(i.addition_order ?? idx + 1),
        phase: String(i.phase ?? 'A'),
        percentage: String(Number(i.percentage ?? 0)),
        notes: String(i.notes ?? ''),
      }));
      const sts = ((det.steps || []) as Array<Record<string, unknown>>).map((s, idx) => ({
        stepNo: Number(s.step_no ?? idx + 1),
        title: String(s.title ?? ''),
        instruction: String(s.instruction ?? ''),
        stirringMinutes: Number(s.stirring_minutes ?? 0),
        stirringRpm: Number(s.stirring_rpm ?? 0),
        temperatureC: Number(s.temperature_c ?? 25),
        equipment: String(s.equipment ?? ''),
      }));
      const dept = (String(fm.department || activeWorld || 'detergents')) as 'detergents' | 'cosmetics' | 'perfumes';
      const baseTier = normalizeQualityTier(String(fm.quality_tier ?? 'medium'));
      const savedMap = (det.tierVariants || {}) as Partial<Record<FormulationQualityTier, SavedTierVariantRecord>>;
      const loadedDrafts: Partial<Record<FormulationQualityTier, DraftTierVariant>> = {};
      for (const t of TIER_ORDER) {
        if (t === baseTier) continue;
        const sv = savedMap[t];
        if (!sv) continue;
        const vIngs = (sv.ingredients && sv.ingredients.length > 0
          ? sv.ingredients.map((i, idx) => ({
              itemId: String(i.item_id),
              additionOrder: Number(i.addition_order ?? idx + 1),
              phase: String(i.phase ?? 'A'),
              percentage: String(Number(i.percentage ?? 0)),
              notes: String(i.notes ?? ''),
            }))
          : (sv.scaled?.ingredients || []).map((i, idx) => ({
              itemId: String(i.itemId),
              additionOrder: Number(i.additionOrder ?? idx + 1),
              phase: String(i.phase ?? 'A'),
              percentage: String(Number(i.percentage ?? 0)),
              notes: String(i.notes ?? ''),
            })));
        if (vIngs.length > 0) {
          loadedDrafts[t] = {
            notes: sv.notes || '',
            ingredients: vIngs,
          };
        }
      }
      setNewF({
        code: String(fm.code ?? ''),
        nameAr: String(fm.name_ar ?? ''),
        nameEn: String(fm.name_en ?? ''),
        department: dept,
        subcategory: String(fm.subcategory ?? ''),
        qualityTier: baseTier,
        status: String(fm.status ?? 'approved'),
        imageUrl: String(fm.image_url ?? ''),
        changeSummary: String(av.change_summary ?? ''),
        baseBatchSizeKg: String(Number(fm.base_batch_size_kg ?? 100)),
        targetPh: '',
        targetViscosity: '',
        appearanceAndScent: '',
        shelfLifeMonths: '',
        storageConditions: '',
        suggestedPackaging: '',
        description: String(fm.description ?? ''),
        safetyPrecautions: String(fm.safety_precautions ?? ''),
        equipmentRequired: String(fm.equipment_required ?? ''),
        finalSpecs: String(fm.final_specs ?? ''),
        notes: String(fm.notes ?? ''),
        ingredients: ings.length > 0 ? ings : [{ itemId: rawItems[0]?.id || '', additionOrder: 1, phase: 'A', percentage: '100', notes: '' }],
        steps: sts.length > 0 ? sts : [{ ...DEFAULT_PREP_STEP }],
      });
      setTierVariantDrafts(loadedDrafts);
      setModalIngTierTab(selectedId === formulaId && previewTierOverride ? previewTierOverride : baseTier);
      setNewFImageFile(null);
      setActiveEditorStep(0);
      setEditingFormulaId(formulaId);
      setCreateOpen(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setLoadingEditId(null);
    }
  };

  const handleActivateVersion = async (formulaId: string, versionNo: number) => {
    try {
      await apiFetch(`/api/v1/formulations/${formulaId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'activate_version', versionNo }),
      });
      toast(isAr ? `تم تفعيل الإصدار v${versionNo} كإصدار معتمد` : `Version v${versionNo} activated`, 'success');
      await openDetail(formulaId, scaleKg);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'formula') {
        await apiFetch(`/api/v1/formulations/${deleteTarget.id}`, { method: 'DELETE' });
        toast(isAr ? 'تم حذف التركيبة بنجاح' : 'Formulation deleted', 'success');
        if (selectedId === deleteTarget.id) closeDetail();
        await load();
      } else if (deleteTarget.kind === 'version' && deleteTarget.parentId) {
        await apiFetch(`/api/v1/formulations/${deleteTarget.parentId}?versionId=${encodeURIComponent(deleteTarget.id)}`, {
          method: 'DELETE',
        });
        toast(isAr ? 'تم حذف الإصدار بنجاح' : 'Version deleted', 'success');
        await openDetail(deleteTarget.parentId, scaleKg);
        void load();
      } else if (deleteTarget.kind === 'category') {
        await apiFetch(`/api/v1/formulations?entity=category&id=${encodeURIComponent(deleteTarget.id)}`, {
          method: 'DELETE',
        });
        toast(isAr ? 'تم حذف التصنيف بنجاح' : 'Category deleted', 'success');
        await load();
      }
      setDeleteTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleNewFormulaImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast(isAr ? 'يرجى اختيار ملف صورة صالح (JPG / PNG / WebP)' : 'Please choose a valid image file', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast(isAr ? 'الحد الأقصى لحجم الصورة 5 ميجابايت' : 'Max image size is 5 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setNewFImageFile({ dataUrl: String(reader.result), fileName: file.name, mimeType: file.type });
    };
    reader.readAsDataURL(file);
  };

  // New Version Modal
  const [versionOpen, setVersionOpen] = useState(false);
  const [verSummary, setVerSummary] = useState('');
  const [verIngs, setVerIngs] = useState<{ itemId: string; additionOrder: number; phase: string; percentage: string }[]>([]);
  const [verSteps, setVerSteps] = useState<DraftPrepStep[]>([]);

  // Custom Category Modal
  const [catOpen, setCatOpen] = useState(false);
  const [newCat, setNewCat] = useState({ code: '', department: (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes', nameAr: '', nameEn: '' });

  const viewMode = viewModes.formulations || 'grid';

  const load = async () => {
    const seq = ++loadSeqRef.current;
    const expectedWorld = activeWorld;
    const effectiveDept = expectedWorld || deptFilter;
    setLoading(true);
    try {
      const [fRes, invRes] = await Promise.all([
        apiFetch<{
          formulations: FormulaRow[];
          tierCounts?: { all: number; vip: number; medium: number; economy: number };
          categories: { id: string; code: string; department: string; name_ar: string; name_en: string }[];
        }>(
          `/api/v1/formulations?department=${effectiveDept}&qualityTier=${qualityFilter}&search=${encodeURIComponent(search || globalSearch)}`
        ),
        apiFetch<{ items: ItemOption[] }>('/api/v1/inventory'),
      ]);
      if (seq !== loadSeqRef.current) return;
      const scopedFormulas = fRes.formulations.filter((r) => !expectedWorld || r.department === expectedWorld);
      const scopedCats = fRes.categories.filter((c) => !expectedWorld || c.department === expectedWorld);
      const normalized = scopedFormulas.map((r) => ({ ...r, quality_tier: normalizeQualityTier(r.quality_tier) }));
      setRows(normalized);
      if (fRes.tierCounts && scopedFormulas.length === fRes.formulations.length) {
        setTierCounts(fRes.tierCounts);
      } else {
        setTierCounts({
          all: normalized.length,
          vip: normalized.filter((r) => r.quality_tier === 'vip').length,
          medium: normalized.filter((r) => r.quality_tier === 'medium').length,
          economy: normalized.filter((r) => r.quality_tier === 'economy').length,
        });
      }
      setCategories(scopedCats);
      const mats = invRes.items.filter((i) => ['raw_material', 'oil', 'fragrance', 'chemical'].includes(i.item_type));
      setRawItems(mats);
      if (mats[0] && !newF.ingredients[0].itemId) {
        setNewF((prev) => ({
          ...prev,
          ingredients: [{ ...prev.ingredients[0], itemId: mats[0].id }],
        }));
      }
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      toast(e instanceof Error ? e.message : 'Load failed', 'error');
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedId(null);
    setDetail(null);
    setDiffResult(null);
    setScaleUnit('kg');
    setPreviewTierOverride(null);
    setSubcatFilter('all');
    setRows([]);
    setCategories([]);
    setRawItems([]);
    if (activeWorld) {
      setDeptFilter(activeWorld);
      setNewCat((prev) => ({ ...prev, department: activeWorld }));
    }
  }, [activeWorld, tenantSwitchCounter]);

  const activeDeptForSubs: IndustrialDepartmentCode =
    activeWorld === 'detergents' || activeWorld === 'cosmetics' || activeWorld === 'perfumes'
      ? activeWorld
      : deptFilter === 'detergents' || deptFilter === 'cosmetics' || deptFilter === 'perfumes'
      ? deptFilter
      : 'detergents';

  const scopedCategories = useMemo(() => {
    const map = new Map<string, { code: string; name_ar: string; name_en: string; department: string }>();
    // Built-in defaults strictly for this single department
    for (const sub of INDUSTRIAL_DEPARTMENTS[activeDeptForSubs].defaultSubcategories) {
      map.set(sub.code, {
        code: sub.code,
        name_ar: sub.nameAr,
        name_en: sub.nameEn,
        department: activeDeptForSubs,
      });
    }
    // Live DB categories strictly for this single department
    for (const c of categories) {
      if (c.department !== activeDeptForSubs) continue;
      map.set(c.code, { code: c.code, name_ar: c.name_ar, name_en: c.name_en || c.name_ar, department: c.department });
    }
    return Array.from(map.values());
  }, [activeDeptForSubs, categories]);

  const getSubcatLabel = (code: string) => {
    const found =
      categories.find((c) => c.code === code) ||
      scopedCategories.find((c) => c.code === code);
    if (!found) return code;
    return isAr ? found.name_ar : (found.name_en || found.name_ar);
  };

  const visibleRows = useMemo(
    () => (subcatFilter === 'all' ? rows : rows.filter((r) => r.subcategory === subcatFilter)),
    [rows, subcatFilter]
  );

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorld, deptFilter, qualityFilter, tenantSwitchCounter, globalSearch]);

  const openDetail = async (
    id: string,
    customScale?: number,
    unitOverride?: string,
    opts?: { preserveScale?: boolean }
  ) => {
    const isRescale = selectedId === id && detail !== null;
    const preserveScale = Boolean(opts?.preserveScale);
    const effectiveUnit = (unitOverride ?? (isRescale || preserveScale ? scaleUnit : 'kg')).toLowerCase();
    if (!isRescale && !preserveScale && !unitOverride) setScaleUnit('kg');
    if (unitOverride) setScaleUnit(effectiveUnit);
    setPreviewTierOverride(null);
    setSelectedId(id);
    setDiffResult(null);
    if (isRescale || preserveScale) setScalingBusy(true);
    else setDetailLoading(true);
    try {
      const url = customScale && customScale > 0
        ? `/api/v1/formulations/${id}?scaleKg=${encodeURIComponent(String(customScale))}`
        : `/api/v1/formulations/${id}`;
      const res = await apiFetch<Record<string, unknown>>(url);
      setDetail(res);
      const scaled = res.scaled as ScaledFormulaData;
      const unitObj =
        allScalableUnits.find((u) => u.code === effectiveUnit) ||
        allScalableUnits.find((u) => u.code === 'kg');
      if (preserveScale) {
        const parsed = Number(scaleInput);
        if (Number.isFinite(parsed) && parsed > 0) {
          const convertedKg = unitToKg(parsed, unitObj);
          if (convertedKg !== null) setScaleKg(convertedKg);
        } else {
          const fallbackKg = Number(scaled.targetWeightKg) || 100;
          setScaleKg(fallbackKg);
          setScaleInput(formatCleanQtyInput(kgToUnit(fallbackKg, unitObj) ?? fallbackKg));
        }
      } else {
        const nextKg = Number(scaled.targetWeightKg) || 100;
        setScaleKg(nextKg);
        setScaleInput(formatCleanQtyInput(kgToUnit(nextKg, unitObj) ?? nextKg));
      }
      if (!isRescale && !preserveScale && typeof window !== 'undefined') {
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
    setDetailTab('ingredients');
    setDetail(null);
    setDiffResult(null);
    setScaleUnit('kg');
    setPreviewTierOverride(null);
  };

  const handleScaleInputChange = (val: string) => {
    setScaleInput(val);
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed > 0) {
      const convertedKg = unitToKg(parsed, activeScaleUnitObj);
      if (convertedKg !== null) setScaleKg(convertedKg);
    }
  };

  const handleScaleUnitChange = (nextCode: string) => {
    const code = nextCode.toLowerCase();
    const nextUnitObj =
      allScalableUnits.find((u) => u.code === code) ||
      allScalableUnits.find((u) => u.code === 'kg');
    const currentParsed = Number(scaleInput);
    const convertedKg =
      Number.isFinite(currentParsed) && currentParsed > 0
        ? unitToKg(currentParsed, activeScaleUnitObj)
        : null;
    const currentKg = convertedKg ?? scaleKg;
    setScaleUnit(code);
    setScaleKg(currentKg);
    setScaleInput(formatCleanQtyInput(kgToUnit(currentKg, nextUnitObj) ?? currentKg));
  };

  const handleQualityTierSwitch = (nextTierRaw: string) => {
    if (!detFormula) return;
    const nextTier = normalizeQualityTier(nextTierRaw);
    const nativeTier = normalizeQualityTier(detFormula.quality_tier);
    // Keep the same product and version while switching the active quality-tier recipe.
    setPreviewTierOverride(nextTier === nativeTier ? null : nextTier);
  };

  const makeBatchBundle = () => {
    if (!detFormula || !detScaled) return null;
    const activeTierCode = previewTierOverride ?? normalizeQualityTier(detFormula.quality_tier);
    const tierMeta = FORMULATION_QUALITY_TIERS[activeTierCode];
    const detWorldCfg = detFormula.department
      ? WORLD_MAP[detFormula.department as IndustrialWorld]
      : undefined;
    return buildFormulationBatchBundle(
      {
        formula: { ...detFormula, quality_tier: activeTierCode },
        qualityTierLabel:
          activeTierSource === 'auto'
            ? `${tierMeta.labelAr} (${isAr ? 'تقديرية تلقائية' : 'Auto-estimated'})`
            : tierMeta.labelAr,
        accentHex: detWorldCfg?.hex,
        scaled: detScaled,
        steps: detSteps,
        versions: detVersions,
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
        fmtUnit,
      }
    );
  };

  const exportScaledXlsx = () => {
    const b = makeBatchBundle();
    if (!b || !b.xlsxSheets) return;
    downloadXlsxFile(b.doc.fileName, b.xlsxSheets, {
      title: b.doc.title,
      company: user?.companyName || 'BRAVO ERP 2027',
      creator: user?.fullName || 'BRAVO ERP 2027',
    });
    toast(isAr ? 'تم تصدير ورقة التشغيلة بصيغة Excel أصلي (.xlsx)' : 'Exported scaled batch sheet (.xlsx)', 'success');
  };

  const exportScaledCsv = () => {
    if (!detFormula || !detScaled) return;
    const esc = (v: string | number) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const headers = isAr
      ? ['الترتيب', 'الطور', 'كود المادة', 'المادة الخام', 'النسبة %', 'الوزن (جم)', 'الوزن (كجم)', 'سعر الكيلو (عملة/كجم)', 'تكلفة المكون']
      : ['Order', 'Phase', 'Code', 'Material', 'Ratio %', 'Weight (g)', 'Weight (kg)', 'Cost/kg (currency/kg)', 'Ingredient cost'];
    const dataRows = detScaled.ingredients.map((i) => [
      i.additionOrder,
      i.phase,
      i.itemCode,
      i.itemName,
      Number(i.percentage).toFixed(2),
      Number(i.qtyGrams).toFixed(1),
      Number(i.qtyKg).toFixed(3),
      Number(i.unitCostPerKg).toFixed(4),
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
      Number(detScaled.costPerKg).toFixed(4),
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
  const modalDept = (activeWorld || newF.department) as 'detergents' | 'cosmetics' | 'perfumes';
  const modalWorld = WORLD_MAP[modalDept];
  const modalAccent = 'var(--accent)';
  const modalPreviewImg =
    newFImageFile?.dataUrl ||
    resolveFormulaImage({ code: newF.code, department: modalDept, image_url: newF.imageUrl }) ||
    modalWorld?.img ||
    assetUrl('/images/hero-lab.png');

  const buildSuggestedDraftForTier = (targetTier: FormulationQualityTier): DraftTierVariant => {
    const baseTier = normalizeQualityTier(newF.qualityTier);
    const enriched = newF.ingredients.map((i) => ({
      itemId: i.itemId,
      itemName: rawItems.find((r) => r.id === i.itemId)?.name_ar || '',
      percentage: Number(i.percentage) || 0,
    }));
    const pcts = buildTierVariantPercentages(enriched, baseTier, targetTier);
    return {
      notes: '',
      ingredients: newF.ingredients.map((i, idx) => ({
        ...i,
        additionOrder: idx + 1,
        percentage: String(pcts[idx] ?? Number(i.percentage) ?? 0),
      })),
    };
  };

  const handleModalBaseTierChange = (nextBase: FormulationQualityTier) => {
    const prevBase = normalizeQualityTier(newF.qualityTier);
    if (prevBase === nextBase) return;
    const existingTargetDraft = tierVariantDrafts[nextBase];
    setTierVariantDrafts((prev) => {
      const next = { ...prev };
      // Preserve old base ingredients as a custom variant only if swapping into an already-customized tier
      if (existingTargetDraft) {
        next[prevBase] = {
            notes: '',
          ingredients: newF.ingredients.map((i, idx) => ({ ...i, additionOrder: idx + 1 })),
        };
      }
      delete next[nextBase];
      return next;
    });
    if (existingTargetDraft) {
      setNewF((prev) => ({
        ...prev,
        qualityTier: nextBase,
        ingredients: existingTargetDraft.ingredients.map((i, idx) => ({ ...i, additionOrder: idx + 1 })),
      }));
    } else {
      setNewF((prev) => ({ ...prev, qualityTier: nextBase }));
    }
    setModalIngTierTab(nextBase);
  };

  const recipeIsComplete = (rows: DraftIngredientRow[]) => {
    const total = rows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0);
    return rows.length > 0 && rows.every((row) => Boolean(row.itemId) && Number(row.percentage) > 0) && Math.abs(total - 100) <= 0.01;
  };

  const validateEditorStep = (step: number) => {
    if (step === 0 && (!newF.code.trim() || !newF.nameAr.trim() || !newF.nameEn.trim())) {
      setActiveEditorStep(0);
      toast(isAr ? 'أكمل الكود والاسم بالعربية والإنجليزية أولًا.' : 'Enter the code and both names first.', 'error');
      return false;
    }
    if (step === 2) {
      const baseTier = normalizeQualityTier(newF.qualityTier);
      if (!recipeIsComplete(newF.ingredients)) {
        setModalIngTierTab(baseTier);
        setActiveEditorStep(2);
        toast(isAr ? 'أكمل خامة ونسبة كل مكوّن، واجعل مجموع الوصفة الأساسية 100%.' : 'Add a material and positive percentage to every base row; the total must be 100%.', 'error');
        return false;
      }
      for (const tier of TIER_ORDER) {
        if (tier === baseTier || !tierVariantDrafts[tier]) continue;
        if (!recipeIsComplete(tierVariantDrafts[tier]!.ingredients)) {
          setModalIngTierTab(tier);
          setActiveEditorStep(2);
          toast(isAr ? `أكمل وصفة ${FORMULATION_QUALITY_TIERS[tier].labelAr} أو أعدها للتقدير التلقائي.` : `Complete the ${FORMULATION_QUALITY_TIERS[tier].labelEn} recipe or return it to the automatic estimate.`, 'error');
          return false;
        }
      }
    }
    if (step === 3 && (newF.steps.length === 0 || newF.steps.some((s) => !s.title.trim() || !s.instruction.trim()))) {
      setActiveEditorStep(3);
      toast(isAr ? 'أضف عنوانًا وتعليمات واضحة لكل خطوة تحضير.' : 'Add a title and instruction for every preparation step.', 'error');
      return false;
    }
    return true;
  };

  const navigateEditorStep = (step: number) => {
    setActiveEditorStep(Math.max(0, Math.min(4, step)));
    requestAnimationFrame(() => {
      const body = document.querySelector<HTMLElement>('.bravo-modal-body');
      body?.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  };

  const advanceEditorStep = () => {
    if (validateEditorStep(activeEditorStep)) navigateEditorStep(activeEditorStep + 1);
  };

  const handleCreateFormula = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingFormula) return;
    if (activeEditorStep < 4) {
      advanceEditorStep();
      return;
    }
    setSavingFormula(true);
    try {
      if (!validateEditorStep(0) || !validateEditorStep(2) || !validateEditorStep(3)) return;
      const baseTier = normalizeQualityTier(newF.qualityTier);
      if (Math.abs(totalPct - 100) > 0.01) {
        setModalIngTierTab(baseTier);
        toast(
          isAr
            ? `مجموع نسب الجودة الأساسية (${FORMULATION_QUALITY_TIERS[baseTier].labelAr}) يجب أن يساوي 100.00% (الحالي: ${totalPct.toFixed(2)}%)`
            : `Base tier percentages must equal 100.00% (current: ${totalPct.toFixed(2)}%)`,
          'error'
        );
        return;
      }

      const customTierPayload: Array<{
        qualityTier: FormulationQualityTier;
        notes: string;
        ingredients: Array<{ itemId: string; additionOrder: number; phase: string; percentage: number; notes: string }>;
      }> = [];
      for (const t of TIER_ORDER) {
        if (t === baseTier) continue;
        const draft = tierVariantDrafts[t];
        if (!draft) continue;
        const tSum = draft.ingredients.reduce((acc, row) => acc + (Number(row.percentage) || 0), 0);
        if (draft.ingredients.length === 0 || Math.abs(tSum - 100) > 0.01) {
          setModalIngTierTab(t);
          toast(
            isAr
              ? `مجموع نسب (${FORMULATION_QUALITY_TIERS[t].labelAr}) يجب أن يساوي 100.00% قبل الحفظ (الحالي: ${tSum.toFixed(2)}%)`
              : `${FORMULATION_QUALITY_TIERS[t].labelEn} percentages must equal 100.00% (current: ${tSum.toFixed(2)}%)`,
            'error'
          );
          return;
        }
        if (draft.ingredients.some((row) => !row.itemId || !(Number(row.percentage) > 0))) {
          setModalIngTierTab(t);
          toast(
            isAr
              ? `تأكد من اختيار خامة ونسبة أكبر من صفر في كل صف داخل (${FORMULATION_QUALITY_TIERS[t].labelAr})`
              : `Every row in ${FORMULATION_QUALITY_TIERS[t].labelEn} needs a raw material and positive percentage`,
            'error'
          );
          return;
        }
        customTierPayload.push({
          qualityTier: t,
          notes: draft.notes.trim(),
          ingredients: draft.ingredients.map((i, idx) => ({
            itemId: i.itemId,
            additionOrder: idx + 1,
            phase: (i.phase || 'A').trim() || 'A',
            percentage: Number(i.percentage),
            notes: (i.notes || '').trim(),
          })),
        });
      }

      const sanitizedSteps = newF.steps
        .filter((s) => s.title.trim() && s.instruction.trim())
        .map((s, idx) => ({
          stepNo: idx + 1,
          title: s.title.trim(),
          instruction: s.instruction.trim(),
          stirringMinutes: Math.max(0, Math.round(Number(s.stirringMinutes) || 0)),
          stirringRpm: Math.max(0, Math.round(Number(s.stirringRpm) || 0)),
          temperatureC: Math.min(300, Math.max(-20, Number(s.temperatureC) || 25)),
          equipment: (s.equipment || '').trim(),
        }));

      const structuredSpecsParts = [
        newF.targetPh.trim() ? `pH: ${newF.targetPh.trim()}` : '',
        newF.targetViscosity.trim() ? `${isAr ? 'اللزوجة' : 'Viscosity'}: ${newF.targetViscosity.trim()}` : '',
        newF.appearanceAndScent.trim() ? `${isAr ? 'المظهر والرائحة' : 'Appearance/Scent'}: ${newF.appearanceAndScent.trim()}` : '',
        newF.finalSpecs.trim(),
      ].filter(Boolean);
      const composedFinalSpecs = structuredSpecsParts.join(' · ').slice(0, 1000);

      const structuredNotesParts = [
        newF.shelfLifeMonths.trim() ? `${isAr ? 'الصلاحية' : 'Shelf life'}: ${newF.shelfLifeMonths.trim()} ${isAr ? 'شهر' : 'mo'}` : '',
        newF.suggestedPackaging.trim() ? `${isAr ? 'العبوة المقترحة' : 'Packaging'}: ${newF.suggestedPackaging.trim()}` : '',
        newF.storageConditions.trim() ? `${isAr ? 'التخزين' : 'Storage'}: ${newF.storageConditions.trim()}` : '',
        newF.notes.trim(),
      ].filter(Boolean);
      const composedNotes = structuredNotesParts.join(' · ').slice(0, 2000);

      const payload = {
        code: newF.code,
        nameAr: newF.nameAr,
        nameEn: newF.nameEn,
        department: modalDept,
        subcategory: newF.subcategory,
        qualityTier: baseTier,
        status: newF.status || 'approved',
        imageUrl: newFImageFile ? (editingFormulaId ? undefined : '') : newF.imageUrl.trim(),
        changeSummary: newF.changeSummary.trim() || (isAr ? 'الإصدار المعتمد' : 'Approved formulation'),
        baseBatchSizeKg: newF.baseBatchSizeKg,
        description: newF.description,
        safetyPrecautions: newF.safetyPrecautions,
        equipmentRequired: newF.equipmentRequired,
        finalSpecs: composedFinalSpecs,
        notes: composedNotes,
        ingredients: newF.ingredients.map((i, idx) => ({ ...i, additionOrder: idx + 1, percentage: Number(i.percentage) })),
        tierVariants: customTierPayload,
        steps: sanitizedSteps,
      };

      let savedId = editingFormulaId || undefined;
      if (editingFormulaId) {
        await apiFetch(`/api/v1/formulations/${editingFormulaId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        const created = await apiFetch<{ id?: string }>('/api/v1/formulations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        savedId = created?.id;
      }

      if (newFImageFile && savedId) {
        try {
          await apiFetch('/api/v1/media', {
            method: 'POST',
            body: JSON.stringify({
              entityType: 'formulation',
              entityId: savedId,
              fileName: newFImageFile.fileName,
              mimeType: newFImageFile.mimeType,
              dataUrl: newFImageFile.dataUrl,
              isPrimary: true,
            }),
          });
        } catch {
          toast(isAr ? 'تم حفظ التركيبة ولكن تعذر رفع الصورة المرفقة' : 'Formula saved, image upload failed', 'error');
        }
      }

      toast(
        editingFormulaId
          ? isAr ? 'تم حفظ جميع تعديلات التركيبة بنجاح!' : 'Formulation changes saved!'
          : locale === 'ar' ? 'تم إنشاء التركيبة (متاحة تلقائيًا بـ 3 جودات) واعتماد الإصدار v1 بنجاح!' : 'Formulation created (with 3 quality tiers) and v1 approved!',
        'success'
      );
      const editedTarget = editingFormulaId;
      const keepTier = previewTierOverride;
      setCreateOpen(false);
      setEditingFormulaId(null);
      setActiveEditorStep(0);
      setNewFImageFile(null);
      setTierVariantDrafts({});
      const resetDept = (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes';
      const firstSub = categories.find((c) => c.department === resetDept)?.code;
      setNewF(buildEmptyFormula(resetDept, firstSub, rawItems[0]?.id));
      await load();
      if (editedTarget && selectedId === editedTarget) {
        await openDetail(editedTarget, scaleKg, scaleUnit, { preserveScale: true });
        if (keepTier && keepTier !== normalizeQualityTier(newF.qualityTier)) {
          setPreviewTierOverride(keepTier);
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSavingFormula(false);
    }
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    try {
      const sanitizedSteps = verSteps
        .filter((s) => s.title.trim() && s.instruction.trim())
        .map((s, idx) => ({
          stepNo: idx + 1,
          title: s.title.trim(),
          instruction: s.instruction.trim(),
          stirringMinutes: Math.max(0, Math.round(Number(s.stirringMinutes) || 0)),
          stirringRpm: Math.max(0, Math.round(Number(s.stirringRpm) || 0)),
          temperatureC: Math.min(300, Math.max(-20, Number(s.temperatureC) || 25)),
          equipment: (s.equipment || '').trim(),
        }));
      await apiFetch(`/api/v1/formulations/${selectedId}`, {
        method: 'POST',
        body: JSON.stringify({
          changeSummary: verSummary || 'تحديث النسب وخطوات التحضير',
          approveImmediately: true,
          ingredients: verIngs.map((i, idx) => ({ ...i, additionOrder: idx + 1, percentage: Number(i.percentage) })),
          steps: sanitizedSteps,
        }),
      });
      toast(locale === 'ar' ? 'تم اعتماد الإصدار الجديد وخطوات التحضير!' : 'New formulation version & SOP steps approved!', 'success');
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
      if (editingCatId) {
        await apiFetch('/api/v1/formulations', {
          method: 'PATCH',
          body: JSON.stringify({ action: 'update_category', id: editingCatId, ...newCat }),
        });
        toast(isAr ? 'تم تعديل التصنيف الفرعي بنجاح' : 'Category updated', 'success');
        setEditingCatId(null);
      } else {
        await apiFetch('/api/v1/formulations', {
          method: 'POST',
          body: JSON.stringify({ action: 'add_category', ...newCat, department: activeWorld || newCat.department }),
        });
        toast(locale === 'ar' ? 'تمت إضافة التصنيف الفرعي بنجاح' : 'Custom subcategory added', 'success');
      }
      setNewCat({ code: '', department: (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes', nameAr: '', nameEn: '' });
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const detFormula = detail?.formula as Record<string, string> | undefined;
  const rawDetScaled = detail?.scaled as ScaledFormulaData | undefined;
  const detTierVariants = detail?.tierVariants as Partial<Record<FormulationQualityTier, SavedTierVariantRecord>> | undefined;
  const nativeQualityTier: FormulationQualityTier = normalizeQualityTier(detFormula?.quality_tier);
  const effectiveQualityTier: FormulationQualityTier = previewTierOverride ?? nativeQualityTier;
  const activeTierResolved = useMemo(() => {
    if (!rawDetScaled) return undefined;
    return resolveTierFormula(rawDetScaled, detTierVariants, nativeQualityTier, effectiveQualityTier, scaleKg);
  }, [rawDetScaled, detTierVariants, nativeQualityTier, effectiveQualityTier, scaleKg]);
  const detScaled = activeTierResolved?.scaled;
  const selectedUnitLabel = fmtUnit(activeScaleUnitObj?.code || 'kg');
  const batchMetrics = detScaled ? batchUnitMetrics(Number(detScaled.targetWeightKg), Number(detScaled.totalIngredientCost), activeScaleUnitObj) : null;
  const selectedUnitQty = (weightKg: number | string) => batchMetrics && detScaled
    ? batchMetrics.quantity * Number(weightKg) / Number(detScaled.targetWeightKg)
    : null;
  const unitQtyText = (qty: number | null) => qty === null ? '—' : fmtNum(qty, qty > 0 && qty < 0.01 ? 6 : qty < 1 ? 4 : 2);
  const activeTierSource: TierDataSource = activeTierResolved?.source ?? 'base';
  const activeTierNotes = activeTierResolved?.notes || '';
  const activeConcentrationPct = useMemo(
    () => (detScaled ? computeActiveConcentrationPct(detScaled.ingredients) : 0),
    [detScaled]
  );

  // All 3 quality tiers belong to THIS EXACT SAME product (hybrid: DB-saved custom recipes + automatic fallback!)
  const threeTierComparison = useMemo(() => {
    if (!detFormula || !rawDetScaled) return [];
    return TIER_ORDER.map((tier) => {
      const meta = FORMULATION_QUALITY_TIERS[tier];
      const isNative = tier === nativeQualityTier;
        const requestedQty = Number(scaleInput);
      const tierKg = targetWeightForBatchUnit(requestedQty, activeScaleUnitObj) ?? scaleKg;
      const resolved = resolveTierFormula(rawDetScaled, detTierVariants, nativeQualityTier, tier, tierKg);
      const metrics = batchUnitMetrics(Number(resolved.scaled.targetWeightKg), Number(resolved.scaled.totalIngredientCost), activeScaleUnitObj);
      return {
        tier,
        meta,
        isNative,
        source: resolved.source,
        notes: resolved.notes,
        isCurrent: effectiveQualityTier === tier,
        code: detFormula.code,
        nameAr: detFormula.name_ar,
        nameEn: detFormula.name_en,
        activePct: computeActiveConcentrationPct(resolved.scaled.ingredients),
        metrics,
        scaled: resolved.scaled,
      };
    });
  }, [detFormula, rawDetScaled, detTierVariants, nativeQualityTier, effectiveQualityTier, scaleKg, scaleInput, activeScaleUnitObj]);

  const savedTiersCount = useMemo(
    () => threeTierComparison.filter((c) => c.source === 'base' || c.source === 'saved').length,
    [threeTierComparison]
  );

  const comparisonIngredientKeys = useMemo(() => {
    const map = new Map<string, { itemId: string; itemCode: string; itemName: string; phase: string; order: number }>();
    for (const col of threeTierComparison) {
      for (const ing of col.scaled.ingredients) {
        const key = ing.itemCode || ing.itemId;
        if (!map.has(key)) {
          map.set(key, {
            itemId: ing.itemId,
            itemCode: ing.itemCode,
            itemName: ing.itemName,
            phase: ing.phase,
            order: ing.additionOrder,
          });
        }
      }
    }
    return Array.from(map.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => a.phase.localeCompare(b.phase) || a.order - b.order);
  }, [threeTierComparison]);

  const activeScalePresets = useMemo(
    () => getPresetsForUnit(activeScaleUnitObj),
    [activeScaleUnitObj]
  );

  const detQualityTierOptions = TIER_ORDER.map((tier) => ({
    value: tier,
    label: isAr ? FORMULATION_QUALITY_TIERS[tier].labelAr : FORMULATION_QUALITY_TIERS[tier].labelEn,
    solidColor: FORMULA_TIER_COLORS[tier],
    solidBackground: FORMULA_TIER_GRADIENTS[tier],
    icon: <Icon3D name={FORMULA_TIER_ICONS[tier]} size="sm" glow={false} />,
  }));
  const detVersions = (detail?.versions as { id: string; version_no: number; change_summary: string; status: string; cost_per_kg: string; approved_by: string; created_at: string }[]) || [];
  const detSteps = (detail?.steps as { id: string; step_no: number; title: string; instruction: string; stirring_minutes: number; stirring_rpm: number; temperature_c: string; equipment: string }[]) || [];

  // The formulation sheet uses the section's purple identity, regardless of product department.
  const formulaTheme = SECTION_THEMES.formulations;
  const detPalette = {
    ...getDeptPalette('cosmetics'),
    kpi: getDeptPalette('cosmetics').kpi.map((card, i) => ({ ...card, bg: ['#5b21b6', '#6d28d9', '#7e22ce', '#4c1d95'][i] })),
    sop: getDeptPalette('cosmetics').sop.map((card, i) => ({ ...card, bg: ['#5b21b6', '#6d28d9', '#7e22ce'][i] })),
    softBg: isLightTheme ? '#f1eaff' : '#352654',
    softBorder: isLightTheme ? '#c8b5ee' : '#8067ac',
  };
  const activeAccent = formulaTheme.accent;
  const activeAccentBright = isLightTheme ? '#5b21b6' : '#ddd6fe';
  const equipmentList = detFormula?.equipment_required
    ? detFormula.equipment_required
        .split(/[،,]+/)
        .map((s) => s.replace(/[.،,;؛\s]+$/g, '').trim())
        .filter(Boolean)
    : [];
  const specsList = detFormula?.final_specs
    ? detFormula.final_specs.split('|').map((s) => {
        const part = s.replace(/[.،,;؛\s]+$/g, '').trim();
        const idx = part.indexOf(':');
        return idx > 0
          ? { key: part.slice(0, idx).trim(), value: part.slice(idx + 1).trim() }
          : { key: '', value: part };
      }).filter((x) => x.value)
    : [];
  const totalMixMinutes = detSteps.reduce((acc, s) => acc + (Number(s.stirring_minutes) || 0), 0);
  const stepTemps = detSteps.map((s) => Number(s.temperature_c)).filter((n) => Number.isFinite(n));
  const minStepTemp = stepTemps.length ? Math.min(...stepTemps) : null;
  const maxStepTemp = stepTemps.length ? Math.max(...stepTemps) : null;
  const maxStepRpm = detSteps.reduce((acc, s) => Math.max(acc, Number(s.stirring_rpm) || 0), 0);
  const safetyText = (detFormula?.safety_precautions || '').trim();
  const isFlammableSafety = /اشتعال|ATEX|لهب|شرر/i.test(safetyText);
  const safetyBadgeText = /ISO\s*22716/i.test(safetyText)
    ? 'GMP ISO 22716'
    : /ATEX/i.test(safetyText)
      ? 'ATEX · قابل للاشتعال'
      : 'GMP · سلامة معملية';
  const safetyKeywords: Array<{ test: RegExp; ar: string; en: string }> = [
    { test: /تعقيم|معقم/i, ar: 'تعقيم الأسطح', en: 'Surface sanitization' },
    { test: /قفازات/i, ar: 'قفازات واقية', en: 'Protective gloves' },
    { test: /كمامة/i, ar: 'كمامة معملية', en: 'Lab mask' },
    { test: /نظارة/i, ar: 'نظارة واقية', en: 'Safety goggles' },
    { test: /تهوية|أبخرة/i, ar: 'تهوية مستمرة', en: 'Ventilation' },
    { test: /شرر|لهب|اشتعال/i, ar: 'منع مصادر الشرر', en: 'No ignition sources' },
  ];
  const safetyTags = safetyKeywords.filter((k) => k.test.test(safetyText));
  const formatStepCount = (n: number) => {
    if (!isAr) return `${fmtNum(n, 0)} ${n === 1 ? 'standard lab step' : 'standard lab steps'}`;
    if (n === 1) return 'خطوة قياسية واحدة للتنفيذ داخل المعمل';
    if (n === 2) return 'خطوتان قياسيتان للتنفيذ داخل المعمل';
    return `${fmtNum(n, 0)} خطوات قياسية للتنفيذ داخل المعمل`;
  };
  const formatVersionDate = (raw?: string) => {
    if (!raw) return '—';
    const d = String(raw).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : String(raw);
  };

  const isDetailPage = Boolean(selectedId);
  const editorSteps = [
    { id: 'identity', ar: 'البيانات والصورة', en: 'Identity & image', helpAr: 'الاسم والقسم والصورة.', helpEn: 'Name, department and image.' },
    { id: 'quality', ar: 'الجودة', en: 'Quality', helpAr: 'اختر الجودة التي ستبدأ منها الوصفة.', helpEn: 'Choose the quality tier for the main recipe.' },
    { id: 'ingredients', ar: 'المكونات', en: 'Ingredients', helpAr: 'وزّع المكونات حتى يصل المجموع إلى 100%.', helpEn: 'Set ingredient percentages to a 100% total.' },
    { id: 'steps', ar: 'التحضير', en: 'Preparation', helpAr: 'رتّب الإضافة وحدد إعدادات الخلط.', helpEn: 'Order additions and define mixing settings.' },
    { id: 'specs', ar: 'المواصفات', en: 'Specifications', helpAr: 'أضف قياسات الجودة والسلامة والتعبئة.', helpEn: 'Add quality, safety and packaging details.' },
  ];
  const activeIngredientTotal = modalIngTierTab === normalizeQualityTier(newF.qualityTier)
    ? totalPct
    : tierVariantDrafts[modalIngTierTab]?.ingredients.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0) ?? 100;
  const editorStepComplete = [
    Boolean(newF.code.trim() && newF.nameAr.trim() && newF.nameEn.trim()),
    Boolean(newF.qualityTier),
    recipeIsComplete(newF.ingredients) && TIER_ORDER.every((tier) => tier === normalizeQualityTier(newF.qualityTier) || !tierVariantDrafts[tier] || recipeIsComplete(tierVariantDrafts[tier]!.ingredients)),
    newF.steps.length > 0 && newF.steps.every((step) => step.title.trim() && step.instruction.trim()),
    false,
  ];

  return (
    <div className="formulations-section space-y-6">
      {!isDetailPage ? (
        <>
          <SectionHeader
            title={isAr ? 'التركيبات الصناعية' : 'Formulations'}
            subtitle={isAr ? 'المعادلات والتحجيم ودرجات الجودة' : 'Formulas, batch scaling & quality tiers'}
            icon={<Icon3D name="formulations" className="h-6 w-6" />}
            actions={
              <>
                <ViewToggle sectionCode="formulations" />
                <button
                  type="button"
                  onClick={() => setCatOpen(true)}
                  className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3 text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Icon3D name="folder_plus" className="h-4 w-4" glow={false} />
                  {isAr ? 'تصنيف فرعي' : 'Add Category'}
                </button>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="bravo-btn bravo-btn-primary rounded-xl h-9 px-3.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Icon3D name="plus" size="sm" glow={false} />
                  {isAr ? 'تركيبة جديدة' : 'New Formula'}
                </button>
              </>
            }
          />

      {/* Unified Single Toolbar: Quality Tier Pills + (optional Dept Filter) + Search */}
      <div
        className="formula-catalog-toolbar bravo-filter-bar flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border p-2.5 sm:px-3"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {!activeWorld && (
            <SegmentedTabs
              layoutId="formulations-dept-tabs"
              ariaLabel={isAr ? 'تصفية التركيبات حسب القسم' : 'Filter formulations by department'}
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
          <QualityTierFilterDropdown
            value={qualityFilter}
            onChange={setQualityFilter}
            counts={tierCounts}
          />
          <BravoSelect
            searchable
            value={subcatFilter}
            onValueChange={setSubcatFilter}
            searchPlaceholder={
              isAr
                ? `ابحث في أقسام ${activeDeptForSubs === 'perfumes' ? 'العطور' : activeDeptForSubs === 'cosmetics' ? 'التجميل' : 'المنظفات'}...`
                : 'Search subcategories...'
            }
            menuMinWidth={240}
            className="bravo-input px-3 py-1.5 text-xs font-bold min-w-[175px]"
            options={[
              {
                value: 'all',
                label: isAr
                  ? `كل أقسام ${activeDeptForSubs === 'perfumes' ? 'العطور' : activeDeptForSubs === 'cosmetics' ? 'التجميل' : 'المنظفات'} (${rows.length})`
                  : `All subcategories (${rows.length})`,
              },
              ...scopedCategories.map((c) => {
                const cnt = rows.filter((r) => r.subcategory === c.code).length;
                return {
                  value: c.code,
                  label: isAr ? c.name_ar : c.name_en,
                  hint: cnt > 0 ? `${cnt}` : undefined,
                };
              }),
            ]}
          />
        </div>
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void load()}
            placeholder={locale === 'ar' ? 'بحث بالكود أو الاسم...' : 'Search code or name...'}
            className="bravo-input px-3 py-1.5 text-xs flex-1 sm:w-52"
          />
          <button type="button" onClick={() => void load()} className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-xs font-bold shrink-0">
            {locale === 'ar' ? 'بحث' : 'Search'}
          </button>
        </div>
      </div>

      {/* Grid View vs Table View */}
      {loading ? (
        <SkeletonGrid count={4} />
      ) : visibleRows.length === 0 ? (
        <div
          className="bravo-card p-10 text-center space-y-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex justify-center">
            <span className="bravo-icon-tile-3d h-12 w-12 rounded-2xl">
              <Icon3D name="formulations" size="lg" />
            </span>
          </div>
          <div className="text-sm font-extrabold">
            {isAr ? 'لا توجد تركيبات مطابقة للقسم الفرعي أو درجة الجودة أو البحث المحدد' : 'No formulations match the selected subcategory, quality tier, or search'}
          </div>
          {(qualityFilter !== 'all' || subcatFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQualityFilter('all');
                setSubcatFilter('all');
              }}
              className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-1.5 text-xs font-bold mt-2"
            >
              {isAr ? 'عرض جميع التركيبات' : 'Show all formulations'}
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5 items-stretch">
          {visibleRows.map((f) => {
            const primaryName = isAr ? f.name_ar : (f.name_en || f.name_ar);
            const secondaryName = isAr ? f.name_en : (f.name_ar !== f.name_en ? f.name_ar : '');
            const tierKey = normalizeQualityTier(f.quality_tier);
            const pill = BOUTIQUE_TIER_PILL[tierKey];
            const subcatLabel = f.subcategory ? getSubcatLabel(f.subcategory) : '';
            return (
              <article
                key={f.id}
                role="button"
                tabIndex={0}
                onClick={() => void openDetail(f.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void openDetail(f.id);
                  }
                }}
                aria-label={primaryName}
                className="formula-catalog-card group relative flex flex-col overflow-hidden rounded-[20px] sm:rounded-[22px] border cursor-pointer outline-none focus-visible:ring-2 min-w-0 transition-all duration-300 ease-out hover:-translate-y-1.5"
                style={
                  isLightTheme
                    ? {
                        background: '#ffffff',
                        borderColor: '#ebe2d8',
                        boxShadow: '0 2px 12px -4px rgba(32, 20, 14, 0.06)',
                      }
                    : {
                        background: 'linear-gradient(180deg, var(--bg-elevated) 0%, var(--bg-surface) 100%)',
                        borderColor: 'var(--border-medium)',
                        boxShadow: '0 10px 26px -18px rgba(0, 0, 0, 0.72)',
                      }
                }
              >
                {/* Luxury Pure-White Vertical Studio Packshot Stage */}
                <div
                  className={
                    isLightTheme
                      ? 'relative aspect-[4/5] w-full overflow-hidden bg-white px-2 pt-3 pb-1 sm:px-3 sm:pt-4 sm:pb-2 flex items-center justify-center'
                      : 'relative aspect-[4/5] overflow-hidden bg-white mx-2.5 mt-2.5 sm:mx-3 sm:mt-3 rounded-[14px] sm:rounded-[16px] p-2 sm:p-3 flex items-center justify-center shadow-inner'
                  }
                >
                  <img
                    src={resolveFormulaImage(f)}
                    alt={primaryName}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-contain select-none pointer-events-none transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                  />
                </div>

                {/* Centered Boutique Typography Stack — Full Names (Never Truncated) */}
                <div className="px-2.5 pt-2.5 pb-4 sm:px-4 sm:pt-3.5 sm:pb-5 flex-1 flex flex-col items-center justify-between text-center gap-2 min-w-0">
                  <div className="space-y-1 min-w-0 w-full">
                    <h3
                      className="text-[13px] sm:text-[15px] font-extrabold leading-snug break-words"
                      style={{ color: isLightTheme ? '#5c1623' : 'var(--text-primary)' }}
                    >
                      {primaryName}
                    </h3>
                    {secondaryName && (
                      <p
                        dir={isAr ? 'ltr' : 'rtl'}
                        className="text-[10.5px] sm:text-[12px] italic font-serif leading-snug break-words"
                        style={{ color: isLightTheme ? '#57534e' : 'var(--text-secondary)' }}
                      >
                        {secondaryName}
                      </p>
                    )}
                  </div>

                  {/* Quiet Centered Pill + Subcategory Row */}
                  <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-0.5 text-[10px] sm:text-[11px]">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 font-bold leading-tight whitespace-nowrap"
                      style={{
                        background: isLightTheme ? pill.lightBg : pill.darkBg,
                        color: isLightTheme ? pill.lightText : pill.darkText,
                      }}
                    >
                      {isAr ? pill.ar : pill.en}
                    </span>
                    {subcatLabel && (
                      <span
                        className="font-medium leading-tight break-words"
                        style={{ color: isLightTheme ? '#6b7280' : 'var(--text-muted)' }}
                      >
                        {subcatLabel}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <DataTable
          rows={visibleRows}
          enablePrint
          columns={[
            {
              key: 'img',
              header: 'الصورة',
              render: (r) => (
                  <ZoomableThumb
                    src={resolveFormulaImage(r)}
                    alt={r.name_ar}
                    className="h-14 w-11 !bg-white"
                  />
              ),
            },
            { key: 'code', header: 'الكود', sortValue: (r) => r.code, render: (r) => <span className="bravo-code-chip" dir="ltr">{r.code}</span> },
            {
              key: 'name', header: 'التركيبة', sortValue: (r) => r.name_ar,
              render: (r) => (
                <div>
                  <div className="font-bold">{locale === 'ar' ? r.name_ar : r.name_en}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {getSubcatLabel(r.subcategory)}
                  </div>
                </div>
              ),
            },
            {
              key: 'quality',
              header: isAr ? 'درجة الجودة' : 'Quality Tier',
              align: 'center',
              sortValue: (r) => FORMULATION_QUALITY_TIERS[normalizeQualityTier(r.quality_tier)].rank,
              render: (r) => <QualityTierBadge tier={r.quality_tier} compact size="xs" />,
            },
            ...(!activeWorld
              ? [{ key: 'dept', header: 'القسم', render: (r: FormulaRow) => <DeptBadge department={r.department} /> }]
              : []),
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
            { key: 'status', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', header: 'إجراء', align: 'center',
              render: (r) => (
                <div className="inline-flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void openDetail(r.id)}
                    className="bravo-btn bravo-btn-primary inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[10.5px] font-extrabold whitespace-nowrap"
                  >
                    <Icon3D name="eye" size="xs" glow={false} /> {isAr ? 'فتح' : 'Open'}
                  </button>
                  <RowActionButtons
                    size="xs"
                    disabled={loadingEditId === r.id}
                    onEdit={() => void openEditFormula(r.id)}
                    onDelete={() =>
                      setDeleteTarget({
                        kind: 'formula',
                        id: r.id,
                        name: `${r.code} — ${isAr ? r.name_ar : r.name_en}`,
                        warning: isAr
                          ? 'سيتم حذف التركيبة مع كافة إصداراتها ومكوّناتها وخطوات تحضيرها نهائياً.'
                          : 'Permanently deletes this formulation and all versions.',
                      })
                    }
                  />
                </div>
              ),
            },
          ]}
        />
      )}
        </>
      ) : (
        /* Dedicated Full-Page Read-Only Formulation Sheet & Auto-Scaling Studio */
        <div
          className="formula-detail-sheet space-y-5"
          style={{
            '--formula-accent': activeAccent,
            '--accent': formulaTheme.accent,
            '--accent-bright': formulaTheme.bright,
            '--accent-deep': formulaTheme.deep,
            '--accent-contrast': '#ffffff',
            '--formula-surface': isLightTheme ? '#ffffff' : '#172438',
            '--formula-subtle': isLightTheme ? '#f3f6fa' : '#202f45',
            '--formula-border': isLightTheme ? '#c8d2df' : '#52657c',
            '--formula-ink': isLightTheme ? '#17283e' : '#f4f7fb',
          } as React.CSSProperties}
        >
          {/* Unified Single-Row Top Toolbar — Read-Only View (all edits require clicking Edit Formula) */}
          <div
            className="formula-detail-toolbar no-print flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 sm:px-4 shadow-xs"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-medium)',
            }}
          >
            {/* Back to the formulation catalog */}
            <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={closeDetail}
                className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {rtl ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
                <span className="hidden sm:inline">{isAr ? 'العودة إلى التركيبات' : 'Back to Formulations'}</span>
                <span className="sm:hidden">{isAr ? 'العودة' : 'Back'}</span>
              </button>

            </div>

            {/* End Group: Compact Export Menu + Print + Single Gateway Edit Button */}
            {detFormula && detScaled && (
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                {/* Export Popover (Excel + CSV grouped cleanly) */}
                <div ref={exportMenuRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={exportMenuOpen}
                    onClick={() => setExportMenuOpen((v) => !v)}
                    className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Icon3D name="download" size="xs" glow={false} />
                    <span>{isAr ? 'تصدير' : 'Export'}</span>
                    <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform duration-150 ${exportMenuOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {exportMenuOpen && (
                    <div
                      className="bravo-popover absolute end-0 top-[calc(100%+6px)] z-40 w-44 rounded-xl border p-1.5 shadow-xl space-y-1"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: 'var(--border-medium)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          exportScaledXlsx();
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <span>Excel</span>
                        <span className="font-num text-[10px] font-extrabold opacity-65" dir="ltr">.xlsx</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          exportScaledCsv();
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <span>CSV</span>
                        <span className="font-num text-[10px] font-extrabold opacity-65" dir="ltr">.csv</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const b = makeBatchBundle();
                    if (b) openPrintPreview(b);
                  }}
                  className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon3D name="printer" size="xs" glow={false} />
                  <span>{isAr ? 'طباعة / PDF' : 'Print / PDF'}</span>
                </button>

                <span
                  aria-hidden="true"
                  className="hidden sm:block h-5 w-px mx-0.5"
                  style={{ background: 'var(--border-medium)' }}
                />

                <button
                  type="button"
                  disabled={loadingEditId === detFormula.id}
                  onClick={() => void openEditFormula(detFormula.id)}
                  className="bravo-btn bravo-btn-primary rounded-xl h-9 px-4 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {loadingEditId === detFormula.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Icon3D name="edit" size="xs" glow={false} />
                  )}
                  <span>{isAr ? 'تعديل التركيبة' : 'Edit Formula'}</span>
                </button>
              </div>
            )}
          </div>

          {detailLoading || !detFormula || !detScaled ? (
            <SkeletonGrid count={4} />
          ) : (
            <div className="space-y-5">
              {/* 1. Formula Identity Hero Card — Strictly Read-Only Showcase */}
              <div
                className="formula-detail-hero bravo-card relative overflow-hidden p-5 sm:p-6"
                style={{
                  background: 'linear-gradient(180deg, var(--bg-elevated) 0%, var(--bg-surface) 100%)',
                  borderColor: 'var(--border-medium)',
                  boxShadow: `0 12px 28px -18px rgba(2, 6, 23, 0.72), inset 0 3px 0 ${activeAccent}`,
                }}
              >
                <div className="flex flex-col sm:flex-row items-stretch gap-5 sm:gap-6">
                  {/* Start Column: Strictly Read-Only Portrait White-Studio Packshot (zoomable to inspect) */}
                  <div className="w-36 sm:w-40 md:w-44 mx-auto sm:mx-0 shrink-0">
                    <div
                      className="relative w-full aspect-[4/5] rounded-2xl overflow-hidden border shadow-sm bg-white p-1.5"
                      style={{
                        borderColor: isLightTheme
                          ? '#ebe2d8'
                          : `color-mix(in srgb, ${activeAccent} 45%, var(--border-subtle))`,
                      }}
                    >
                      <FullFrameImage
                        src={resolveFormulaImage(detFormula)}
                        alt={isAr ? detFormula.name_ar : detFormula.name_en}
                        fit="contain"
                        loading="eager"
                        zoomable
                        className="absolute inset-0 h-full w-full !bg-white"
                        imgClassName="p-1.5"
                      />
                    </div>
                  </div>

                  {/* End Column: Full-Width Read-Only Identity Stack + Baseline Meta Strip */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-4 text-center sm:text-start">
                    <div className="space-y-2.5 min-w-0">
                      <div className="formula-identity-badges flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        {!activeWorld && <DeptBadge department={detFormula.department} />}
                        <span
                          className="font-num inline-flex items-center rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs"
                          style={{
                            background: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
                          }}
                        >
                          {detFormula.code}
                        </span>
                        <span
                          className="font-num inline-flex items-center rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs"
                          style={{
                            background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                          }}
                        >
                          v{detFormula.current_version}
                        </span>
                        <QualityTierBadge tier={effectiveQualityTier} size="sm" />
                        <StatusBadge status={detFormula.status} />
                        <button
                          type="button"
                          className="formula-compare-hero no-print"
                          aria-expanded={detailTab === 'tiers'}
                          aria-controls="formula-tier-comparison"
                          onClick={() => {
                            if (detailTab === 'tiers') {
                              setDetailTab(previousDetailTab.current);
                            } else {
                              previousDetailTab.current = detailTab;
                              setDetailTab('tiers');
                            }
                          }}
                        >
                          <Icon3D name="compare" size="xs" glow={false} />
                          <span>{isAr ? 'مقارنة الـ 3 جودات' : 'Compare 3 quality tiers'}</span>
                        </button>
                      </div>

                      <div className="space-y-1">
                        <h1 className="text-xl sm:text-2xl lg:text-[26px] font-extrabold tracking-tight leading-snug break-words">
                          {isAr ? detFormula.name_ar : detFormula.name_en}
                        </h1>
                        {isAr && detFormula.name_en && (
                          <p
                            className="text-xs sm:text-[13px] italic font-serif font-medium break-words"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <bdi dir="ltr">{detFormula.name_en}</bdi>
                          </p>
                        )}
                      </div>

                      {detFormula.description && (
                        <p className="text-xs sm:text-[13.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {detFormula.description}
                        </p>
                      )}
                    </div>

                    {/* Quick Read-Only 4-Cell Baseline Strip (includes Target Margin) */}
                    <div
                      className="formula-detail-facts bravo-kpi-stat grid grid-cols-2 sm:grid-cols-3 rounded-2xl border overflow-hidden w-full"
                      style={{
                        background: 'var(--bg-surface)',
                        borderColor: 'var(--border-medium)',
                      }}
                    >
                      <div className="px-3 py-2.5 text-center space-y-0.5">
                        <div className="font-num text-base sm:text-lg font-black leading-tight" style={{ color: 'var(--text-primary)' }}>
                          {fmtNum(detFormula.base_batch_size_kg, 0)}
                          <span className="bravo-unit-tag">{unitKg}</span>
                        </div>
                        <div className="text-[10.5px] sm:text-[11px] font-bold leading-snug" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'الدفعة الأساسية' : 'Base Batch'}
                        </div>
                      </div>
                      <div
                        className="px-3 py-2.5 text-center space-y-0.5 border-t sm:border-t-0 sm:border-s"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="font-num text-base sm:text-lg font-black leading-tight" style={{ color: 'var(--text-primary)' }}>
                          {fmtNum(detScaled.ingredients.length, 0)}
                        </div>
                        <div className="text-[10.5px] sm:text-[11px] font-bold leading-snug" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'عدد المكونات' : 'Materials'}
                        </div>
                      </div>
                      <div
                        className="px-3 py-2.5 text-center space-y-0.5 border-t sm:border-t-0 border-s"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div
                          className="font-num text-base sm:text-lg font-black leading-tight"
                          dir="ltr"
                          style={{ color: activeAccentBright }}
                        >
                          {fmtNum(activeConcentrationPct, 1)}%
                        </div>
                        <div className="text-[10.5px] sm:text-[11px] font-bold leading-snug" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'تركيز المواد الفعّالة' : 'Active Conc.'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Detail navigation; comparison is available in the identity header */}
              <div className="formula-detail-navigation no-print">
                <SegmentedTabs
                  layoutId="formula-detail-tabs"
                  ariaLabel={isAr ? 'أقسام تفاصيل التركيبة' : 'Formulation detail sections'}
                  value={detailTab}
                  onChange={(v) => setDetailTab(v as 'ingredients' | 'tiers' | 'sop' | 'safety_qc' | 'versions')}
                  options={[
                    { id: 'ingredients', label: isAr ? 'الخامات والتحجيم' : 'Ingredients & Scale', icon: <span className="formula-tab-icon"><Icon3D name="formulations" size="xs" glow={false} /></span>, badge: detScaled.ingredients.length, color: activeAccent },
                    { id: 'sop', label: isAr ? 'خطوات التحضير (SOP)' : 'SOP Steps', icon: <span className="formula-tab-icon"><Icon3D name="file_text" size="xs" glow={false} /></span>, badge: detSteps.length, color: activeAccent },
                    { id: 'safety_qc', label: isAr ? 'الجودة والسلامة' : 'Safety & QC', icon: <span className="formula-tab-icon"><Icon3D name="shield" size="xs" glow={false} /></span>, color: activeAccent },
                    { id: 'versions', label: isAr ? 'الإصدارات' : 'Versions', icon: <span className="formula-tab-icon"><Icon3D name="history" size="xs" glow={false} /></span>, badge: detVersions.length, color: activeAccent },
                  ]}
                />
              </div>

              {/* TAB 1: Live Quality & Auto-Scaling Studio + KPI Summary + Scaled Ingredients Table */}
              <div className={detailTab === 'ingredients' ? 'space-y-5' : 'hidden print:block space-y-5'}>
              {/* 2. Redesigned Instant Live Auto-Scaling & Quality Tier Studio (Read-Only, Department-Harmonized, No Apply Button) */}
              <div
                className="formula-detail-scaler bravo-card relative overflow-hidden p-5 sm:p-6 space-y-5 no-print"
                style={{
                  borderColor: detPalette.softBorder,
                  background: `linear-gradient(180deg, ${detPalette.softBg} 0%, var(--bg-surface) 38%, var(--bg-surface) 100%)`,
                  boxShadow: `0 10px 26px -18px rgba(2, 6, 23, 0.35), inset 0 3px 0 ${activeAccent}`,
                }}
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 shadow-sm"
                      style={{
                        background: formulaTheme.accent,
                      }}
                    >
                      <Icon3D name="scale" className="h-5 w-5" glow={false} />
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <h2 className="text-sm sm:text-base font-black tracking-tight flex flex-wrap items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                        <span>{isAr ? 'تغيير حجم التركيبة تلقائيًا' : 'Live Batch & Quality Auto-Scaler'}</span>
                        {scalingBusy && <Loader2 className="h-3.5 w-3.5 animate-spin opacity-75" />}
                      </h2>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        {isAr
                          ? 'تتحدث المكونات والنسب والأوزان والتكاليف لحظيًا عند تغيير الجودة أو الكمية أو وحدة القياس'
                          : 'Ingredients, percentages, weights, and costs recalculate automatically as you adjust quality, quantity, or unit'}
                      </p>
                    </div>
                  </div>


                </div>

                {/* Main 3-Column Control Strip: Quality Tier Dropdown | Live Quantity | All Units Dropdown */}
                <div
                  className="formula-detail-controls grid grid-cols-1 md:grid-cols-12 gap-4 rounded-2xl border p-4"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  {/* 1. Quality Tier Dropdown (3 real tiers VIP / Medium / Economy — strictly read-only switching on same product) */}
                  <div className="md:col-span-4 space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <label className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ background: activeAccent }}
                        />
                        <span>{isAr ? 'درجة الجودة' : 'Quality Tier'}</span>
                      </label>

                    </div>
                    <BravoSelect
                      value={effectiveQualityTier}
                      onValueChange={handleQualityTierSwitch}
                      disabled={scalingBusy}
                      menuMinWidth={270}
                      menuClassName="formula-quality-menu"
                      options={detQualityTierOptions}
                      aria-label={isAr ? 'درجة الجودة' : 'Quality tier'}
                      style={{ '--tier-color': FORMULA_TIER_COLORS[effectiveQualityTier], '--tier-gradient': FORMULA_TIER_GRADIENTS[effectiveQualityTier] } as React.CSSProperties}
                      className="formula-quality-select bravo-input min-h-[46px] h-auto w-full rounded-xl px-3.5 py-2 text-[13px] font-extrabold"
                    />
                  </div>

                  {/* 2. Live Quantity Input (zero Apply button — updates instantly per keystroke) */}
                  <div className="md:col-span-4 space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <label htmlFor="bravo-autoscale-qty" className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        {isAr ? 'الكمية المطلوبة' : 'Target Quantity'}
                      </label>

                    </div>
                    <div
                      className="flex items-stretch rounded-xl border min-h-[46px] overflow-hidden transition-colors"
                      style={{
                        background: 'var(--bg-surface)',
                        borderColor: detPalette.softBorder,
                      }}
                    >
                      <input
                        id="bravo-autoscale-qty"
                        type="number"
                        min={0.0001}
                        step="any"
                        inputMode="decimal"
                        value={scaleInput}
                        onChange={(e) => handleScaleInputChange(e.target.value)}
                        aria-label={isAr ? 'الكمية المطلوبة للتشغيلة' : 'Target batch quantity'}
                        className="font-num bg-transparent flex-1 min-w-0 px-3.5 py-2 text-base font-black outline-none text-center"
                        style={{ color: 'var(--text-primary)' }}
                      />
                      <span
                        className="px-3.5 flex items-center text-xs font-extrabold border-s shrink-0"
                        style={{
                          background: detPalette.softBg,
                          borderColor: detPalette.softBorder,
                          color: isLightTheme ? detPalette.softTextLight : detPalette.softTextDark,
                        }}
                      >
                        {fmtUnit(activeScaleUnitObj?.code || 'kg')}
                      </span>
                    </div>
                  </div>

                  {/* 3. Full Measurement Units Dropdown (single clean unit name via global Settings!) */}
                  <div className="md:col-span-4 space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <label className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        {isAr ? 'وحدة القياس' : 'Measurement Unit'}
                      </label>
                    </div>
                    <BravoSelect
                      aria-label={isAr ? 'وحدة القياس' : 'Measurement unit'}
                      searchable
                      value={activeScaleUnitObj?.code || 'kg'}
                      onValueChange={handleScaleUnitChange}
                      searchPlaceholder={isAr ? 'ابحث في كل وحدات القياس...' : 'Search all measurement units...'}
                      menuMinWidth={260}
                      options={allScalableUnitOptions}
                      className="bravo-input min-h-[46px] h-auto w-full rounded-xl px-3.5 py-2 text-[13px] font-extrabold"
                    />
                  </div>
                </div>

                {/* Quick Presets Row — dynamically matches selected unit with clean single unit label */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold me-1" style={{ color: 'var(--text-muted)' }}>
                      {isAr ? 'مقاسات سريعة:' : 'Quick sizes:'}
                    </span>
                    {activeScalePresets.map((sz) => {
                      const currentNum = Number(scaleInput);
                      const active = Number.isFinite(currentNum) && Math.abs(currentNum - sz) < Math.max(0.0005, sz * 0.0005);
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => handleScaleInputChange(String(sz))}
                          aria-pressed={active}
                          className="formula-quick-size bravo-btn bravo-btn-stateful inline-flex items-center gap-1 rounded-xl border min-h-[36px] px-3.5 py-1.5 text-xs font-extrabold transition-all cursor-pointer"
                          style={
                            active
                              ? {
                                  background: 'var(--accent)',
                                  color: '#ffffff',
                                  borderColor: 'var(--accent-deep)',
                                  boxShadow: '0 8px 18px -10px color-mix(in srgb, var(--accent) 70%, transparent)',
                                }
                              : {
                                  background: 'var(--bg-elevated)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-primary)',
                                }
                          }
                        >
                          <span className="font-num">{fmtNum(sz, sz < 1 ? 2 : 0)}</span>
                          <span className="text-[11px]">{fmtUnit(activeScaleUnitObj?.code || 'kg')}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTierGuide((v) => !v)}
                      aria-expanded={showTierGuide}
                      aria-controls="formula-tier-guide"
                      className="formula-guide-toggle inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold cursor-pointer transition-colors hover:brightness-105"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Icon3D name="toast_info" size="xs" glow={false} />
                      <span>{isAr ? 'كيف تعمل الجودات؟ (إرشادات)' : 'How quality tiers work'}</span>
                      {showTierGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Active saved tier technical note (when chemist added one) */}
                {activeTierNotes && (
                  <div
                    className="flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
                    style={{
                      background: detPalette.softBg,
                      borderColor: detPalette.softBorder,
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Icon3D name="file_text" size="xs" glow={false} />
                    <div>
                      <span className="font-extrabold">
                        {isAr
                          ? `ملاحظة ${FORMULATION_QUALITY_TIERS[effectiveQualityTier].labelAr}: `
                          : `${FORMULATION_QUALITY_TIERS[effectiveQualityTier].labelEn} note: `}
                      </span>
                      <span style={{ color: 'var(--text-secondary)' }}>{activeTierNotes}</span>
                    </div>
                  </div>
                )}

                {/* Collapsible Clear Guidance & Instructions Panel */}
                {showTierGuide && (
                  <section id="formula-tier-guide" className="formula-tier-guide rounded-2xl border p-4 sm:p-5 space-y-4 text-xs leading-relaxed" aria-label={isAr ? 'إرشادات الجودات الثلاث' : 'Three quality tiers guide'}>
                    <div className="formula-guide-header flex flex-wrap items-center justify-between gap-3 pb-3 border-b">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="formula-guide-icon"><Icon3D name="toast_info" size="sm" glow={false} /></span>
                        <h3 className="font-black text-sm sm:text-base leading-snug">{isAr ? 'توضيح وإرشادات نظام الـ 3 جودات داخل نفس المنتج' : 'Guide: 3 Quality Tiers Inside One Product'}</h3>
                      </div>
                      <span className="formula-guide-count font-num rounded-full px-3 py-1 text-[11px] font-extrabold">
                        {isAr ? `${savedTiersCount} من 3 معتمدة ومحفوظة` : `${savedTiersCount}/3 saved & approved`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <article className="formula-guide-card formula-guide-base">
                        <div className="formula-guide-card-title"><span className="formula-guide-icon"><Icon3D name="file_text" size="sm" glow={false} /></span><h4>{isAr ? '1. الأساسية · معتمدة' : '1. Base · Approved'}</h4></div>
                        <p>{isAr ? 'الوصفة الرئيسية للمنتج، محفوظة بخاماتها ونسبها وسجل إصداراتها.' : 'The product’s primary recipe, saved with its materials, proportions and version history.'}</p>
                      </article>
                      <article className="formula-guide-card formula-guide-custom">
                        <div className="formula-guide-card-title"><span className="formula-guide-icon"><Icon3D name="edit" size="sm" glow={false} /></span><h4>{isAr ? '2. مخصّصة · معتمدة' : '2. Custom · Approved'}</h4></div>
                        <p>{isAr ? 'وصفة محفوظة لهذه الجودة بخاماتها ونسبها داخل نفس المنتج.' : 'A saved recipe for this tier, with its materials and proportions in the same product.'}</p>
                      </article>
                      <article className="formula-guide-card formula-guide-auto">
                        <div className="formula-guide-card-title"><span className="formula-guide-icon"><Icon3D name="sparkles" size="sm" glow={false} /></span><h4>{isAr ? '3. تقديرية تلقائية' : '3. Auto-estimated'}</h4></div>
                        <p>{isAr ? 'عند عدم التخصيص، تُقترح النسب تلقائيًا وتُوازن إلى 100%. راجع التركيبة واختبر الحفظ ودرجة الحموضة قبل التصنيع.' : 'When not customized, proportions are estimated and balanced to 100%. Review the recipe and test preservation and pH before production.'}</p>
                      </article>
                    </div>
                    <div className="formula-guide-advice grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <p><strong>{isAr ? 'للتعديل:' : 'To edit:'}</strong> {isAr ? 'اضغط «تعديل التركيبة» بالأعلى، ثم اختر الجودة في جدول المكونات.' : 'Choose Edit Formula above, then select the tier in the ingredients table.'}</p>
                      <p><strong>{isAr ? 'للتسعير:' : 'For pricing:'}</strong> {isAr ? 'انتقل إلى قسم «التسعير والتكاليف» لحساب سعر البيع وهامش الربح.' : 'Use Costing & Pricing for selling price and profit margin.'}</p>
                    </div>
                  </section>
                )}
              </div>

              {/* Ingredients and operations — shared five-column Bravo table */}
              <div className="formula-detail-materials formula-materials-design bravo-table-shell">
                <div className="formula-materials-headingbar bravo-table-bar" dir="ltr">
                  <span className="formula-materials-count" dir={rtl ? 'rtl' : 'ltr'}>
                    <span className="font-num">{fmtNum(detScaled.ingredients.length, 0)}</span>
                    <span>{isAr ? 'مكون' : 'items'}</span>
                  </span>
                  <div className="formula-materials-brand" dir={rtl ? 'rtl' : 'ltr'}>
                    <Beaker aria-hidden="true" className="formula-materials-brand-icon" />
                    <div className="formula-materials-brand-copy">
                      <h3>{isAr ? 'المكونات والعمليات' : 'Ingredients & Operations'}</h3>
                      <p>{isAr ? 'تفصيل الخامات ونسب التشغيل والتكلفة' : 'Materials, operating ratios, and cost details'}</p>
                    </div>
                  </div>
                </div>

                {!batchMetrics && (
                  <p className="formula-materials-warning" role="status">
                    {isAr ? 'لا يتوفر تحويل كتلي صريح لهذه الوحدة؛ اختر وحدة وزن أو عبوة ذات وزن صافٍ محدد.' : 'No explicit mass conversion is available for this unit. Choose a mass unit or a pack with a specified net weight.'}
                  </p>
                )}

                {/* Standard Bravo table with the same five columns at every screen size. */}
                <div className="formula-materials-reference-scroll bravo-table-scroll">
                  <table className="bravo-table bravo-table-compact formula-materials-reference-table" dir={rtl ? 'rtl' : 'ltr'}>
                    <caption className="sr-only">{isAr ? 'المكونات والعمليات: الوزن والنسبة وسعر الكيلو والتكلفة' : 'Ingredients and operations: weight, ratio, price per kilogram, and total cost'}</caption>
                    <colgroup>
                      <col className="formula-ref-col-material" />
                      <col className="formula-ref-col-quantity" />
                      <col className="formula-ref-col-ratio" />
                      <col className="formula-ref-col-price" />
                      <col className="formula-ref-col-cost" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th scope="col">{isAr ? 'المواد الخام' : 'Raw material'}</th>
                        <th scope="col">{isAr ? 'الكمية' : 'Quantity'}</th>
                        <th scope="col">{isAr ? 'النسبة %' : 'Ratio %'}</th>
                        <th scope="col" title={isAr ? 'محسوب تلقائيًا من متوسط تكلفة المخزون ومحوّل إلى سعر لكل كجم' : 'Automatic inventory average cost normalized to cost per kg'}>{isAr ? 'سعر الكيلو' : 'Price per kg'}</th>
                        <th scope="col">{isAr ? 'التكلفة الإجمالية' : 'Total cost'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detScaled.ingredients.map((ing) => (
                        <tr key={ing.itemId}>
                          <td className="formula-ref-material-cell">
                            <div className="formula-ref-material-content">
                              <div className="formula-ref-material-badges">
                                <span className="formula-ref-material-badge font-num">{fmtNum(ing.additionOrder, 0)}</span>
                                <span className="formula-ref-material-badge">{unitKg}</span>
                              </div>
                              <span className="formula-ref-material-name">{ing.itemName}</span>
                            </div>
                          </td>
                          <td className="formula-ref-cell formula-ref-quantity">
                            <span className="formula-ref-primary-value font-num">{fmtNum(ing.qtyKg, Number(ing.qtyKg) > 0 && Number(ing.qtyKg) < 1 ? 4 : 3)} {unitKg}</span>
                          </td>
                          <td className="formula-ref-cell formula-ref-ratio font-num">
                            <span className="formula-ref-primary-value">{fmtNum(ing.percentage, 2)}%</span>
                          </td>
                          <td className="formula-ref-cell formula-ref-price">
                            <span className="formula-ref-primary-value">{fmtMoney(ing.unitCostPerKg)}</span>
                            <span className="formula-ref-volume">/ {unitKg}</span>
                          </td>
                          <td className="formula-ref-cell formula-ref-cost">
                            <span className="formula-ref-primary-value">{fmtMoney(ing.lineCost)}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="formula-materials-total-banner">
                  <ClipboardList aria-hidden="true" className="formula-materials-total-icon" />
                  <span className="formula-materials-total-kicker">{isAr ? 'الإجمالي' : 'Total'}</span>
                  <strong>{isAr ? 'ملخص العمليات والتكاليف' : 'Operations & Cost Summary'}</strong>
                </div>
              {/* Four dynamic summary tiles, in the same order and palette as the reference. */}
              <div className="formula-materials-summary bravo-kpi-stat" aria-label={isAr ? 'ملخص التركيبة' : 'Formula summary'}>
                <article className="formula-materials-summary-card" style={FORMULA_INGREDIENT_BADGES.material}>
                  <ListOrdered aria-hidden="true" className="formula-materials-summary-icon" />
                  <span className="formula-materials-summary-label">{isAr ? 'عدد المواد في التركيبة' : 'Materials in recipe'}</span>
                  <div className="formula-materials-summary-value font-num">{fmtNum(detScaled.ingredients.length, 0)} <small>{isAr ? 'مادة' : 'items'}</small></div>
                </article>

                <article className="formula-materials-summary-card" style={FORMULA_INGREDIENT_BADGES.quantity}>
                  <Beaker aria-hidden="true" className="formula-materials-summary-icon" />
                  <span className="formula-materials-summary-label">{isAr ? 'الكمية الكلية' : 'Total quantity'}</span>
                  <div className="formula-materials-summary-value font-num">{unitQtyText(batchMetrics?.quantity ?? null)} <small>{selectedUnitLabel}</small></div>
                </article>

                <article className="formula-materials-summary-card" style={FORMULA_INGREDIENT_BADGES.ratio}>
                  <Percent aria-hidden="true" className="formula-materials-summary-icon" />
                  <span className="formula-materials-summary-label">{isAr ? 'إجمالي النسب' : 'Total ratio'}</span>
                  <div className="formula-materials-summary-value font-num">{fmtNum(detScaled.totalPercentage, 2)}%</div>
                </article>

                <article className="formula-materials-summary-card" style={FORMULA_INGREDIENT_BADGES.cost}>
                  <DollarSign aria-hidden="true" className="formula-materials-summary-icon" />
                  <span className="formula-materials-summary-label">{isAr ? 'التكلفة الإجمالية للتركيبة' : 'Total formulation cost'}</span>
                  <div className="formula-materials-summary-value formula-materials-summary-money">{fmtMoney(detScaled.totalIngredientCost)}</div>
                </article>
              </div>
              </div>

              </div>

              {/* TAB 2 (Read-Only): Side-by-Side 3 Quality Tiers Comparison (VIP / Medium / Economy) */}
              <div id="formula-tier-comparison" className={detailTab === 'tiers' ? 'space-y-5' : 'hidden print:block space-y-5'}>
                <div
                  className="formula-comparison-panel bravo-card p-5 space-y-4"
                  style={{
                    borderColor: detPalette.softBorder,
                    boxShadow: `inset 0 3px 0 ${activeAccent}`,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="text-sm sm:text-base font-black" style={{ color: 'var(--text-primary)' }}>
                        {isAr ? 'مقارنة الـ 3 جودات المختلفة للتركيبة' : '3 Quality Tiers Side-by-Side Comparison'}
                      </h3>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        {isAr
                          ? `المقارنة لنفس كمية الدفعة (${unitQtyText(batchMetrics?.quantity ?? null)} ${selectedUnitLabel}) وفق أوزان الوصفات.`
                          : `Comparison for the same batch quantity (${unitQtyText(batchMetrics?.quantity ?? null)} ${selectedUnitLabel}) using each recipe's mass-based quantities.`}
                      </p>
                    </div>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold"
                      style={{
                        background: detPalette.softBg,
                        borderColor: detPalette.softBorder,
                        color: isLightTheme ? detPalette.softTextLight : detPalette.softTextDark,
                      }}
                    >
                      <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                      <span>
                        {isAr ? `${savedTiersCount} / 3 جودات معتمدة ومحفوظة` : `${savedTiersCount} / 3 approved tiers`}
                      </span>
                    </span>
                  </div>

                  {/* Concise Guidance Note inside Comparison Tab */}
                  <div
                    className="formula-comparison-guide flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-[11.5px] leading-relaxed"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    <span>
                      {isAr
                        ? 'جميع الجودات الثلاث تنتمي لنفس المنتج — الجودات «المعتمدة» محفوظة بنسب وخامات حقيقية من قاعدة البيانات، والرمز (—) يعني أن الخامة غير مستخدمة في تلك الجودة.'
                        : 'All 3 tiers belong to this exact product. Approved tiers come from saved custom recipes; (—) means the material is omitted in that tier.'}
                    </span>
                    <span className="font-bold" style={{ color: 'var(--text-muted)' }}>
                      {isAr ? 'لتعديل أي جودة: زر «تعديل» بالأعلى' : 'Edit via top Edit button'}
                    </span>
                  </div>

                  <p className="text-xs font-bold" role="status" style={{ color: 'var(--text-secondary)' }}>
                    {isAr ? 'كميات الخامات حصص وزنية محسوبة من نسب الوصفة؛ التحويل إلى وحدات الحجم غير مدعوم.' : 'Ingredient quantities are mass-based recipe shares; conversion to volume units is unsupported.'}
                  </p>
                  {/* 3 Harmonized Quality Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {threeTierComparison.map((col, idx) => {
                      const isSel = col.tier === effectiveQualityTier;
                      return (
                        <div
                          key={col.tier}
                          className="formula-comparison-card rounded-2xl border p-4 transition-all flex flex-col"
                          data-tier={col.tier}
                          data-selected={isSel}
                          style={{
                            background: isSel ? detPalette.softBg : 'var(--bg-elevated)',
                            borderColor: isSel ? activeAccent : 'var(--border-subtle)',
                            boxShadow: isSel ? `0 8px 22px -14px ${formulaTheme.glow}` : undefined,
                          }}
                        >
                          <div className="formula-comparison-content">
                            <div className="formula-comparison-badges">
                              <QualityTierBadge tier={col.tier} size="sm" />
                              {col.source === 'auto' && (
                                <span className="rounded-lg border border-amber-800 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-950">
                                  {isAr ? 'تقديرية تلقائية' : 'Auto-estimated'}
                                </span>
                              )}
                            </div>
                            <div className="formula-comparison-name text-[13px] font-extrabold leading-snug whitespace-normal break-words" style={{ color: 'var(--text-primary)' }}>
                              {isAr ? col.nameAr : col.nameEn}
                            </div>
                            <div className="formula-comparison-notes text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                              {col.notes || '\u00a0'}
                            </div>
                            <div className="formula-comparison-metrics grid grid-cols-2 gap-2 pt-2 border-t text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                              <div className="rounded-xl border px-2.5 py-2" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                  {isAr ? 'تكلفة الدفعة' : 'Batch Cost'}
                                </div>
                                <div className="font-num font-black text-sm mt-0.5" style={{ color: activeAccentBright }}>
                                  {col.metrics ? fmtMoney(col.scaled.totalIngredientCost) : '—'}
                                </div>
                              </div>
                              <div className="rounded-xl border px-2.5 py-2" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                  {isAr ? `تكلفة ${selectedUnitLabel}` : `Cost / ${selectedUnitLabel}`}
                                </div>
                                <div className="font-num font-black text-sm mt-0.5" style={{ color: 'var(--text-primary)' }}>
                                  {col.metrics ? fmtMoney(col.metrics.costPerUnit, undefined, col.metrics.costPerUnit > 0 && col.metrics.costPerUnit < 0.01 ? 6 : 2) : '—'}
                                </div>
                              </div>
                              <div className="rounded-xl border px-2.5 py-1.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  {isAr ? 'تركيز الفعّالة' : 'Active Conc.'}
                                </div>
                                <div className="font-num font-bold text-xs" dir="ltr" style={{ color: activeAccentBright }}>
                                  {fmtNum(col.activePct, 1)}%
                                </div>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isSel || scalingBusy}
                            onClick={() => {
                              handleQualityTierSwitch(col.tier);
                              setDetailTab('ingredients');
                            }}
                            className="formula-comparison-action no-print bravo-btn bravo-btn-stateful w-full rounded-xl py-2 px-3 text-xs font-extrabold cursor-pointer transition-all disabled:cursor-default"
                            style={
                              isSel
                                ? {
                                    background: 'var(--accent)',
                                    color: '#ffffff',
                                    borderColor: 'var(--accent-deep)',
                                  }
                                : {
                                    background: 'color-mix(in srgb, var(--accent) 8%, var(--bg-surface))',
                                    borderColor: 'color-mix(in srgb, var(--accent) 34%, var(--border-subtle))',
                                    color: 'var(--text-primary)',
                                  }
                            }
                          >
                            {isSel
                              ? isAr ? 'الجودة المعروضة حاليًا' : 'Currently active'
                              : isAr ? `التبديل إلى ${col.meta.labelAr}` : `Switch to ${col.meta.labelEn}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Ingredient-by-Ingredient 3-Tier Comparison Matrix */}
                <div
                  className="bravo-table-shell"
                  style={{ '--table-accent': activeAccent } as React.CSSProperties}
                >
                  <div className="bravo-table-scroll">
                    <table className="bravo-table">
                      <thead>
                        <tr>
                          <th className="w-16 text-center">{isAr ? 'الطور' : 'Phase'}</th>
                          <th className="text-start min-w-[210px]">{isAr ? 'المادة الخام' : 'Raw Material'}</th>
                          {threeTierComparison.map((col) => (
                            <th
                              key={col.tier}
                              className={`text-center min-w-[140px] ${col.tier === effectiveQualityTier ? 'bravo-col-emphasis' : ''}`}
                            >
                              {isAr ? col.meta.labelAr : col.meta.labelEn}
                              <span className="bravo-th-sub font-num">
                                {col.source === 'base'
                                  ? isAr ? 'الأساسية' : 'Base'
                                  : col.source === 'saved'
                                    ? isAr ? 'معتمدة' : 'Approved'
                                    : isAr ? 'تقديرية' : 'Auto'}
                                {' · '}
                                {col.metrics ? fmtMoney(col.metrics.costPerUnit, undefined, col.metrics.costPerUnit > 0 && col.metrics.costPerUnit < 0.01 ? 6 : 2) : '—'}/{selectedUnitLabel}
                              </span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {comparisonIngredientKeys.map((row) => {
                          const ps = getFormulaPhaseStyle(row.phase);
                          return (
                            <tr key={row.key}>
                              <td className="text-center whitespace-nowrap">
                                <span
                                  className="font-num inline-flex h-6 min-w-[1.8rem] items-center justify-center rounded-md text-[11px] font-black text-white"
                                  style={{ background: ps.bg }}
                                >
                                  {row.phase}
                                </span>
                              </td>
                              <td className="text-start">
                                <div className="font-bold text-[13px] leading-snug whitespace-normal break-words" style={{ color: 'var(--text-primary)' }}>
                                  {row.itemName}
                                </div>
                                <span className="bravo-code-chip mt-0.5 inline-block" dir="ltr">{row.itemCode}</span>
                              </td>
                              {threeTierComparison.map((col) => {
                                const match = col.scaled.ingredients.find((x) => (x.itemCode || x.itemId) === row.key);
                                return (
                                  <td
                                    key={col.tier}
                                    className={`text-center whitespace-nowrap ${col.tier === effectiveQualityTier ? 'bravo-col-emphasis' : ''}`}
                                  >
                                    {match ? (
                                      <div className="space-y-0.5">
                                        <div className="font-num text-[13px] font-black" style={{ color: activeAccentBright }}>
                                          {fmtNum(match.percentage, 2)}%
                                        </div>
                                        <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                                          <span className="font-num">{unitQtyText(col.metrics ? col.metrics.quantity * Number(match.qtyKg) / Number(col.scaled.targetWeightKg) : null)}</span>
                                          <span className="bravo-unit-tag">{selectedUnitLabel}</span>
                                        </div>
                                      </div>
                                    ) : (
                                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={2} className="text-start font-extrabold text-[13px]" style={{ color: 'var(--text-primary)' }}>
                            {isAr ? 'الإجمالي الكلي للتشغيلة' : 'Total Batch Sum'}
                          </td>
                          {threeTierComparison.map((col) => (
                            <td
                              key={col.tier}
                              className={`text-center whitespace-nowrap ${col.tier === effectiveQualityTier ? 'bravo-col-emphasis' : ''}`}
                            >
                              <div className="font-num text-xs font-black" style={{ color: activeAccentBright }}>
                                {fmtNum(col.scaled.totalPercentage, 2)}%
                              </div>
                              <div className="font-num text-[13px] font-black mt-0.5" style={{ color: 'var(--text-primary)' }}>
                                {col.metrics ? fmtMoney(col.scaled.totalIngredientCost) : '—'}
                              </div>
                            </td>
                          ))}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>

              {/* TAB 2: Preparation Steps Timeline (SOP) */}
              <div className={detailTab === 'sop' ? 'space-y-5' : 'hidden print:block space-y-5'}>
                {/* Preparation Steps Timeline — Unified Shell */}
                <div
                  className="bravo-table-shell"
                  style={{ '--table-accent': activeAccent } as React.CSSProperties}
                >
                  <div className="bravo-table-bar p-5 pb-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 shrink-0 shadow-sm"
                          style={{
                            background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                          }}
                        >
                          <Icon3D name="manufacturing" className="h-5 w-5" glow={false} />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-[15.5px] font-extrabold tracking-tight">
                              {isAr ? 'طريقة التحضير وترتيب الإضافة' : 'Preparation Procedure & Sequence'}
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
                                {detSteps.length}
                              </span>
                              <span>{isAr ? (detSteps.length === 2 ? 'خطوتان' : detSteps.length === 1 ? 'خطوة' : 'خطوات') : 'steps'}</span>
                            </span>
                          </div>
                          <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {formatStepCount(detSteps.length)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Executive Process Summary Strip — Solid Gradients */}
                    {detSteps.length > 0 && (
                      <div className="grid grid-cols-3 gap-2.5 pt-1">
                        <div
                          className="rounded-xl border border-sky-400/60 px-3 py-2.5 flex items-center gap-2.5 text-white shadow-sm"
                          style={{
                            background: detPalette.sop[0].bg,
                            borderColor: detPalette.sop[0].border,
                          }}
                        >
                          <Icon3D name="clock" size="sm" glow={false} />
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold text-white/90 leading-snug">
                              {isAr ? 'إجمالي الزمن' : 'Total Time'}
                            </div>
                            <div className="text-xs sm:text-[13px] font-black text-white">
                              <span className="font-num">{fmtNum(totalMixMinutes, 0)}</span>{' '}
                              <span className="text-[10.5px] font-bold text-white/90">{isAr ? 'دقيقة' : 'min'}</span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="rounded-xl border px-3 py-2.5 flex items-center gap-2.5 text-white shadow-sm"
                          style={{
                            background: detPalette.sop[1].bg,
                            borderColor: detPalette.sop[1].border,
                          }}
                        >
                          <Icon3D name="gauge" size="sm" glow={false} />
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold text-white/90 leading-snug">
                              {isAr ? 'أقصى سرعة' : 'Peak Speed'}
                            </div>
                            <div className="text-xs sm:text-[13px] font-black text-white">
                              <span className="font-num">{fmtNum(maxStepRpm, 0)}</span>{' '}
                              <span className="font-num text-[10px] font-bold text-white/90">RPM</span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="rounded-xl border px-3 py-2.5 flex items-center gap-2.5 text-white shadow-sm"
                          style={{
                            background: detPalette.sop[2].bg,
                            borderColor: detPalette.sop[2].border,
                          }}
                        >
                          <Icon3D name="thermometer" size="sm" glow={false} />
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold text-white/90 leading-snug">
                              {isAr ? 'نطاق الحرارة' : 'Temp Range'}
                            </div>
                            <div className="text-xs sm:text-[13px] font-black text-white font-num" dir="ltr">
                              {minStepTemp !== null && maxStepTemp !== null
                                ? minStepTemp === maxStepTemp
                                  ? `${minStepTemp.toFixed(0)}°C`
                                  : `${minStepTemp.toFixed(0)}°–${maxStepTemp.toFixed(0)}°C`
                                : '—'}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-5 sm:p-6">
                    {detSteps.length === 0 ? (
                      <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                        {isAr ? 'لا توجد خطوات تحضير مسجّلة بعد.' : 'No preparation steps recorded yet.'}
                      </p>
                    ) : (
                      <div className="space-y-5">
                        {detSteps.map((st, sIdx) => {
                          const stepMins = Number(st.stirring_minutes) || 0;
                          const timeShare = totalMixMinutes > 0 ? Math.round((stepMins / totalMixMinutes) * 100) : 0;
                          return (
                            <div key={st.id} className="relative flex items-stretch gap-3.5 sm:gap-4">
                              {/* Vertical Timeline Rail */}
                              <div className="flex flex-col items-center shrink-0">
                                <span
                                  className="font-num flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 text-xs font-black text-white shadow-sm shrink-0"
                                  style={{
                                    background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                                  }}
                                >
                                  {String(st.step_no).padStart(2, '0')}
                                </span>
                                {sIdx < detSteps.length - 1 && (
                                  <span
                                    className="w-[3px] flex-1 min-h-[28px] my-2 rounded-full"
                                    style={{
                                      background: activeAccent,
                                      opacity: 0.65,
                                    }}
                                  />
                                )}
                              </div>

                              {/* Structured SOP Step Card */}
                              <div
                                className="flex-1 min-w-0 rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors"
                                style={{
                                  background: 'linear-gradient(180deg, var(--bg-elevated) 0%, var(--bg-surface) 100%)',
                                  borderColor: 'var(--border-medium)',
                                  boxShadow: `inset ${rtl ? '-3px' : '3px'} 0 0 ${activeAccent}`,
                                }}
                              >
                                {/* Step Header */}
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2 text-[10.5px] font-bold" style={{ color: activeAccentBright }}>
                                      <span>
                                        {isAr ? `الخطوة ${st.step_no} من ${detSteps.length}` : `Step ${st.step_no} of ${detSteps.length}`}
                                      </span>
                                    </div>
                                    <h4 className="text-[14.5px] sm:text-[15.5px] font-extrabold leading-snug" style={{ color: 'var(--text-primary)' }}>
                                      {st.title}
                                    </h4>
                                  </div>
                                  {timeShare > 0 && (
                                    <span
                                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold shrink-0"
                                      style={{
                                        background: 'var(--surface-pill)',
                                        borderColor: 'var(--border-subtle)',
                                        color: 'var(--text-secondary)',
                                      }}
                                    >
                                      <span className="font-num font-extrabold text-sky-300">{timeShare}%</span>
                                      <span>{isAr ? 'من الزمن' : 'of time'}</span>
                                    </span>
                                  )}
                                </div>

                                {/* Instruction Body */}
                                <p
                                  className="text-[13px] sm:text-[13.5px] leading-7 rounded-xl border px-3.5 py-2.5"
                                  style={{
                                    background: 'var(--bg-surface)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  {st.instruction}
                                </p>

                                {/* 4 Dedicated Labelled Parameter Tiles (Full-Color Solid Gradients) */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-0.5">
                                  <div
                                    className="rounded-xl border border-sky-400/55 px-3 py-2.5 space-y-1 text-white shadow-xs"
                                    style={{
                                      background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 55%, #075985 100%)',
                                    }}
                                  >
                                    <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-white/90">
                                      <Icon3D name="clock" size="sm" glow={false} />
                                      <span>{isAr ? 'الزمن' : 'Duration'}</span>
                                    </div>
                                    <div className="text-[13.5px] font-black text-white whitespace-nowrap">
                                      <span className="font-num">{fmtNum(st.stirring_minutes, 0)}</span>{' '}
                                      <span className="text-[11px] font-bold text-white/90">{isAr ? 'دقيقة' : 'min'}</span>
                                    </div>
                                  </div>

                                  <div
                                    className="rounded-xl border border-violet-400/55 px-3 py-2.5 space-y-1 text-white shadow-xs"
                                    style={{
                                      background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 55%, #4c1d95 100%)',
                                    }}
                                  >
                                    <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-white/90">
                                      <Icon3D name="gauge" size="sm" glow={false} />
                                      <span>{isAr ? 'سرعة الخلط' : 'Speed'}</span>
                                    </div>
                                    <div className="text-[13.5px] font-black text-white whitespace-nowrap" dir="ltr" style={{ textAlign: rtl ? 'right' : 'left' }}>
                                      <span className="font-num">{fmtNum(st.stirring_rpm, 0)}</span>{' '}
                                      <span className="font-num text-[10.5px] font-bold text-white/90">RPM</span>
                                    </div>
                                  </div>

                                  <div
                                    className="rounded-xl border border-amber-400/55 px-3 py-2.5 space-y-1 text-white shadow-xs"
                                    style={{
                                      background: 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #78350f 100%)',
                                    }}
                                  >
                                    <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-white/90">
                                      <Icon3D name="thermometer" size="sm" glow={false} />
                                      <span>{isAr ? 'درجة الحرارة' : 'Temperature'}</span>
                                    </div>
                                    <div className="text-[13.5px] font-black text-white whitespace-nowrap font-num" dir="ltr" style={{ textAlign: rtl ? 'right' : 'left' }}>
                                      {Number(st.temperature_c).toFixed(1)} °C
                                    </div>
                                  </div>

                                  <div
                                    className="rounded-xl border border-slate-500/60 px-3 py-2.5 space-y-1 text-white shadow-xs"
                                    style={{
                                      background: 'linear-gradient(135deg, #334155 0%, #1e293b 58%, #0f172a 100%)',
                                    }}
                                  >
                                    <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-white/85">
                                      <Icon3D name="wrench" size="sm" glow={false} />
                                      <span>{isAr ? 'الأداة / الجهاز' : 'Equipment'}</span>
                                    </div>
                                    <div
                                      className="text-[12px] font-extrabold leading-snug whitespace-normal break-words text-white"
                                      title={st.equipment || '—'}
                                    >
                                      {st.equipment || '—'}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Proportional Time Distribution Footer */}
                  {detSteps.length > 1 && totalMixMinutes > 0 && (
                    <div className="bravo-table-footer space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        <span>{isAr ? 'توزيع زمن التحضير عبر الخطوات' : 'Time Distribution Across Steps'}</span>
                        <span style={{ color: 'var(--text-primary)' }}>
                          <span className="font-num font-extrabold text-sky-300">{fmtNum(totalMixMinutes, 0)}</span>{' '}
                          {isAr ? 'دقيقة إجمالي' : 'min total'}
                        </span>
                      </div>
                      <div
                        className="h-2 w-full rounded-full overflow-hidden flex gap-1 p-0.5 border"
                        style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                      >
                        {detSteps.map((st, idx) => {
                          const share = Math.max(8, ((Number(st.stirring_minutes) || 0) / totalMixMinutes) * 100);
                          const palette = ['#38bdf8', '#c084fc', '#f59e0b', '#10b981', '#fb7185'];
                          const col = palette[idx % palette.length];
                          return (
                            <div
                              key={st.id}
                              title={`${st.step_no}. ${st.title} — ${fmtNum(st.stirring_minutes, 0)} ${isAr ? 'دقيقة' : 'min'}`}
                              className="h-full rounded-full"
                              style={{ width: `${share}%`, background: col, opacity: 0.88 }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* TAB 3: Safety (GMP) + Equipment Checklist + Final QC Table */}
              <div className={detailTab === 'safety_qc' ? 'grid grid-cols-1 lg:grid-cols-2 gap-5 items-start' : 'hidden print:block space-y-5'}>
                  {/* Safety Precautions (GMP) — Bold Solid Gradient Header */}
                  <div
                    className="bravo-table-shell lg:col-span-2"
                    style={{
                      '--table-accent': isFlammableSafety ? '#e11d48' : '#d97706',
                      borderColor: isFlammableSafety ? '#be123c' : '#b45309',
                    } as React.CSSProperties}
                  >
                    <div
                      className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-white border-b border-white/15"
                      style={{
                        background: isFlammableSafety
                          ? 'linear-gradient(135deg, #e11d48 0%, #be123c 55%, #881337 100%)'
                          : 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #78350f 100%)',
                      }}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/25 bg-black/20 shrink-0">
                          <Icon3D name="alert" size="md" glow={false} />
                        </span>
                        <h3 className="text-sm font-extrabold text-white">
                          {isAr ? 'احتياطات السلامة (GMP)' : 'Safety Precautions (GMP)'}
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/20 px-2.5 py-0.5 text-[10.5px] font-extrabold text-white">
                        <Icon3D name="shield" size="xs" glow={false} />
                        <span>{safetyBadgeText}</span>
                      </span>
                    </div>

                    <div className="p-4 sm:p-5 space-y-3" style={{ background: 'var(--bg-surface)' }}>
                      <p className="text-[13px] leading-7 font-medium" style={{ color: 'var(--text-primary)' }}>
                        {safetyText || '—'}
                      </p>
                      {safetyTags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                          {safetyTags.map((tg) => (
                            <span
                              key={tg.en}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs"
                              style={{
                                background: isFlammableSafety
                                  ? 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)'
                                  : 'linear-gradient(135deg, #d97706 0%, #92400e 100%)',
                              }}
                            >
                              <Icon3D name="check" size="xs" glow={false} />
                              <span>{isAr ? tg.ar : tg.en}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Equipment Required — Clean Numbered Table */}
                  <div
                    className="bravo-table-shell"
                    style={{ '--table-accent': activeAccent } as React.CSSProperties}
                  >
                    <div className="bravo-table-bar flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 shrink-0 shadow-xs"
                          style={{
                            background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                          }}
                        >
                          <Icon3D name="layers" className="h-4 w-4" glow={false} />
                        </span>
                        <h3 className="text-sm font-extrabold">
                          {isAr ? 'المعدات المطلوبة' : 'Required Equipment'}
                        </h3>
                      </div>
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        <span className="font-num font-extrabold" style={{ color: activeAccentBright }}>
                          {equipmentList.length}
                        </span>
                        <span>{isAr ? (equipmentList.length === 2 ? 'معدتان' : 'معدات') : 'items'}</span>
                      </span>
                    </div>

                    {equipmentList.length > 0 ? (
                      <div className="bravo-table-scroll">
                        <table className="bravo-table bravo-table-compact">
                          <thead>
                            <tr>
                              <th className="w-12 text-center">#</th>
                              <th className="text-start">{isAr ? 'الجهاز / المعدة المعملية' : 'Lab Equipment'}</th>
                              <th className="w-24 text-center">{isAr ? 'التصنيف' : 'Type'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {equipmentList.map((eq, idx) => (
                              <tr key={`${eq}-${idx}`}>
                                <td className="text-center whitespace-nowrap">
                                  <span
                                    className="font-num inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md border px-1 text-[11px] font-extrabold"
                                    style={{
                                      background: 'var(--surface-pill)',
                                      borderColor: 'var(--border-subtle)',
                                      color: 'var(--text-secondary)',
                                    }}
                                  >
                                    {idx + 1}
                                  </span>
                                </td>
                                <td className="font-bold text-[12.5px] leading-snug" style={{ color: 'var(--text-primary)' }}>
                                  {eq}
                                </td>
                                <td className="text-center whitespace-nowrap">
                                  <span
                                    className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-white shadow-xs"
                                    style={{
                                      background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                                    }}
                                  >
                                    <Icon3D name="check" size="xs" glow={false} />
                                    <span>{isAr ? 'أساسي' : 'Required'}</span>
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="p-5 text-xs text-center" style={{ color: 'var(--text-muted)' }}>—</p>
                    )}
                  </div>

                  {/* Final Quality Specifications — Unified Compact Table */}
                  <div
                    className="bravo-table-shell"
                    style={{ '--table-accent': '#10b981' } as React.CSSProperties}
                  >
                    <div className="bravo-table-bar flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 shrink-0 shadow-xs"
                          style={{
                            background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                          }}
                        >
                          <Icon3D name="qc" className="h-4 w-4" glow={false} />
                        </span>
                        <h3 className="text-sm font-extrabold">
                          {isAr ? 'المواصفات النهائية للجودة' : 'Final Quality Specifications'}
                        </h3>
                      </div>
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        <span className="font-num font-extrabold text-emerald-400">{specsList.length}</span>
                        <span>{isAr ? 'معايير' : 'specs'}</span>
                      </span>
                    </div>

                    {specsList.length > 0 ? (
                      <div className="bravo-table-scroll">
                        <table className="bravo-table bravo-table-compact">
                          <thead>
                            <tr>
                              <th className="w-12 text-center">#</th>
                              <th className="text-start">{isAr ? 'المعيار / الفحص' : 'Parameter'}</th>
                              <th className="text-end">{isAr ? 'القيمة المستهدفة' : 'Target Spec'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {specsList.map((sp, idx) => {
                              const isPass = /مطابق|pass|ok|compliant/i.test(sp.value);
                              const isNumericSpec = /^[\d.,–\-+\s°%a-zA-Z/]+$/.test(sp.value);
                              return (
                                <tr key={idx}>
                                  <td className="text-center font-num text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                                    {idx + 1}
                                  </td>
                                  {sp.key ? (
                                    <>
                                      <td className="font-bold text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                                        {sp.key}
                                      </td>
                                      <td className="text-end whitespace-nowrap">
                                        {isPass ? (
                                          <span
                                            className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs"
                                            style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                                          >
                                            <Icon3D name="check" size="xs" glow={false} />
                                            <span>{sp.value}</span>
                                          </span>
                                        ) : isNumericSpec ? (
                                          <span
                                            className="font-num inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[12px] font-extrabold"
                                            dir="ltr"
                                            style={{
                                              background: 'var(--surface-pill)',
                                              borderColor: 'var(--border-medium)',
                                              color: 'var(--text-primary)',
                                            }}
                                          >
                                            {sp.value}
                                          </span>
                                        ) : (
                                          <span className="font-extrabold text-[12.5px]" style={{ color: 'var(--text-primary)' }}>
                                            {sp.value}
                                          </span>
                                        )}
                                      </td>
                                    </>
                                  ) : (
                                    <td colSpan={2} className="font-bold text-[12.5px]" style={{ color: 'var(--text-primary)' }}>
                                      {sp.value}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="p-5 text-xs text-center" style={{ color: 'var(--text-muted)' }}>—</p>
                    )}
                  </div>
              </div>

              {/* TAB 4: Version History & Side-by-Side Diff */}
              <div className={detailTab === 'versions' ? 'space-y-5' : 'hidden print:block space-y-5'}>
              {/* 6. Version History & Side-by-Side Diff — Unified Luxury Table */}
              <div
                className="bravo-table-shell"
                style={{ '--table-accent': activeAccent } as React.CSSProperties}
              >
                <div className="bravo-table-bar p-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 shrink-0 shadow-xs"
                      style={{
                        background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                      }}
                    >
                      <Icon3D name="compare" className="h-5 w-5" glow={false} />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-[15.5px] font-extrabold tracking-tight">
                          {isAr ? 'سجل الإصدارات والاعتمادات' : 'Version History & Approvals'}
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
                            {detVersions.length}
                          </span>
                          <span>{isAr ? (detVersions.length === 1 ? 'إصدار' : detVersions.length === 2 ? 'إصداران' : 'إصدارات') : 'versions'}</span>
                        </span>
                      </div>
                      <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {isAr
                          ? 'تتبّع تاريخ التعديلات المعتمدة وتطور تكلفة الكيلوجرام لكل إصدار'
                          : 'Audit trail of approved formula revisions and cost per kg changes'}
                      </p>
                    </div>
                  </div>
                  {detVersions.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => void runVersionDiff(detFormula.id, detVersions[1].version_no, detVersions[0].version_no)}
                      className="bravo-btn bravo-btn-info rounded-xl h-9 px-3.5 text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      {isAr ? (
                        <>
                          <span>مقارنة</span>
                          <span className="font-num" dir="ltr">v{detVersions[1].version_no} ↔ v{detVersions[0].version_no}</span>
                        </>
                      ) : (
                        <>Compare v{detVersions[1].version_no} ↔ v{detVersions[0].version_no}</>
                      )}
                    </button>
                  )}
                </div>

                {/* Mobile Version Cards (<768px) */}
                <div className="p-3.5 space-y-2.5 md:hidden print:hidden">
                  {detVersions.map((v, idx) => (
                    <div
                      key={v.id}
                      className="rounded-2xl border p-3.5 space-y-2.5"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: idx === 0 ? activeAccent : 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-num inline-flex items-center rounded-lg border border-white/15 px-2.5 py-0.5 text-xs font-black text-white shadow-xs"
                            dir="ltr"
                            style={{
                              background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                            }}
                          >
                            v{v.version_no}
                          </span>
                          <StatusBadge status={v.status} />
                        </div>
                        <span className="font-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {formatVersionDate(v.created_at)}
                        </span>
                      </div>
                      <p className="text-[13px] font-bold leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        {v.change_summary}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                        <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                          <Icon3D name="user_check" size="sm" glow={false} className="opacity-70" />
                          <span>{v.approved_by || '—'}</span>
                        </span>
                        <span className="font-extrabold text-emerald-400">
                          <span className="font-num">{fmtMoney(v.cost_per_kg)}</span>
                          <span className="bravo-unit-tag">/ {isAr ? 'كجم' : 'kg'}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop & Print Unified Version History Table */}
                <div className="hidden md:block print:block bravo-table-scroll">
                  <table className="bravo-table">
                    <thead>
                      <tr>
                        <th className="w-28 text-center">{isAr ? 'الإصدار' : 'Version'}</th>
                        <th className="w-32 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                        <th className="text-start min-w-[260px]">{isAr ? 'ملخص التغيير والاعتماد' : 'Change Summary'}</th>
                        <th className="text-end w-44 bravo-col-emphasis">
                          {isAr ? 'تكلفة الكيلو' : 'Cost / kg'}
                          <span className="bravo-th-sub">{isAr ? 'لكل 1 كجم' : 'per 1 kg'}</span>
                        </th>
                        <th className="text-start w-44">{isAr ? 'المُعتمِد' : 'Approved By'}</th>
                        <th className="text-center w-32">{isAr ? 'التاريخ' : 'Date'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detVersions.map((v, idx) => (
                        <tr key={v.id}>
                          <td
                            className="text-center whitespace-nowrap"
                            style={
                              idx === 0
                                ? { boxShadow: `inset ${rtl ? '-3px' : '3px'} 0 0 ${activeAccent}` }
                                : undefined
                            }
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className="font-num inline-flex h-7 min-w-[2.4rem] items-center justify-center rounded-lg border border-white/15 px-2 text-xs font-black text-white shadow-xs"
                                dir="ltr"
                                style={{
                                  background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                                }}
                              >
                                v{v.version_no}
                              </span>
                            </div>
                          </td>
                          <td className="text-center whitespace-nowrap">
                            <StatusBadge status={v.status} />
                          </td>
                          <td className="font-bold text-[13px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                            {v.change_summary}
                          </td>
                          <td className="text-end whitespace-nowrap bravo-col-emphasis">
                            <span className="font-num text-[13.5px] font-black text-emerald-400">
                              {fmtMoney(v.cost_per_kg)}
                            </span>
                            <span className="bravo-unit-tag">/ {isAr ? 'كجم' : 'kg'}</span>
                          </td>
                          <td className="whitespace-nowrap">
                            {v.approved_by ? (
                              <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                                <span
                                  className="flex h-6 w-6 items-center justify-center rounded-full border shrink-0"
                                  style={{
                                    background: 'var(--surface-pill)',
                                    borderColor: 'var(--border-medium)',
                                    color: activeAccentBright,
                                  }}
                                >
                                  <Icon3D name="user_check" size="sm" glow={false} />
                                </span>
                                <span>{v.approved_by}</span>
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>
                          <td className="text-center whitespace-nowrap">
                            <span
                              className="inline-flex items-center gap-1.5 text-[11.5px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Icon3D name="calendar" size="sm" glow={false} className="opacity-65" />
                              <span className="font-num font-semibold" dir="ltr">
                                {formatVersionDate(v.created_at)}
                              </span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {diffResult && (
                  <div className="p-4 sm:p-5 border-t space-y-3" style={{ borderColor: 'var(--border-medium)', background: 'var(--bg-elevated)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                      <span className="inline-flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                        <span>{isAr ? 'نتيجة مقارنة الإصدارات:' : 'Version Diff Result:'}</span>
                        <span
                          className="font-num inline-flex items-center rounded-lg border border-white/15 px-2 py-0.5 text-[11px] font-black text-white"
                          dir="ltr"
                          style={{ background: 'linear-gradient(135deg, #0284c7 0%, #075985 100%)' }}
                        >
                          v{String(diffResult.fromVersion)} → v{String(diffResult.toVersion)}
                        </span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-white shadow-xs"
                        style={{ background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' }}
                      >
                        <span>{isAr ? 'فرق التكلفة/كجم:' : 'Delta/kg:'}</span>
                        <span className="font-num">{fmtMoney(String(diffResult.deltaTotalCostPerKg))}</span>
                        <span className="font-num text-[11px] text-white/90" dir="ltr">({String(diffResult.deltaCostPct)}%)</span>
                      </span>
                    </div>
                    <div className="bravo-table-scroll rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                      <table className="bravo-table bravo-table-compact">
                        <thead>
                          <tr>
                            <th className="text-start">{isAr ? 'المادة الخام' : 'Raw Material'}</th>
                            <th className="text-center w-28">{isAr ? 'التغيير' : 'Change'}</th>
                            <th className="text-end w-24">{isAr ? 'السابق %' : 'Old %'}</th>
                            <th className="text-end w-24">{isAr ? 'الجديد %' : 'New %'}</th>
                            <th className="text-end w-28 bravo-col-emphasis">{isAr ? 'الفرق %' : 'Delta %'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {((diffResult.lines as { itemId: string; itemName: string; status: string; oldPct: string; newPct: string; deltaPct: string }[]) || []).map((l) => {
                            const delta = Number(l.deltaPct);
                            const statusLabel = isAr
                              ? l.status === 'added'
                                ? 'مضاف'
                                : l.status === 'removed'
                                  ? 'محذوف'
                                  : l.status === 'changed' || l.status === 'modified'
                                    ? 'معدّل'
                                    : 'ثابت'
                              : l.status;
                            return (
                              <tr key={l.itemId}>
                                <td className="font-bold">{l.itemName}</td>
                                <td className="text-center whitespace-nowrap">
                                  <span
                                    className="inline-flex items-center rounded-md border border-white/15 px-2.5 py-0.5 text-[10.5px] font-extrabold shadow-xs"
                                    style={{
                                      background:
                                        delta > 0
                                          ? 'linear-gradient(135deg, #059669 0%, #065f46 100%)'
                                          : delta < 0
                                            ? 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)'
                                            : 'linear-gradient(135deg, #475569 0%, #334155 100%)',
                                      color: '#ffffff',
                                    }}
                                  >
                                    {statusLabel}
                                  </span>
                                </td>
                                <td className="text-end font-num" style={{ color: 'var(--text-muted)' }}>
                                  {fmtNum(l.oldPct, 2)}%
                                </td>
                                <td className="text-end font-num font-bold">{fmtNum(l.newPct, 2)}%</td>
                                <td
                                  className={`text-end font-num font-extrabold bravo-col-emphasis ${
                                    delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : ''
                                  }`}
                                  dir="ltr"
                                >
                                  {delta >= 0 ? '+' : ''}{fmtNum(l.deltaPct, 2)}%
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Full Edit Formulation Modal — Harmonized Department Palette + Image Upload + Full Details */}
      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title={editingFormulaId ? (isAr ? 'تعديل التركيبة الصناعية' : 'Edit Formulation') : (isAr ? 'إنشاء تركيبة صناعية جديدة' : 'Create New Formulation')}
        subtitle={editingFormulaId ? (isAr ? 'حدّث التركيبة خطوة بخطوة.' : 'Update the formula one step at a time.') : (isAr ? 'خمس خطوات واضحة من البيانات إلى الاعتماد.' : 'Five clear steps from identity to approval.')}
        icon={<Icon3D name="formulations" className="h-5 w-5" glow={false} />}
        maxWidth="max-w-5xl"
        footer={
          <div className="formula-editor-footer">
            <div className="formula-editor-footer-progress" aria-live="polite">
              <span className="formula-editor-footer-count">{String(activeEditorStep + 1).padStart(2, '0')} / 05</span>
              <span className="font-extrabold">{isAr ? editorSteps[activeEditorStep].ar : editorSteps[activeEditorStep].en}</span>
              {activeEditorStep === 2 && <span className={`formula-editor-footer-total ${Math.abs(activeIngredientTotal - 100) <= 0.01 ? 'is-balanced' : 'is-unbalanced'}`}>{isAr ? `المجموع ${activeIngredientTotal.toFixed(2)}%` : `Total ${activeIngredientTotal.toFixed(2)}%`}</span>}
            </div>
            <div className="formula-editor-footer-actions">
              <button type="button" onClick={closeCreateModal} disabled={savingFormula} className="bravo-btn bravo-btn-ghost rounded-xl border px-3.5 py-2 text-xs font-bold disabled:opacity-50" style={{ borderColor: 'var(--border-subtle)' }}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              {activeEditorStep > 0 && (
                <button type="button" onClick={() => navigateEditorStep(activeEditorStep - 1)} disabled={savingFormula} className="bravo-btn bravo-btn-ghost rounded-xl border px-3.5 py-2 text-xs font-bold disabled:opacity-50" style={{ borderColor: 'var(--border-subtle)' }}>
                  {isAr ? <><ArrowRight className="h-4 w-4" /> السابق</> : <><ArrowLeft className="h-4 w-4" /> Back</>}
                </button>
              )}
              {activeEditorStep < 4 ? (
                <button type="button" onClick={advanceEditorStep} disabled={savingFormula} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50">
                  {isAr ? <>التالي <ArrowLeft className="h-4 w-4" /></> : <>Next <ArrowRight className="h-4 w-4" /></>}
                </button>
              ) : (
                <button type="submit" form="formula-editor-form" disabled={savingFormula} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50">
                  {savingFormula ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon3D name="check" size="xs" glow={false} />}
                  {savingFormula ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : editingFormulaId ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : (isAr ? 'حفظ واعتماد التركيبة' : 'Save & Approve')}
                </button>
              )}
            </div>
          </div>
        }
      >
        <form id="formula-editor-form" noValidate onSubmit={handleCreateFormula} className="formula-editor formula-editor-wizard space-y-4 text-xs" style={{ '--formula-editor-surface': 'var(--bg-elevated)', '--formula-editor-border': 'var(--border-medium)' } as React.CSSProperties}>
          <div className="formula-editor-step-intro" aria-live="polite">
            <span className="formula-editor-step-count">{isAr ? `الخطوة ${activeEditorStep + 1} من 5` : `Step ${activeEditorStep + 1} of 5`}</span>
            <span>{isAr ? editorSteps[activeEditorStep].helpAr : editorSteps[activeEditorStep].helpEn}</span>
          </div>
          <nav className="formula-editor-jump" aria-label={isAr ? 'خطوات إنشاء التركيبة' : 'Formulation creation steps'}>
            {editorSteps.map((step, index) => (
              <button
                key={step.id}
                type="button"
                aria-current={activeEditorStep === index ? 'step' : undefined}
                data-step={step.id}
                data-complete={editorStepComplete[index] ? 'true' : 'false'}
                className="formula-editor-jump-button"
                onClick={() => navigateEditorStep(index)}
              >
                <span className="formula-editor-step-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="formula-editor-step-label">{isAr ? step.ar : step.en}</span>
                {editorStepComplete[index] && activeEditorStep !== index && <Check className="formula-editor-step-check h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            ))}
          </nav>
          {/* Step 1: Core identity and image */}
          <div data-editor-section="identity" hidden={activeEditorStep !== 0}
            className="formula-editor-section rounded-2xl border p-3.5 sm:p-4 space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h3 className="font-extrabold text-sm" style={{ color: 'var(--text-primary)' }}>
                {isAr ? 'البيانات والصورة' : 'Identity & image'}
              </h3>
              {editingFormulaId ? (
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'الحالة:' : 'Status:'}
                  </span>
                  <BravoSelect
                    value={newF.status || 'approved'}
                    onValueChange={(val) => setNewF({ ...newF, status: val })}
                    className="bravo-input h-8 px-2.5 text-[11px] font-bold rounded-lg min-w-[130px]"
                    menuMinWidth={170}
                  >
                    <option value="approved">{isAr ? 'معتمدة' : 'Approved'}</option>
                    <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
                    <option value="review">{isAr ? 'قيد المراجعة' : 'In Review'}</option>
                    <option value="archived">{isAr ? 'مؤرشفة' : 'Archived'}</option>
                  </BravoSelect>
                </div>
              ) : (
                <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  {isAr ? 'الإصدار الأول v1' : 'Initial v1'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Identity Fields (8 cols) */}
              <div className="lg:col-span-8 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      {isAr ? 'الكود *' : 'Code *'}
                    </label>
                    <input
                      required
                      value={newF.code}
                      onChange={(e) => setNewF({ ...newF, code: e.target.value })}
                      placeholder={modalDept === 'cosmetics' ? 'FM-COS-205' : modalDept === 'perfumes' ? 'FM-PER-305' : 'FM-DET-105'}
                      dir="ltr"
                      className="bravo-input font-num w-full px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      {isAr ? 'القسم الرئيسي' : 'Department'}
                    </label>
                    {activeWorld ? (
                      <div
                        className="w-full h-[38px] px-3 rounded-xl text-[11px] font-extrabold flex items-center gap-2 border"
                        style={{
                          background: `color-mix(in srgb, ${modalAccent} 10%, var(--bg-surface))`,
                          borderColor: `color-mix(in srgb, ${modalAccent} 36%, var(--border-subtle))`,
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span className="h-2 w-2 rounded-full shrink-0" style={{ background: modalAccent }} />
                        <span className="whitespace-normal break-words">{isAr ? DEPT_BADGE_META[activeWorld].ar : DEPT_BADGE_META[activeWorld].en}</span>
                      </div>
                    ) : (
                      <BravoSelect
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
                      </BravoSelect>
                    )}
                  </div>
                  <div>
                    <label className="font-bold block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      {isAr ? 'التصنيف الفرعي' : 'Subcategory'}
                    </label>
                    <BravoSelect
                      searchable
                      searchPlaceholder={
                        isAr
                          ? `ابحث في أقسام ${modalDept === 'perfumes' ? 'العطور' : modalDept === 'cosmetics' ? 'التجميل' : 'المنظفات'}...`
                          : 'Search subcategories...'
                      }
                      value={newF.subcategory}
                      onChange={(e) => setNewF({ ...newF, subcategory: e.target.value })}
                      menuMinWidth={260}
                      className="bravo-input w-full px-3 py-2"
                    >
                      {(modalDept === activeDeptForSubs ? scopedCategories : INDUSTRIAL_DEPARTMENTS[modalDept].defaultSubcategories.map((s) => ({ code: s.code, name_ar: s.nameAr, name_en: s.nameEn }))).map((c) => (
                        <option key={c.code} value={c.code}>{isAr ? c.name_ar : (c.name_en || c.name_ar)}</option>
                      ))}
                    </BravoSelect>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      {isAr ? 'الاسم بالعربية *' : 'Arabic Name *'}
                    </label>
                    <input
                      required
                      value={newF.nameAr}
                      onChange={(e) => setNewF({ ...newF, nameAr: e.target.value })}
                      className="bravo-input w-full px-3 py-2"
                      placeholder={
                        modalDept === 'cosmetics'
                          ? 'سيروم فيتامين سي والهيالورونيك'
                          : modalDept === 'perfumes'
                            ? 'عطر عود ملكي أو دو بارفان'
                            : 'منظف أرضيات برائحة الصنوبر'
                      }
                    />
                  </div>
                  <div>
                    <label className="font-bold block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      {isAr ? 'الاسم بالإنجليزية *' : 'English Name *'}
                    </label>
                    <input
                      required
                      value={newF.nameEn}
                      onChange={(e) => setNewF({ ...newF, nameEn: e.target.value })}
                      dir="ltr"
                      className="bravo-input w-full px-3 py-2"
                      placeholder={
                        modalDept === 'cosmetics'
                          ? 'Vitamin C & Hyaluronic Serum'
                          : modalDept === 'perfumes'
                            ? 'Royal Oud Eau de Parfum'
                            : 'Pine Ultra Floor Cleaner'
                      }
                    />
                  </div>
                </div>

                <details className="formula-editor-optional">
                  <summary>{isAr ? 'ملخص الإصدار (اختياري)' : 'Version summary (optional)'}</summary>
                  <input
                    value={newF.changeSummary}
                    onChange={(e) => setNewF({ ...newF, changeSummary: e.target.value })}
                    className="bravo-input w-full px-3 py-2 mt-2"
                    placeholder={isAr ? 'الإصدار الأول v1' : 'Initial version v1'}
                  />
                </details>
              </div>

              {/* Photo Upload & Live Full-Frame Preview (4 cols) */}
              <div
                className="lg:col-span-4 rounded-xl border p-2.5 space-y-2"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    {isAr ? 'صورة التركيبة / المنتج' : 'Formula Photo'}
                  </span>
                  <span className="text-[9.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    {newFImageFile
                      ? isAr ? 'مرفوعة من الجهاز' : 'Uploaded'
                      : newF.imageUrl.trim()
                        ? isAr ? 'رابط مخصص' : 'Custom URL'
                        : isAr ? 'صورة القسم' : 'Default'}
                  </span>
                </div>
                <div className="relative aspect-[4/5] max-w-[200px] mx-auto w-full overflow-hidden rounded-xl border bg-white" style={{ borderColor: 'var(--border-subtle)' }}>
                  <FullFrameImage
                    src={modalPreviewImg}
                    alt={newF.nameAr || 'Formula preview'}
                    fit="contain"
                    className="absolute inset-0 h-full w-full !bg-white"
                    imgClassName="p-2"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <label
                      className="bravo-btn bravo-btn-secondary flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Icon3D name="upload" size="xs" glow={false} />
                    <span>{isAr ? 'رفع صورة من الجهاز' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleNewFormulaImageFile(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {(newFImageFile || newF.imageUrl.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewFImageFile(null);
                        setNewF({ ...newF, imageUrl: '' });
                      }}
                      className="bravo-btn bravo-btn-ghost rounded-lg border px-2 py-1.5 text-[10px] font-bold shrink-0"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                      title={isAr ? 'إرجاع صورة القسم الافتراضية' : 'Reset to default photo'}
                    >
                      {isAr ? 'افتراضي' : 'Reset'}
                    </button>
                  )}
                </div>
                {newFImageFile ? (
                  <div className="text-[10px] break-all px-1 font-medium" style={{ color: 'var(--text-muted)' }} dir="ltr">
                    {newFImageFile.fileName}
                  </div>
                ) : (
                  <input
                    type="text"
                    dir="ltr"
                    value={newF.imageUrl}
                    onChange={(e) => setNewF({ ...newF, imageUrl: e.target.value })}
                    placeholder={isAr ? 'أو الصق رابط صورة https://...' : 'Or paste image URL...'}
                    className="bravo-input w-full px-2.5 py-1 text-[10.5px]"
                  />
                )}
              </div>
            </div>
          </div>

          <div data-editor-section="quality" hidden={activeEditorStep !== 1}
            className="formula-editor-section rounded-2xl border p-4 sm:p-5 space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>{isAr ? 'اختر الجودة الأساسية' : 'Choose the primary quality'}</h3>
              <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>{isAr ? 'هذه هي الوصفة الرئيسية التي تُبنى عليها الجودة الأخرى.' : 'This is the main recipe; other tiers can be derived from it.'}</p>
            </div>
            <QualityTierSelector
              value={newF.qualityTier}
              compact
              showHeader={false}
              showMarginHint={false}
              onChange={handleModalBaseTierChange}
            />
            <div className="formula-editor-hint">
              <Icon3D name="sparkles" size="xs" glow={false} />
              <span>{isAr ? 'الجودتان الأخريان تقديريتان تلقائيًا إلى أن تخصّص وصفة مستقلة لكل منهما في الخطوة التالية.' : 'The other tiers stay estimated until you create a separate recipe for each.'}</span>
            </div>
          </div>

          {/* Section 03: True Hybrid 3-Tier Ingredients Studio (VIP / Medium / Economy inside the SAME product) */}
          {(() => {
            const modalBaseTier = normalizeQualityTier(newF.qualityTier);
            const activeTabTier = TIER_ORDER.includes(modalIngTierTab) ? modalIngTierTab : modalBaseTier;
            const isEditingBase = activeTabTier === modalBaseTier;
            const activeCustomDraft = !isEditingBase ? tierVariantDrafts[activeTabTier] : undefined;
            const activeRows = isEditingBase ? newF.ingredients : (activeCustomDraft?.ingredients ?? []);
            const activeTabSum = isEditingBase
              ? totalPct
              : activeRows.reduce((acc, row) => acc + (Number(row.percentage) || 0), 0);
            const editorBatchKg = Math.max(0, Number(newF.baseBatchSizeKg) || 0);
            const activeTabTotalCost = activeRows.reduce((total, row) => {
              const unitCost = inventoryPricePerKg.get(row.itemId);
              if (unitCost === null || unitCost === undefined) return total;
              const quantityKg = editorBatchKg * Math.max(0, Number(row.percentage) || 0) / 100;
              return total + quantityKg * Number(unitCost);
            }, 0);
            const hasMissingInventoryCost = activeRows.some((row) => inventoryPricePerKg.get(row.itemId) === null || !row.itemId);
            const autoPreviewDraft = !isEditingBase && !activeCustomDraft
              ? buildSuggestedDraftForTier(activeTabTier)
              : null;

            const setActiveRows = (nextRows: DraftIngredientRow[]) => {
              if (isEditingBase) {
                setNewF({ ...newF, ingredients: nextRows });
              } else {
                setTierVariantDrafts((prev) => ({
                  ...prev,
                  [activeTabTier]: {
                    notes: prev[activeTabTier]?.notes ?? '',
                    ingredients: nextRows,
                  },
                }));
              }
            };

            return (
              <div data-editor-section="ingredients" hidden={activeEditorStep !== 2} className="formula-editor-section formula-editor-ingredients bravo-table-shell space-y-0">
                <div className="formula-editor-ingredient-head p-3.5 sm:p-4 space-y-3 border-b" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>{isAr ? 'الوصفات والمكونات' : 'Recipes & ingredients'}</h3>
                      <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>{isAr ? 'الوصفة الأساسية إلزامية؛ خصّص الجودات الأخرى عند الحاجة.' : 'The main recipe is required; customize other tiers only when needed.'}</p>
                    </div>
                    <span className="rounded-full border px-2.5 py-1 text-[10px] font-extrabold" style={{ color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}>
                      {isAr ? `وصفات محفوظة: ${1 + TIER_ORDER.filter((t) => t !== modalBaseTier && Boolean(tierVariantDrafts[t])).length} / 3` : `Saved recipes: ${1 + TIER_ORDER.filter((t) => t !== modalBaseTier && Boolean(tierVariantDrafts[t])).length} / 3`}
                    </span>
                  </div>
                  <details className="formula-recipe-help">
                    <summary><Icon3D name="toast_info" size="xs" glow={false} /><span>{isAr ? 'كيف تعمل الجودات؟' : 'How tiers work'}</span></summary>
                    <p className="formula-recipe-guide">{isAr ? 'تُحفظ الجودة الأساسية كوصفة كاملة. الجودتان الأخريان تقدير تلقائي حتى تخصّص مكوناتهما. كل وصفة مخصّصة يجب أن تساوي 100%.' : 'The primary tier is stored as a full recipe. Other tiers stay estimated until customized. Each custom recipe must total 100%.'}</p>
                  </details>
                  <div className="formula-tier-tabs" role="group" aria-label={isAr ? 'اختر جودة الوصفة' : 'Choose recipe tier'}>
                    {TIER_ORDER.map((t) => {
                      const tMeta = FORMULATION_QUALITY_TIERS[t];
                      const isBase = t === modalBaseTier;
                      const draft = !isBase ? tierVariantDrafts[t] : undefined;
                      const tSum = isBase ? totalPct : draft ? draft.ingredients.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0) : 100;
                      const balanced = Math.abs(tSum - 100) <= 0.01;
                      const isActive = activeTabTier === t;
                      const status = !balanced ? (isAr ? 'غير متوازنة' : 'Needs balance') : isBase ? (isAr ? 'أساسية' : 'Primary') : draft ? (isAr ? 'مخصّصة' : 'Custom') : (isAr ? 'تقديرية' : 'Estimated');
                      return (
                        <button key={t} type="button" onClick={() => setModalIngTierTab(t)} className="formula-tier-tab" aria-pressed={isActive}
                          style={{ '--tier-accent': FORMULA_TIER_COLORS[t], background: FORMULA_TIER_GRADIENTS[t] } as React.CSSProperties}>
                          <span className="formula-tier-icon"><Icon3D name={FORMULA_TIER_ICONS[t]} size="sm" glow={false} /></span>
                          <span className="formula-tier-tab-name">{isAr ? tMeta.labelAr : tMeta.labelEn}</span>
                          <span className="formula-tier-tab-status">{status}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!isEditingBase && !activeCustomDraft && autoPreviewDraft ? (
                  <div className="formula-tier-auto-panel p-3.5 sm:p-4 space-y-3" style={{ background: 'var(--bg-surface)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-black" style={{ color: 'var(--text-primary)' }}>
                          {isAr ? `${FORMULATION_QUALITY_TIERS[activeTabTier].labelAr} — تقديرية` : `${FORMULATION_QUALITY_TIERS[activeTabTier].labelEn} — estimated`}
                        </div>
                        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'حوّل التقدير إلى وصفة مستقلة قابلة للتعديل.' : 'Turn this estimate into an editable, separate recipe.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setTierVariantDrafts((prev) => ({
                              ...prev,
                              [activeTabTier]: buildSuggestedDraftForTier(activeTabTier),
                            }))
                          }
                          className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Icon3D name="sparkles" size="xs" glow={false} />
                          <span>{isAr ? 'إنشاء وصفة مقترحة' : 'Create suggested recipe'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTierVariantDrafts((prev) => ({
                              ...prev,
                              [activeTabTier]: {
                                                        notes: '',
                                ingredients: newF.ingredients.map((i, idx) => ({ ...i, additionOrder: idx + 1 })),
                              },
                            }))
                          }
                          className="bravo-btn bravo-btn-ghost rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                        >
                          {isAr ? 'نسخ الأساسية' : 'Copy base'}
                        </button>
                      </div>
                    </div>

                    <details className="formula-tier-preview">
                      <summary>{isAr ? 'معاينة الاقتراح' : 'Preview suggestion'} <span className="font-num">100%</span></summary>
                      <div className="flex flex-wrap gap-1.5 pt-2">
                        {autoPreviewDraft.ingredients.map((row, idx) => {
                          const raw = rawItems.find((r) => r.id === row.itemId);
                          return (
                            <span key={idx} className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}>
                              <span>{raw?.name_ar || row.itemId}</span>
                              <span className="font-num font-black" style={{ color: modalAccent }}>{Number(row.percentage).toFixed(2)}%</span>
                            </span>
                          );
                        })}
                      </div>
                    </details>
                  </div>
                ) : (
                  <>
                    {/* Optional technical note bar when editing a customized secondary tier */}
                    {!isEditingBase && activeCustomDraft && (
                      <details className="formula-editor-optional formula-tier-options">
                        <summary>{isAr ? 'معلومات إضافية لهذه الجودة' : 'More tier details'}</summary>
                        <div className="px-3.5 py-2.5 border-b grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        style={{ background: `color-mix(in srgb, ${modalAccent} 5%, var(--bg-surface))`, borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="sm:col-span-7">
                          <label className="block text-[10.5px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            {isAr ? 'ملاحظة (اختياري)' : 'Note (optional)'}
                          </label>
                          <p className="formula-tier-field-hint">{isAr ? 'أي معلومة تريد تذكرها عن هذه الوصفة.' : 'Anything you want to remember about this recipe.'}</p>
                          <input
                            aria-label={isAr ? 'ملاحظة الجودة' : 'Tier note'}
                            value={activeCustomDraft.notes}
                            onChange={(e) =>
                              setTierVariantDrafts((prev) => ({
                                ...prev,
                                [activeTabTier]: { ...activeCustomDraft, notes: e.target.value },
                              }))
                            }
                            placeholder={isAr ? 'مثال: تركيز يومي متوازن — مناسب للسوبرماركت' : 'e.g. Balanced daily formula'}
                            className="bravo-input w-full px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-5 flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!window.confirm(isAr ? 'سيستبدل الاقتراح مكونات هذه الجودة ونسبها الحالية. هل تريد المتابعة؟' : 'This replaces this tier’s current ingredients and percentages with a suggestion. Continue?')) return;
                              setTierVariantDrafts((prev) => ({
                                ...prev,
                                [activeTabTier]: {
                                  ...buildSuggestedDraftForTier(activeTabTier),
                                  notes: activeCustomDraft.notes,
                                },
                              }));
                            }}
                            className="bravo-btn bravo-btn-ghost rounded-lg border px-2.5 py-1.5 text-[10.5px] font-bold cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                          >
                            {isAr ? 'استبدال باقتراح جديد' : 'Replace with suggestion'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!window.confirm(isAr ? 'سيتم حذف وصفة هذه الجودة المخصّصة والعودة للتقدير التلقائي عند الحفظ. هل تريد المتابعة؟' : 'This removes this tier’s custom recipe and returns it to an automatic estimate when saved. Continue?')) return;
                              setTierVariantDrafts((prev) => {
                                const next = { ...prev };
                                delete next[activeTabTier];
                                return next;
                              });
                            }}
                            className="bravo-btn bravo-btn-ghost rounded-lg border px-2.5 py-1.5 text-[10.5px] font-bold cursor-pointer"
                            style={{ borderColor: 'rgba(225,29,72,0.35)', color: '#e11d48' }}
                          >
                            {isAr ? 'العودة للتقدير التلقائي' : 'Return to automatic estimate'}
                          </button>
                        </div>
                        </div>
                      </details>
                    )}

                    {/* Toolbar: Live 100% check, Balance 100%, Add Material */}
                    <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-extrabold" style={{ color: 'var(--text-primary)' }}>
                          {isAr ? `${FORMULATION_QUALITY_TIERS[activeTabTier].labelAr} · ${activeRows.length} مكونات` : `${FORMULATION_QUALITY_TIERS[activeTabTier].labelEn} · ${activeRows.length} ingredients`}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border px-2 py-1 font-num text-[10px] font-bold" style={{ color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}>
                          {isAr ? 'حساب الكميات على دفعة' : 'Amounts for'} {fmtNum(newF.baseBatchSizeKg, 2)} {unitKg}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-num text-[11px] font-extrabold text-white shadow-xs"
                          style={
                            Math.abs(activeTabSum - 100) <= 0.01
                              ? { background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', borderColor: '#34d399' }
                              : { background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)', borderColor: '#fb7185' }
                          }
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-white" />
                          {isAr ? `المجموع: ${activeTabSum.toFixed(2)}%` : `Total: ${activeTabSum.toFixed(2)}%`}
                        </span>
                        {Math.abs(activeTabSum - 100) > 0.01 && activeRows.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const arr = [...activeRows];
                              // Balance the carrier where available; otherwise balance the last ingredient.
                              let targetIdx = arr.findIndex((r) => {
                                const nm = rawItems.find((x) => x.id === r.itemId)?.name_ar || '';
                                return !TIER_FIXED_RX.test(nm) && !TIER_VISCOSITY_RX.test(nm) && TIER_CARRIER_RX.test(nm);
                              });
                              if (targetIdx < 0) targetIdx = arr.length - 1;
                              const rest = arr.reduce((a, b, i) => (i === targetIdx ? a : a + (Number(b.percentage) || 0)), 0);
                              arr[targetIdx] = { ...arr[targetIdx], percentage: String(Math.max(0, Number((100 - rest).toFixed(2)))) };
                              setActiveRows(arr);
                            }}
                            className="bravo-btn bravo-btn-ghost rounded-lg border px-2.5 py-1.5 text-[10.5px] font-bold cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            {isAr ? 'موازنة 100%' : 'Balance 100%'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setActiveRows([
                              ...activeRows,
                              {
                                itemId: rawItems[0]?.id || '',
                                additionOrder: activeRows.length + 1,
                                phase: 'B',
                                percentage: String(Math.max(0, Number((100 - activeTabSum).toFixed(2)))),
                                notes: '',
                              },
                            ])
                          }
                          className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Icon3D name="plus" size="xs" glow={false} />
                          <span>{isAr ? 'إضافة مكون' : 'Add Material'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="formula-editor-reference">
                      <div className="formula-editor-reference-titlebar bravo-table-bar" dir="ltr">
                        <span className="formula-editor-reference-count" dir={rtl ? 'rtl' : 'ltr'}>
                          <span className="font-num">{fmtNum(activeRows.length, 0)}</span>
                          <span>{isAr ? 'مكون' : 'items'}</span>
                        </span>
                        <div className="formula-editor-reference-brand" dir={rtl ? 'rtl' : 'ltr'}>
                          <Beaker aria-hidden="true" className="formula-editor-reference-brand-icon" />
                          <div>
                            <strong>{isAr ? 'المكونات والعمليات' : 'Ingredients & Operations'}</strong>
                            <span>{isAr ? 'تفصيل الخامات ونسب التشغيل والتكلفة' : 'Materials, operating ratios, and cost details'}</span>
                          </div>
                        </div>
                      </div>
                      <div className="formula-editor-reference-scroll bravo-table-scroll">
                        <table className="bravo-table bravo-table-compact formula-editor-reference-table" dir={rtl ? 'rtl' : 'ltr'}>
                          <caption className="sr-only">{isAr ? 'جدول المواد الخام والكمية والنسبة وسعر الكيلو والتكلفة' : 'Raw materials, quantity, ratio, price per kg, and total cost'}</caption>
                          <colgroup>
                            <col className="formula-editor-ref-col-material" />
                            <col className="formula-editor-ref-col-quantity" />
                            <col className="formula-editor-ref-col-ratio" />
                            <col className="formula-editor-ref-col-price" />
                            <col className="formula-editor-ref-col-cost" />
                          </colgroup>
                          <thead>
                            <tr>
                              <th scope="col">{isAr ? 'المواد الخام' : 'Raw material'}</th>
                              <th scope="col">{isAr ? 'الكمية' : 'Quantity'}</th>
                              <th scope="col">{isAr ? 'النسبة %' : 'Ratio %'}</th>
                              <th scope="col" title={isAr ? 'محسوب تلقائيًا من متوسط تكلفة المخزون لكل كجم' : 'Automatically normalized from inventory average cost to cost per kg'}>{isAr ? 'سعر الكيلو' : 'Price per kg'}</th>
                              <th scope="col">{isAr ? 'التكلفة الإجمالية' : 'Total cost'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeRows.map((ing, idx) => {
                              const raw = rawItems.find((item) => item.id === ing.itemId);
                              const costPerKg = raw ? inventoryPricePerKg.get(raw.id) ?? null : null;
                              const batchKg = editorBatchKg;
                              const ingredientKg = batchKg * Math.max(0, Number(ing.percentage) || 0) / 100;
                              const ingredientGrams = ingredientKg * 1000;
                              const lineCost = costPerKg !== null ? ingredientKg * Number(costPerKg) : null;
                              const phaseStyle = getFormulaPhaseStyle(ing.phase);
                              return (
                                <tr key={`${activeTabTier}-${idx}`}>
                                  <td className="formula-editor-ref-material-cell">
                                    <div className="formula-editor-ref-material-content">
                                      <div className="formula-editor-ref-material-badges">
                                        <span className="formula-editor-ref-material-badge font-num">{fmtNum(idx + 1, 0)}</span>
                                        <span className="formula-editor-ref-material-badge">{unitKg}</span>
                                      </div>
                                      <div className="formula-editor-ref-material-main">
                                        <BravoSelect
                                          value={ing.itemId}
                                          aria-label={isAr ? `المادة الخام للمكون ${idx + 1}` : `Raw material for ingredient ${idx + 1}`}
                                          onChange={(e) => {
                                            const rows = [...activeRows];
                                            rows[idx] = { ...rows[idx], itemId: e.target.value };
                                            setActiveRows(rows);
                                          }}
                                          className="formula-editor-ref-select w-full"

                                          dir={rtl ? 'rtl' : 'ltr'}
                                        >
                                          {rawItems.map((item) => <option key={item.id} value={item.id}>{item.name_ar}</option>)}
                                        </BravoSelect>
                                        <div className="formula-editor-ref-material-actions">
                                          <label className="formula-editor-phase-chip" style={{ background: phaseStyle.bg, borderColor: phaseStyle.border }} title={isAr ? 'طور الإضافة' : 'Addition phase'}>
                                            <span>{isAr ? 'طور' : 'Phase'}</span>
                                            <input
                                              value={ing.phase}
                                              aria-label={isAr ? `طور المكون ${idx + 1}` : `Phase for ingredient ${idx + 1}`}
                                              onChange={(e) => {
                                                const rows = [...activeRows];
                                                rows[idx] = { ...rows[idx], phase: e.target.value };
                                                setActiveRows(rows);
                                              }}
                                              placeholder="A"
                                              maxLength={2}
                                            />
                                          </label>
                                          <details className="formula-editor-ref-note">
                                            <summary title={isAr ? 'ملاحظة الإضافة' : 'Addition note'}>
                                              <Icon3D name="file_text" size="xs" glow={false} />
                                              <span>{isAr ? 'ملاحظة' : 'Note'}</span>
                                            </summary>
                                            <div className="formula-editor-ref-note-field">
                                              <input
                                                value={ing.notes || ''}
                                                aria-label={isAr ? `ملاحظة المكون ${idx + 1}` : `Note for ingredient ${idx + 1}`}
                                                onChange={(e) => {
                                                  const rows = [...activeRows];
                                                  rows[idx] = { ...rows[idx], notes: e.target.value };
                                                  setActiveRows(rows);
                                                }}
                                                className="bravo-input"
                                                placeholder={isAr ? 'مثال: يضاف ببطء...' : 'e.g. add slowly...'}
                                              />
                                            </div>
                                          </details>
                                          <button
                                            type="button"
                                            disabled={activeRows.length <= 1}
                                            onClick={() => activeRows.length > 1 && setActiveRows(activeRows.filter((_, rowIdx) => rowIdx !== idx))}
                                            className="formula-editor-ref-delete"
                                            aria-label={isAr ? `حذف المكون ${idx + 1}` : `Delete ingredient ${idx + 1}`}
                                            title={isAr ? 'حذف المكون' : 'Delete ingredient'}
                                          >
                                            <Icon3D name="trash" size="xs" glow={false} />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="formula-editor-ref-cell formula-editor-ref-quantity">
                                    <span className="formula-editor-ref-label">{isAr ? 'الكمية' : 'Quantity'}</span>
                                    <span className="formula-editor-ref-primary font-num">{fmtNum(ingredientKg, ingredientKg > 0 && ingredientKg < 1 ? 4 : 3)} <small>{unitKg}</small></span>
                                    <span className="formula-editor-ref-secondary font-num">{fmtNum(ingredientGrams, ingredientGrams > 0 && ingredientGrams < 1 ? 3 : 1)} {unitG}</span>
                                  </td>

                                  <td className="formula-editor-ref-cell formula-editor-ref-ratio">
                                    <span className="formula-editor-ref-label">{isAr ? 'النسبة %' : 'Ratio %'}</span>
                                    <div className="formula-editor-ratio-input-wrap">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        required
                                        value={ing.percentage}
                                        aria-label={isAr ? `نسبة المكون ${idx + 1}` : `Percentage for ingredient ${idx + 1}`}
                                        onChange={(e) => {
                                          const rows = [...activeRows];
                                          rows[idx] = { ...rows[idx], percentage: e.target.value };
                                          setActiveRows(rows);
                                        }}
                                        placeholder="0"
                                      />
                                      <span>%</span>
                                    </div>
                                  </td>

                                  <td className="formula-editor-ref-cell formula-editor-ref-price">
                                    <span className="formula-editor-ref-label">{isAr ? 'سعر الكيلو' : 'Price per kg'}</span>
                                    {costPerKg !== null ? (
                                      <>
                                        <span className="formula-editor-ref-primary">{fmtMoney(costPerKg)}</span>
                                        <span className="formula-editor-ref-secondary">/ {unitKg} · {isAr ? 'متوسط المخزون' : 'inventory average'}</span>
                                      </>
                                    ) : (
                                      <span className="formula-editor-ref-unavailable">{raw ? (isAr ? `لا يمكن التحويل من ${fmtUnit(raw.uom_code)}` : `Cannot convert ${fmtUnit(raw.uom_code)}`) : '—'}</span>
                                    )}
                                  </td>

                                  <td className="formula-editor-ref-cell formula-editor-ref-cost">
                                    <span className="formula-editor-ref-label">{isAr ? 'التكلفة الإجمالية' : 'Total cost'}</span>
                                    <span className="formula-editor-ref-primary">{lineCost !== null ? fmtMoney(lineCost) : '—'}</span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="formula-materials-total-banner formula-editor-total-banner">
                        <ClipboardList aria-hidden="true" className="formula-materials-total-icon" />
                        <span className="formula-materials-total-kicker">{isAr ? 'الإجمالي' : 'Total'}</span>
                        <strong>{isAr ? 'ملخص العمليات والتكاليف' : 'Operations & Cost Summary'}</strong>
                      </div>

                      <div className="formula-materials-summary formula-editor-reference-summary bravo-kpi-stat">
                        <article className="formula-materials-summary-card" style={FORMULA_INGREDIENT_BADGES.material}>
                          <ListOrdered aria-hidden="true" className="formula-materials-summary-icon" />
                          <span className="formula-materials-summary-label">{isAr ? 'عدد المواد في التركيبة' : 'Materials in recipe'}</span>
                          <div className="formula-materials-summary-value font-num">{fmtNum(activeRows.length, 0)} <small>{isAr ? 'مادة' : 'items'}</small></div>
                        </article>
                        <article className="formula-materials-summary-card" style={FORMULA_INGREDIENT_BADGES.quantity}>
                          <Beaker aria-hidden="true" className="formula-materials-summary-icon" />
                          <span className="formula-materials-summary-label">{isAr ? 'الكمية الكلية' : 'Total quantity'}</span>
                          <div className="formula-materials-summary-value font-num">
                            {fmtNum(editorBatchKg, 2)} <small>{unitKg}</small>
                          </div>
                        </article>
                        <article className="formula-materials-summary-card" style={FORMULA_INGREDIENT_BADGES.ratio}>
                          <Percent aria-hidden="true" className="formula-materials-summary-icon" />
                          <span className="formula-materials-summary-label">{isAr ? 'إجمالي النسب' : 'Total ratio'}</span>
                          <div className="formula-materials-summary-value font-num">{fmtNum(activeTabSum, 2)}%</div>
                        </article>
                        <article className="formula-materials-summary-card" style={FORMULA_INGREDIENT_BADGES.cost}>
                          <DollarSign aria-hidden="true" className="formula-materials-summary-icon" />
                          <span className="formula-materials-summary-label">{isAr ? 'التكلفة الإجمالية للتركيبة' : 'Total formulation cost'}</span>
                          <div className="formula-materials-summary-value formula-materials-summary-money">{hasMissingInventoryCost ? '—' : fmtMoney(activeTabTotalCost)}</div>
                        </article>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          <div data-editor-section="steps" hidden={activeEditorStep !== 3} className="formula-editor-steps">
            <PrepStepsEditor
              steps={newF.steps}
              onChange={(nextSteps) => setNewF({ ...newF, steps: nextSteps })}
              isAr={isAr}
              title={isAr ? 'خطوات SOP' : 'SOP steps'}
              department={modalDept}
              simplified
            />
          </div>

          <div data-editor-section="specs" hidden={activeEditorStep !== 4}
            className="formula-editor-section rounded-2xl border p-3.5 sm:p-4 space-y-3"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="formula-editor-specs-heading pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h3 className="font-extrabold text-sm" style={{ color: 'var(--text-primary)' }}>
                {isAr ? 'المواصفات والجودة والسلامة' : 'Specifications, quality & safety'}
              </h3>
              <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isAr ? 'الحقول الاختيارية تحفظ مع التركيبة لتسهيل التصنيع وضبط الجودة.' : 'Optional details are saved with the formulation for production and quality control.'}
              </p>
            </div>

            {/* Structured QC & Packaging Quick Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="font-bold block mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'الأس الهيدروجيني (pH المستهدف)' : 'Target pH'}
                </label>
                <input
                  value={newF.targetPh}
                  onChange={(e) => setNewF({ ...newF, targetPh: e.target.value })}
                  dir="ltr"
                  className="bravo-input font-num w-full px-3 py-1.5"
                  placeholder="5.5 – 6.5"
                />
              </div>
              <div>
                <label className="font-bold block mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'اللزوجة المستهدفة (cP)' : 'Target Viscosity (cP)'}
                </label>
                <input
                  value={newF.targetViscosity}
                  onChange={(e) => setNewF({ ...newF, targetViscosity: e.target.value })}
                  dir="ltr"
                  className="bravo-input font-num w-full px-3 py-1.5"
                  placeholder="2500 – 4500 cP"
                />
              </div>
              <div>
                <label className="font-bold block mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'اللون والمظهر والرائحة' : 'Color, Appearance & Scent'}
                </label>
                <input
                  value={newF.appearanceAndScent}
                  onChange={(e) => setNewF({ ...newF, appearanceAndScent: e.target.value })}
                  className="bravo-input w-full px-3 py-1.5"
                  placeholder={isAr ? 'كريم أبيض ناعم، رائحة عطرية خفيفة...' : 'White silky cream, light floral scent...'}
                />
              </div>
              <div>
                <label className="font-bold block mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'مدة الصلاحية (بالشهور)' : 'Shelf Life (Months)'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={newF.shelfLifeMonths}
                  onChange={(e) => setNewF({ ...newF, shelfLifeMonths: e.target.value })}
                  className="bravo-input font-num w-full px-3 py-1.5"
                  placeholder="24"
                />
              </div>
              <div>
                <label className="font-bold block mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'العبوة والتغليف المقترح' : 'Suggested Packaging'}
                </label>
                <input
                  value={newF.suggestedPackaging}
                  onChange={(e) => setNewF({ ...newF, suggestedPackaging: e.target.value })}
                  className="bravo-input w-full px-3 py-1.5"
                  placeholder={isAr ? 'عبوة Airless 100 مل / جركن 4 لتر...' : '100 ml bottle / 4L jerrycan...'}
                />
              </div>
              <div>
                <label className="font-bold block mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'شروط التخزين والحفظ' : 'Storage Conditions'}
                </label>
                <input
                  value={newF.storageConditions}
                  onChange={(e) => setNewF({ ...newF, storageConditions: e.target.value })}
                  className="bravo-input w-full px-3 py-1.5"
                  placeholder={isAr ? 'بارد وجاف أقل من 25°C...' : 'Cool dry place below 25°C...'}
                />
              </div>
            </div>

            {/* Safety, Equipment & Quality Specs Textareas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="font-bold mb-1 flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <Icon3D name="shield" size="xs" glow={false} />
                  <span>{isAr ? 'احتياطات السلامة (PPE / ATEX)' : 'Safety Precautions'}</span>
                </label>
                <textarea
                  rows={2}
                  value={newF.safetyPrecautions}
                  onChange={(e) => setNewF({ ...newF, safetyPrecautions: e.target.value })}
                  className="bravo-input w-full px-3 py-2"
                  placeholder={isAr ? 'قفازات، نظارة واقية، تهوية...' : 'Gloves, goggles, ventilation...'}
                />
              </div>
              <div>
                <label className="font-bold mb-1 flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <Icon3D name="wrench" size="xs" glow={false} />
                  <span>{isAr ? 'المعدات والأدوات المطلوبة' : 'Required Equipment'}</span>
                </label>
                <textarea
                  rows={2}
                  value={newF.equipmentRequired}
                  onChange={(e) => setNewF({ ...newF, equipmentRequired: e.target.value })}
                  className="bravo-input w-full px-3 py-2"
                  placeholder={isAr ? 'خلاط ستانلس 316L، مقياس pH...' : '316L mixer, pH meter...'}
                />
              </div>
              <div>
                <label className="font-bold mb-1 flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <Icon3D name="check" size="xs" glow={false} />
                  <span>{isAr ? 'المواصفات النهائية (QC)' : 'Final Specifications'}</span>
                </label>
                <textarea
                  rows={2}
                  value={newF.finalSpecs}
                  onChange={(e) => setNewF({ ...newF, finalSpecs: e.target.value })}
                  className="bravo-input w-full px-3 py-2"
                  placeholder={isAr ? 'ملاحظات جودة إضافية وفحوصات ميكروبيولوجية...' : 'Extra QC & stability checks...'}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'وصف المنتج وطريقة الاستخدام' : 'Description & Usage'}
                </label>
                <textarea value={newF.description} onChange={(e) => setNewF({ ...newF, description: e.target.value })} rows={2} className="bravo-input w-full px-3 py-2" placeholder={isAr ? 'وصف المنتج، الفوائد، ودواعي وطريقة الاستخدام...' : 'Product overview & usage instructions...'} />
              </div>
              <div>
                <label className="font-bold block mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'ملاحظات معملية وتصنيعية إضافية' : 'Lab & Production Notes'}
                </label>
                <textarea value={newF.notes} onChange={(e) => setNewF({ ...newF, notes: e.target.value })} rows={2} className="bravo-input w-full px-3 py-2" placeholder={isAr ? 'ملاحظات التعتيق، الثبات الحراري، بدائل الخامات...' : 'Maceration, thermal stability or substitution notes...'} />
              </div>
            </div>
          </div>

          {/* Version Management & New Revision (exclusively inside Edit Mode) */}
          {editingFormulaId && detFormula && detFormula.id === editingFormulaId && detScaled && (
            <div
              hidden={activeEditorStep !== 4}
              className="rounded-2xl border p-3.5 space-y-2.5"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Icon3D name="history" size="xs" glow={false} />
                  <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    {isAr ? 'إدارة الإصدارات' : 'Version Management'}
                  </span>
                  <span className="font-num text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    ({detVersions.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const sourceIngs = (rawDetScaled || detScaled).ingredients;
                    setVerIngs(
                      sourceIngs.map((i) => ({
                        itemId: i.itemId,
                        additionOrder: i.additionOrder,
                        phase: i.phase,
                        percentage: String(Number(i.percentage)),
                      }))
                    );
                    setVerSteps(
                      detSteps.map((s, idx) => ({
                        stepNo: s.step_no || idx + 1,
                        title: s.title || '',
                        instruction: s.instruction || '',
                        stirringMinutes: Number(s.stirring_minutes) || 0,
                        stirringRpm: Number(s.stirring_rpm) || 0,
                        temperatureC: Number(s.temperature_c) || 25,
                        equipment: s.equipment || '',
                      }))
                    );
                    setVerSummary('');
                    closeCreateModal();
                    setVersionOpen(true);
                  }}
                  className="bravo-btn bravo-btn-ghost rounded-xl h-8 px-3 text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon3D name="plus" size="xs" glow={false} />
                  <span>{isAr ? 'إنشاء إصدار جديد' : 'Create New Version'}</span>
                </button>
              </div>
              {detVersions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {detVersions.map((v) => {
                    const isActiveVer = Number(detFormula.current_version) === Number(v.version_no);
                    return (
                      <div
                        key={v.id}
                        className="inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px]"
                        style={{
                          background: 'var(--bg-surface)',
                          borderColor: isActiveVer ? activeAccent : 'var(--border-subtle)',
                        }}
                      >
                        <span className="font-num font-black" dir="ltr">v{v.version_no}</span>
                        <StatusBadge status={v.status} />
                        {!isActiveVer && (
                          <button
                            type="button"
                            onClick={() => void handleActivateVersion(detFormula.id, v.version_no)}
                            className="bravo-btn bravo-btn-success rounded-lg px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                          >
                            {isAr ? 'تفعيل' : 'Activate'}
                          </button>
                        )}
                        {detVersions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'version',
                                id: v.id,
                                parentId: detFormula.id,
                                name: `${detFormula.code} — v${v.version_no}`,
                              })
                            }
                            className="bravo-btn bravo-btn-danger rounded-lg px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                          >
                            {isAr ? 'حذف' : 'Delete'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Summary Strip: How many tiers will be saved in DB inside this same product */}
          <div
            hidden={activeEditorStep !== 4}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-[11px]"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <Icon3D name="sparkles" size="xs" glow={false} />
              <span className="leading-relaxed">
                {(() => {
                  const baseT = normalizeQualityTier(newF.qualityTier);
                  const customList = TIER_ORDER.filter((t) => t !== baseT && Boolean(tierVariantDrafts[t]));
                  if (customList.length === 2) {
                    return isAr
                      ? 'سيتم حفظ الوصفات الثلاث داخل نفس المنتج عند الضغط على زر الحفظ.'
                      : 'All three recipes will be saved within this product when you press save.';
                  }
                  if (customList.length === 1) {
                    const autoT = TIER_ORDER.find((t) => t !== baseT && !tierVariantDrafts[t])!;
                    return isAr
                      ? `سيتم حفظ الأساسية (${FORMULATION_QUALITY_TIERS[baseT].shortAr}) + المخصّصة (${FORMULATION_QUALITY_TIERS[customList[0]].shortAr})، وستُحسب (${FORMULATION_QUALITY_TIERS[autoT].shortAr}) تلقائيًا عند العرض.`
                      : `Saving Base (${FORMULATION_QUALITY_TIERS[baseT].shortEn}) + Custom (${FORMULATION_QUALITY_TIERS[customList[0]].shortEn}); ${FORMULATION_QUALITY_TIERS[autoT].shortEn} stays auto-estimated.`;
                  }
                  return isAr
                    ? `سيتم حفظ الجودة الأساسية (${FORMULATION_QUALITY_TIERS[baseT].shortAr})، وتُحسب الجودتان الأخريان تلقائيًا — يمكنك تخصيصهما في أي وقت من القسم 03 أعلاه.`
                    : `Saving Base (${FORMULATION_QUALITY_TIERS[baseT].shortEn}); the other 2 tiers stay auto-estimated and can be customized anytime in Section 03.`;
                })()}
              </span>
            </div>
          </div>

          {editingFormulaId && (
            <div hidden={activeEditorStep !== 4} className="formula-editor-delete-action">
              <span>{isAr ? 'حذف هذه التركيبة وجميع إصداراتها إجراء نهائي.' : 'Deleting this formulation and all its versions is permanent.'}</span>
              <button
                type="button"
                onClick={() => {
                  const targetId = editingFormulaId;
                  const targetLabel = `${newF.code || detFormula?.code || ''} — ${isAr ? (newF.nameAr || detFormula?.name_ar || '') : (newF.nameEn || detFormula?.name_en || '')}`;
                  closeCreateModal();
                  setDeleteTarget({
                    kind: 'formula',
                    id: targetId,
                    name: targetLabel,
                    warning: isAr
                      ? 'سيتم حذف التركيبة بالكامل مع جميع إصداراتها ومكوّناتها وخطوات التحضير وأي أوامر تشغيل مرتبطة بها.'
                      : 'Deletes this formulation, all versions, ingredients, SOP steps, and linked orders.',
                  });
                }}
                className="bravo-btn bravo-btn-danger inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer"
              >
                <Icon3D name="trash" size="xs" glow={false} />
                <span>{isAr ? 'حذف التركيبة' : 'Delete formula'}</span>
              </button>
            </div>
          )}
        </form>
      </Modal>

      {/* New Version Modal */}
      <Modal
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        title="إنشاء واعتماد إصدار جديد للتركيبة"
        subtitle="يحفظ سجل الإصدارات السابقة دون تعديل التشغيلات التاريخية — يشمل النسب وطريقة التحضير"
        icon={<Icon3D name="layers" className="h-5 w-5" glow={false} />}
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleCreateVersion} className="space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">ملخص التعديلات</label>
            <input required value={verSummary} onChange={(e) => setVerSummary(e.target.value)} className="bravo-input w-full px-3 py-2" placeholder="تحسين نسبة العطر وتقليل التكلفة" />
          </div>
          <div className="bravo-table-shell">
            <div className="bravo-table-bar flex items-center justify-between gap-2">
              <span className="font-extrabold text-xs">جدول نسب الإصدار الجديد</span>
              <span
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-num text-[11px] font-extrabold text-white shadow-xs"
                style={
                  Math.abs(verIngs.reduce((a, b) => a + Number(b.percentage || 0), 0) - 100) <= 0.01
                    ? { background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', borderColor: '#34d399' }
                    : { background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)', borderColor: '#fbbf24' }
                }
              >
                المجموع: {verIngs.reduce((a, b) => a + Number(b.percentage || 0), 0).toFixed(2)}%
              </span>
            </div>
            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="w-9 text-center">#</th>
                    <th className="text-start">المادة الخام</th>
                    <th className="text-center w-32">النسبة %</th>
                  </tr>
                </thead>
                <tbody>
                  {verIngs.map((ing, idx) => (
                    <tr key={idx}>
                      <td className="text-center font-num text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td>
                        <BravoSelect
                          value={ing.itemId}
                          onChange={(e) => {
                            const c = [...verIngs];
                            c[idx].itemId = e.target.value;
                            setVerIngs(c);
                          }}
                          className="bravo-input bravo-input-cell w-full"
                        >
                          {rawItems.map((r) => <option key={r.id} value={r.id}>{r.name_ar}</option>)}
                        </BravoSelect>
                      </td>
                      <td>
                        <div className="bravo-input-group bravo-input-group-sm">
                          <input
                            type="number"
                            step="0.01"
                            value={ing.percentage}
                            onChange={(e) => {
                              const c = [...verIngs];
                              c[idx].percentage = e.target.value;
                              setVerIngs(c);
                            }}
                            className="bravo-input-bare font-num text-center"
                          />
                          <span className="bravo-input-unit">%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <PrepStepsEditor
            steps={verSteps}
            onChange={setVerSteps}
            isAr={isAr}
            department={activeWorld || (((detail?.formula as Record<string, unknown> | undefined)?.department as 'detergents' | 'cosmetics' | 'perfumes' | undefined) ?? 'detergents')}
            title={isAr ? 'طريقة التحضير للإصدار الجديد (خطوات SOP)' : 'New Version Preparation Procedure (SOP)'}
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setVersionOpen(false)} className="bravo-btn rounded-xl border px-4 py-2 font-bold" style={{ borderColor: 'var(--border-subtle)' }}>إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2">اعتماد الإصدار الجديد</button>
          </div>
        </form>
      </Modal>

      {/* Custom Subcategory Modal — Add, Edit & Delete */}
      <Modal
        open={catOpen}
        onClose={() => { setCatOpen(false); setEditingCatId(null); }}
        title={editingCatId ? (isAr ? 'تعديل التصنيف الفرعي' : 'Edit Subcategory') : (isAr ? 'إدارة التصنيفات الفرعية' : 'Manage Subcategories')}
        subtitle={isAr ? 'إضافة أو تعديل أو حذف تصنيفات التركيبات' : 'Add, edit, or delete formulation subcategories'}
        icon={<Icon3D name="grid" className="h-5 w-5" glow={false} />}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <form onSubmit={handleAddCategory} className="space-y-3 rounded-xl border p-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
            <div>
              <label className="font-bold block mb-1">القسم الرئيسي</label>
              {activeWorld ? (
                <div
                  className="w-full h-[38px] px-3 rounded-xl text-[11px] font-extrabold flex items-center gap-2 border"
                  style={{
                    background: `color-mix(in srgb, ${modalAccent} 10%, var(--bg-surface))`,
                    borderColor: `color-mix(in srgb, ${modalAccent} 36%, var(--border-subtle))`,
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: modalAccent }} />
                  <span>{isAr ? DEPT_BADGE_META[activeWorld].ar : DEPT_BADGE_META[activeWorld].en}</span>
                </div>
              ) : (
                <BravoSelect value={newCat.department} onChange={(e) => setNewCat({ ...newCat, department: e.target.value as 'detergents' | 'cosmetics' | 'perfumes' })} className="bravo-input w-full px-3 py-2">
                  <option value="detergents">المنظفات</option>
                  <option value="cosmetics">مستحضرات التجميل</option>
                  <option value="perfumes">العطور</option>
                </BravoSelect>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="font-bold block mb-1">الكود البرمجي</label>
                <input
                  required
                  dir="ltr"
                  value={newCat.code}
                  onChange={(e) => setNewCat({ ...newCat, code: e.target.value })}
                  placeholder={
                    (activeWorld || newCat.department) === 'perfumes'
                      ? 'summer_perfumes'
                      : (activeWorld || newCat.department) === 'cosmetics'
                      ? 'acne_care'
                      : 'car_shampoo'
                  }
                  className="bravo-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">الاسم بالعربية</label>
                <input
                  required
                  value={newCat.nameAr}
                  onChange={(e) => setNewCat({ ...newCat, nameAr: e.target.value })}
                  placeholder={
                    (activeWorld || newCat.department) === 'perfumes'
                      ? 'عطور صيفية منعشة'
                      : (activeWorld || newCat.department) === 'cosmetics'
                      ? 'العناية بالبشرة الدهنية'
                      : 'شامبو سيارات بالفوم'
                  }
                  className="bravo-input w-full px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="font-bold block mb-1">الاسم بالإنجليزية</label>
              <input
                required
                dir="ltr"
                value={newCat.nameEn}
                onChange={(e) => setNewCat({ ...newCat, nameEn: e.target.value })}
                placeholder={
                  (activeWorld || newCat.department) === 'perfumes'
                    ? 'Fresh Summer Perfumes'
                    : (activeWorld || newCat.department) === 'cosmetics'
                    ? 'Oily Skin & Acne Care'
                    : 'Snow Foam Car Shampoo'
                }
                className="bravo-input w-full px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              {editingCatId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCatId(null);
                    setNewCat({ code: '', department: (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes', nameAr: '', nameEn: '' });
                  }}
                  className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {isAr ? 'إلغاء التعديل' : 'Cancel'}
                </button>
              )}
              <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-4 py-1.5">
                {editingCatId ? (isAr ? 'حفظ التعديل' : 'Save') : (isAr ? 'إضافة تصنيف' : 'Add')}
              </button>
            </div>
          </form>

          {categories.filter((c) => !activeWorld || c.department === activeWorld).length > 0 && (
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              <div className="text-[11px] font-extrabold" style={{ color: 'var(--text-muted)' }}>
                {isAr ? 'التصنيفات الحالية (يمكنك التعديل أو الحذف):' : 'Existing subcategories:'}
              </div>
              {categories
                .filter((c) => !activeWorld || c.department === activeWorld)
                .map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                    style={{ background: 'var(--bg-surface)', borderColor: editingCatId === c.id ? modalAccent : 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold whitespace-normal break-words leading-snug">{isAr ? c.name_ar : c.name_en}</div>
                      <div className="font-num text-[10px]" dir="ltr" style={{ color: 'var(--text-muted)' }}>{c.code}</div>
                    </div>
                    <RowActionButtons
                      size="xs"
                      onEdit={() => {
                        setEditingCatId(c.id);
                        setNewCat({
                          code: c.code,
                          department: c.department as 'detergents' | 'cosmetics' | 'perfumes',
                          nameAr: c.name_ar,
                          nameEn: c.name_en,
                        });
                      }}
                      onDelete={() =>
                        setDeleteTarget({
                          kind: 'category',
                          id: c.id,
                          name: `${c.name_ar} (${c.code})`,
                        })
                      }
                    />
                  </div>
                ))}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        itemName={deleteTarget?.name}
        warning={deleteTarget?.warning}
      />
    </div>
  );
}
