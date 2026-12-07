'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
} from 'lucide-react';
import { useApp } from './AppContext';
import { matchesDigitAgnostic } from '@/lib/numeral-engine';
import { FORMULATION_QUALITY_TIERS, normalizeQualityTier } from '@bravo/core/client';
import { assetUrl } from '@/lib/static-preview';
import { Icon3D, type Icon3DName } from './Icons3D';
import { WORLD_MAP } from '@/lib/worlds';
import { getSectionTheme } from '@/lib/section-themes';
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

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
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
  className = '',
}: {
  tabs?: { id: T; label: string; icon?: React.ReactNode; badge?: string | number; count?: string | number; color?: string }[];
  options?: { id: T; label: string; icon?: React.ReactNode; badge?: string | number; count?: string | number; color?: string }[];
  value: T;
  onChange: (id: T) => void;
  layoutGroup?: string;
  layoutId?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const autoId = useId();
  const group = layoutId || layoutGroup || autoId;
  const list = options || tabs || [];
  const padClass = size === 'sm' ? 'min-h-[32px] px-3 py-1 text-[11px]' : 'min-h-[38px] px-3.5 py-1.5 text-xs';
  return (
    <div
      className={`bravo-seg-track-3d inline-flex flex-wrap items-center gap-1 rounded-2xl p-1 max-w-full ${className}`}
    >
      {list.map((tab) => {
        const active = tab.id === value;
        const badgeVal = tab.badge ?? tab.count;
        const customBg = tab.color
          ? `linear-gradient(155deg, color-mix(in srgb, ${tab.color} 85%, #fff), ${tab.color} 52%, color-mix(in srgb, ${tab.color} 68%, #000))`
          : 'linear-gradient(155deg, var(--accent-bright) 0%, var(--accent) 52%, var(--accent-deep) 100%)';
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative inline-flex items-center justify-center gap-1.5 rounded-xl ${padClass} font-extrabold transition-all duration-200 cursor-pointer ${
              active ? '' : 'hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] hover:-translate-y-[0.5px]'
            }`}
            style={{ color: active ? 'var(--accent-contrast)' : 'var(--text-muted)' }}
          >
            {active && (
              <motion.span
                layoutId={`seg-${group}`}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="bravo-seg-pill-3d absolute inset-0 rounded-xl"
                style={{ background: customBg }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.icon}
              <span>{tab.label}</span>
              {badgeVal !== undefined && (
                <span
                  className="font-num rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold"
                  style={{
                    background: active ? 'rgba(0,0,0,0.22)' : 'var(--surface-pill)',
                    color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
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
  const { activeWorld, locale, activeSection, sectionTheming } = useApp();
  const isGlobalSys = ['control_plane', 'sync_center', 'update_center', 'settings'].includes(activeSection);
  const wCfg = activeWorld && !isGlobalSys ? WORLD_MAP[activeWorld] : null;
  const secTheme = getSectionTheme(activeSection, activeWorld);
  const useSec = Boolean(sectionTheming && activeWorld);
  const color = useSec ? secTheme.accent : accentVar || wCfg?.hex || 'var(--accent)';
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      className="group relative mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between pb-4 border-b"
      style={{
        borderColor: useSec
          ? `color-mix(in srgb, ${secTheme.accent} 32%, var(--border-subtle))`
          : 'var(--border-subtle)',
      }}
    >
      {useSec && (
        <motion.span
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 0.9 }}
          transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] rounded-full origin-center transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${secTheme.bright} 28%, ${secTheme.accent} 55%, transparent 100%)`,
          }}
        />
      )}
      <div className="flex items-start gap-3.5 min-w-0">
        {icon && (
          <div
            className="bravo-icon-tile-3d h-12 w-12 rounded-2xl text-white transition-all duration-300 group-hover:scale-[1.06] group-hover:-rotate-2"
            style={
              useSec
                ? {
                    background: secTheme.gradient,
                    borderColor: 'rgba(255,255,255,0.34)',
                    boxShadow: `0 12px 28px -10px ${secTheme.glow}, inset 0 1.5px 0 rgba(255,255,255,0.44), inset 0 -2.5px 0 rgba(0,0,0,0.28)`,
                  }
                : {
                    background: solidGradientFor(color).bg,
                    borderColor: solidGradientFor(color).border,
                    boxShadow: `${solidGradientFor(color).shadow}, inset 0 1.5px 0 rgba(255,255,255,0.42), inset 0 -2.5px 0 rgba(0,0,0,0.28)`,
                  }
            }
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 space-y-0.5">
          {kicker && (
            <div
              className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ${useSec ? 'bravo-section-kicker' : ''}`}
              style={useSec ? undefined : { color }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
              {kicker}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl lg:text-[26px] font-extrabold tracking-tight leading-tight">
              {title}
            </h1>
          </div>
          {subtitle && (
            <p className="text-xs sm:text-[13px] leading-relaxed max-w-3xl" style={{ color: 'var(--text-muted)' }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">{actions}</div>
      )}
    </motion.div>
  );
}

function solidGradientFor(accent?: string): { bg: string; border: string; badgeBg: string; shadow: string } {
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
    '#64748b': ['#475569', '#334155', '#1e293b'],
  };
  const hit = map[key];
  if (hit) {
    return {
      bg: `linear-gradient(135deg, ${hit[0]} 0%, ${hit[1]} 52%, ${hit[2]} 100%)`,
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
  const tone = solidGradientFor(accent);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
      <div
        onClick={onClick}
        className={`bravo-kpi-card group relative h-full overflow-hidden rounded-[var(--radius-card)] border p-5 flex flex-col justify-between gap-3 text-white ${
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
          className="pointer-events-none absolute -top-12 -end-12 h-32 w-32 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-150"
        />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <span className="text-[12.5px] font-bold block truncate text-white/95">
              {label}
            </span>
            {badge &&
              (typeof badge === 'string' ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-white border border-white/25 transition-transform duration-200 group-hover:scale-105"
                  style={{ background: tone.badgeBg }}
                >
                  {badge}
                </span>
              ) : (
                <div className="inline-flex transition-transform duration-200 group-hover:scale-105">{badge}</div>
              ))}
          </div>
          {icon && (
            <span
              className="bravo-icon-tile-3d h-11 w-11 rounded-2xl border-white/30 text-white transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3"
              style={{
                background: tone.badgeBg,
                boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.42), inset 0 -2px 0 rgba(0,0,0,0.28), 0 8px 18px -8px rgba(0,0,0,0.42)',
              }}
            >
              {icon}
            </span>
          )}
        </div>

        <div className="relative z-10 flex items-end justify-between gap-2">
          <div className="font-num text-2xl sm:text-[27px] font-black tracking-tight leading-none truncate text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.22)]">
            {value}
          </div>
          {onClick && (
            <Icon3D
              name="arrow_go"
              size="md"
              glow={false}
              className="transition-transform duration-200 group-hover:-translate-x-1 group-hover:-translate-y-1"
            />
          )}
        </div>

        {sparkline && sparkline.length >= 2 && (
          <div className="relative z-10 pt-0.5 opacity-95">
            <MiniSparkline points={sparkline} color="#ffffff" height={28} />
          </div>
        )}

        {sub && (
          <div className="relative z-10 text-[11.5px] font-semibold pt-2.5 border-t border-white/25 flex items-center justify-between gap-2 text-white/95 min-w-0">
            <span className="inline-flex flex-wrap items-center gap-1 min-w-0 leading-snug">{sub}</span>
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
    completed: '#10b981',
    paid: '#10b981',
    installed: '#10b981',
    verified: '#10b981',
    synced: '#10b981',
    applied: '#10b981',
    available: '#10b981',
    received: '#10b981',
    stable: '#10b981',
    posted: '#38bdf8',
    open: '#38bdf8',
    ordered: '#38bdf8',
    monthly: '#38bdf8',
    duplicate_ignored: '#06b6d4',
    quoted: '#818cf8',
    annual: '#818cf8',
    qc_pending: '#c084fc',
    beta: '#c084fc',
    in_progress: '#f59e0b',
    rolling_out: '#f59e0b',
    running: '#f59e0b',
    pending: '#f59e0b',
    partial: '#f59e0b',
    lifetime: '#e5b94c',
    paused: '#fb923c',
    reversed: '#fb923c',
    conflict: '#f43f5e',
    rejected: '#f43f5e',
    quarantined: '#f43f5e',
    cancelled: '#f43f5e',
    suspended: '#f43f5e',
    expired: '#f43f5e',
    rolled_back: '#f43f5e',
    failed: '#f43f5e',
    security_critical: '#f43f5e',
    draft: '#64748b',
    archived: '#64748b',
    closed: '#64748b',
    depleted: '#64748b',
  };
  const pulse = ['in_progress', 'running', 'rolling_out', 'pending', 'qc_pending'].includes(s);
  const c = toneMap[s] || '#64748b';
  const tone = solidGradientFor(c);
  return (
    <span
      className="bravo-badge-hover inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-white shadow-xs"
      style={{
        background: tone.bg,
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
 * - `medium`  → جودة متوسطة قياسية (Sapphire Blue)
 * - `economy` → جودة شعبية تجارية (Emerald Teal)
 */
export function QualityTierBadge({
  tier,
  compact = false,
  size = 'sm',
}: {
  tier?: string | null;
  compact?: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  const { locale } = useApp();
  const code = normalizeQualityTier(tier);
  const meta = FORMULATION_QUALITY_TIERS[code];
  const label =
    locale === 'en'
      ? compact
        ? meta.shortEn
        : meta.labelEn
      : locale === 'fr'
        ? compact
          ? meta.shortFr
          : meta.labelFr
        : compact
          ? meta.shortAr
          : meta.labelAr;
  const iconName: Icon3DName = code === 'vip' ? 'award' : code === 'medium' ? 'star' : 'layers';
  const sizeCls =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : size === 'md'
        ? 'px-3 py-1 text-[11.5px] gap-1.5'
        : 'px-2.5 py-0.5 text-[11px] gap-1.5';
  const iconCls = size === 'xs' ? 'h-3 w-3' : size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <span
      title={locale === 'ar' ? `${meta.labelAr} — ${meta.taglineAr}` : `${meta.labelEn} — ${meta.taglineEn}`}
      className={`bravo-badge-hover inline-flex items-center rounded-full border font-extrabold whitespace-nowrap text-white ${sizeCls}`}
      style={{
        background: meta.badgeGradient,
        borderColor: meta.borderHex,
        boxShadow:
          code === 'vip'
            ? `0 4px 12px -4px ${meta.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.42)`
            : 'inset 0 1px 0 rgba(255,255,255,0.28), 0 2px 6px -2px rgba(2,6,23,0.45)',
      }}
    >
      <Icon3D name={iconName} className={iconCls} glow={false} />
      <span>{label}</span>
    </span>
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
    <div className="bravo-seg-track-3d inline-flex rounded-xl p-1">
      {(['table', 'grid'] as const).map((m) => {
        const active = mode === m;
        return (
          <button
            key={m}
            type="button"
            onClick={() => setSectionViewMode(sectionCode, m)}
            className="relative flex min-h-[30px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors"
            style={{ color: active ? 'var(--accent-contrast)' : 'var(--text-muted)' }}
          >
            {active && (
              <motion.span
                layoutId={`vt-${sectionCode}`}
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="bravo-seg-pill-3d absolute inset-0 rounded-lg"
                style={{
                  background: 'linear-gradient(155deg, var(--accent-bright), var(--accent) 55%, var(--accent-deep))',
                }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <Icon3D name={m === 'table' ? 'table' : 'grid'} className="h-4 w-4" glow={false} />
              <span className="hidden sm:inline">{tr(m === 'table' ? 'tableView' : 'gridView')}</span>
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

  const showSearch = searchable !== undefined ? searchable : options.length >= 6;

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return options;
    return options.filter(
      (o) =>
        matchesDigitAgnostic(o.label, q) ||
        matchesDigitAgnostic(o.value, q) ||
        (o.hint && matchesDigitAgnostic(o.hint, q))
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
          {prefixIcon && <span className="shrink-0 inline-flex items-center">{prefixIcon}</span>}
          <span
            className="truncate leading-snug"
            style={
              isPlaceholder && selectedOpt?.value === ''
                ? { color: 'var(--text-secondary)', fontWeight: 600 }
                : undefined
            }
          >
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          style={{ color: open ? 'var(--accent-bright)' : 'var(--text-muted)' }}
        />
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
                className="bravo-popover fixed z-[140] p-1.5 no-print"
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
                    className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 mb-1.5"
                    style={{
                      background: 'var(--bg-elevated)',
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
                      className="flex-1 min-w-0 bg-transparent text-xs font-semibold outline-none"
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
                        className="rounded-md p-0.5 cursor-pointer hover:bg-white/10"
                        style={{ color: 'var(--text-muted)' }}
                        aria-label="Clear search"
                      >
                        <Icon3D name="close" size="xs" glow={false} />
                      </button>
                    ) : (
                      <span
                        className="font-num rounded-md px-1.5 py-0.5 text-[10px] font-extrabold shrink-0"
                        style={{ background: 'var(--surface-pill)', color: 'var(--text-muted)' }}
                      >
                        {options.length}
                      </span>
                    )}
                  </div>
                )}

                <div
                  ref={listRef}
                  className="bravo-menu-scroll overflow-y-auto space-y-0.5 pe-0.5"
                  style={{ maxHeight: pos.maxH }}
                >
                  {filtered.length === 0 ? (
                    <div
                      className="py-5 px-3 text-center text-xs font-semibold"
                      style={{ color: 'var(--text-muted)' }}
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
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() => setHiIdx(idx)}
                          onClick={() => handleSelect(opt)}
                          className={`bravo-option ${isSel ? 'bravo-option-active' : ''} ${
                            opt.disabled ? 'opacity-40 cursor-not-allowed' : ''
                          }`}
                        >
                          <span className="truncate flex-1 leading-snug">{opt.label}</span>
                          {opt.hint && (
                            <span
                              className="text-[10px] font-num shrink-0"
                              style={{ color: isSel ? 'rgba(255,255,255,0.82)' : 'var(--text-muted)' }}
                            >
                              {opt.hint}
                            </span>
                          )}
                          {isSel && (
                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-white">
                              <Check className="h-3 w-3 stroke-[2.8]" />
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
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  accent?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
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

  const badgeGradient = accent
    ? solidGradientFor(accent).bg
    : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)';

  const rimGradient = accent
    ? `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 65%, #ffffff), ${accent})`
    : 'linear-gradient(90deg, var(--accent-deep), var(--accent-bright), var(--accent-deep))';

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="bravo-modal-backdrop fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32, mass: 0.85 }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`bravo-modal-panel w-full ${maxWidth} max-h-[92vh] flex flex-col rounded-t-[26px] sm:rounded-[22px] overflow-hidden`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top accent signature rim */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[3px] z-10"
              style={{ background: rimGradient }}
            />
            {/* Soft specular ambient halo behind header */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 inset-x-10 h-28 rounded-full opacity-20 blur-2xl"
              style={{ background: badgeGradient }}
            />

            {/* Mobile drag handle */}
            <div className="sm:hidden flex justify-center pt-3 pb-0.5 relative z-10">
              <span className="h-1.5 w-11 rounded-full" style={{ background: 'var(--border-medium)' }} />
            </div>

            {/* Luxury Elevated Header */}
            <div
              className="relative z-10 flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b"
              style={{
                borderColor: 'var(--border-medium)',
                background: 'linear-gradient(180deg, color-mix(in srgb, var(--bg-elevated-2) 85%, transparent) 0%, color-mix(in srgb, var(--bg-elevated) 55%, transparent) 100%)',
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="bravo-icon-tile-3d h-10 w-10 rounded-xl text-white border-white/30"
                  style={{
                    background: badgeGradient,
                    boxShadow: '0 8px 18px -8px color-mix(in srgb, var(--accent) 70%, transparent), inset 0 1.5px 0 rgba(255,255,255,0.42), inset 0 -2px 0 rgba(0,0,0,0.28)',
                  }}
                >
                  {icon || <Icon3D name="sparkles" size="md" glow={false} />}
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] sm:text-[17px] font-extrabold leading-snug truncate">
                    {title}
                  </h3>
                  {subtitle && (
                    <p className="text-[11.5px] truncate mt-0.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 no-print">
                <kbd
                  className="hidden sm:inline-flex items-center rounded-lg border px-2 py-0.5 font-num text-[10px] font-bold select-none"
                  style={{
                    background: 'var(--surface-pill)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  ESC
                </kbd>
                <button
                  type="button"
                  onClick={onClose}
                  className="bravo-modal-close"
                  aria-label="Close"
                  title="إغلاق (ESC)"
                >
                  <Icon3D name="close" size="sm" glow={false} />
                </button>
              </div>
            </div>

            <div className="bravo-modal-body bravo-menu-scroll relative z-10 flex-1 overflow-y-auto p-5 sm:p-6">
              {children}
            </div>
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
  render: (row: T) => React.ReactNode;
  align?: 'start' | 'center' | 'end';
  defaultVisible?: boolean;
}

/**
 * Adaptive Enterprise Data Table:
 * - Desktop/Tablet (`md:`+): Frosted container, refined sticky header, directional sort indicators, column chooser, multi-select, pill pagination.
 * - Mobile (`<md`): Spacious interactive touch cards.
 */
export function DataTable<T extends object>({
  rows,
  columns,
  emptyText = 'لا توجد بيانات مطابقة حاليًا',
  pageSize = 15,
  mobileCard,
  enablePrint,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  emptyText?: string;
  pageSize?: number;
  mobileCard?: (row: T) => React.ReactNode;
  enablePrint?: boolean;
}) {
  const [sortKey, setSortKey] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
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

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    return [...rows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (typeof av === 'number' && typeof bv === 'number') return sortDir === 'asc' ? av - bv : bv - av;
      return sortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
  }, [rows, sortKey, sortDir, columns]);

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
      {/* Mobile Touch Cards (<768px) */}
      <div className="grid grid-cols-1 gap-3 md:hidden print:hidden">
        {paged.map((row, idx) => {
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
          className="bravo-table-bar flex items-center justify-between gap-3 text-xs no-print rounded-t-[calc(var(--radius-card)-1px)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold text-[11px] border"
              style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <span className="font-num font-extrabold" style={{ color: 'var(--accent)' }}>{sorted.length}</span>
              <span>سجل</span>
            </span>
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
          <div className="relative flex items-center gap-2">
            {enablePrint && (
              <button
                type="button"
                onClick={() => window.print()}
                className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold"
              >
                <Icon3D name="printer" className="h-4 w-4" glow={false} /> طباعة
              </button>
            )}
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
                      className="bravo-popover fixed z-[130] w-64 p-2 space-y-1.5 no-print"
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
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-extrabold cursor-pointer transition hover:brightness-115"
                            style={{ color: 'var(--accent-bright)', background: 'var(--surface-pill)' }}
                          >
                            <Icon3D name="reset" size="xs" glow={false} />
                            الكل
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
                  return (
                    <th
                      key={c.key}
                      data-sorted={isSorted ? 'true' : undefined}
                      className="text-center"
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
              {paged.map((row, idx) => {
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
                        className="text-center"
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
                className="relative z-10 rounded-lg p-1.5 text-white/80 hover:text-white hover:bg-black/25 transition-colors cursor-pointer"
                aria-label="Dismiss"
              >
                <Icon3D name="close" size="xs" glow={false} />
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
            className="bravo-modal-panel relative max-w-4xl max-h-[90vh] flex flex-col items-center overflow-hidden rounded-[22px] p-2.5 sm:p-3 gap-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between gap-3 px-2 pt-0.5">
              <span className="text-xs sm:text-sm font-extrabold truncate">
                {lightboxImage.caption || 'معاينة الصورة'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <kbd
                  className="hidden sm:inline-flex rounded-lg border px-2 py-0.5 font-num text-[10px] font-bold"
                  style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  ESC
                </kbd>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="bravo-modal-close"
                  aria-label="Close preview"
                >
                  <Icon3D name="close" size="sm" glow={false} />
                </button>
              </div>
            </div>
            <img
              src={assetUrl(lightboxImage.src)}
              alt={lightboxImage.caption || 'Preview'}
              className="max-h-[84vh] max-w-[92vw] w-auto h-auto rounded-2xl object-contain border border-white/20 shadow-2xl bg-[#06080d]"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/**
 * Full-Frame Zero-Crop Image Stage.
 * Always displays 100% of the photograph (`object-contain`) at every viewport width & aspect ratio.
 * For images whose ratio differs from the container, fills side/top edges with a soft blurred
 * ambient reflection of the same photograph so there are never harsh letterbox bars or cropped edges.
 */
export function FullFrameImage({
  src,
  alt,
  className = '',
  imgClassName = '',
  backdrop = true,
  zoomable = false,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  backdrop?: boolean;
  zoomable?: boolean;
  loading?: 'eager' | 'lazy';
}) {
  const { setLightboxImage } = useApp();
  const resolved = assetUrl(src);

  const inner = (
    <>
      {backdrop && (
        <img
          src={resolved}
          alt=""
          aria-hidden="true"
          loading={loading}
          className="bravo-img-backdrop"
        />
      )}
      <img
        src={resolved}
        alt={alt}
        loading={loading}
        className={`bravo-img-full bravo-img-zoom select-none ${imgClassName}`}
      />
      {zoomable && (
        <span className="pointer-events-none absolute bottom-2.5 end-2.5 z-10 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/25 bg-black/55 backdrop-blur-md opacity-0 transition-opacity duration-200 group-hover/img:opacity-100 shadow-lg">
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
}

export function ZoomableThumb({
  src,
  alt,
  className = 'h-11 w-[76px]',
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
      className={`${className} bravo-img-stage group relative rounded-xl overflow-hidden border shrink-0 cursor-zoom-in shadow-sm`}
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <img src={resolved} alt="" aria-hidden="true" className="bravo-img-backdrop" />
      <img src={resolved} alt={alt} className="bravo-img-full bravo-img-zoom" />
      <span className="absolute inset-0 z-10 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
        <Icon3D name="zoom_in" size="sm" glow={false} />
      </span>
    </button>
  );
}
