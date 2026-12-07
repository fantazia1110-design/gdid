'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { Icon3D } from '../Icons3D';
import {
  FORMULATION_QUALITY_TIERS,
  FORMULATION_QUALITY_TIER_LIST,
  PRESET_SCALE_SIZES_KG,
  normalizeQualityTier,
  type FormulationQualityTier,
} from '@bravo/core/client';
import { useApp } from '../AppContext';
import { WORLD_MAP, type IndustrialWorld } from '@/lib/worlds';
import { DataTable, DeptBadge, FullFrameImage, Modal, QualityTierBadge, SectionHeader, SegmentedTabs, SkeletonGrid, StatusBadge, ViewToggle, ZoomableThumb, BravoSelect } from '../ui';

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
        instruction: 'ترك المزيج يرتاح 72 ساعة في درجة حرارة ثابتة ثم فحص الكثافة والصفاء ومطابقة النوتة الشمّية.',
        stirringMinutes: 10,
        stirringRpm: 0,
        temperatureC: 18,
        equipment: 'مقياس كثافة + كبينة فحص شمّي',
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
}: {
  steps: DraftPrepStep[];
  onChange: (next: DraftPrepStep[]) => void;
  isAr: boolean;
  title?: string;
  department?: 'detergents' | 'cosmetics' | 'perfumes';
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

  return (
    <div className="bravo-table-shell">
      {/* Header Bar */}
      <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 text-white shadow-sm"
            style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))' }}
          >
            <Icon3D name="wrench" size="sm" glow={false} />
          </span>
          <div>
            <div className="font-extrabold text-xs leading-tight">
              {title || (isAr ? 'طريقة التحضير وترتيب الإضافة (خطوات SOP)' : 'Preparation Procedure & SOP Steps')}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {isAr
                ? 'أضف خطوات التصنيع بالترتيب مع الزمن وسرعة التقليب والحرارة والمعدة'
                : 'Add sequential mixing steps with duration, RPM, temperature & equipment'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-num text-[10.5px] font-extrabold text-white border border-white/20"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #4c1d95)' }}
          >
            {steps.length} {isAr ? (steps.length === 1 ? 'خطوة' : steps.length === 2 ? 'خطوتان' : 'خطوات') : 'steps'}
          </span>
          {steps.length > 0 && (
            <>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-num text-[10.5px] font-extrabold text-white border border-white/20"
                style={{ background: 'linear-gradient(135deg, #0284c7, #075985)' }}
              >
                <Icon3D name="clock" size="xs" glow={false} /> {totalMins} {isAr ? 'د' : 'm'}
              </span>
              <span
                className="hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-num text-[10.5px] font-extrabold text-white border border-white/20"
                style={{ background: 'linear-gradient(135deg, #059669, #065f46)' }}
              >
                <Icon3D name="gauge" size="xs" glow={false} /> {maxRpm} RPM
              </span>
              {minT !== null && maxT !== null && (
                <span
                  className="hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-num text-[10.5px] font-extrabold text-white border border-white/20"
                  style={{ background: 'linear-gradient(135deg, #ea580c, #9a3412)' }}
                >
                  <Icon3D name="thermometer" size="xs" glow={false} />
                  {minT === maxT ? `${minT}°C` : `${minT}°–${maxT}°C`}
                </span>
              )}
            </>
          )}
          <button
            type="button"
            onClick={addStep}
            className="bravo-btn rounded-lg px-2.5 py-1 text-[11px] font-extrabold text-white border border-white/25 inline-flex items-center gap-1"
            style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
          >
            <Icon3D name="plus" size="sm" glow={false} />
            <span>{isAr ? 'إضافة خطوة' : 'Add Step'}</span>
          </button>
        </div>
      </div>

      {/* Quick SOP Templates Strip */}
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
            className="rounded-lg px-2.5 py-1 text-[10px] font-extrabold text-white border border-white/20 hover:brightness-110 transition-all cursor-pointer shadow-xs"
            style={{ background: tpl.bg }}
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
            <button
              type="button"
              onClick={addStep}
              className="bravo-btn bravo-btn-primary rounded-lg px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1"
            >
              <Icon3D name="plus" size="sm" glow={false} />
              <span>{isAr ? 'إضافة أول خطوة تحضير' : 'Add First Step'}</span>
            </button>
          </div>
        ) : (
          steps.map((st, idx) => (
            <div
              key={idx}
              className="rounded-xl border p-3 space-y-2.5 transition-all"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-medium)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
              }}
            >
              {/* Step Row Header: Badge + Title + Reorder/Copy/Delete */}
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-num text-xs font-extrabold text-white border border-white/25 shadow-sm"
                  style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))' }}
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
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveStep(idx, -1)}
                    title={isAr ? 'تحريك لأعلى' : 'Move up'}
                    className="bravo-btn bravo-btn-ghost inline-flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-30"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === steps.length - 1}
                    onClick={() => moveStep(idx, 1)}
                    title={isAr ? 'تحريك لأسفل' : 'Move down'}
                    className="bravo-btn bravo-btn-ghost inline-flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-30"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateStep(idx)}
                    title={isAr ? 'تكرار الخطوة' : 'Duplicate step'}
                    className="bravo-btn bravo-btn-ghost inline-flex h-7 w-7 items-center justify-center rounded-lg border"
                  >
                    <Icon3D name="copy" size="sm" glow={false} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStep(idx)}
                    title={isAr ? 'حذف الخطوة' : 'Remove step'}
                    className="bravo-btn inline-flex h-7 w-7 items-center justify-center rounded-lg text-white border border-white/15"
                    style={{ background: 'linear-gradient(135deg, #e11d48, #9f1239)' }}
                  >
                    <Icon3D name="trash" size="sm" glow={false} />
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
  quality_tier: FormulationQualityTier;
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
  const [qualityFilter, setQualityFilter] = useState<'all' | FormulationQualityTier>('all');
  const [tierCounts, setTierCounts] = useState({ all: 0, vip: 0, medium: 0, economy: 0 });
  const [qualitySaving, setQualitySaving] = useState(false);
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
    qualityTier: 'medium' as FormulationQualityTier,
    baseBatchSizeKg: '100',
    densityGPerMl: '1.03',
    description: '',
    safetyPrecautions: 'ارتداء القفازات والنظارة الواقية وتهوية منطقة الخلط.',
    equipmentRequired: 'خلاط ستانلس 316L، مقياس pH رقمي',
    finalSpecs: 'pH متعادل، مظهر شفاف متجانس',
    notes: '',
    ingredients: [{ itemId: '', additionOrder: 1, phase: 'A', percentage: '100', notes: '' }],
    steps: [{ ...DEFAULT_PREP_STEP }] as DraftPrepStep[],
  });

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
    setLoading(true);
    try {
      const [fRes, invRes] = await Promise.all([
        apiFetch<{
          formulations: FormulaRow[];
          tierCounts?: { all: number; vip: number; medium: number; economy: number };
          categories: { code: string; department: string; name_ar: string; name_en: string }[];
        }>(
          `/api/v1/formulations?department=${deptFilter}&qualityTier=${qualityFilter}&search=${encodeURIComponent(search || globalSearch)}`
        ),
        apiFetch<{ items: ItemOption[] }>('/api/v1/inventory'),
      ]);
      const normalized = fRes.formulations.map((r) => ({ ...r, quality_tier: normalizeQualityTier(r.quality_tier) }));
      setRows(normalized);
      if (fRes.tierCounts) {
        setTierCounts(fRes.tierCounts);
      } else {
        setTierCounts({
          all: normalized.length,
          vip: normalized.filter((r) => r.quality_tier === 'vip').length,
          medium: normalized.filter((r) => r.quality_tier === 'medium').length,
          economy: normalized.filter((r) => r.quality_tier === 'economy').length,
        });
      }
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
  }, [deptFilter, qualityFilter, tenantSwitchCounter, globalSearch]);

  const changeFormulaQualityTier = async (formulaId: string, nextTier: FormulationQualityTier) => {
    setQualitySaving(true);
    try {
      await apiFetch(`/api/v1/formulations/${formulaId}`, {
        method: 'PATCH',
        body: JSON.stringify({ qualityTier: nextTier }),
      });
      setDetail((prev) =>
        prev && prev.formula && typeof prev.formula === 'object'
          ? { ...prev, formula: { ...(prev.formula as Record<string, unknown>), quality_tier: nextTier } }
          : prev
      );
      const label = isAr ? FORMULATION_QUALITY_TIERS[nextTier].labelAr : FORMULATION_QUALITY_TIERS[nextTier].labelEn;
      toast(isAr ? `تم تحديث درجة الجودة إلى: ${label}` : `Quality tier updated to: ${label}`, 'success');
      void load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Update failed', 'error');
    } finally {
      setQualitySaving(false);
    }
  };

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
      await apiFetch('/api/v1/formulations', {
        method: 'POST',
        body: JSON.stringify({
          ...newF,
          department: activeWorld || newF.department,
          ingredients: newF.ingredients.map((i, idx) => ({ ...i, additionOrder: idx + 1, percentage: Number(i.percentage) })),
          steps: sanitizedSteps,
        }),
      });
      toast(locale === 'ar' ? 'تم إنشاء التركيبة وخطوات التحضير واعتماد الإصدار v1 بنجاح!' : 'Formulation & preparation steps created and v1 approved!', 'success');
      setCreateOpen(false);
      setNewF({
        code: '',
        nameAr: '',
        nameEn: '',
        department: (activeWorld || 'detergents') as 'detergents' | 'cosmetics' | 'perfumes',
        subcategory: activeWorld === 'cosmetics' ? 'serum' : activeWorld === 'perfumes' ? 'edp' : 'dish_liquid',
        qualityTier: 'medium' as FormulationQualityTier,
        baseBatchSizeKg: '100',
        densityGPerMl: '1.03',
        description: '',
        safetyPrecautions: 'ارتداء القفازات والنظارة الواقية وتهوية منطقة الخلط.',
        equipmentRequired: 'خلاط ستانلس 316L، مقياس pH رقمي',
        finalSpecs: 'pH متعادل، مظهر شفاف متجانس',
        notes: '',
        ingredients: [{ itemId: rawItems[0]?.id || '', additionOrder: 1, phase: 'A', percentage: '100', notes: '' }],
        steps: [{ ...DEFAULT_PREP_STEP }],
      });
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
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
      await apiFetch('/api/v1/formulations', {
        method: 'POST',
        body: JSON.stringify({ action: 'add_category', ...newCat, department: activeWorld || newCat.department }),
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

  return (
    <div className="space-y-6">
      {!isDetailPage ? (
        <>
          <SectionHeader
            title={isAr ? 'محرك التركيبات الصناعية' : 'Industrial Formulation Engine'}
            subtitle={
              activeWorld
                ? isAr
                  ? `تركيبات ${WORLD_MAP[activeWorld].shortAr} — تغيير حجم الدفعة تلقائيًا، تحويل الكتلة والحجم بالكثافة، وإدارة الإصدارات`
                  : `${WORLD_MAP[activeWorld].shortEn} formulations — auto-scaling, density mass↔volume & version history`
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
                  <Icon3D name="plus" size="sm" glow={false} />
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

      {/* Quality Tier Filter Bar (VIP High / Medium / Commercial Economy) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border p-2.5 sm:px-3.5"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
          <Icon3D name="award" size="sm" glow={false} />
          <span>{isAr ? 'تصنيف درجة الجودة:' : 'Quality Tier:'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              {
                id: 'all' as const,
                label: isAr ? 'الكل' : 'All Tiers',
                count: tierCounts.all,
                grad: 'linear-gradient(135deg, #475569 0%, #1e293b 100%)',
                border: 'rgba(148,163,184,0.45)',
                icon: 'sparkles' as const,
              },
              {
                id: 'vip' as const,
                label: isAr ? 'عالية VIP' : 'VIP High',
                count: tierCounts.vip,
                grad: FORMULATION_QUALITY_TIERS.vip.badgeGradient,
                border: FORMULATION_QUALITY_TIERS.vip.borderHex,
                icon: 'award' as const,
              },
              {
                id: 'medium' as const,
                label: isAr ? 'متوسطة' : 'Medium',
                count: tierCounts.medium,
                grad: FORMULATION_QUALITY_TIERS.medium.badgeGradient,
                border: FORMULATION_QUALITY_TIERS.medium.borderHex,
                icon: 'star' as const,
              },
              {
                id: 'economy' as const,
                label: isAr ? 'شعبية تجارية' : 'Commercial',
                count: tierCounts.economy,
                grad: FORMULATION_QUALITY_TIERS.economy.badgeGradient,
                border: FORMULATION_QUALITY_TIERS.economy.borderHex,
                icon: 'layers' as const,
              },
            ]
          ).map((t) => {
            const active = qualityFilter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setQualityFilter(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition-all cursor-pointer ${
                  active ? 'text-white shadow-md scale-[1.02]' : 'hover:opacity-90'
                }`}
                style={
                  active
                    ? { background: t.grad, borderColor: t.border, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.32), 0 4px 12px -4px rgba(2,6,23,0.45)' }
                    : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                }
              >
                <Icon3D name={t.icon} size="xs" glow={false} />
                <span>{t.label}</span>
                <span
                  className="font-num inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-black"
                  style={
                    active
                      ? { background: 'rgba(0,0,0,0.28)', color: '#fff' }
                      : { background: 'var(--surface-pill)', color: 'var(--text-muted)' }
                  }
                >
                  {fmtNum(t.count, 0)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid View vs Table View */}
      {loading ? (
        <SkeletonGrid count={3} />
      ) : rows.length === 0 ? (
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
            {isAr ? 'لا توجد تركيبات مطابقة لدرجة الجودة أو البحث المحدد' : 'No formulations match the selected quality tier or search'}
          </div>
          {qualityFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setQualityFilter('all')}
              className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-1.5 text-xs font-bold mt-2"
            >
              {isAr ? 'عرض جميع الجودات' : 'Show all quality tiers'}
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {rows.map((f) => {
            const tierMeta = FORMULATION_QUALITY_TIERS[normalizeQualityTier(f.quality_tier)];
            return (
            <div
              key={f.id}
              className="group bravo-card bravo-card-interactive overflow-hidden flex flex-col"
              style={
                tierMeta.code === 'vip'
                  ? { borderColor: 'color-mix(in srgb, #f59e0b 48%, var(--border-subtle))' }
                  : undefined
              }
            >
              <div className="relative aspect-[11/6] w-full overflow-hidden border-b border-white/10 bg-[#06080d]">
                <FullFrameImage
                  src={f.image_url || '/images/hero-lab.png'}
                  alt={locale === 'ar' ? f.name_ar : f.name_en}
                  zoomable
                  className="h-full w-full"
                />
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-14 z-10"
                  style={{ background: 'linear-gradient(180deg, rgba(5,7,12,0.5) 0%, rgba(5,7,12,0) 100%)' }}
                />
                <div className="pointer-events-none absolute top-3 start-3 z-20 flex items-center gap-1.5">
                  <DeptBadge department={f.department} />
                  <span className="rounded-full bg-black/65 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-num font-bold text-white border border-white/20">
                    v{f.current_version}
                  </span>
                </div>
                <div className="pointer-events-none absolute top-3 end-3 z-20">
                  <StatusBadge status={f.status} />
                </div>
              </div>
              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-num text-amber-400 font-bold tracking-wide">{f.code}</span>
                    <QualityTierBadge tier={f.quality_tier} size="xs" />
                  </div>
                  <h3 className="text-base font-extrabold line-clamp-1 leading-snug">{locale === 'ar' ? f.name_ar : f.name_en}</h3>
                  <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>{f.description || '—'}</p>
                </div>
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
            );
          })}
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
            {
              key: 'quality',
              header: isAr ? 'درجة الجودة' : 'Quality Tier',
              align: 'center',
              sortValue: (r) => FORMULATION_QUALITY_TIERS[normalizeQualityTier(r.quality_tier)].rank,
              render: (r) => <QualityTierBadge tier={r.quality_tier} compact size="xs" />,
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
                  <Icon3D name="eye" size="sm" glow={false} /> فتح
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
                <BravoSelect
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
                </BravoSelect>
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
                    setVersionOpen(true);
                  }}
                  className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3.5 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Icon3D name="plus" size="sm" glow={false} />
                  <span>{isAr ? 'إصدار جديد' : 'New Version'}</span>
                </button>
                <button
                  type="button"
                  onClick={exportScaledCsv}
                  className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3.5 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Icon3D name="download" size="sm" glow={false} />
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
              {/* 1. Formula Identity Hero Card — Solid Opaque Elevation */}
              <div
                className="bravo-card relative overflow-hidden p-5 sm:p-6"
                style={{
                  background: 'linear-gradient(180deg, var(--bg-elevated) 0%, var(--bg-surface) 100%)',
                  borderColor: 'var(--border-medium)',
                  boxShadow: `0 12px 28px -18px rgba(2, 6, 23, 0.72), inset 0 3px 0 ${activeAccent}`,
                }}
              >

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="flex items-start gap-4 min-w-0">
                    <div
                      className="w-32 sm:w-44 aspect-[11/6] shrink-0 rounded-2xl overflow-hidden border-2 bg-[#06080d] shadow-lg"
                      style={{ borderColor: activeAccent }}
                    >
                      <ZoomableThumb
                        src={detFormula.image_url || detWorld?.img || '/images/hero-lab.png'}
                        alt={isAr ? detFormula.name_ar : detFormula.name_en}
                        className="h-full w-full"
                      />
                    </div>

                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <DeptBadge department={detFormula.department} />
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
                        <QualityTierBadge tier={detFormula.quality_tier} size="sm" />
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

                  {/* Quick Baseline Meta Strip — Solid Opaque Slate-Surface */}
                  <div
                    className="grid grid-cols-3 rounded-2xl border overflow-hidden shrink-0 lg:min-w-[290px]"
                    style={{
                      background: 'var(--bg-surface)',
                      borderColor: 'var(--border-medium)',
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
                      style={{ borderInlineStart: '1px solid var(--border-subtle)' }}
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
                      style={{ borderInlineStart: '1px solid var(--border-subtle)' }}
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

                {/* Live Quality Tier Classification Strip (VIP / Medium / Commercial Economy) */}
                {(() => {
                  const curTier = normalizeQualityTier(detFormula.quality_tier);
                  const curMeta = FORMULATION_QUALITY_TIERS[curTier];
                  return (
                    <div
                      className="mt-4 pt-3.5 border-t flex flex-col md:flex-row md:items-center justify-between gap-3"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                        <span
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-white shadow-sm"
                          style={{ background: curMeta.badgeGradient, borderColor: curMeta.borderHex }}
                        >
                          <Icon3D
                            name={curTier === 'vip' ? 'award' : curTier === 'medium' ? 'star' : 'layers'}
                            size="sm"
                            glow={false}
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                            <span>{isAr ? `درجة جودة التركيبة: ${curMeta.labelAr}` : `Quality Tier: ${curMeta.labelEn}`}</span>
                            <span
                              className="font-num rounded-full px-2 py-0.5 text-[10px] font-bold border"
                              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                            >
                              {isAr ? `هامش ربح مقترح: ${curMeta.targetMarginHint}` : `Suggested margin: ${curMeta.targetMarginHint}`}
                            </span>
                          </div>
                          <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {isAr ? curMeta.taglineAr : curMeta.taglineEn}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 no-print">
                        {FORMULATION_QUALITY_TIER_LIST.map((tm) => {
                          const isCur = tm.code === curTier;
                          return (
                            <button
                              key={tm.code}
                              type="button"
                              disabled={qualitySaving || isCur}
                              onClick={() => void changeFormulaQualityTier(detFormula.id, tm.code)}
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-all ${
                                isCur ? 'text-white shadow-sm cursor-default' : 'cursor-pointer hover:opacity-90 disabled:opacity-50'
                              }`}
                              style={
                                isCur
                                  ? { background: tm.badgeGradient, borderColor: tm.borderHex }
                                  : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                              }
                            >
                              <Icon3D
                                name={tm.code === 'vip' ? 'award' : tm.code === 'medium' ? 'star' : 'layers'}
                                size="xs"
                                glow={false}
                              />
                              <span>{isAr ? tm.shortAr : tm.shortEn}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* 2. Full-Width Interactive Auto-Scaling Engine */}
              <div
                className="bravo-card p-5 space-y-4 no-print"
                style={{ borderColor: 'var(--border-medium)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 shadow-sm"
                      style={{
                        background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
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

              {/* 3. Four Solid Full-Color Executive Batch Summary KPI Cards with Studio Glow */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div
                  className="group relative overflow-hidden rounded-2xl border p-4 sm:p-5 space-y-2.5 text-white transition-all duration-200 hover:-translate-y-0.5 hover:brightness-[1.04]"
                  style={{
                    background:
                      detWorld?.id === 'detergents'
                        ? 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 52%, #075985 100%)'
                        : detWorld?.id === 'perfumes'
                          ? 'linear-gradient(135deg, #c2831a 0%, #925d0b 52%, #6b3f06 100%)'
                          : 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 52%, #4c1d95 100%)',
                    borderColor:
                      detWorld?.id === 'detergents'
                        ? '#7dd3fc'
                        : detWorld?.id === 'perfumes'
                          ? '#fde68a'
                          : '#c4b5fd',
                    boxShadow:
                      detWorld?.id === 'detergents'
                        ? '0 18px 36px -16px rgba(14, 165, 233, 0.58), 0 4px 12px -4px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                        : detWorld?.id === 'perfumes'
                          ? '0 18px 36px -16px rgba(217, 155, 38, 0.55), 0 4px 12px -4px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                          : '0 18px 36px -16px rgba(139, 92, 246, 0.58), 0 4px 12px -4px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
                  }}
                >
                  <span aria-hidden="true" className="pointer-events-none absolute -top-10 -end-10 h-28 w-28 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-125" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white/95">
                      {isAr ? 'الوزن المستهدف' : 'Target Weight'}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/20 border border-white/20">
                      <Icon3D name="scale" className="h-5 w-5" glow={false} />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-num text-2xl sm:text-[26px] font-black tracking-tight text-white">
                      {fmtNum(detScaled.targetWeightKg, 2)}
                    </span>
                    <span className="text-xs font-bold text-white/90">
                      {isAr ? 'كجم' : 'kg'}
                    </span>
                  </div>
                  <div className="text-[11.5px] font-semibold pt-2 border-t border-white/25 flex items-center justify-between text-white/90">
                    <span>{isAr ? 'بالجرام' : 'In grams'}</span>
                    <span className="font-bold text-white">
                      <span className="font-num">{fmtNum(detScaled.targetWeightGrams, 0)}</span> {isAr ? 'جم' : 'g'}
                    </span>
                  </div>
                </div>

                <div
                  className="group relative overflow-hidden rounded-2xl border p-4 sm:p-5 space-y-2.5 text-white transition-all duration-200 hover:-translate-y-0.5 hover:brightness-[1.04]"
                  style={{
                    background: 'linear-gradient(135deg, #0d9488 0%, #0f766e 52%, #115e59 100%)',
                    borderColor: '#5eead4',
                    boxShadow: '0 18px 36px -16px rgba(20, 184, 166, 0.56), 0 4px 12px -4px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
                  }}
                >
                  <span aria-hidden="true" className="pointer-events-none absolute -top-10 -end-10 h-28 w-28 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-125" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white/95">
                      {isAr ? 'الحجم المحسوب' : 'Calculated Volume'}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/20 border border-white/20">
                      <Icon3D name="inventory" className="h-5 w-5" glow={false} />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-num text-2xl sm:text-[26px] font-black tracking-tight text-white">
                      {detScaled.targetVolumeLiters ? fmtNum(detScaled.targetVolumeLiters, 2) : '—'}
                    </span>
                    {detScaled.targetVolumeLiters && (
                      <span className="text-xs font-bold text-white/90">
                        {isAr ? 'لتر' : 'L'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11.5px] font-semibold pt-2 border-t border-white/25 flex items-center justify-between text-white/90">
                    <span>{isAr ? 'كثافة التركيبة' : 'Formula density'}</span>
                    <span className="font-num font-bold text-white" dir="ltr">
                      {detScaled.formulaDensityGPerMl ? `${Number(detScaled.formulaDensityGPerMl).toFixed(3)} g/ml` : isAr ? 'غير محددة' : 'N/A'}
                    </span>
                  </div>
                </div>

                <div
                  className="group relative overflow-hidden rounded-2xl border p-4 sm:p-5 space-y-2.5 text-white transition-all duration-200 hover:-translate-y-0.5 hover:brightness-[1.04]"
                  style={{
                    background:
                      detWorld?.id === 'perfumes'
                        ? 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 52%, #1e3a8a 100%)'
                        : 'linear-gradient(135deg, #d97706 0%, #b45309 52%, #78350f 100%)',
                    borderColor: detWorld?.id === 'perfumes' ? '#93c5fd' : '#fcd34d',
                    boxShadow:
                      detWorld?.id === 'perfumes'
                        ? '0 18px 36px -16px rgba(59, 130, 246, 0.56), 0 4px 12px -4px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                        : '0 18px 36px -16px rgba(245, 158, 11, 0.54), 0 4px 12px -4px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
                  }}
                >
                  <span aria-hidden="true" className="pointer-events-none absolute -top-10 -end-10 h-28 w-28 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-125" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white/95">
                      {isAr ? 'إجمالي تكلفة الدفعة' : 'Total Batch Cost'}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/20 border border-white/20">
                      <Icon3D name="costing" className="h-5 w-5" glow={false} />
                    </span>
                  </div>
                  <div className="font-num text-2xl sm:text-[26px] font-black tracking-tight text-white truncate">
                    {fmtMoney(detScaled.totalIngredientCost)}
                  </div>
                  <div className="text-[11.5px] font-semibold pt-2 border-t border-white/25 flex items-center justify-between text-white/90">
                    <span>{isAr ? 'مجموع النسب' : 'Total ratio'}</span>
                    <span className="font-num font-extrabold text-white bg-black/20 border border-white/20 rounded-full px-2 py-0.5 text-[10.5px]">
                      {fmtNum(detScaled.totalPercentage, 2)}%
                    </span>
                  </div>
                </div>

                <div
                  className="group relative overflow-hidden rounded-2xl border p-4 sm:p-5 space-y-2.5 text-white transition-all duration-200 hover:-translate-y-0.5 hover:brightness-[1.04]"
                  style={{
                    background: 'linear-gradient(135deg, #059669 0%, #047857 52%, #065f46 100%)',
                    borderColor: '#6ee7b7',
                    boxShadow: '0 18px 36px -16px rgba(16, 185, 129, 0.58), 0 4px 12px -4px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
                  }}
                >
                  <span aria-hidden="true" className="pointer-events-none absolute -top-10 -end-10 h-28 w-28 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-125" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white/95">
                      {isAr ? 'تكلفة الكيلو' : 'Cost per kg'}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/20 border border-white/20">
                      <Icon3D name="profit" className="h-5 w-5" glow={false} />
                    </span>
                  </div>
                  <div className="font-num text-2xl sm:text-[26px] font-black tracking-tight text-white truncate">
                    {fmtMoney(detScaled.costPerKg)}
                  </div>
                  <div className="text-[11.5px] font-semibold pt-2 border-t border-white/25 flex items-center justify-between text-white/90">
                    <span>{isAr ? 'تكلفة اللتر' : 'Cost per liter'}</span>
                    <span className="font-num font-bold text-white">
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
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs"
                            style={{ background: ps.bg }}
                          >
                            <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-white" />
                            <span>{isAr ? `الطور ${ph}` : `Phase ${ph}`}</span>
                            <span className="opacity-65">·</span>
                            <span className="font-num text-[10.5px]">{fmtNum(phaseSum, 1)}%</span>
                          </span>
                        );
                      })}
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs"
                        style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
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
                                className="inline-flex h-5 items-center justify-center rounded-md border border-white/15 px-1.5 text-[10px] font-extrabold text-white"
                                style={{ background: ps.bg }}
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
                            className="rounded-xl border border-white/20 px-2.5 py-2 text-white shadow-xs"
                            style={{
                              background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                            }}
                          >
                            <div className="text-[10px] font-bold text-white/90">
                              {isAr ? 'بالكيلو' : 'Kilograms'}
                            </div>
                            <div className="mt-0.5 font-black text-white">
                              <span className="font-num">{fmtNum(ing.qtyKg, 3)}</span>
                              <span className="text-[10px] font-bold text-white/90 ms-1">{isAr ? 'كجم' : 'kg'}</span>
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

                  {/* Mobile Grand Total Card — Solid Full-Color Gradient */}
                  <div
                    className="rounded-2xl border border-white/20 p-4 space-y-2.5 text-white shadow-md"
                    style={{
                      background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 62%, #020617) 100%)`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold text-white">{isAr ? 'الإجمالي الكلي للتشغيلة' : 'Total Batch Sum'}</div>
                        <div className="text-[11px] text-white/85">
                          <span className="font-num font-bold text-white">{detScaled.ingredients.length}</span>{' '}
                          {isAr ? 'مواد' : 'items'} · <span className="font-num font-bold text-white">{uniquePhases.length}</span>{' '}
                          {isAr ? 'أطوار' : 'phases'}
                        </div>
                      </div>
                      <span className="font-num text-xs font-black text-white rounded-full bg-black/25 border border-white/25 px-2.5 py-0.5">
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
                                className="font-num inline-flex h-7 min-w-[2.1rem] items-center justify-center rounded-lg border border-white/15 px-2 text-xs font-black tracking-wide text-white shadow-xs"
                                style={{
                                  background: ps.bg,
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
                              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                                <span className="bravo-code-chip" dir="ltr">{ing.itemCode}</span>
                                {ing.notes ? (
                                  <span className="text-[11px] truncate max-w-[240px]" style={{ color: 'var(--text-muted)' }}>
                                    {ing.notes}
                                  </span>
                                ) : null}
                              </div>
                            </td>

                            {/* Percentage + Proportional Bar */}
                            <td className="text-center whitespace-nowrap">
                              <div className="font-num text-[13px] font-extrabold" style={{ color: ps.color }}>
                                {fmtNum(ing.percentage, 2)}%
                              </div>
                              <div
                                className="mx-auto mt-1.5 h-1.5 w-20 rounded-full overflow-hidden"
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
                                className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white ms-1.5 shadow-xs"
                                style={{
                                  background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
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
                            <td className="text-center whitespace-nowrap">
                              <div className="font-num text-[13.5px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                                {fmtMoney(ing.lineCost)}
                              </div>
                              <div className="mt-1 flex items-center justify-center gap-1.5 text-[10.5px]">
                                <span style={{ color: isMajorCost ? '#fbbf24' : 'var(--text-muted)' }}>
                                  <span className="font-num font-bold">{costShareLabel}</span>{' '}
                                  <span>{isAr ? 'من التكلفة' : 'of cost'}</span>
                                </span>
                              </div>
                              <div
                                className="mx-auto mt-1 h-1 w-20 rounded-full overflow-hidden"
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
                        <td colSpan={3} className="text-center">
                          <div className="flex flex-wrap items-center justify-center gap-2">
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

              {/* 5. Preparation Timeline (SOP) & Safety / Equipment / Quality Specs */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Preparation Steps Timeline — Unified Shell */}
                <div
                  className="bravo-table-shell xl:col-span-7"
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
                            background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #075985 100%)',
                          }}
                        >
                          <Icon3D name="clock" size="sm" glow={false} />
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold truncate text-white/90">
                              {isAr ? 'إجمالي الزمن' : 'Total Time'}
                            </div>
                            <div className="text-xs sm:text-[13px] font-black text-white">
                              <span className="font-num">{fmtNum(totalMixMinutes, 0)}</span>{' '}
                              <span className="text-[10.5px] font-bold text-white/90">{isAr ? 'دقيقة' : 'min'}</span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="rounded-xl border border-violet-400/60 px-3 py-2.5 flex items-center gap-2.5 text-white shadow-sm"
                          style={{
                            background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 55%, #4c1d95 100%)',
                          }}
                        >
                          <Icon3D name="gauge" size="sm" glow={false} />
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold truncate text-white/90">
                              {isAr ? 'أقصى سرعة' : 'Peak Speed'}
                            </div>
                            <div className="text-xs sm:text-[13px] font-black text-white">
                              <span className="font-num">{fmtNum(maxStepRpm, 0)}</span>{' '}
                              <span className="font-num text-[10px] font-bold text-white/90">RPM</span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="rounded-xl border border-amber-400/60 px-3 py-2.5 flex items-center gap-2.5 text-white shadow-sm"
                          style={{
                            background: 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #78350f 100%)',
                          }}
                        >
                          <Icon3D name="thermometer" size="sm" glow={false} />
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold truncate text-white/90">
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
                                      className="text-[12px] font-extrabold leading-snug truncate text-white"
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

                {/* Right Column: Safety (GMP) + Equipment Checklist + Final QC Table */}
                <div className="xl:col-span-5 space-y-5">
                  {/* Safety Precautions (GMP) — Bold Solid Gradient Header */}
                  <div
                    className="bravo-table-shell"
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
              </div>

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
                      className="bravo-btn rounded-xl border border-white/20 h-9 px-3.5 text-xs font-extrabold inline-flex items-center gap-1.5 text-white shadow-sm"
                      style={{
                        background: `linear-gradient(135deg, ${activeAccent} 0%, color-mix(in srgb, ${activeAccent} 68%, #020617) 100%)`,
                      }}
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
          )}
        </div>
      )}

      {/* Create New Formulation Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={locale === 'ar' ? 'إنشاء تركيبة صناعية جديدة' : 'Create New Formulation'}
        subtitle={locale === 'ar' ? 'إدخال المعادلة (100.00%) وطريقة التحضير (خطوات SOP) والسلامة والمواصفات' : 'Define a balanced 100.00% formula, SOP preparation steps, safety & specs'}
        icon={<Icon3D name="formulations" className="h-5 w-5" glow={false} />}
        accent="#7c3aed"
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleCreateFormula} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">الكود</label>
              <input required value={newF.code} onChange={(e) => setNewF({ ...newF, code: e.target.value })} placeholder="FM-DET-105" dir="ltr" className="bravo-input w-full px-3 py-2" />
            </div>
            <div>
              <label className="font-bold block mb-1">القسم الرئيسي</label>
              {activeWorld ? (
                <div
                  className="w-full px-3 py-2 rounded-xl text-[11px] font-extrabold text-white flex items-center gap-2 border border-white/20"
                  style={{ background: DEPT_BADGE_META[activeWorld].bg }}
                >
                  <Icon3D name="shield" size="sm" glow={false} />
                  <span className="truncate">{isAr ? DEPT_BADGE_META[activeWorld].ar : DEPT_BADGE_META[activeWorld].en}</span>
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
              <label className="font-bold block mb-1">التصنيف الفرعي</label>
              <BravoSelect value={newF.subcategory} onChange={(e) => setNewF({ ...newF, subcategory: e.target.value })} className="bravo-input w-full px-3 py-2">
                {categories.filter((c) => c.department === (activeWorld || newF.department)).map((c) => (
                  <option key={c.code} value={c.code}>{c.name_ar}</option>
                ))}
              </BravoSelect>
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

          {/* 3-Card Quality Tier Selector (VIP High / Medium / Commercial Economy) */}
          <div className="space-y-1.5">
            <label className="font-bold block">
              {isAr ? 'درجة جودة التركيبة (التصنيف التجاري)' : 'Formulation Quality Tier'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {FORMULATION_QUALITY_TIER_LIST.map((tm) => {
                const selected = newF.qualityTier === tm.code;
                return (
                  <button
                    key={tm.code}
                    type="button"
                    onClick={() => setNewF({ ...newF, qualityTier: tm.code })}
                    className={`rounded-2xl border p-3 text-start transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                      selected ? 'text-white shadow-md scale-[1.01]' : 'hover:opacity-95'
                    }`}
                    style={
                      selected
                        ? {
                            background: tm.badgeGradient,
                            borderColor: tm.borderHex,
                            boxShadow: `0 10px 22px -12px ${tm.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.32)`,
                          }
                        : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-xs">
                        <Icon3D
                          name={tm.code === 'vip' ? 'award' : tm.code === 'medium' ? 'star' : 'layers'}
                          size="sm"
                          glow={false}
                        />
                        {isAr ? tm.labelAr : tm.labelEn}
                      </span>
                      {selected && (
                        <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[9px] font-black text-white">✓</span>
                      )}
                    </div>
                    <p
                      className="text-[10.5px] leading-snug"
                      style={{ color: selected ? 'rgba(255,255,255,0.88)' : 'var(--text-muted)' }}
                    >
                      {isAr ? tm.taglineAr : tm.taglineEn}
                    </p>
                    <div
                      className="text-[9.5px] font-num font-bold pt-0.5"
                      style={{ color: selected ? '#fef3c7' : tm.badgeHex }}
                    >
                      {isAr ? `هامش مستهدف: ${tm.targetMarginHint}` : `Target margin: ${tm.targetMarginHint}`}
                    </div>
                  </button>
                );
              })}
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
          <div className="bravo-table-shell">
            <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-xs">جدول المكونات (يجب أن يكون المجموع 100%)</span>
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 font-num text-[11px] font-extrabold text-white border border-white/20"
                  style={{
                    background:
                      Math.abs(totalPct - 100) <= 0.01
                        ? 'linear-gradient(135deg, #059669, #047857)'
                        : 'linear-gradient(135deg, #e11d48, #9f1239)',
                  }}
                >
                  المجموع: {totalPct.toFixed(2)}%
                </span>
                <button
                  type="button"
                  onClick={() => setNewF({ ...newF, ingredients: [...newF.ingredients, { itemId: rawItems[0]?.id || '', additionOrder: newF.ingredients.length + 1, phase: 'B', percentage: String(Math.max(0, Number((100 - totalPct).toFixed(2)))), notes: '' }] })}
                  className="bravo-btn rounded-lg px-2.5 py-1 text-[11px] font-extrabold text-white border border-white/20"
                  style={{ background: 'linear-gradient(135deg, #2563eb, #1d4ed8)' }}
                >
                  + إضافة مكون
                </button>
              </div>
            </div>
            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="w-9 text-center">#</th>
                    <th className="text-start min-w-[190px]">المادة الخام</th>
                    <th className="text-center w-16">الطور</th>
                    <th className="text-center w-28">النسبة %</th>
                    <th className="text-start min-w-[140px]">ملاحظة الإضافة</th>
                    <th className="w-11 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody>
                  {newF.ingredients.map((ing, idx) => (
                    <tr key={idx}>
                      <td className="text-center font-num text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td>
                        <BravoSelect
                          value={ing.itemId}
                          onChange={(e) => {
                            const arr = [...newF.ingredients];
                            arr[idx].itemId = e.target.value;
                            setNewF({ ...newF, ingredients: arr });
                          }}
                          className="bravo-input bravo-input-cell w-full"
                        >
                          {rawItems.map((r) => (
                            <option key={r.id} value={r.id}>{r.code} — {r.name_ar}</option>
                          ))}
                        </BravoSelect>
                      </td>
                      <td>
                        <input
                          value={ing.phase}
                          onChange={(e) => {
                            const arr = [...newF.ingredients];
                            arr[idx].phase = e.target.value;
                            setNewF({ ...newF, ingredients: arr });
                          }}
                          className="bravo-input bravo-input-cell w-full text-center font-extrabold"
                          placeholder="A"
                        />
                      </td>
                      <td>
                        <div className="bravo-input-group bravo-input-group-sm">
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
                            className="bravo-input-bare font-num text-center"
                            placeholder="0"
                          />
                          <span className="bravo-input-unit">%</span>
                        </div>
                      </td>
                      <td>
                        <input
                          value={ing.notes}
                          onChange={(e) => {
                            const arr = [...newF.ingredients];
                            arr[idx].notes = e.target.value;
                            setNewF({ ...newF, ingredients: arr });
                          }}
                          className="bravo-input bravo-input-cell w-full text-xs"
                          placeholder={isAr ? 'مثال: يضاف ببطء...' : 'e.g. add slowly...'}
                        />
                      </td>
                      <td className="text-center">
                        <button
                          type="button"
                          disabled={newF.ingredients.length <= 1}
                          onClick={() => newF.ingredients.length > 1 && setNewF({ ...newF, ingredients: newF.ingredients.filter((_, i) => i !== idx) })}
                          className="bravo-btn inline-flex h-7 w-7 items-center justify-center rounded-lg text-white border border-white/15 disabled:opacity-35"
                          style={{ background: 'linear-gradient(135deg, #e11d48, #9f1239)' }}
                        >
                          <Icon3D name="trash" size="sm" glow={false} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Preparation Steps Builder (SOP) */}
          <PrepStepsEditor
            steps={newF.steps}
            onChange={(nextSteps) => setNewF({ ...newF, steps: nextSteps })}
            isAr={isAr}
            department={activeWorld || newF.department}
          />

          {/* Safety, Equipment & Quality Specs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold mb-1 flex items-center gap-1">
                <Icon3D name="shield" size="sm" glow={false} />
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
              <label className="font-bold mb-1 flex items-center gap-1">
                <Icon3D name="wrench" size="sm" glow={false} />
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
              <label className="font-bold mb-1 flex items-center gap-1">
                <Icon3D name="check" size="sm" glow={false} />
                <span>{isAr ? 'المواصفات النهائية (QC)' : 'Final Specifications'}</span>
              </label>
              <textarea
                rows={2}
                value={newF.finalSpecs}
                onChange={(e) => setNewF({ ...newF, finalSpecs: e.target.value })}
                className="bravo-input w-full px-3 py-2"
                placeholder={isAr ? 'pH متعادل، لزوجة، مظهر...' : 'Target pH, viscosity, clarity...'}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">{isAr ? 'وصف المنتج والاستخدام' : 'Description'}</label>
              <textarea value={newF.description} onChange={(e) => setNewF({ ...newF, description: e.target.value })} rows={2} className="bravo-input w-full px-3 py-2" placeholder={isAr ? 'وصف مختصر للتركيبة واستخدامها...' : 'Short formula overview...'} />
            </div>
            <div>
              <label className="font-bold block mb-1">{isAr ? 'ملاحظات معملية إضافية' : 'Lab Notes'}</label>
              <textarea value={newF.notes} onChange={(e) => setNewF({ ...newF, notes: e.target.value })} rows={2} className="bravo-input w-full px-3 py-2" placeholder={isAr ? 'ملاحظات التخزين أو التعتيق أو الثبات...' : 'Storage, maceration or stability notes...'} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="bravo-btn rounded-xl border px-4 py-2 font-bold" style={{ borderColor: 'var(--border-subtle)' }}>إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">حفظ واعتماد التركيبة</button>
          </div>
        </form>
      </Modal>

      {/* New Version Modal */}
      <Modal
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        title="إنشاء واعتماد إصدار جديد للتركيبة"
        subtitle="يحفظ سجل الإصدارات السابقة دون تعديل التشغيلات التاريخية — يشمل النسب وطريقة التحضير"
        icon={<Icon3D name="layers" className="h-5 w-5" glow={false} />}
        accent="#7c3aed"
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
                className="inline-flex items-center rounded-full px-2.5 py-0.5 font-num text-[11px] font-extrabold text-white border border-white/20"
                style={{
                  background:
                    Math.abs(verIngs.reduce((a, b) => a + Number(b.percentage || 0), 0) - 100) <= 0.01
                      ? 'linear-gradient(135deg, #059669, #047857)'
                      : 'linear-gradient(135deg, #d97706, #b45309)',
                }}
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

      {/* Custom Subcategory Modal */}
      <Modal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        title="إضافة تصنيف فرعي جديد"
        subtitle="تنظيم التركيبات داخل أحد الأقسام الصناعية الثلاثة"
        icon={<Icon3D name="grid" className="h-5 w-5" glow={false} />}
        accent="#0d9488"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddCategory} className="space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">القسم الرئيسي</label>
            {activeWorld ? (
              <div
                className="w-full px-3 py-2 rounded-xl text-[11px] font-extrabold text-white flex items-center gap-2 border border-white/20"
                style={{ background: DEPT_BADGE_META[activeWorld].bg }}
              >
                <Icon3D name="shield" size="sm" glow={false} />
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
