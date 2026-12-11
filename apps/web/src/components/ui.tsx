'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Loader2,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useApp } from './AppContext';
import { matchesDigitAgnostic } from '@/lib/numeral-engine';

/** Normalize Arabic letters (alef/teh/yaa/diacritics) for forgiving instant search */
function normalizeArabicSearchText(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}

/** Digit-agnostic + Arabic-normalized instant search matcher exported for ALL views */
export function matchesSmartSearch(haystack: unknown, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  if (haystack === null || haystack === undefined) return false;
  const text = String(haystack);
  if (!text) return false;
  if (matchesDigitAgnostic(text, q)) return true;
  return matchesDigitAgnostic(normalizeArabicSearchText(text), normalizeArabicSearchText(q));
}

export function matchesAnyField(fields: unknown[], query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  return fields.some((f) => matchesSmartSearch(f, q));
}
import { FORMULATION_QUALITY_TIERS, normalizeQualityTier, type FormulationQualityTier } from '@bravo/core/client';
import { assetUrl } from '@/lib/static-preview';
import { Icon3D, type Icon3DName } from './Icons3D';
import { WORLD_MAP } from '@/lib/worlds';
import { getSectionTheme } from '@/lib/section-themes';
import { buildGenericTableBundle, deptLabel, statusInfo } from '@/lib/document-templates';
import { downloadCsvFile, downloadXlsxFile } from '@/lib/print-engine';
import {
  formatUsdPegLabel,
  getCurrencyCoinLabel,
  getCurrencyName,
  getCurrencyShortLabel,
  getCurrencyVisual,
} from '@/lib/currency-meta';

/**
 * Bespoke geometric BRAVO Atelier monogram (hexagonal crystal flacon & precision axis).
 */
export function BravoLogo({ className = 'h-6 w-6' }: { className?: string }) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={`bravo-icon-3d shrink-0 ${className}`}
      style={{ filter: 'drop-shadow(0 5px 10px rgba(245,158,11,0.38))' }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="48%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={`${gradId}-bg`} x1="6" y1="3" x2="30" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="55%" stopColor="#1e1b4b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id={`${gradId}-hi`} x1="18" y1="2" x2="18" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M18 3.5L31 11V27L18 34.5L5 27V11L18 3.5Z" fill="#78350f" fillOpacity="0.65" />
      <path d="M18 2L31 9.5V25.5L18 33L5 25.5V9.5L18 2Z" fill={`url(#${gradId}-bg)`} stroke={`url(#${gradId})`} strokeWidth="2.1" />
      <path d="M18 3.2L29.6 10V17.5L18 14L6.4 17.5V10L18 3.2Z" fill={`url(#${gradId}-hi)`} />
      <path d="M18 6.8L26.6 11.8V23.2L18 28.2L9.4 23.2V11.8L18 6.8Z" stroke={`url(#${gradId})`} strokeOpacity="0.48" strokeWidth="1" />
      <path
        d="M14.3 11.2H20.1C22.2 11.2 23.4 12.3 23.4 14.1C23.4 15.4 22.6 16.3 21.3 16.7C23 17.1 24 18.2 24 19.9C24 22 22.4 23.4 20 23.4H14.3V11.2ZM17 15.8H19.6C20.4 15.8 20.9 15.3 20.9 14.5C20.9 13.8 20.4 13.3 19.6 13.3H17V15.8ZM17 21.2H19.8C20.8 21.2 21.4 20.7 21.4 19.7C21.4 18.9 20.8 18.4 19.8 18.4H17V21.2Z"
        fill={`url(#${gradId})`}
      />
      <circle cx="26.5" cy="9.5" r="1.4" fill="#fef08a" />
    </svg>
  );
}

/**
 * 60fps pointer-tracking radial spotlight surface.
 */
export function SpotlightCard({
  children,
  className = '',
  spotColor,
  onClick,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  spotColor?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rafRef = useRef(0);
  const posRef = useRef<{ x: number; y: number } | null>(null);
  const rectRef = useRef<{ left: number; top: number; ts: number } | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    posRef.current = { x: e.clientX, y: e.clientY };
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = ref.current;
      const pt = posRef.current;
      if (!el || !pt) return;
      const now = performance.now();
      let cached = rectRef.current;
      if (!cached || now - cached.ts > 260) {
        const r = el.getBoundingClientRect();
        cached = { left: r.left, top: r.top, ts: now };
        rectRef.current = cached;
      }
      el.style.setProperty('--mx', `${Math.round(pt.x - cached.left)}px`);
      el.style.setProperty('--my', `${Math.round(pt.y - cached.top)}px`);
    });
  };

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onClick={onClick}
      className={`bravo-card bravo-spotlight ${className}`}
      style={{
        ...style,
        ...(spotColor ? ({ '--spot-color': spotColor } as React.CSSProperties) : undefined),
      }}
    >
      {children}
    </div>
  );
}

/**
 * Crisp inline SVG area sparkline for executive KPI tiles.
 */
export function MiniSparkline({
  points,
  color,
  height = 30,
}: {
  points: number[];
  color: string;
  height?: number;
}) {
  const uid = useId();
  if (points.length < 2) return null;
  const w = 100;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * w;
    const y = height - 4 - ((p - min) / span) * (height - 9);
    return [x, y] as const;
  });

  // Smooth cubic bezier curve
  let line = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const [x0, y0] = coords[i - 1];
    const [x1, y1] = coords[i];
    const cx = ((x0 + x1) / 2).toFixed(1);
    line += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  const area = `${line} L ${w} ${height} L 0 ${height} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      preserveAspectRatio="none"
      className="w-full overflow-visible"
      style={{ height }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${uid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="2.6" fill={color} />
    </svg>
  );
}

/**
 * Reusable Framer Motion animated segmented tab bar.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  options,
  value,
  onChange,
  layoutGroup,
  layoutId,
  size = 'md',
  ariaLabel,
  noWrap = true,
  className = '',
}: {
  tabs?: { id: T; label: string; icon?: React.ReactNode; badge?: string | number; count?: string | number; color?: string }[];
  options?: { id: T; label: string; icon?: React.ReactNode; badge?: string | number; count?: string | number; color?: string }[];
  value: T;
  onChange: (id: T) => void;
  layoutGroup?: string;
  layoutId?: string;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  noWrap?: boolean;
  className?: string;
}) {
  const autoId = useId();
  const group = layoutId || layoutGroup || autoId;
  const list = options || tabs || [];
  const padClass = size === 'sm' ? 'min-h-[36px] px-3 py-1.5 text-[11.5px]' : 'min-h-[42px] px-3.5 py-2 text-[12.5px]';

  return (
    <div
      role={ariaLabel ? 'group' : undefined}
      aria-label={ariaLabel}
      className={`bravo-seg-track-3d bravo-tabs-row inline-flex max-w-full items-center gap-0 ${noWrap ? 'flex-nowrap overflow-x-auto' : 'flex-wrap'} ${className}`}
    >
      {list.map((tab) => {
        const active = tab.id === value;
        const badgeVal = tab.badge ?? tab.count;
        const activeColor = 'var(--accent)'; // Keep all tab accents aligned with the active section.
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active}
            aria-label={`${tab.label}${badgeVal !== undefined ? ` (${badgeVal})` : ''}`}
            onClick={() => onChange(tab.id)}
            className={`relative inline-flex items-center justify-center gap-1.5 ${padClass} font-extrabold transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-bright)] ${
              noWrap ? 'shrink-0 whitespace-nowrap' : ''
            }`}
            style={{ color: active ? activeColor : 'var(--text-secondary)', borderBottomColor: active ? activeColor : 'transparent' }}
          >
            {active && (
              <motion.span
                layoutId={`seg-${group}`}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                aria-hidden="true"
                className="bravo-seg-indicator absolute inset-x-2 bottom-[-1px] h-0.5 rounded-full"
                style={{ background: activeColor }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.icon}
              <span>{tab.label}</span>
              {badgeVal !== undefined && (
                <span
                  className="font-num min-w-[20px] text-center ms-0.5 rounded-full border px-1.5 py-[2px] text-[10px] leading-none font-black"
                  style={{
                    background: active ? `color-mix(in srgb, ${activeColor} 14%, var(--bg-elevated))` : 'var(--surface-pill)',
                    borderColor: active ? `color-mix(in srgb, ${activeColor} 50%, var(--border-medium))` : 'var(--border-medium)',
                    color: active ? activeColor : 'var(--text-primary)',
                  }}
                >
                  {badgeVal}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  kicker,
  accentVar,
  icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  kicker?: string;
  accentVar?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const { activeWorld, activeSection, sectionTheming } = useApp();
  const isGlobalSys = ['control_plane', 'sync_center', 'update_center', 'settings'].includes(activeSection);
  const wCfg = activeWorld && !isGlobalSys ? WORLD_MAP[activeWorld] : null;
  const secTheme = getSectionTheme(activeSection, activeWorld);
  const useSec = Boolean(sectionTheming);
  const color = useSec ? secTheme.accent : accentVar || wCfg?.hex || 'var(--accent)';
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="group relative mb-4 sm:mb-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 pb-3.5 sm:pb-4 border-b min-w-0 max-w-full"
      style={{
        borderColor: useSec
          ? `color-mix(in srgb, ${secTheme.accent} 34%, var(--border-subtle))`
          : 'var(--border-subtle)',
      }}
    >
      {useSec && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-[1.5px] h-[3px] rounded-full"
          style={{
            background: `linear-gradient(90deg, ${secTheme.deep} 0%, ${secTheme.accent} 24%, ${secTheme.bright} 50%, ${secTheme.accent} 76%, ${secTheme.deep} 100%)`,
          }}
        />
      )}
      <div className="flex items-center gap-3 sm:gap-3.5 min-w-[min(100%,250px)] flex-1">
        {icon && (
          <div
            className="bravo-icon-tile-3d h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-xl sm:rounded-2xl text-white transition-transform duration-150 group-hover:scale-[1.03]"
            style={
              useSec
                ? {
                    background: secTheme.gradient,
                    borderColor: 'rgba(255,255,255,0.32)',
                    boxShadow: `0 8px 18px -8px ${secTheme.glow}, inset 0 1px 0 rgba(255,255,255,0.4)`,
                  }
                : {
                    background: solidGradientFor(color).bg,
                    borderColor: solidGradientFor(color).border,
                    boxShadow: `0 8px 18px -8px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.36)`,
                  }
            }
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          {kicker && (
            <div
              className="inline-flex items-center gap-1.5 text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-[0.1em] opacity-85"
              style={{ color }}
            >
              {kicker}
            </div>
          )}
          <h1 className="text-base sm:text-lg lg:text-xl font-black tracking-tight leading-snug">
            {title}
          </h1>
          {subtitle && (
            <p
              className="text-[11px] sm:text-xs font-medium leading-relaxed max-w-2xl mt-0.5"
              style={{ color: 'var(--text-muted)' }}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full justify-start no-print">
          {actions}
        </div>
      )}
    </motion.div>
  );
}

export function solidGradientFor(accent?: string): { bg: string; border: string; badgeBg: string; shadow: string } {
  const key = (accent || '').trim().toLowerCase();
  const map: Record<string, [string, string, string]> = {
    '#38bdf8': ['#0284c7', '#0369a1', '#075985'],
    '#0284c7': ['#0ea5e9', '#0284c7', '#075985'],
    '#0ea5e9': ['#0284c7', '#0369a1', '#075985'],
    '#2563eb': ['#2563eb', '#1d4ed8', '#1e3a8a'],
    '#3b82f6': ['#2563eb', '#1d4ed8', '#1e3a8a'],
    '#60a5fa': ['#2563eb', '#1d4ed8', '#1e3a8a'],
    '#14b8a6': ['#0d9488', '#0f766e', '#115e59'],
    '#0d9488': ['#0d9488', '#0f766e', '#115e59'],
    '#10b981': ['#059669', '#047857', '#065f46'],
    '#059669': ['#059669', '#047857', '#065f46'],
    '#34d399': ['#059669', '#047857', '#065f46'],
    '#c084fc': ['#7c3aed', '#6d28d9', '#4c1d95'],
    '#b87aff': ['#7c3aed', '#6d28d9', '#4c1d95'],
    '#7c3aed': ['#7c3aed', '#6d28d9', '#4c1d95'],
    '#9333ea': ['#7e22ce', '#6b21a8', '#4c1d95'],
    '#a855f7': ['#7c3aed', '#6d28d9', '#4c1d95'],
    '#4f94ff': ['#2563eb', '#1d4ed8', '#1e3a8a'],
    '#10d494': ['#059669', '#047857', '#065f46'],
    '#d4af37': ['#c2831a', '#a16207', '#713f12'],
    '#f0be4f': ['#c2831a', '#a16207', '#713f12'],
    '#e5b94c': ['#c2831a', '#a16207', '#713f12'],
    '#f5c451': ['#c2831a', '#a16207', '#713f12'],
    '#c2831a': ['#c2831a', '#a16207', '#713f12'],
    '#f59e0b': ['#d97706', '#b45309', '#78350f'],
    '#d97706': ['#d97706', '#b45309', '#78350f'],
    '#fb923c': ['#ea580c', '#c2410c', '#7c2d12'],
    '#fb7185': ['#e11d48', '#be123c', '#881337'],
    '#f43f5e': ['#e11d48', '#be123c', '#881337'],
    '#e11d48': ['#e11d48', '#be123c', '#881337'],
    '#be123c': ['#be123c', '#9f1239', '#881337'],
    '#dc2626': ['#ef4444', '#dc2626', '#991b1b'],
    '#ea580c': ['#f97316', '#ea580c', '#9a3412'],
    '#0891b2': ['#06b6d4', '#0891b2', '#155e75'],
    '#4f46e5': ['#6366f1', '#4f46e5', '#312e81'],
    '#c026d3': ['#d946ef', '#c026d3', '#701a75'],
    '#db2777': ['#ec4899', '#db2777', '#831843'],
    '#16a34a': ['#22c55e', '#16a34a', '#166534'],
    '#4d7c0f': ['#65a30d', '#4d7c0f', '#365314'],
    '#3b5582': ['#4f6fa8', '#3b5582', '#1e2d4a'],
    '#475569': ['#64748b', '#475569', '#1e293b'],
    '#64748b': ['#475569', '#334155', '#1e293b'],
  };
  const hit = map[key];
  if (hit) {
    return {
      bg: `var(--kpi-${hit[0].slice(1)}, linear-gradient(135deg, ${hit[0]} 0%, ${hit[1]} 52%, ${hit[2]} 100%))`,
      border: `color-mix(in srgb, ${hit[0]} 78%, #ffffff)`,
      badgeBg: hit[2],
      shadow: `0 18px 36px -16px color-mix(in srgb, ${hit[0]} 68%, transparent), 0 4px 12px -4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28)`,
    };
  }
  const c = accent || 'var(--accent)';
  return {
    bg: `linear-gradient(135deg, ${c} 0%, color-mix(in srgb, ${c} 78%, #020617) 52%, color-mix(in srgb, ${c} 54%, #020617) 100%)`,
    border: `color-mix(in srgb, ${c} 78%, #ffffff)`,
    badgeBg: `color-mix(in srgb, ${c} 46%, #020617)`,
    shadow: `0 18px 36px -16px color-mix(in srgb, ${c} 64%, transparent), 0 4px 12px -4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.26)`,
  };
}

export function KpiCard({
  label,
  value,
  sub,
  badge,
  sparkline,
  icon,
  accent,
  index = 0,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  badge?: React.ReactNode;
  sparkline?: number[];
  icon?: React.ReactNode;
  accent?: string;
  index?: number;
  onClick?: () => void;
}) {
  const tone = solidGradientFor('var(--accent)');
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="bravo-kpi-stat h-full min-w-0"
    >
      <div
        onClick={onClick}
        className={`bravo-kpi-card group relative h-full min-w-0 overflow-hidden rounded-[var(--radius-card)] border p-3 sm:p-4 lg:p-5 flex flex-col justify-between gap-2 sm:gap-3 text-white ${
          onClick ? 'cursor-pointer' : ''
        }`}
        style={{
          background: tone.bg,
          borderColor: tone.border,
          boxShadow: tone.shadow,
        }}
      >
        {/* Soft studio specular highlight sheen on solid full-color card */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -end-12 h-28 w-28 sm:h-32 sm:w-32 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-150"
        />
        <div className="relative z-10 flex items-start justify-between gap-1.5 sm:gap-3 min-w-0">
          <div className="min-w-0 flex-1 space-y-1 sm:space-y-1.5">
            <span className="text-[11px] sm:text-[12.5px] font-bold leading-snug block line-clamp-2 sm:truncate text-white/95">
              {label}
            </span>
            {badge &&
              (typeof badge === 'string' ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 sm:px-2.5 py-0.5 text-[9.5px] sm:text-[10.5px] font-extrabold text-white border border-white/25 transition-transform duration-200 group-hover:scale-105 max-w-full truncate"
                  style={{ background: tone.badgeBg }}
                >
                  {badge}
                </span>
              ) : (
                <div className="inline-flex max-w-full transition-transform duration-200 group-hover:scale-105">{badge}</div>
              ))}
          </div>
          {icon && (
            <span
              className="bravo-icon-tile-3d h-8 w-8 sm:h-11 sm:w-11 shrink-0 rounded-xl sm:rounded-2xl border-white/30 text-white transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3 [&>*]:scale-[0.82] sm:[&>*]:scale-100"
              style={{
                background: tone.badgeBg,
                boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.42), inset 0 -2px 0 rgba(0,0,0,0.28), 0 8px 18px -8px rgba(0,0,0,0.42)',
              }}
            >
              {icon}
            </span>
          )}
        </div>

        <div className="relative z-10 flex items-end justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="font-num text-base sm:text-xl lg:text-[25px] font-black tracking-tight leading-snug min-w-0 max-w-full break-words whitespace-normal [overflow-wrap:anywhere] tabular-nums text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.22)]">
            {value}
          </div>
          {onClick && (
            <Icon3D
              name="arrow_go"
              size="sm"
              glow={false}
              className="shrink-0 sm:scale-110 transition-transform duration-200 group-hover:-translate-x-1 group-hover:-translate-y-1"
            />
          )}
        </div>

        {sparkline && sparkline.length >= 2 && (
          <div className="relative z-10 pt-0.5 opacity-95">
            <MiniSparkline points={sparkline} color="#ffffff" height={24} />
          </div>
        )}

        {sub && (
          <div className="relative z-10 text-[10px] sm:text-[11.5px] font-semibold pt-1.5 sm:pt-2.5 border-t border-white/25 flex items-center justify-between gap-1.5 sm:gap-2 text-white/95 min-w-0">
            <span className="inline-flex flex-wrap items-center gap-1 min-w-0 leading-snug line-clamp-2">{sub}</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { tr } = useApp();
  const s = (status || '').toLowerCase();
  const toneMap: Record<string, string> = {
    active: '#10b981',
    approved: '#10b981',
    passed: '#10b981',
    completed: '#10b981',
    paid: '#10b981',
    installed: '#10b981',
    verified: '#10b981',
    synced: '#10b981',
    applied: '#10b981',
    available: '#10b981',
    in_stock: '#10b981',
    received: '#10b981',
    stable: '#10b981',
    posted: '#0284c7',
    open: '#0284c7',
    ordered: '#0284c7',
    planned: '#0284c7',
    monthly: '#0284c7',
    duplicate_ignored: '#0891b2',
    quoted: '#4f46e5',
    reserved: '#4f46e5',
    annual: '#4f46e5',
    qc_pending: '#7c3aed',
    beta: '#7c3aed',
    canary: '#c026d3',
    in_progress: '#d97706',
    rolling_out: '#d97706',
    running: '#d97706',
    pending: '#d97706',
    queued: '#d97706',
    partial: '#d97706',
    low_stock: '#ea580c',
    lifetime: '#c2831a',
    paused: '#ea580c',
    reversed: '#ea580c',
    conflict: '#e11d48',
    rejected: '#e11d48',
    quarantined: '#e11d48',
    cancelled: '#e11d48',
    suspended: '#e11d48',
    expired: '#e11d48',
    rolled_back: '#e11d48',
    failed: '#e11d48',
    security_critical: '#e11d48',
    draft: '#475569',
    archived: '#475569',
    closed: '#475569',
    depleted: '#475569',
  };
  const pulse = ['in_progress', 'running', 'rolling_out', 'pending', 'qc_pending', 'queued'].includes(s);
  const c = toneMap[s] || '#475569';
  const tone = solidGradientFor(c);
  return (
    <span
      className="bravo-badge-hover inline-flex items-center gap-1.5 rounded-full border border-white/25 px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-white shadow-xs"
      style={{
        background: tone.bg,
        textShadow: '0 1px 1.5px rgba(0,0,0,0.28)',
      }}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 bg-white ${pulse ? 'bravo-pulse-dot' : ''}`} />
      {label ?? tr(s)}
    </span>
  );
}

export function DeptBadge({ department }: { department: string }) {
  const { tr } = useApp();
  const map: Record<string, { color: string; label: string; icon?: Icon3DName }> = {
    detergents: { color: '#0284c7', label: tr('detergents'), icon: 'detergents' },
    cosmetics: { color: '#7c3aed', label: tr('cosmetics'), icon: 'cosmetics' },
    perfumes: { color: '#c2831a', label: tr('perfumes'), icon: 'perfumes' },
    general: { color: '#64748b', label: 'عام' },
  };
  const info = map[department] || map.general;
  const tone = solidGradientFor(info.color);
  return (
    <span
      className="bravo-badge-hover inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-white shadow-xs"
      style={{
        background: tone.bg,
      }}
    >
      {info.icon ? (
        <Icon3D name={info.icon} className="h-3.5 w-3.5" glow={false} />
      ) : (
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: info.color }} />
      )}
      {info.label}
    </span>
  );
}

/**
 * Gleaming 3D badge indicating a formulation's industrial quality tier:
 * - `vip`     → جودة عالية VIP (Royal Amber Gold)
 * Unified Single-Source Quality Tier Visual System across the entire ERP:
 * - `economy` → اقتصادي · جودة شعبية تجارية · 50%  (#10b981)
 * - `medium`  → متوازن · جودة متوسطة · 75%         (#0284c7)
 * - `vip`     → الأعلى · جودة عالية VIP · 100%      (#d97706)
 */
export interface UnifiedQualityVisual {
  code: FormulationQualityTier;
  icon: Icon3DName;
  color: string;
  colorStrong: string;
  gradient: string;
  border: string;
  glow: string;
  pct: number;
  tagAr: string;
  tagEn: string;
  tagFr: string;
  titleAr: string;
  titleEn: string;
  titleFr: string;
  shortAr: string;
  shortEn: string;
  shortFr: string;
  descAr: string;
  descEn: string;
  marginHint: string;
}

export const QUALITY_TIER_UNIFIED_LIST: UnifiedQualityVisual[] = [
  {
    code: 'economy',
    icon: 'layers',
    color: '#10b981',
    colorStrong: '#047857',
    gradient: 'linear-gradient(135deg, #10b981 0%, #059669 55%, #047857 100%)',
    border: 'rgba(16, 185, 129, 0.55)',
    glow: 'rgba(16, 185, 129, 0.28)',
    pct: 50,
    tagAr: 'اقتصادي',
    tagEn: 'Economy',
    tagFr: 'Économique',
    titleAr: 'جودة شعبية تجارية',
    titleEn: 'Commercial Economy',
    titleFr: 'Qualité Commerciale',
    shortAr: 'شعبية تجارية',
    shortEn: 'Economy',
    shortFr: 'Éco',
    descAr: 'اقتصادي يناسب ميزانيتك والجملة والتوزيع',
    descEn: 'Cost-effective for mass distribution',
    marginHint: FORMULATION_QUALITY_TIERS.economy.targetMarginHint,
  },
  {
    code: 'medium',
    icon: 'star',
    color: '#0ea5e9',
    colorStrong: '#0369a1',
    gradient: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #0369a1 100%)',
    border: 'rgba(14, 165, 233, 0.55)',
    glow: 'rgba(14, 165, 233, 0.28)',
    pct: 75,
    tagAr: 'متوازن',
    tagEn: 'Balanced',
    tagFr: 'Équilibré',
    titleAr: 'جودة متوسطة',
    titleEn: 'Standard Medium',
    titleFr: 'Qualité Standard',
    shortAr: 'متوسطة',
    shortEn: 'Medium',
    shortFr: 'Standard',
    descAr: 'توازن مثالي بين الجودة والسعر',
    descEn: 'Ideal balance of performance & price',
    marginHint: FORMULATION_QUALITY_TIERS.medium.targetMarginHint,
  },
  {
    code: 'vip',
    icon: 'award',
    color: '#f59e0b',
    colorStrong: '#b45309',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 55%, #b45309 100%)',
    border: 'rgba(245, 158, 11, 0.62)',
    glow: 'rgba(245, 158, 11, 0.34)',
    pct: 100,
    tagAr: 'الأعلى',
    tagEn: 'Top Tier',
    tagFr: 'Supérieur',
    titleAr: 'جودة عالية VIP',
    titleEn: 'High Quality VIP',
    titleFr: 'Haute Qualité VIP',
    shortAr: 'عالية VIP',
    shortEn: 'VIP',
    shortFr: 'VIP',
    descAr: 'فخامة وأداء بلا منازع وخامات أولى',
    descEn: 'Luxury concentration & top-grade actives',
    marginHint: FORMULATION_QUALITY_TIERS.vip.targetMarginHint,
  },
];

export function getQualityTierVisual(tier?: string | null): UnifiedQualityVisual {
  const code = normalizeQualityTier(tier);
  return QUALITY_TIER_UNIFIED_LIST.find((q) => q.code === code) || QUALITY_TIER_UNIFIED_LIST[1];
}

export function QualityTierBadge({
  tier,
  compact = false,
  size = 'sm',
  showPct = false,
}: {
  tier?: string | null;
  compact?: boolean;
  size?: 'xs' | 'sm' | 'md';
  showPct?: boolean;
}) {
  const { locale, fmtNum } = useApp();
  const vis = getQualityTierVisual(tier);
  const label =
    locale === 'en'
      ? compact
        ? vis.shortEn
        : vis.titleEn
      : locale === 'fr'
        ? compact
          ? vis.shortFr
          : vis.titleFr
        : compact
          ? vis.shortAr
          : vis.titleAr;
  const sizeCls =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : size === 'md'
        ? 'px-3 py-1 text-[11.5px] gap-1.5'
        : 'px-2.5 py-0.5 text-[10.5px] gap-1.5';
  const iconCls = size === 'xs' ? 'h-3 w-3' : size === 'md' ? 'h-3.5 w-3.5' : 'h-3.5 w-3.5';

  return (
    <span
      title={locale === 'ar' ? `${vis.titleAr} (${vis.pct}%) — ${vis.descAr}` : `${vis.titleEn} (${vis.pct}%) — ${vis.descEn}`}
      className={`inline-flex items-center rounded-lg border font-extrabold whitespace-nowrap text-white ${sizeCls}`}
      style={{
        background: vis.gradient,
        borderColor: 'rgba(255,255,255,0.28)',
        boxShadow: `0 3px 10px -4px ${vis.glow}, inset 0 1px 0 rgba(255,255,255,0.26)`,
      }}
    >
      <Icon3D name={vis.icon} className={iconCls} glow={false} />
      <span>{label}</span>
      {showPct && (
        <span className="font-num rounded bg-black/22 px-1 py-px text-[9px] font-black text-white">
          {fmtNum(vis.pct, 0)}%
        </span>
      )}
    </span>
  );
}

/**
 * Shared portal positioning helper for Quality Tier dropdown popovers.
 * Automatically flips upward near viewport bottom and never clips inside modals.
 */
function useFloatingPopoverRect(
  open: boolean,
  triggerRef: React.RefObject<HTMLButtonElement | null>,
  minWidth = 320,
  estHeight = 290
) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number; flipUp: boolean } | null>(null);

  const update = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(vw - 16, Math.max(rect.width, minWidth));
    const isRtl = document.documentElement.dir === 'rtl';
    let left = isRtl ? rect.right - width : rect.left;
    left = Math.max(8, Math.min(vw - width - 8, left));
    const spaceBelow = vh - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const flipUp = spaceBelow < estHeight && spaceAbove > spaceBelow;
    const top = flipUp ? Math.max(8, rect.top - 6) : Math.min(vh - 8, rect.bottom + 6);
    setPos({ top, left, width, flipUp });
  }, [triggerRef, minWidth, estHeight]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    update();
    const onResize = () => update();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [open, update]);

  return pos;
}

/**
 * Single Unified High-Clarity Quality Tier Dropdown Selector used everywhere
 * (Formulations Modal, Formulation Detail Switcher, Costing Wizard Steps 1 & 3).
 */
export function QualityTierSelector({
  value,
  onChange,
  disabled = false,
  compact = false,
  showHeader = true,
  headerLabel,
  showMarginHint = true,
}: {
  value?: string | null;
  onChange: (tier: FormulationQualityTier) => void;
  disabled?: boolean;
  compact?: boolean;
  showHeader?: boolean;
  headerLabel?: string;
  showMarginHint?: boolean;
}) {
  const { locale, rtl, fmtNum } = useApp();
  const isAr = locale === 'ar';
  const isFr = locale === 'fr';
  const current = getQualityTierVisual(value);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pos = useFloatingPopoverRect(open, triggerRef, 330, 310);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = QUALITY_TIER_UNIFIED_LIST.findIndex((q) => q.code === current.code);
        const step = e.key === 'ArrowDown' ? 1 : -1;
        const next = QUALITY_TIER_UNIFIED_LIST[(idx + step + QUALITY_TIER_UNIFIED_LIST.length) % QUALITY_TIER_UNIFIED_LIST.length];
        if (next && !disabled) onChange(next.code);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, current.code, disabled, onChange]);

  const curTag = isAr ? current.tagAr : isFr ? current.tagFr : current.tagEn;
  const curTitle = isAr ? current.titleAr : isFr ? current.titleFr : current.titleEn;
  const curDesc = isAr ? current.descAr : current.descEn;

  return (
    <div className="space-y-1.5">
      {showHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
            {headerLabel || (isAr ? 'درجة جودة التركيبة' : isFr ? 'Niveau de qualité' : 'Formulation Quality Tier')}
          </label>
          {showMarginHint && (
            <span className="font-num text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
              {isAr ? `هامش مستهدف: ${current.marginHint}` : `Target margin: ${current.marginHint}`}
            </span>
          )}
        </div>
      )}

      {/* Sleek High-Clarity Dropdown Trigger */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`relative w-full rounded-xl border ${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'} text-start flex items-center justify-between gap-3 transition-all overflow-hidden ${
          disabled ? 'opacity-60 cursor-wait' : 'cursor-pointer hover:brightness-[1.03]'
        }`}
        style={{
          background: `linear-gradient(${rtl ? '270deg' : '90deg'}, color-mix(in srgb, ${current.color} 15%, var(--bg-surface)) 0%, var(--bg-surface) 70%)`,
          borderColor: open ? current.color : current.border,
          boxShadow: open
            ? `0 0 0 2px ${current.glow}, 0 8px 20px -12px ${current.glow}`
            : `0 4px 12px -8px ${current.glow}`,
        }}
      >
        {/* Crisp Start Color Accent Bar */}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 start-0 w-1"
          style={{ background: current.gradient }}
        />

        <div className="flex items-center gap-3 min-w-0 ps-1">
          {/* Vivid Solid Icon Tile */}
          <span
            className={`inline-flex ${compact ? 'h-8 w-8' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-xl text-white border border-white/25`}
            style={{
              background: current.gradient,
              boxShadow: `0 4px 12px -4px ${current.glow}, inset 0 1px 0 rgba(255,255,255,0.3)`,
            }}
          >
            <Icon3D name={current.icon} size="sm" glow={false} />
          </span>

          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs sm:text-[13px] font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                {curTitle}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold text-white shrink-0"
                style={{ background: current.gradient }}
              >
                <span>{curTag}</span>
                <span className="font-num opacity-95">· {fmtNum(current.pct, 0)}%</span>
              </span>
            </div>
            <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
              {curDesc}
              {showMarginHint && !showHeader ? ` · ${isAr ? 'هامش' : 'Margin'}: ${current.marginHint}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex flex-col items-end gap-1 w-20">
            <span className="font-num text-[10px] font-extrabold" style={{ color: current.color }}>
              {fmtNum(current.pct, 0)}%
            </span>
            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
              <div className="h-full rounded-full" style={{ width: `${current.pct}%`, background: current.gradient }} />
            </div>
          </div>
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
          </span>
        </div>
      </button>

      {/* Portal Floating Dropdown Menu */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menuRef}
                role="listbox"
                aria-label={headerLabel || 'Quality tier options'}
                initial={{ opacity: 0, y: pos.flipUp ? 6 : -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.flipUp ? 4 : -4, scale: 0.98 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="bravo-popover fixed z-[9999] p-2 space-y-1.5"
                style={{
                  top: pos.top,
                  left: pos.left,
                  width: pos.width,
                  transform: pos.flipUp ? 'translateY(-100%)' : undefined,
                }}
              >
                <div
                  className="px-2.5 py-1 flex items-center justify-between text-[10.5px] font-extrabold border-b"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <span>{isAr ? 'اختر درجة جودة التركيبة' : isFr ? 'Choisir la qualité' : 'Select Quality Tier'}</span>
                  <span>{isAr ? '٣ مستويات' : '3 tiers'}</span>
                </div>

                {QUALITY_TIER_UNIFIED_LIST.map((q) => {
                  const selected = current.code === q.code;
                  const tag = isAr ? q.tagAr : isFr ? q.tagFr : q.tagEn;
                  const title = isAr ? q.titleAr : isFr ? q.titleFr : q.titleEn;
                  const desc = isAr ? q.descAr : q.descEn;
                  return (
                    <button
                      key={q.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        if (!selected) onChange(q.code);
                        setOpen(false);
                      }}
                      className="relative w-full rounded-xl border p-2.5 text-start flex items-center gap-3 transition-all cursor-pointer overflow-hidden hover:brightness-[1.04]"
                      style={
                        selected
                          ? {
                              background: `color-mix(in srgb, ${q.color} 15%, var(--bg-elevated))`,
                              borderColor: q.color,
                              boxShadow: `inset 0 0 0 1px ${q.border}`,
                            }
                          : {
                              background: 'var(--bg-elevated)',
                              borderColor: 'var(--border-subtle)',
                            }
                      }
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 start-0 w-1"
                        style={{ background: q.gradient, opacity: selected ? 1 : 0.65 }}
                      />

                      <span
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white border border-white/25 ms-1"
                        style={{
                          background: q.gradient,
                          boxShadow: `0 4px 10px -4px ${q.glow}`,
                        }}
                      >
                        <Icon3D name={q.icon} size="sm" glow={false} />
                      </span>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                              {title}
                            </span>
                            <span
                              className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold text-white"
                              style={{ background: q.gradient }}
                            >
                              {tag}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-num text-[11px] font-black" style={{ color: q.color }}>
                              {fmtNum(q.pct, 0)}%
                            </span>
                            {selected && (
                              <span
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-white"
                                style={{ background: q.gradient }}
                              >
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="truncate">{desc}</span>
                          {showMarginHint && (
                            <span className="font-num font-bold shrink-0" style={{ color: 'var(--text-secondary)' }}>
                              {isAr ? `هامش: ${q.marginHint}` : `Margin: ${q.marginHint}`}
                            </span>
                          )}
                        </div>

                        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg-surface)' }}>
                          <div className="h-full rounded-full" style={{ width: `${q.pct}%`, background: q.gradient }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

/**
 * Matching Unified Quality Tier Filter Dropdown (with "All" + live counts)
 * used in list toolbars such as FormulationsView.
 */
export function QualityTierFilterDropdown({
  value,
  onChange,
  counts,
}: {
  value: 'all' | FormulationQualityTier;
  onChange: (next: 'all' | FormulationQualityTier) => void;
  counts: { all: number; economy: number; medium: number; vip: number };
}) {
  const { locale, fmtNum } = useApp();
  const isAr = locale === 'ar';
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pos = useFloatingPopoverRect(open, triggerRef, 270, 260);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeVis = value === 'all' ? null : getQualityTierVisual(value);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-xl border h-9 px-3 text-xs font-extrabold transition-all cursor-pointer"
        style={
          activeVis
            ? {
                background: activeVis.gradient,
                borderColor: 'rgba(255,255,255,0.28)',
                color: '#ffffff',
                boxShadow: `0 4px 12px -5px ${activeVis.glow}`,
              }
            : {
                background: 'var(--bg-surface)',
                borderColor: open ? 'var(--accent)' : 'var(--border-medium)',
                color: 'var(--text-primary)',
              }
        }
      >
        <Icon3D name={activeVis ? activeVis.icon : 'award'} size="xs" glow={false} />
        <span>
          {activeVis
            ? `${isAr ? activeVis.titleAr : activeVis.titleEn}`
            : isAr ? 'درجة الجودة: الكل' : 'Quality: All'}
        </span>
        <span
          className="font-num inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[10px] font-black"
          style={
            activeVis
              ? { background: '#0f172a', color: '#ffffff' }
              : { background: 'var(--bg-elevated)', color: 'var(--text-primary)' }
          }
        >
          {fmtNum(counts[value], 0)}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menuRef}
                role="listbox"
                initial={{ opacity: 0, y: pos.flipUp ? 6 : -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.flipUp ? 4 : -4, scale: 0.98 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="bravo-popover fixed z-[9999] p-1.5 space-y-1"
                style={{
                  top: pos.top,
                  left: pos.left,
                  width: pos.width,
                  transform: pos.flipUp ? 'translateY(-100%)' : undefined,
                }}
              >
                {/* All Tiers option */}
                <button
                  type="button"
                  role="option"
                  aria-selected={value === 'all'}
                  onClick={() => {
                    onChange('all');
                    setOpen(false);
                  }}
                  className="w-full rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-xs font-extrabold cursor-pointer transition-colors"
                  style={
                    value === 'all'
                      ? { background: 'color-mix(in srgb, var(--accent) 14%, var(--bg-elevated))', borderColor: 'var(--accent)', color: 'var(--text-primary)' }
                      : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                  }
                >
                  <span className="inline-flex items-center gap-2">
                    <span className="h-6 w-6 rounded-lg inline-flex items-center justify-center border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                      <Icon3D name="sparkles" size="xs" glow={false} />
                    </span>
                    <span>{isAr ? 'جميع درجات الجودة' : 'All Quality Tiers'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="font-num text-[10.5px] font-black px-1.5 py-0.5 rounded-md" style={{ background: 'var(--bg-surface)' }}>
                      {fmtNum(counts.all, 0)}
                    </span>
                    {value === 'all' && <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                  </span>
                </button>

                {QUALITY_TIER_UNIFIED_LIST.map((q) => {
                  const selected = value === q.code;
                  return (
                    <button
                      key={q.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onChange(q.code);
                        setOpen(false);
                      }}
                      className="w-full rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-xs font-extrabold cursor-pointer transition-all"
                      style={
                        selected
                          ? { background: `color-mix(in srgb, ${q.color} 16%, var(--bg-elevated))`, borderColor: q.color, color: 'var(--text-primary)' }
                          : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                      }
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span
                          className="h-6 w-6 rounded-lg inline-flex items-center justify-center text-white shrink-0"
                          style={{ background: q.gradient }}
                        >
                          <Icon3D name={q.icon} size="xs" glow={false} />
                        </span>
                        <span className="truncate">{isAr ? q.titleAr : q.titleEn}</span>
                        <span className="font-num text-[10px] font-black shrink-0" style={{ color: q.color }}>
                          {fmtNum(q.pct, 0)}%
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <span
                          className="font-num text-[10.5px] font-black px-1.5 py-0.5 rounded-md text-white"
                          style={{ background: q.gradient }}
                        >
                          {fmtNum(counts[q.code], 0)}
                        </span>
                        {selected && <Check className="h-3.5 w-3.5" style={{ color: q.color }} />}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

/**
 * Luxury metallic gleaming currency badge — strictly single-language per active locale.
 * Never renders OS regional-indicator flag emojis (which fall back to Latin "EG/US/SA" on Windows).
 */
export function CurrencyBadge({
  code,
  size = 'sm',
  gleam = true,
  showFlag: _showFlag = false,
  showName = false,
  showCoin = true,
  usdRate,
  live = false,
  locale = 'ar',
  className = '',
}: {
  code: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  gleam?: boolean;
  showFlag?: boolean;
  showName?: boolean;
  showCoin?: boolean;
  usdRate?: number;
  live?: boolean;
  locale?: 'ar' | 'en' | 'fr';
  className?: string;
}) {
  const { effectiveNumeralStyle, numeralFormatOpts } = useApp();
  const upper = (code || 'EGP').toUpperCase();
  const vis = getCurrencyVisual(upper);
  const shortLabel = getCurrencyShortLabel(upper, locale);
  const coinLabel = getCurrencyCoinLabel(upper, locale);
  const fullName = getCurrencyName(upper, locale);
  const sizeStyles = {
    xs: { wrap: 'px-2 py-0.5 text-[10px] gap-1 rounded-full', coin: 'h-4 min-w-4 px-1 text-[8.5px]' },
    sm: { wrap: 'px-2.5 py-1 text-[11px] gap-1.5 rounded-xl', coin: 'h-5 min-w-5 px-1.5 text-[9px]' },
    md: { wrap: 'px-3 py-1.5 text-xs gap-2 rounded-xl', coin: 'h-6 min-w-6 px-1.5 text-[10px]' },
    lg: { wrap: 'px-3.5 py-2 text-[13px] gap-2.5 rounded-2xl', coin: 'h-7 min-w-7 px-2 text-[11px]' },
  }[size];

  const primaryLabel =
    locale === 'ar' || locale === 'fr'
      ? showCoin || showName
        ? fullName
        : shortLabel
      : upper;
  const showDistinctCoin = showCoin && coinLabel !== primaryLabel;
  const formattedRate =
    usdRate !== undefined
      ? formatUsdPegLabel(upper, usdRate, locale, effectiveNumeralStyle, numeralFormatOpts)
      : null;

  return (
    <span
      className={`bravo-currency-badge ${gleam ? 'bravo-currency-gleam' : ''} inline-flex items-center border font-extrabold whitespace-nowrap select-none ${sizeStyles.wrap} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${vis.gradient[0]} 0%, ${vis.gradient[1]} 52%, ${vis.gradient[2]} 100%)`,
        borderColor: vis.border,
        ['--curr-glow' as string]: vis.glow,
      }}
      title={fullName}
    >
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {live && <span className="bravo-currency-live-dot" />}
        {showDistinctCoin && (
          <span className={`bravo-currency-coin shrink-0 ${sizeStyles.coin}`}>
            {coinLabel}
          </span>
        )}
        <span className={locale === 'en' ? 'font-num tracking-wide font-black' : 'font-black'}>{primaryLabel}</span>
        {locale === 'en' && showName && <span className="font-bold opacity-95">{fullName}</span>}
        {formattedRate && (
          <span className="font-num rounded-md bg-black/28 border border-white/25 px-1.5 py-[1px] text-[9.5px] font-black text-white/95">
            {formattedRate}
          </span>
        )}
      </span>
    </span>
  );
}

export function ViewToggle({ sectionCode }: { sectionCode: string }) {
  const { viewModes, setSectionViewMode, tr } = useApp();
  const mode = viewModes[sectionCode] || 'table';
  return (
    <div className="bravo-seg-track-3d inline-flex h-9 items-center gap-0.5 rounded-xl p-0.5 shrink-0">
      {(['table', 'grid'] as const).map((m) => {
        const active = mode === m;
        return (
          <button
            key={m}
            type="button"
            onClick={() => setSectionViewMode(sectionCode, m)}
            className="relative flex h-full items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap"
            style={{
              background: active ? undefined : 'var(--bg-surface)',
              color: active ? '#ffffff' : 'var(--text-primary)',
            }}
          >
            {active && (
              <motion.span
                layoutId={`vt-${sectionCode}`}
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="bravo-seg-pill-3d absolute inset-0 rounded-lg"
                style={{
                  background: 'linear-gradient(155deg, var(--accent) 0%, var(--accent-deep) 100%)',
                }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <Icon3D name={m === 'table' ? 'table' : 'grid'} className="h-4 w-4" glow={false} />
              <span>{tr(m === 'table' ? 'tableView' : 'gridView')}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
   BODY SCROLL LOCK HELPER (Reference-counted for overlapping overlays)
   ============================================================================ */
let modalLockCount = 0;
function lockBodyScroll() {
  if (typeof document === 'undefined') return;
  modalLockCount += 1;
  if (modalLockCount === 1) {
    document.body.style.overflow = 'hidden';
  }
}
function unlockBodyScroll() {
  if (typeof document === 'undefined') return;
  modalLockCount = Math.max(0, modalLockCount - 1);
  if (modalLockCount === 0) {
    document.body.style.overflow = '';
  }
}

/* ============================================================================
   BRAVO SELECT — Luxury Portal-Rendered, Searchable, RTL/LTR Custom Dropdown
   Drop-in replacement for native <select> supporting <option> children!
   ============================================================================ */
export interface BravoSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  hint?: string;
  solidColor?: string;
  solidBackground?: string;
  icon?: React.ReactNode;
}

function flattenText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return flattenText(node.props.children);
  }
  return '';
}

function extractOptionsFromChildren(children: React.ReactNode): BravoSelectOption[] {
  const list: BravoSelectOption[] = [];
  const walk = (nodes: React.ReactNode) => {
    React.Children.forEach(nodes, (child) => {
      if (!React.isValidElement<{ value?: string | number; disabled?: boolean; children?: React.ReactNode }>(child)) {
        return;
      }
      if (child.type === 'option') {
        const label = flattenText(child.props.children).trim();
        const rawVal = child.props.value !== undefined ? String(child.props.value) : label;
        list.push({
          value: rawVal,
          label,
          disabled: Boolean(child.props.disabled),
        });
      } else if (child.props.children) {
        walk(child.props.children);
      }
    });
  };
  walk(children);
  return list;
}

export function BravoSelect({
  value,
  onChange,
  onValueChange,
  options: optionsProp,
  children,
  className = '',
  style,
  placeholder,
  disabled = false,
  required = false,
  searchable,
  searchPlaceholder,
  prefixIcon,
  variant = 'input',
  menuMinWidth,
  menuClassName = '',
  'aria-label': ariaLabel,
  id,
  name,
  dir,
  rawNumerals = false,
}: {
  value?: string | number;
  onChange?: (e: { target: { value: string; name?: string } }) => void;
  onValueChange?: (value: string) => void;
  options?: BravoSelectOption[];
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  prefixIcon?: React.ReactNode;
  variant?: 'input' | 'ghost';
  menuMinWidth?: number;
  menuClassName?: string;
  'aria-label'?: string;
  id?: string;
  name?: string;
  dir?: 'rtl' | 'ltr' | 'auto';
  rawNumerals?: boolean;
}) {
  const { locale } = useApp();
  const isAr = locale === 'ar';
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hiIdx, setHiIdx] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<{
    top: number;
    bottom: number;
    left: number;
    width: number;
    openUp: boolean;
    maxH: number;
  }>({ top: 0, bottom: 0, left: 0, width: 220, openUp: false, maxH: 280 });

  useEffect(() => {
    setMounted(true);
  }, []);

  const options = useMemo(
    () => (optionsProp ? optionsProp : extractOptionsFromChildren(children)),
    [optionsProp, children]
  );

  const strValue = value !== undefined && value !== null ? String(value) : '';
  const selectedOpt = useMemo(
    () => options.find((o) => o.value === strValue) ?? null,
    [options, strValue]
  );

  const showSearch = searchable !== undefined ? searchable : options.length >= 4;

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return options;
    return options.filter(
      (o) =>
        matchesSmartSearch(o.label, q) ||
        matchesSmartSearch(o.value, q) ||
        (o.hint && matchesSmartSearch(o.hint, q))
    );
  }, [options, query]);

  const measurePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (rect.width === 0 && rect.height === 0) return null;

    const isRtl = (dir || document.documentElement.dir || (isAr ? 'rtl' : 'ltr')) === 'rtl';
    const desiredW = Math.min(Math.max(rect.width, menuMinWidth ?? 210), vw - 16);
    let left = isRtl ? rect.right - desiredW : rect.left;
    if (left < 8) left = 8;
    if (left + desiredW > vw - 8) left = Math.max(8, vw - desiredW - 8);

    const spaceBelow = Math.max(0, vh - rect.bottom - 12);
    const spaceAbove = Math.max(0, rect.top - 12);
    const estHeight = Math.min(340, Math.max(1, options.length) * 40 + (showSearch ? 62 : 20));
    const openUp = spaceBelow < Math.min(220, estHeight) && spaceAbove > spaceBelow;
    const avail = openUp ? spaceAbove : spaceBelow;
    const maxH = Math.max(120, Math.min(280, avail - (showSearch ? 62 : 18)));

    return {
      top: Math.max(8, rect.bottom + 6),
      bottom: Math.max(8, vh - rect.top + 6),
      left,
      width: desiredW,
      openUp,
      maxH,
      outOfView: rect.bottom < 0 || rect.top > vh,
    };
  }, [dir, isAr, menuMinWidth, options.length, showSearch]);

  const computePosition = useCallback(() => {
    const m = measurePosition();
    if (!m) return;
    if (m.outOfView) {
      setOpen(false);
      setQuery('');
      return;
    }
    setPos({
      top: m.top,
      bottom: m.bottom,
      left: m.left,
      width: m.width,
      openUp: m.openUp,
      maxH: m.maxH,
    });
  }, [measurePosition]);

  useLayoutEffect(() => {
    if (!open) return;
    computePosition();
    const curIdx = Math.max(0, options.findIndex((o) => o.value === strValue));
    setHiIdx(curIdx);
    const raf = requestAnimationFrame(() => {
      if (showSearch && searchRef.current) {
        searchRef.current.focus({ preventScroll: true });
      }
      const activeRow = listRef.current?.querySelector<HTMLElement>('[data-selected="true"]');
      activeRow?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(raf);
  }, [open, computePosition, options, strValue, showSearch]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => computePosition();
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      computePosition();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
      setQuery('');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        setQuery('');
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHiIdx((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHiIdx((prev) => (filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length));
      } else if (e.key === 'Home') {
        if (!showSearch || document.activeElement !== searchRef.current) {
          e.preventDefault();
          setHiIdx(0);
        }
      } else if (e.key === 'End') {
        if (!showSearch || document.activeElement !== searchRef.current) {
          e.preventDefault();
          setHiIdx(Math.max(0, filtered.length - 1));
        }
      } else if (e.key === 'Enter') {
        const pick = filtered[hiIdx];
        if (pick && !pick.disabled) {
          e.preventDefault();
          onValueChange?.(pick.value);
          onChange?.({ target: { value: pick.value, name } });
          setOpen(false);
          setQuery('');
          triggerRef.current?.focus();
        }
      } else if (e.key === 'Tab') {
        setOpen(false);
        setQuery('');
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, computePosition, filtered, hiIdx, onChange, onValueChange, name, showSearch]);

  useEffect(() => {
    if (!open) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-opt-idx="${hiIdx}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [hiIdx, open]);

  const handleSelect = (opt: BravoSelectOption) => {
    if (opt.disabled) return;
    onValueChange?.(opt.value);
    onChange?.({ target: { value: opt.value, name } });
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  };

  // Preserve sizing/width utility classes while ensuring flex trigger layout
  const isCell = className.includes('bravo-input-cell');
  const baseClass =
    variant === 'ghost'
      ? 'bravo-select-ghost inline-flex items-center justify-between gap-2 text-start cursor-pointer select-none min-w-0'
      : 'bravo-input inline-flex items-center justify-between gap-2 text-start cursor-pointer select-none min-w-0';

  const cleanExtra = className
    .replace(/\bbravo-input\b/g, '')
    .replace(/\bbravo-input-cell\b/g, '')
    .replace(/\btruncate\b/g, '')
    .trim();
  const displayLabel =
    selectedOpt?.label ||
    placeholder ||
    options[0]?.label ||
    (isAr ? '— اختر —' : '— Select —');
  const isPlaceholder = !selectedOpt || selectedOpt.value === '';

  const toggleOpen = () => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      setQuery('');
      return;
    }
    const m = measurePosition();
    if (m) {
      setPos({
        top: m.top,
        bottom: m.bottom,
        left: m.left,
        width: m.width,
        openUp: m.openUp,
        maxH: m.maxH,
      });
    }
    setOpen(true);
  };

  return (
    <div
      className={`relative min-w-0 ${cleanExtra.includes('w-full') ? 'w-full block' : 'inline-block max-w-full'}`}
      dir={dir}
      {...(rawNumerals ? { 'data-numeral-raw': 'true' } : {})}
    >
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={strValue}
          onChange={() => {}}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        data-open={open ? 'true' : 'false'}
        onClick={toggleOpen}
        className={`bravo-select-trigger ${baseClass} ${isCell ? 'bravo-input-cell' : 'px-3 py-1.5'} ${cleanExtra}`}
        style={style}
      >
        <span className="inline-flex items-center gap-2 min-w-0 flex-1">
          {(prefixIcon || selectedOpt?.icon) && <span className="bravo-select-option-icon shrink-0 inline-flex items-center justify-center">{prefixIcon || selectedOpt?.icon}</span>}
          <span
            className="whitespace-normal break-words leading-snug text-start"
            style={
              isPlaceholder && selectedOpt?.value === ''
                ? { color: 'var(--text-secondary)', fontWeight: 600 }
                : undefined
            }
          >
            {displayLabel}
          </span>
        </span>
        <span className="bravo-select-chevron" aria-hidden="true">
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                data-bravo-select-open="true"
                role="listbox"
                dir={dir || (isAr ? 'rtl' : 'ltr')}
                {...(rawNumerals ? { 'data-numeral-raw': 'true' } : {})}
                initial={{ opacity: 0, y: pos.openUp ? 6 : -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.openUp ? 4 : -4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className={`bravo-popover fixed z-[160] p-2 no-print ${menuClassName}`}
                style={{
                  position: 'fixed',
                  ...(pos.openUp ? { bottom: pos.bottom } : { top: pos.top }),
                  left: pos.left,
                  width: pos.width,
                  transformOrigin: pos.openUp ? 'bottom center' : 'top center',
                }}
              >
                {showSearch && (
                  <div
                    className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 mb-2"
                    style={{
                      background: 'var(--bg-elevated-2)',
                      borderColor: 'var(--border-medium)',
                    }}
                  >
                    <Icon3D name="search" size="xs" glow={false} />
                    <input
                      ref={searchRef}
                      type="text"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setHiIdx(0);
                      }}
                      placeholder={searchPlaceholder || (isAr ? 'بحث سريع داخل القائمة...' : 'Filter options...')}
                      className="flex-1 min-w-0 bg-transparent text-xs font-bold outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    />
                    {query ? (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          setHiIdx(0);
                          searchRef.current?.focus();
                        }}
                        className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold cursor-pointer shrink-0 text-white"
                        style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)', borderColor: '#fb7185' }}
                        aria-label={isAr ? 'مسح البحث' : 'Clear search'}
                      >
                        <span>×</span>
                      </button>
                    ) : (
                      <span
                        className="font-num rounded-md px-1.5 py-0.5 text-[10px] font-extrabold shrink-0 text-white"
                        style={{ background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)' }}
                      >
                        {options.length}
                      </span>
                    )}
                  </div>
                )}

                <div
                  ref={listRef}
                  className="bravo-menu-scroll overflow-y-auto space-y-1 pe-0.5"
                  style={{ maxHeight: pos.maxH }}
                >
                  {filtered.length === 0 ? (
                    <div
                      className="py-5 px-3 text-center text-xs font-bold rounded-xl border"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {isAr ? 'لا توجد خيارات مطابقة' : 'No matching options'}
                    </div>
                  ) : (
                    filtered.map((opt, idx) => {
                      const isSel = opt.value === strValue;
                      const isHi = idx === hiIdx;
                      return (
                        <button
                          key={`${opt.value}-${idx}`}
                          type="button"
                          role="option"
                          disabled={opt.disabled}
                          aria-selected={isSel}
                          data-selected={isSel ? 'true' : 'false'}
                          data-highlighted={isHi ? 'true' : 'false'}
                          data-opt-idx={idx}
                          style={opt.solidColor ? { background: opt.solidBackground || opt.solidColor, borderColor: opt.solidColor, color: '#ffffff' } : undefined}
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() => setHiIdx(idx)}
                          onClick={() => handleSelect(opt)}
                          className={`bravo-option ${isSel ? 'bravo-option-active' : ''} ${
                            opt.disabled ? 'opacity-40 cursor-not-allowed' : ''
                          }`}
                        >
                          {opt.icon && <span className="bravo-select-option-icon shrink-0 inline-flex items-center justify-center">{opt.icon}</span>}
                          <span className="flex-1 min-w-0 flex flex-col gap-1 text-start">
                            <span className="whitespace-normal break-words leading-snug">{opt.label}</span>
                            {opt.hint && (
                              <span
                                className="text-[11px] font-num font-bold whitespace-normal break-words leading-snug"
                                style={{ color: isSel ? '#ffffff' : 'var(--text-secondary)' }}
                              >
                                {opt.hint}
                              </span>
                            )}
                          </span>
                          {isSel && (
                            <span className="bravo-option-check">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  accent,
  footer,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  accent?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const { activeSection, activeWorld, sectionTheming, locale } = useApp();
  const isAr = locale === 'ar';
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    lockBodyScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('[data-bravo-select-open="true"]')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockBodyScroll();
    };
  }, [open, onClose]);

  const secTheme = getSectionTheme(activeSection, activeWorld);
  const modalAccentColor = accent || (sectionTheming ? secTheme.accent : undefined);
  const badgeGradient = accent
    ? solidGradientFor(accent).bg
    : sectionTheming
      ? secTheme.gradient
      : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)';

  const rimGradient = accent
    ? `linear-gradient(90deg, color-mix(in srgb, ${accent} 65%, #020617), ${accent}, color-mix(in srgb, ${accent} 62%, #ffffff), ${accent}, color-mix(in srgb, ${accent} 65%, #020617))`
    : sectionTheming
      ? `linear-gradient(90deg, ${secTheme.deep} 0%, ${secTheme.accent} 24%, ${secTheme.bright} 50%, ${secTheme.accent} 76%, ${secTheme.deep} 100%)`
      : 'linear-gradient(90deg, var(--accent-deep), var(--accent), var(--accent-bright), var(--accent), var(--accent-deep))';

  const resolvedIcon = icon || <Icon3D name={(activeSection || 'sparkles') as Icon3DName} size="md" glow={false} />;
  const cssVars = modalAccentColor
    ? ({
        ['--modal-accent' as string]: modalAccentColor,
        ['--table-accent' as string]: modalAccentColor,
      } as React.CSSProperties)
    : undefined;

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="bravo-modal-backdrop fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-5"
          style={cssVars}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32, mass: 0.85 }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`bravo-modal-panel bravo-modal-sheet w-full min-w-0 ${maxWidth} max-h-[92dvh] sm:max-h-[90dvh] flex flex-col rounded-t-[24px] rounded-b-none sm:rounded-[22px] overflow-hidden`}
            style={cssVars}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top accent signature rim */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[4px] z-20"
              style={{ background: rimGradient }}
            />

            {/* Mobile bottom-sheet drag indicator */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 relative z-10 bravo-modal-header border-b-0">
              <span
                className="h-1 w-10 rounded-full opacity-65"
                style={{ background: modalAccentColor || 'var(--accent)' }}
              />
            </div>

            {/* Luxury Section-Harmonized Solid Header */}
            <div className="bravo-modal-header relative z-10 flex items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-6 py-3 sm:py-4">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <span
                  className="bravo-icon-tile-3d h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl text-white border-white/35"
                  style={{
                    background: badgeGradient,
                    boxShadow: `0 8px 18px -6px color-mix(in srgb, ${modalAccentColor || 'var(--accent)'} 70%, transparent), inset 0 1.5px 0 rgba(255,255,255,0.44), inset 0 -2px 0 rgba(0,0,0,0.3)`,
                  }}
                >
                  {resolvedIcon}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[14px] sm:text-[16.5px] font-black leading-snug line-clamp-2 sm:truncate" style={{ color: 'var(--text-primary)' }}>
                    {title}
                  </h3>
                  {subtitle && (
                    <p className="text-[10.5px] sm:text-[11.5px] line-clamp-2 sm:truncate mt-0.5 font-semibold" style={{ color: 'var(--text-muted)' }}>
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 no-print">
                <kbd
                  className="hidden md:inline-flex items-center rounded-lg border px-2 py-0.5 font-num text-[10px] font-extrabold select-none"
                  style={{
                    background: 'var(--surface-pill)',
                    borderColor: 'var(--border-medium)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  ESC
                </kbd>
                <button
                  type="button"
                  onClick={onClose}
                  className="bravo-modal-close"
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                  title={isAr ? 'إغلاق (ESC)' : 'Close (ESC)'}
                >
                  <Icon3D name="close" size="xs" glow={false} />
                  <span>{isAr ? 'إغلاق' : 'Close'}</span>
                </button>
              </div>
            </div>

            <div
              className={`bravo-modal-body bravo-menu-scroll relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3.5 pt-3.5 sm:px-6 sm:py-5 ${
                footer ? 'pb-3.5' : 'pb-[calc(1rem+env(safe-area-inset-bottom))]'
              }`}
            >
              {children}
            </div>

            {footer && (
              <div className="bravo-modal-footer relative z-10 flex flex-col-reverse sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2 px-3.5 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-3.5 shrink-0 no-print">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export interface DataColumn<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  exportValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  align?: 'start' | 'center' | 'end';
  defaultVisible?: boolean;
  excludeFromExport?: boolean;
}

const SKIP_EXPORT_COL_KEYS = new Set(['act', 'action', 'actions', 'img', 'image', 'thumb', 'photo', 'avatar', 'select']);
const SKIP_EXPORT_COL_HEADERS = /^(إجراء|إجراءات|اعتماد|الصورة|صورة|actions?|image|photo)$/i;

function isNonExportableColumn<T>(col: DataColumn<T>): boolean {
  if (col.excludeFromExport) return true;
  if (SKIP_EXPORT_COL_KEYS.has(col.key.toLowerCase())) return true;
  if (SKIP_EXPORT_COL_HEADERS.test(col.header.trim())) return true;
  return false;
}

function extractReactNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    return node.map(extractReactNodeText).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }
  if (React.isValidElement(node)) {
    const props = node.props as Record<string, unknown>;
    if (props.className && typeof props.className === 'string' && props.className.includes('no-print')) return '';
    if (typeof node.type === 'function' || typeof node.type === 'object') {
      if (typeof props.label === 'string' && props.label) return props.label;
      if (typeof props.status === 'string' && props.status) return statusInfo(props.status).ar;
      if (typeof props.department === 'string' && props.department) return deptLabel(props.department);
      if (typeof props.tier === 'string' && props.tier) {
        const meta = FORMULATION_QUALITY_TIERS[normalizeQualityTier(props.tier)];
        return meta?.labelAr || props.tier;
      }
      if (typeof props.code === 'string' && props.code) return props.code;
    }
    if (node.type === 'button' || node.type === 'input' || node.type === 'svg' || node.type === 'img') {
      if (node.type === 'button' && props.children) return extractReactNodeText(props.children as React.ReactNode);
      return '';
    }
    if (props.children !== undefined) {
      return extractReactNodeText(props.children as React.ReactNode);
    }
  }
  return '';
}

/**
 * Adaptive Enterprise Data Table:
 * - Desktop/Tablet (`md:`+): Frosted container, refined sticky header, directional sort indicators, column chooser, multi-select, pill pagination, isolated PDF/Excel/CSV export.
 * - Mobile (`<md`): Spacious interactive touch cards.
 */
export function DataTable<T extends object>({
  rows,
  columns,
  emptyText = 'لا توجد بيانات مطابقة حاليًا',
  pageSize = 15,
  mobileCard,
  enablePrint = true,
  enableExport = true,
  enableExcel,
  enableCsv,
  exportTitle,
  searchable = true,
  searchPlaceholder,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  emptyText?: string;
  pageSize?: number;
  mobileCard?: (row: T) => React.ReactNode;
  enablePrint?: boolean;
  enableExport?: boolean;
  enableExcel?: boolean;
  enableCsv?: boolean;
  exportTitle?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
}) {
  const { user, activeWorld, activeCurrency, locale, fmtMoneyText, fmtNum, fmtUnit, openPrintPreview, toast, activeSection } = useApp();
  const isAr = locale === 'ar';
  const [sortKey, setSortKey] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [tableQuery, setTableQuery] = useState('');
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultVisible === false).map((c) => c.key))
  );
  const [showColMenu, setShowColMenu] = useState(false);
  const [colMounted, setColMounted] = useState(false);
  const [colPos, setColPos] = useState<{ top: number; left: number; openUp: boolean; bottom: number }>({
    top: 0,
    left: 0,
    openUp: false,
    bottom: 0,
  });
  const colBtnRef = useRef<HTMLButtonElement>(null);
  const colMenuRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    setColMounted(true);
  }, []);

  const measureColMenu = useCallback(() => {
    const el = colBtnRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = 256;
    const isRtl = document.documentElement.dir === 'rtl';
    let left = isRtl ? rect.left : rect.right - w;
    if (left < 8) left = 8;
    if (left + w > vw - 8) left = Math.max(8, vw - w - 8);
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    return {
      top: Math.max(8, rect.bottom + 8),
      bottom: Math.max(8, vh - rect.top + 8),
      left,
      openUp,
    };
  }, []);

  useEffect(() => {
    if (!showColMenu) return;
    const onPos = (e: Event) => {
      if (e.target instanceof Node && colMenuRef.current?.contains(e.target)) return;
      const m = measureColMenu();
      if (m) setColPos(m);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (colBtnRef.current?.contains(t) || colMenuRef.current?.contains(t)) return;
      setShowColMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowColMenu(false);
    };
    window.addEventListener('resize', onPos);
    window.addEventListener('scroll', onPos, true);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', onPos);
      window.removeEventListener('scroll', onPos, true);
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [showColMenu, measureColMenu]);

  const visibleCols = useMemo(() => columns.filter((c) => !hiddenCols.has(c.key)), [columns, hiddenCols]);

  const filteredRows = useMemo(() => {
    const q = tableQuery.trim();
    if (!searchable || !q) return rows;
    return rows.filter((row) => {
      const rec = row as Record<string, unknown>;
      for (const val of Object.values(rec)) {
        if (typeof val === 'string' || typeof val === 'number') {
          if (matchesSmartSearch(val, q)) return true;
        }
      }
      for (const c of columns) {
        if (c.exportValue && matchesSmartSearch(c.exportValue(row), q)) return true;
        if (c.sortValue && matchesSmartSearch(c.sortValue(row), q)) return true;
        const rendered = extractReactNodeText(c.render(row));
        if (rendered && matchesSmartSearch(rendered, q)) return true;
      }
      return false;
    });
  }, [rows, columns, tableQuery, searchable]);

  const sorted = useMemo(() => {
    if (!sortKey) return filteredRows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (typeof av === 'number' && typeof bv === 'number') return sortDir === 'asc' ? av - bv : bv - av;
      return sortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
  }, [filteredRows, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  if (rows.length === 0) {
    return (
      <div className="bravo-card py-14 px-6 flex flex-col items-center justify-center gap-3 text-center">
        <div
          className="flex h-12 w-12 items-center justify-center rounded-2xl border"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          <Icon3D name="inbox" size="2xl" />
        </div>
        <p className="text-sm font-bold" style={{ color: 'var(--text-muted)' }}>
          {emptyText}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Mobile Quick Search (<768px) */}
      {searchable && rows.length > 0 && (
        <div className="md:hidden print:hidden bravo-filter-bar flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Icon3D name="search" size="xs" glow={false} className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={tableQuery}
              onChange={(e) => {
                setTableQuery(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder || (isAr ? 'بحث سريع في الجدول...' : 'Quick filter table...')}
              className="bravo-input w-full min-h-[2.1rem] h-[2.1rem] ps-8 pe-7 text-xs"
            />
            {tableQuery && (
              <button
                type="button"
                onClick={() => {
                  setTableQuery('');
                  setPage(1);
                }}
                aria-label={isAr ? 'مسح البحث' : 'Clear'}
                className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-[10px] font-black text-white cursor-pointer"
                style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)' }}
              >
                ×
              </button>
            )}
          </div>
          <span
            className="font-num shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold text-white"
            style={{ background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)' }}
          >
            {tableQuery.trim() ? `${sorted.length}/${rows.length}` : rows.length}
          </span>
        </div>
      )}

      {/* Mobile Touch Cards (<768px) */}
      <div className="grid grid-cols-1 gap-3 md:hidden print:hidden">
        {paged.length === 0 && tableQuery.trim() ? (
          <div className="bravo-card py-10 px-4 flex flex-col items-center justify-center gap-2 text-center">
            <p className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              {isAr ? 'لا توجد نتائج مطابقة للبحث' : 'No rows match your search'}
            </p>
            <button
              type="button"
              onClick={() => {
                setTableQuery('');
                setPage(1);
              }}
              className="bravo-btn bravo-btn-primary rounded-lg px-3 py-1 text-[11px]"
            >
              {isAr ? 'عرض الكل' : 'Show all'}
            </button>
          </div>
        ) : paged.map((row, idx) => {
          const rid = String((row as Record<string, unknown>).id ?? idx);
          return mobileCard ? (
            <div key={rid} className="bravo-tile-interactive rounded-[var(--radius-card)]">{mobileCard(row)}</div>
          ) : (
            <div key={rid} className="bravo-table-shell bravo-tile-interactive p-4 space-y-2.5">
              {visibleCols.map((c) => (
                <div
                  key={c.key}
                  className="flex items-center justify-between gap-3 text-xs pb-2 last:pb-0 border-b last:border-b-0"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="shrink-0 font-bold" style={{ color: 'var(--text-muted)' }}>
                    {c.header}
                  </span>
                  <div className="min-w-0 text-end">{c.render(row)}</div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Desktop / Tablet Unified Luxury Table */}
      <div className="hidden md:block print:block bravo-table-shell overflow-visible!">
        {/* Integrated Table Control Bar */}
        <div
          className="bravo-table-bar flex flex-wrap items-center justify-between gap-2.5 text-xs no-print rounded-t-[calc(var(--radius-card)-1px)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <span
              className="bravo-table-count bravo-kpi-stat inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold text-[11px] border shrink-0"
              style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-medium)', color: 'var(--text-primary)' }}
            >
              <span className="font-num font-black" style={{ color: 'var(--accent-bright)' }}>
                {tableQuery.trim() ? `${sorted.length} / ${rows.length}` : sorted.length}
              </span>
              <span>{isAr ? 'سجل' : 'rows'}</span>
            </span>
            {searchable && (
              <div className="bravo-table-search relative min-w-[180px] max-w-[310px] flex-1">
                <Icon3D name="search" size="xs" glow={false} className="absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={tableQuery}
                  onChange={(e) => {
                    setTableQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={searchPlaceholder || (isAr ? 'فلتر بحث سريع في الجدول...' : 'Quick filter table...')}
                  className="bravo-input w-full min-h-[2rem] h-[2rem] ps-8 pe-7 text-[11.5px] font-semibold"
                />
                {tableQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setTableQuery('');
                      setPage(1);
                    }}
                    aria-label={isAr ? 'مسح البحث' : 'Clear'}
                    className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-px text-[10px] font-black text-white cursor-pointer"
                    style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)' }}
                  >
                    ×
                  </button>
                )}
              </div>
            )}
            {selected.size > 0 && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold border border-white/15 text-white shadow-xs"
                style={{
                  background: solidGradientFor('var(--accent)').bg,
                }}
              >
                <span>محدد:</span>
                <span className="font-num">{selected.size}</span>
              </span>
            )}
          </div>
          <div className="relative flex flex-wrap items-center gap-1.5">
            {(enablePrint || (enableExport && sorted.length > 0 && (enableExcel !== false || enableCsv !== false))) && (() => {
              const buildTableBundle = () => {
                const expCols = visibleCols.filter((c) => !isNonExportableColumn(c));
                const targetRows =
                  selected.size > 0
                    ? sorted.filter((r, i) => selected.has(String((r as Record<string, unknown>).id ?? i)))
                    : sorted;
                const secTitle = exportTitle || (typeof document !== 'undefined' ? document.querySelector('main h1')?.textContent?.trim() : '') || 'تقرير جدولي';
                const secTheme = getSectionTheme(activeSection, activeWorld);
                const hdrs = expCols.map((c) => c.header);
                const dataRows = targetRows.map((row) =>
                  expCols.map((c) => {
                    if (c.exportValue) return c.exportValue(row);
                    const rendered = extractReactNodeText(c.render(row));
                    if (rendered) return rendered;
                    if (c.sortValue) return c.sortValue(row);
                    return '';
                  })
                );
                return {
                  title: secTitle,
                  hdrs,
                  dataRows,
                  count: targetRows.length,
                  bundle: buildGenericTableBundle({
                    title: secTitle,
                    subtitle: selected.size > 0
                      ? `سجلات محددة: ${targetRows.length} من ${sorted.length}`
                      : `إجمالي السجلات: ${targetRows.length}`,
                    headers: hdrs,
                    rows: dataRows,
                    accentHex: secTheme.accent,
                    ctx: {
                      companyName: user?.companyName || 'BRAVO ERP 2027',
                      tenantSlug: user?.tenantSlug,
                      printedBy: user?.fullName,
                      departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
                      currencyCode: activeCurrency,
                      locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
                      fmtMoneyText,
                      fmtNum,
                      fmtUnit,
                    },
                  }),
                };
              };
              return (
                <>
                  {enablePrint && (
                    <button
                      type="button"
                      onClick={() => openPrintPreview(buildTableBundle().bundle)}
                      title={selected.size > 0 ? `طباعة / PDF (${selected.size} محدد)` : 'معاينة وطباعة الجدول فقط (PDF)'}
                      className="bravo-btn bravo-btn-info inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px]"
                    >
                      <Icon3D name="printer" className="h-3.5 w-3.5" glow={false} />
                      <span>طباعة / PDF</span>
                    </button>
                  )}
                  {enableExport && sorted.length > 0 && (enableExcel !== false || enableCsv !== false) && (
                    <>
                      {enableExcel !== false && (
                        <button
                          type="button"
                          onClick={() => {
                            const t = buildTableBundle();
                            if (t.bundle.xlsxSheets) {
                              downloadXlsxFile(t.bundle.doc.fileName, t.bundle.xlsxSheets, {
                                title: t.title,
                                company: user?.companyName || 'BRAVO ERP 2027',
                                creator: user?.fullName || 'BRAVO ERP 2027',
                              });
                              toast(`تم تصدير ${t.count} سجل إلى Excel (.xlsx)`, 'success');
                            }
                          }}
                          title={selected.size > 0 ? `تصدير Excel (${selected.size} محدد)` : 'تصدير الجدول إلى Excel أصلي (.xlsx)'}
                          className="bravo-btn bravo-btn-primary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px]"
                        >
                          <Icon3D name="download" className="h-3.5 w-3.5" glow={false} />
                          <span>Excel</span>
                        </button>
                      )}
                      {enableCsv !== false && (
                        <button
                          type="button"
                          onClick={() => {
                            const t = buildTableBundle();
                            downloadCsvFile(t.bundle.doc.fileName, t.hdrs, t.dataRows);
                            toast(`تم تصدير ${t.count} سجل إلى CSV`, 'success');
                          }}
                          title="تصدير CSV (UTF-8)"
                          className="bravo-btn bravo-btn-secondary hidden sm:inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px]"
                        >
                          <span>CSV</span>
                        </button>
                      )}
                    </>
                  )}
                </>
              );
            })()}
            <button
              ref={colBtnRef}
              type="button"
              onClick={() => {
                if (!showColMenu) {
                  const m = measureColMenu();
                  if (m) setColPos(m);
                }
                setShowColMenu((v) => !v);
              }}
              aria-expanded={showColMenu}
              className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold"
              style={
                showColMenu
                  ? {
                      borderColor: 'var(--accent-bright)',
                      boxShadow: '0 0 0 3px color-mix(in srgb, var(--accent) 22%, transparent)',
                    }
                  : undefined
              }
            >
              <Icon3D name="columns" className="h-4 w-4" glow={false} />
              <span>الأعمدة</span>
              {hiddenCols.size > 0 && (
                <span
                  className="font-num rounded-full px-1.5 py-0.2 text-[9.5px] font-extrabold text-white"
                  style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))' }}
                >
                  {visibleCols.length}/{columns.length}
                </span>
              )}
              <ChevronDown
                className={`h-3 w-3 transition-transform duration-200 ${showColMenu ? 'rotate-180' : ''}`}
                style={{ color: 'var(--text-muted)' }}
              />
            </button>
            {colMounted &&
              createPortal(
                <AnimatePresence>
                  {showColMenu && (
                    <motion.div
                      ref={colMenuRef}
                      initial={{ opacity: 0, y: colPos.openUp ? 6 : -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: colPos.openUp ? 4 : -4, scale: 0.96 }}
                      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                      className="bravo-popover fixed z-[150] w-64 p-2 space-y-1.5 no-print"
                      style={{
                        position: 'fixed',
                        ...(colPos.openUp ? { bottom: colPos.bottom } : { top: colPos.top }),
                        left: colPos.left,
                      }}
                    >
                      <div
                        className="flex items-center justify-between gap-2 px-2 py-1.5 border-b"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-extrabold">إظهار / إخفاء الأعمدة</span>
                          <span
                            className="font-num rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold text-white"
                            style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))' }}
                          >
                            {visibleCols.length}/{columns.length}
                          </span>
                        </div>
                        {hiddenCols.size > 0 && (
                          <button
                            type="button"
                            onClick={() => setHiddenCols(new Set())}
                            className="bravo-btn bravo-btn-primary inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                          >
                            <Icon3D name="reset" size="xs" glow={false} />
                            إظهار الكل
                          </button>
                        )}
                      </div>
                      <div className="bravo-menu-scroll max-h-64 overflow-y-auto space-y-0.5 pe-0.5">
                        {columns.map((c) => {
                          const isVis = !hiddenCols.has(c.key);
                          const isLastVis = isVis && visibleCols.length <= 1;
                          return (
                            <button
                              key={c.key}
                              type="button"
                              disabled={isLastVis}
                              onClick={() => {
                                setHiddenCols((prev) => {
                                  const n = new Set(prev);
                                  if (n.has(c.key)) n.delete(c.key);
                                  else if (n.size < columns.length - 1) n.add(c.key);
                                  return n;
                                });
                              }}
                              className={`bravo-option py-1.5 ${isLastVis ? 'opacity-55 cursor-not-allowed' : ''}`}
                            >
                              <span className="truncate text-xs font-bold">{c.header}</span>
                              <span
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all"
                                style={
                                  isVis
                                    ? {
                                        background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                                        borderColor: 'rgba(255,255,255,0.28)',
                                        color: '#ffffff',
                                        boxShadow: '0 4px 10px -4px color-mix(in srgb, var(--accent) 75%, transparent)',
                                      }
                                    : {
                                        background: 'var(--bg-elevated)',
                                        borderColor: 'var(--border-medium)',
                                      }
                                }
                              >
                                {isVis && <Check className="h-3 w-3 stroke-[3]" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>,
                document.body
              )}
          </div>
        </div>

        <div
          className={`bravo-table-scroll max-h-[68vh] ${
            totalPages > 1 ? '' : 'rounded-b-[calc(var(--radius-card)-1px)]'
          }`}
        >
          <table className="bravo-table">
            <thead>
              <tr>
                <th className="w-11 text-center no-print">
                  <input
                    type="checkbox"
                    checked={paged.length > 0 && paged.every((r, i) => selected.has(String((r as Record<string, unknown>).id ?? i)))}
                    onChange={(e) => {
                      if (e.target.checked) setSelected(new Set(paged.map((r, i) => String((r as Record<string, unknown>).id ?? i))));
                      else setSelected(new Set());
                    }}
                  />
                </th>
                {visibleCols.map((c) => {
                  const isSorted = sortKey === c.key;
                  const hideInPrint = isNonExportableColumn(c);
                  return (
                    <th
                      key={c.key}
                      data-sorted={isSorted ? 'true' : undefined}
                      className={`text-center${hideInPrint ? ' no-print' : ''}`}
                    >
                      {c.sortValue ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(c.key)}
                          className="inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors hover:text-[var(--text-primary)]"
                        >
                          <span>{c.header}</span>
                          {isSorted ? (
                            sortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-45" />
                          )}
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 && tableQuery.trim() ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="py-10 text-center">
                    <div className="inline-flex flex-col items-center gap-2">
                      <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                        {isAr ? `لا توجد سجلات مطابقة لـ "${tableQuery.trim()}"` : `No rows matching "${tableQuery.trim()}"`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setTableQuery('');
                          setPage(1);
                        }}
                        className="bravo-btn bravo-btn-primary rounded-lg px-3 py-1 text-[11px]"
                      >
                        {isAr ? 'مسح فلتر البحث' : 'Clear search'}
                      </button>
                    </div>
                  </td>
                </tr>
              ) : paged.map((row, idx) => {
                const rid = String((row as Record<string, unknown>).id ?? idx);
                const isSel = selected.has(rid);
                return (
                  <tr
                    key={rid}
                    data-selected={isSel ? 'true' : undefined}
                    style={{ '--row-i': Math.min(idx, 12) } as React.CSSProperties}
                  >
                    <td className="text-center no-print">
                      <input
                        type="checkbox"
                        checked={isSel}
                        onChange={() => {
                          setSelected((prev) => {
                            const n = new Set(prev);
                            if (n.has(rid)) n.delete(rid);
                            else n.add(rid);
                            return n;
                          });
                        }}
                      />
                    </td>
                    {visibleCols.map((c) => (
                      <td
                        key={c.key}
                        className={`text-center${isNonExportableColumn(c) ? ' no-print' : ''}`}
                      >
                        {c.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Integrated Desktop Pagination Footer */}
        {totalPages > 1 && (
          <div
            className="bravo-table-footer flex items-center justify-between text-xs no-print rounded-b-[calc(var(--radius-card)-1px)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span>صفحة</span>
              <strong className="font-num" style={{ color: 'var(--text-primary)' }}>{safePage}</strong>
              <span>من</span>
              <span className="font-num">{totalPages}</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-bold disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5 rtl:rotate-0 ltr:rotate-180" /> السابق
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-bold disabled:opacity-35"
              >
                التالي <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-0 ltr:rotate-180" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Pagination (<768px) */}
      {totalPages > 1 && (
        <div className="flex md:hidden items-center justify-between text-xs no-print pt-1" style={{ color: 'var(--text-muted)' }}>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span>صفحة</span>
            <strong className="font-num" style={{ color: 'var(--text-primary)' }}>{safePage}</strong>
            <span>من</span>
            <span className="font-num">{totalPages}</span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-bold disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5 rtl:rotate-0 ltr:rotate-180" /> السابق
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-bold disabled:opacity-35"
            >
              التالي <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-0 ltr:rotate-180" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-5">
      <div className="bravo-card h-36 p-6 space-y-3">
        <div className="h-3 w-32 rounded-full bravo-shimmer" />
        <div className="h-7 w-72 max-w-full rounded-xl bravo-shimmer" />
        <div className="h-3 w-96 max-w-full rounded-full bravo-shimmer" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="bravo-card p-5 space-y-3.5">
            <div className="flex justify-between items-center">
              <div className="h-3 w-24 rounded-full bravo-shimmer" />
              <div className="h-9 w-9 rounded-xl bravo-shimmer" />
            </div>
            <div className="h-8 w-36 rounded-xl bravo-shimmer" />
            <div className="h-6 w-full rounded-lg bravo-shimmer opacity-60" />
            <div className="h-2.5 w-28 rounded-full bravo-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  const tone = {
    success: {
      bg: 'linear-gradient(135deg, #059669 0%, #047857 55%, #065f46 100%)',
      border: 'rgba(52, 211, 153, 0.55)',
      glow: 'rgba(16, 185, 129, 0.45)',
      icon: <Icon3D name="toast_success" className="h-5 w-5" glow={false} />,
    },
    error: {
      bg: 'linear-gradient(135deg, #e11d48 0%, #be123c 55%, #881337 100%)',
      border: 'rgba(251, 113, 133, 0.55)',
      glow: 'rgba(244, 63, 94, 0.45)',
      icon: <Icon3D name="toast_error" className="h-5 w-5" glow={false} />,
    },
    warning: {
      bg: 'linear-gradient(135deg, #d97706 0%, #b45309 55%, #78350f 100%)',
      border: 'rgba(251, 191, 36, 0.55)',
      glow: 'rgba(245, 158, 11, 0.45)',
      icon: <Icon3D name="toast_warning" className="h-5 w-5" glow={false} />,
    },
    info: {
      bg: 'linear-gradient(135deg, #0284c7 0%, #0369a1 55%, #075985 100%)',
      border: 'rgba(56, 189, 248, 0.55)',
      glow: 'rgba(14, 165, 233, 0.45)',
      icon: <Icon3D name="toast_info" className="h-5 w-5" glow={false} />,
    },
  };
  return (
    <div className="fixed bottom-20 md:bottom-6 end-5 z-[160] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none no-print">
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => {
          const cfg = tone[t.kind];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 28, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 440, damping: 30 }}
              className="pointer-events-auto relative overflow-hidden rounded-2xl border px-4 py-3.5 text-xs sm:text-[13px] font-bold text-white flex items-center gap-3"
              style={{
                background: cfg.bg,
                borderColor: cfg.border,
                boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 18px 42px -12px ${cfg.glow}, 0 10px 24px -10px rgba(0,0,0,0.65)`,
              }}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 -end-6 h-20 w-20 rounded-full bg-white/15 blur-xl"
              />
              <span className="relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-black/20 border border-white/20">
                {cfg.icon}
              </span>
              <span className="relative z-10 flex-1 leading-snug text-white">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="relative z-10 inline-flex items-center gap-1 rounded-lg border border-white/30 px-2 py-1 text-[10.5px] font-extrabold text-white transition-colors cursor-pointer shrink-0 hover:brightness-110"
                style={{ background: '#0f172a' }}
                aria-label="إغلاق"
              >
                <Icon3D name="close" size="xs" glow={false} />
                <span>إغلاق</span>
              </button>
              <motion.span
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 4.4, ease: 'linear' }}
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left bg-white/45"
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function ImageLightbox() {
  const { lightboxImage, setLightboxImage } = useApp();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!lightboxImage) return;
    lockBodyScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockBodyScroll();
    };
  }, [lightboxImage, setLightboxImage]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {lightboxImage && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="bravo-modal-backdrop fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6 no-print"
          onClick={() => setLightboxImage(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="bravo-modal-panel relative max-w-4xl max-h-[90vh] flex flex-col items-center overflow-hidden rounded-[22px]"
            onClick={(e) => e.stopPropagation()}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[4px] z-20"
              style={{ background: 'linear-gradient(90deg, var(--accent-deep), var(--accent), var(--accent-bright), var(--accent), var(--accent-deep))' }}
            />
            <div className="bravo-modal-header w-full flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-xs sm:text-sm font-black truncate">
                {lightboxImage.caption || 'معاينة الصورة'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <kbd
                  className="hidden sm:inline-flex rounded-lg border px-2 py-0.5 font-num text-[10px] font-extrabold"
                  style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-medium)', color: 'var(--text-secondary)' }}
                >
                  ESC
                </kbd>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="bravo-modal-close"
                  aria-label="إغلاق المعاينة"
                >
                  <Icon3D name="close" size="xs" glow={false} />
                  <span>إغلاق</span>
                </button>
              </div>
            </div>
            <div className="p-2.5 sm:p-3 flex items-center justify-center">
              <img
                src={assetUrl(lightboxImage.src)}
                alt={lightboxImage.caption || 'Preview'}
                className="max-h-[78vh] max-w-[90vw] w-auto h-auto rounded-2xl object-contain border border-white/20 shadow-2xl bg-[#06080d]"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/**
 * Full-Bleed Responsive Image Stage.
 * Fills 100% of its frame edge-to-edge (`object-cover`) across every screen width,
 * aspect ratio, and DPI with zero letterbox gaps or sub-pixel hairlines.
 * Pass `fit="contain"` only when uncropped framing inside a soft ambient backdrop is explicitly desired.
 */
export const FullFrameImage = React.memo(function FullFrameImage({
  src,
  alt,
  className = '',
  imgClassName = '',
  fit = 'cover',
  objectPosition = 'center',
  backdrop = false,
  zoomable = false,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fit?: 'cover' | 'contain';
  objectPosition?: string;
  backdrop?: boolean;
  zoomable?: boolean;
  loading?: 'eager' | 'lazy';
}) {
  const { setLightboxImage } = useApp();
  const resolved = assetUrl(src);
  const showBackdrop = fit === 'contain' && backdrop !== false;

  const inner = (
    <>
      {showBackdrop && (
        <img
          src={resolved}
          alt=""
          aria-hidden="true"
          loading={loading}
          decoding="async"
          className="bravo-img-backdrop"
        />
      )}
      <img
        src={resolved}
        alt={alt}
        loading={loading}
        decoding="async"
        style={objectPosition !== 'center' ? { objectPosition } : undefined}
        className={`bravo-img-full ${fit === 'contain' ? 'bravo-img-contain' : ''} bravo-img-zoom select-none ${imgClassName}`}
      />
      {zoomable && (
        <span className="pointer-events-none absolute bottom-2.5 end-2.5 z-10 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/25 bg-[#06080d] opacity-0 transition-opacity duration-150 group-hover/img:opacity-100 shadow-lg">
          <Icon3D name="zoom_in" size="sm" glow={false} />
        </span>
      )}
    </>
  );

  if (zoomable) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          setLightboxImage({ src: resolved, caption: alt });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            setLightboxImage({ src: resolved, caption: alt });
          }
        }}
        title={alt}
        className={`bravo-img-stage group/img cursor-zoom-in ${className}`}
      >
        {inner}
      </div>
    );
  }

  return <div className={`bravo-img-stage ${className}`}>{inner}</div>;
});

const GENERIC_DEPT_IMG_RE =
  /(?:^|\/)images\/dept-(?:detergents|cosmetics|perfumes)\.(?:jpg|jpeg|png|webp)(?:[?#].*)?$/i;

/** Returns true only when an item carries its own uploaded/unique image rather than repeating the shared department showcase photo. */
export function hasCustomImage(url?: string | null): boolean {
  const s = (url || '').trim();
  if (!s) return false;
  return !GENERIC_DEPT_IMG_RE.test(s);
}

export function ZoomableThumb({
  src,
  alt,
  className = 'h-11 w-[78px]',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const { setLightboxImage } = useApp();
  if (!src) {
    return (
      <div
        className={`${className} rounded-xl inline-flex items-center justify-center text-[10px] font-extrabold border shrink-0`}
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        {alt.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  const resolved = assetUrl(src);
  return (
    <button
      type="button"
      onClick={() => setLightboxImage({ src: resolved, caption: alt })}
      className={`${className} bravo-img-stage group relative rounded-xl overflow-hidden border shrink-0 cursor-zoom-in shadow-sm p-0`}
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <img src={resolved} alt={alt} loading="lazy" decoding="async" className="bravo-img-full bravo-img-zoom select-none" />
      <span className="absolute inset-x-0 bottom-0 z-10 py-0.5 text-[9px] font-extrabold text-white text-center opacity-0 group-hover:opacity-100 flex items-center justify-center gap-0.5 transition-opacity" style={{ background: 'rgba(15,23,42,0.88)' }}>
        <Icon3D name="zoom_in" size="xs" glow={false} />
        <span>تكبير</span>
      </span>
    </button>
  );
}

/**
 * Unified Edit + Delete inline action buttons used across every table row,
 * grid card, and detail page header in BRAVO ERP.
 */
export function RowActionButtons({
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
  showLabels = true,
  size = 'xs',
  disabled = false,
  className = '',
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
  showLabels?: boolean;
  size?: 'xs' | 'sm';
  disabled?: boolean;
  className?: string;
}) {
  const { locale } = useApp();
  const isAr = locale === 'ar';
  const eLabel = editLabel || (isAr ? 'تعديل' : 'Edit');
  const dLabel = deleteLabel || (isAr ? 'حذف' : 'Delete');
  const alwaysLabel = showLabels !== false;
  const btnCls =
    size === 'sm'
      ? 'h-8 px-2.5 text-[11px] gap-1.5 rounded-xl'
      : 'h-7 px-2 text-[10.5px] gap-1 rounded-lg';
  const iconCls = size === 'sm' ? 'h-3.5 w-3.5' : 'h-3 w-3';

  return (
    <div
      className={`bravo-row-actions inline-flex items-center justify-center gap-1.5 shrink-0 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {onEdit && (
        <button
          type="button"
          disabled={disabled}
          title={eLabel}
          aria-label={eLabel}
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          className={`bravo-btn bravo-btn-info inline-flex items-center justify-center font-extrabold whitespace-nowrap ${btnCls}`}
        >
          <Pencil className={iconCls} />
          {alwaysLabel && <span>{eLabel}</span>}
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          disabled={disabled}
          title={dLabel}
          aria-label={dLabel}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className={`bravo-btn bravo-btn-danger inline-flex items-center justify-center font-extrabold whitespace-nowrap ${btnCls}`}
        >
          <Trash2 className={iconCls} />
          {alwaysLabel && <span>{dLabel}</span>}
        </button>
      )}
    </div>
  );
}

/**
 * Shared high-clarity confirmation dialog for deleting any record.
 */
export function ConfirmDeleteModal({
  open,
  onClose,
  onConfirm,
  title,
  itemName,
  warning,
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title?: string;
  itemName?: string;
  warning?: string;
  busy?: boolean;
}) {
  const { locale } = useApp();
  const isAr = locale === 'ar';
  const [internalBusy, setInternalBusy] = useState(false);
  const loading = busy || internalBusy;

  const handleConfirm = async () => {
    if (loading) return;
    setInternalBusy(true);
    try {
      await onConfirm();
    } finally {
      setInternalBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !loading && onClose()}
      title={title || (isAr ? 'تأكيد الحذف' : 'Confirm Delete')}
      subtitle={isAr ? 'إجراء نهائي — يرجى المراجعة قبل المتابعة' : 'Permanent action — review before confirming'}
      accent="#e11d48"
      icon={<AlertTriangle className="h-5 w-5" />}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div
          className="rounded-2xl border-2 p-4 flex items-start gap-3"
          style={{
            background: 'color-mix(in srgb, #e11d48 12%, var(--bg-elevated))',
            borderColor: 'color-mix(in srgb, #f43f5e 52%, var(--border-medium))',
          }}
        >
          <span
            className="h-10 w-10 rounded-xl shrink-0 inline-flex items-center justify-center text-white shadow-sm"
            style={{ background: 'linear-gradient(135deg, #f43f5e 0%, #be123c 100%)' }}
          >
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs sm:text-sm font-black" style={{ color: 'var(--text-primary)' }}>
              {isAr ? 'هل أنت متأكد من حذف هذا السجل؟' : 'Are you sure you want to delete this record?'}
            </div>
            {itemName && (
              <div
                className="inline-block max-w-full break-words rounded-lg border px-2.5 py-1 text-xs font-extrabold"
                style={{ background: 'var(--bg-surface)', borderColor: 'color-mix(in srgb, #e11d48 42%, var(--border-medium))', color: 'var(--text-primary)' }}
              >
                {itemName}
              </div>
            )}
            <p className="text-[11px] leading-relaxed font-medium" style={{ color: 'var(--text-secondary)' }}>
              {warning || (isAr ? 'سيتم الحذف بشكل نهائي مع تنظيف الروابط التابعة بأمان.' : 'This action permanently deletes the record and cleans up dependent links safely.')}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="bravo-btn bravo-btn-ghost w-full sm:w-auto px-4 py-2 text-xs rounded-xl"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirm}
            className="bravo-btn bravo-btn-danger w-full sm:w-auto px-4 py-2 text-xs rounded-xl"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            <span>{isAr ? 'تأكيد الحذف' : 'Delete'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

export interface QuickEditField {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'textarea' | 'select' | 'checkbox' | 'password';
  options?: { value: string; label: string }[];
  step?: string;
  placeholder?: string;
  required?: boolean;
  fullWidth?: boolean;
  hint?: string;
}

/**
 * Unified, responsive 2-column executive edit modal used across every ERP module
 * so editing any record has the exact same clear styling & UX.
 */
export function QuickEditModal({
  open,
  onClose,
  title,
  subtitle,
  fields,
  initialValues,
  onSave,
  saveLabel,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  fields: QuickEditField[];
  initialValues: Record<string, string | number | boolean | null | undefined>;
  onSave: (values: Record<string, string | boolean>) => Promise<void>;
  saveLabel?: string;
  maxWidth?: string;
}) {
  const { locale } = useApp();
  const isAr = locale === 'ar';
  const [vals, setVals] = useState<Record<string, string | boolean>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const next: Record<string, string | boolean> = {};
    for (const f of fields) {
      const raw = initialValues[f.key];
      if (f.type === 'checkbox') {
        next[f.key] = Boolean(raw);
      } else {
        next[f.key] = raw === null || raw === undefined ? '' : String(raw);
      }
    }
    setVals(next);
  }, [open, fields, initialValues]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave(vals);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={title}
      subtitle={subtitle}
      icon={<Pencil className="h-4.5 w-4.5" />}
      maxWidth={maxWidth}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {fields.map((f) => {
            const v = vals[f.key];
            const spanCls = f.fullWidth || f.type === 'textarea' ? 'sm:col-span-2' : '';
            if (f.type === 'checkbox') {
              return (
                <label
                  key={f.key}
                  className={`${spanCls} flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 cursor-pointer`}
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {f.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(v)}
                    onChange={(e) => setVals((prev) => ({ ...prev, [f.key]: e.target.checked }))}
                    className="h-4 w-4 cursor-pointer"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                </label>
              );
            }
            return (
              <div key={f.key} className={`${spanCls} space-y-1`}>
                <label className="block text-[11px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                  {f.label}
                  {f.required && <span className="text-rose-500 ms-1">*</span>}
                </label>
                {f.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    value={String(v ?? '')}
                    placeholder={f.placeholder}
                    required={f.required}
                    onChange={(e) => setVals((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    className="bravo-input w-full text-xs resize-y"
                  />
                ) : f.type === 'select' ? (
                  <BravoSelect
                    value={String(v ?? '')}
                    required={f.required}
                    onValueChange={(val) => setVals((prev) => ({ ...prev, [f.key]: val }))}
                    options={(f.options || []).map((opt) => ({ value: opt.value, label: opt.label }))}
                    className="bravo-input w-full text-xs"
                  />
                ) : (
                  <input
                    type={f.type || 'text'}
                    step={f.type === 'number' ? f.step || 'any' : undefined}
                    value={String(v ?? '')}
                    placeholder={f.placeholder}
                    required={f.required}
                    onChange={(e) => setVals((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    className={`bravo-input w-full text-xs ${f.type === 'number' ? 'font-num' : ''}`}
                  />
                )}
                {f.hint && (
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {f.hint}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-3.5 border-t" style={{ borderColor: 'var(--border-medium)' }}>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="bravo-btn bravo-btn-ghost w-full sm:w-auto px-4 py-2 text-xs rounded-xl"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="bravo-btn bravo-btn-primary w-full sm:w-auto px-5 py-2 text-xs rounded-xl"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            <span>{saveLabel || (isAr ? 'حفظ التعديلات' : 'Save Changes')}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

export interface ServerPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
  hasPrev: boolean;
  nextCursor?: string | null;
}

/**
 * Solid, high-contrast server-side pagination toolbar for high-volume ERP tables
 * (supports navigating millions of rows without pulling full tables into memory).
 */
export function ServerPaginationBar({
  meta,
  onPageChange,
  onLimitChange,
  loading = false,
  labelAr = 'سجل',
  labelEn = 'records',
  pageSizes = [25, 50, 100, 200],
}: {
  meta?: ServerPaginationMeta | null;
  onPageChange: (nextPage: number) => void;
  onLimitChange?: (nextLimit: number) => void;
  loading?: boolean;
  labelAr?: string;
  labelEn?: string;
  pageSizes?: number[];
}) {
  const { locale, fmtNum } = useApp();
  const isAr = locale === 'ar';
  if (!meta) return null;

  const { page, limit, total, totalPages, hasPrev, hasMore } = meta;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);

  const navBtnStyle = (disabled: boolean): React.CSSProperties =>
    disabled
      ? {
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
          cursor: 'not-allowed',
        }
      : {
          background: 'var(--bg-card)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        };

  return (
    <div
      className="bravo-card flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs no-print"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-center gap-2 font-num">
        <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
          {isAr
            ? `عرض ${fmtNum(from, 0)}–${fmtNum(to, 0)} من ${fmtNum(total, 0)} ${labelAr}`
            : `Showing ${fmtNum(from, 0)}–${fmtNum(to, 0)} of ${fmtNum(total, 0)} ${labelEn}`}
        </span>
        <span
          className="rounded-lg border px-2 py-0.5 text-[10.5px] font-extrabold text-white"
          style={{
            background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
            borderColor: 'var(--accent-deep)',
          }}
        >
          {isAr
            ? `صفحة ${fmtNum(page, 0)} / ${fmtNum(totalPages, 0)}`
            : `Page ${fmtNum(page, 0)} / ${fmtNum(totalPages, 0)}`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onLimitChange && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
              {isAr ? 'لكل صفحة:' : 'Per page:'}
            </span>
            <div className="w-[86px]">
              <BravoSelect
                value={String(limit)}
                onValueChange={(v) => onLimitChange(Number(v) || 50)}
                className="w-full py-1.5 text-xs"
                options={pageSizes.map((s) => ({ value: String(s), label: fmtNum(s, 0) }))}
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loading || !hasPrev}
            onClick={() => onPageChange(1)}
            className="bravo-btn rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap"
            style={navBtnStyle(loading || !hasPrev)}
          >
            {isAr ? 'الأولى' : 'First'}
          </button>
          <button
            type="button"
            disabled={loading || !hasPrev}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="bravo-btn rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap"
            style={navBtnStyle(loading || !hasPrev)}
          >
            {isAr ? 'السابق' : 'Prev'}
          </button>
          <button
            type="button"
            disabled={loading || !hasMore}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="bravo-btn rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap"
            style={navBtnStyle(loading || !hasMore)}
          >
            {isAr ? 'التالي' : 'Next'}
          </button>
          <button
            type="button"
            disabled={loading || !hasMore}
            onClick={() => onPageChange(totalPages)}
            className="bravo-btn rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap"
            style={navBtnStyle(loading || !hasMore)}
          >
            {isAr ? 'الأخيرة' : 'Last'}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Unified Solid Section Search & Filter Bar
 * Renders a crisp opaque search input + one or more unified BravoSelect filter dropdowns
 * + live solid match badge + one-click reset button across every section in the app.
 */
export interface SectionFilterConfig {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: BravoSelectOption[];
  minWidth?: number;
  searchable?: boolean;
}

export function SectionFilterBar({
  query,
  onQueryChange,
  placeholder,
  filters = [],
  totalCount,
  filteredCount,
  countLabel,
  onReset,
  trailing,
  className = '',
}: {
  query: string;
  onQueryChange: (val: string) => void;
  placeholder?: string;
  filters?: SectionFilterConfig[];
  totalCount?: number;
  filteredCount?: number;
  countLabel?: string;
  onReset?: () => void;
  trailing?: React.ReactNode;
  className?: string;
}) {
  const { locale, fmtNum } = useApp();
  const isAr = locale === 'ar';
  const hasActiveFilter =
    query.trim().length > 0 ||
    filters.some((f) => f.value !== 'all' && f.value !== '');

  const handleReset = () => {
    onQueryChange('');
    for (const f of filters) {
      const def = f.options.find((o) => o.value === 'all' || o.value === '')?.value ?? f.options[0]?.value ?? 'all';
      f.onChange(def);
    }
    onReset?.();
  };

  return (
    <div className={`bravo-filter-bar flex flex-wrap items-center gap-2.5 no-print ${className}`}>
      {/* Instant Search Input */}
      <div className="relative flex-1 min-w-[200px]">
        <Icon3D
          name="search"
          size="sm"
          glow={false}
          className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder || (isAr ? 'ابحث بالاسم أو الكود أو الحالة...' : 'Search by name, code, or status...')}
          className="bravo-input w-full h-9 min-h-[2.25rem] ps-9 pe-8 text-xs font-semibold"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label={isAr ? 'مسح البحث' : 'Clear search'}
            className="absolute end-1.5 top-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-black text-white cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)' }}
          >
            ×
          </button>
        )}
      </div>

      {/* Unified Solid Dropdown Filters */}
      {filters.map((f) => (
        <div key={f.id} className="shrink-0">
          <BravoSelect
            value={f.value}
            onValueChange={f.onChange}
            options={f.options}
            searchable={f.searchable}
            aria-label={f.label || f.id}
            menuMinWidth={f.minWidth ?? 190}
            className="bravo-input h-9 px-3 text-xs font-bold min-w-[138px]"
          />
        </div>
      ))}

      {/* Optional Trailing Controls */}
      {trailing}

      {/* Match Count & Reset */}
      {typeof totalCount === 'number' && typeof filteredCount === 'number' && (
        <span
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 h-9 text-[11px] font-extrabold text-white shrink-0 shadow-xs"
          style={{
            background: hasActiveFilter
              ? 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)'
              : 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
            borderColor: 'rgba(255,255,255,0.2)',
          }}
        >
          <span className="font-num font-black">
            {hasActiveFilter ? `${fmtNum(filteredCount, 0)} / ${fmtNum(totalCount, 0)}` : fmtNum(totalCount, 0)}
          </span>
          {countLabel && <span className="text-white/90">{countLabel}</span>}
        </span>
      )}

      {hasActiveFilter && (
        <button
          type="button"
          onClick={handleReset}
          className="bravo-btn bravo-btn-danger rounded-xl px-3 h-9 text-[11px] shrink-0"
        >
          <Icon3D name="reset" size="xs" glow={false} />
          <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
        </button>
      )}
    </div>
  );
}

