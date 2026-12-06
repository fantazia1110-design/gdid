'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  ArrowUpLeft,
} from 'lucide-react';
import { useApp } from './AppContext';
import { Icon3D, type Icon3DName } from './Icons3D';
import { WORLD_MAP } from '@/lib/worlds';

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
  const padClass = size === 'sm' ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs';
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1 rounded-2xl p-1 border max-w-full ${className}`}
      style={{
        background: 'color-mix(in srgb, var(--bg-elevated) 75%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {list.map((tab) => {
        const active = tab.id === value;
        const badgeVal = tab.badge ?? tab.count;
        const customBg = tab.color
          ? `linear-gradient(135deg, ${tab.color}, color-mix(in srgb, ${tab.color} 72%, #000))`
          : 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent) 55%, var(--accent-deep) 100%)';
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative inline-flex items-center justify-center gap-1.5 rounded-xl ${padClass} font-extrabold transition-colors cursor-pointer`}
            style={{ color: active ? 'var(--accent-contrast)' : 'var(--text-muted)' }}
          >
            {active && (
              <motion.span
                layoutId={`seg-${group}`}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl shadow-md"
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
  const { activeWorld, locale, activeSection } = useApp();
  const isGlobalSys = ['control_plane', 'sync_center', 'update_center', 'settings'].includes(activeSection);
  const wCfg = activeWorld && !isGlobalSys ? WORLD_MAP[activeWorld] : null;
  const color = accentVar || wCfg?.hex || 'var(--accent)';
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between pb-4 border-b"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        {icon && (
          <div
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-lg"
            style={{
              background: `linear-gradient(145deg, color-mix(in srgb, ${color} 22%, var(--bg-elevated)), color-mix(in srgb, ${color} 6%, var(--bg-surface)))`,
              borderColor: `color-mix(in srgb, ${color} 38%, transparent)`,
              color,
              boxShadow: `0 10px 26px -12px color-mix(in srgb, ${color} 65%, transparent), inset 0 1px 0 rgba(255,255,255,0.14)`,
            }}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 space-y-0.5">
          {kicker && (
            <div
              className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em]"
              style={{ color }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
              {kicker}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl lg:text-[26px] font-extrabold tracking-tight leading-tight">
              {title}
            </h1>
            {wCfg && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap"
                style={{
                  background: `color-mix(in srgb, ${wCfg.hex} 12%, transparent)`,
                  borderColor: `color-mix(in srgb, ${wCfg.hex} 34%, transparent)`,
                  color: `color-mix(in srgb, ${wCfg.hexBright} 85%, var(--text-primary))`,
                }}
              >
                <Icon3D name={wCfg.icon} className="h-3.5 w-3.5" glow={false} />
                <span>{locale === 'ar' ? `${wCfg.shortAr} فقط` : `${wCfg.shortEn} only`}</span>
              </span>
            )}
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
  value: string;
  sub?: string;
  badge?: string;
  sparkline?: number[];
  icon?: React.ReactNode;
  accent?: string;
  index?: number;
  onClick?: () => void;
}) {
  const color = accent || 'var(--accent)';
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
    <SpotlightCard
      spotColor={color}
      onClick={onClick}
      className={`group h-full bravo-card-interactive p-5 flex flex-col justify-between gap-3 ${onClick ? 'cursor-pointer' : ''}`}
    >
      {/* Subtle corner glow orb */}
      <div
        className="pointer-events-none absolute -top-10 -end-10 h-28 w-28 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-40"
        style={{ background: color }}
      />
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <span className="text-[12px] font-bold block truncate" style={{ color: 'var(--text-muted)' }}>
            {label}
          </span>
          {badge && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold"
              style={{
                background: `color-mix(in srgb, ${color} 14%, transparent)`,
                color,
              }}
            >
              {badge}
            </span>
          )}
        </div>
        {icon && (
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-300 group-hover:scale-105"
            style={{
              background: `linear-gradient(145deg, color-mix(in srgb, ${color} 20%, transparent), color-mix(in srgb, ${color} 6%, transparent))`,
              borderColor: `color-mix(in srgb, ${color} 32%, transparent)`,
              color,
            }}
          >
            {icon}
          </span>
        )}
      </div>

      <div className="relative z-10 flex items-end justify-between gap-2">
        <div className="font-num text-2xl sm:text-[26px] font-extrabold tracking-tight leading-none truncate">
          {value}
        </div>
        {onClick && (
          <ArrowUpLeft
            className="h-4 w-4 shrink-0 opacity-0 -translate-x-1 translate-y-1 transition-all duration-200 group-hover:opacity-75 group-hover:translate-x-0 group-hover:translate-y-0"
            style={{ color }}
          />
        )}
      </div>

      {sparkline && sparkline.length >= 2 && (
        <div className="relative z-10 pt-0.5 opacity-85 group-hover:opacity-100 transition-opacity">
          <MiniSparkline points={sparkline} color={color} height={28} />
        </div>
      )}

      {sub && (
        <div
          className="relative z-10 text-[11px] font-medium truncate pt-2 border-t flex items-center justify-between gap-2"
          style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
        >
          <span className="truncate">{sub}</span>
        </div>
      )}
    </SpotlightCard>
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
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap"
      style={{
        background: `linear-gradient(180deg, color-mix(in srgb, ${c} 22%, var(--bg-elevated)), color-mix(in srgb, ${c} 14%, var(--bg-surface)))`,
        borderColor: `color-mix(in srgb, ${c} 52%, var(--border-medium))`,
        color: `color-mix(in srgb, ${c} 72%, var(--text-primary))`,
      }}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${pulse ? 'bravo-pulse-dot' : ''}`} style={{ background: c, color: c }} />
      {label ?? tr(s)}
    </span>
  );
}

export function DeptBadge({ department }: { department: string }) {
  const { tr } = useApp();
  const map: Record<string, { color: string; label: string; icon?: Icon3DName }> = {
    detergents: { color: 'var(--dept-detergents)', label: tr('detergents'), icon: 'detergents' },
    cosmetics: { color: 'var(--dept-cosmetics)', label: tr('cosmetics'), icon: 'cosmetics' },
    perfumes: { color: 'var(--dept-perfumes)', label: tr('perfumes'), icon: 'perfumes' },
    general: { color: '#64748b', label: 'عام' },
  };
  const info = map[department] || map.general;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap"
      style={{
        background: `linear-gradient(180deg, color-mix(in srgb, ${info.color} 20%, var(--bg-elevated)), color-mix(in srgb, ${info.color} 12%, var(--bg-surface)))`,
        borderColor: `color-mix(in srgb, ${info.color} 50%, var(--border-medium))`,
        color: `color-mix(in srgb, ${info.color} 68%, var(--text-primary))`,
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

export function ViewToggle({ sectionCode }: { sectionCode: string }) {
  const { viewModes, setSectionViewMode, tr } = useApp();
  const mode = viewModes[sectionCode] || 'table';
  return (
    <div
      className="inline-flex rounded-xl p-1 border"
      style={{
        background: 'color-mix(in srgb, var(--bg-elevated) 82%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {(['table', 'grid'] as const).map((m) => {
        const active = mode === m;
        return (
          <button
            key={m}
            type="button"
            onClick={() => setSectionViewMode(sectionCode, m)}
            className="relative flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors"
            style={{ color: active ? 'var(--accent-contrast)' : 'var(--text-muted)' }}
          >
            {active && (
              <motion.span
                layoutId={`vt-${sectionCode}`}
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                className="absolute inset-0 rounded-lg"
                style={{
                  background: 'linear-gradient(135deg, var(--accent-bright), var(--accent))',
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

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className={`w-full ${maxWidth} max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl border overflow-hidden`}
            style={{
              background: 'var(--bg-glass-strong)',
              borderColor: 'var(--border-medium)',
              boxShadow:
                '0 1px 0 var(--specular-top) inset, 0 32px 90px -16px rgba(0,0,0,0.82), 0 0 0 1px color-mix(in srgb, var(--accent) 18%, transparent)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile drag handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-0.5">
              <span className="h-1 w-10 rounded-full" style={{ background: 'var(--border-medium)' }} />
            </div>
            <div
              className="flex items-center justify-between gap-3 px-6 py-4 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-extrabold truncate">{title}</h3>
                {subtitle && (
                  <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="bravo-btn rounded-xl p-2 no-print"
                style={{ background: 'var(--surface-pill)', color: 'var(--text-muted)' }}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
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
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());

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
          <Icon3D name="inbox" className="h-8 w-8" />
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
            <div key={rid}>{mobileCard(row)}</div>
          ) : (
            <div key={rid} className="bravo-table-shell p-4 space-y-2.5">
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
      <div className="hidden md:block print:block bravo-table-shell !overflow-visible">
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
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold border"
                style={{
                  background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--accent) 34%, transparent)',
                  color: 'var(--accent)',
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
              type="button"
              onClick={() => setShowColMenu((v) => !v)}
              className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold"
            >
              <Icon3D name="columns" className="h-4 w-4" glow={false} /> الأعمدة
            </button>
            <AnimatePresence>
              {showColMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="absolute top-9 end-0 z-40 w-56 rounded-2xl border p-2.5 shadow-2xl space-y-1 backdrop-blur-xl"
                  style={{ background: 'var(--bg-glass-strong)', borderColor: 'var(--border-medium)' }}
                >
                  {columns.map((c) => (
                    <label
                      key={c.key}
                      className="flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors hover:bg-white/5"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 cursor-pointer"
                        style={{ accentColor: 'var(--accent)' }}
                        checked={!hiddenCols.has(c.key)}
                        onChange={() => {
                          setHiddenCols((prev) => {
                            const n = new Set(prev);
                            if (n.has(c.key)) n.delete(c.key);
                            else if (n.size < columns.length - 1) n.add(c.key);
                            return n;
                          });
                        }}
                      />
                      <span className="truncate">{c.header}</span>
                    </label>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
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
                      className={
                        c.align === 'center' ? 'text-center' : c.align === 'end' ? 'text-end' : 'text-start'
                      }
                    >
                      {c.sortValue ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(c.key)}
                          className={`inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:text-[var(--text-primary)] ${
                            c.align === 'end' ? 'flex-row-reverse' : ''
                          }`}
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
                  <tr key={rid} data-selected={isSel ? 'true' : undefined}>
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
                        className={
                          c.align === 'center' ? 'text-center' : c.align === 'end' ? 'text-end' : 'text-start'
                        }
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
    success: { color: '#10b981', icon: <Icon3D name="toast_success" className="h-5 w-5" /> },
    error: { color: '#f43f5e', icon: <Icon3D name="toast_error" className="h-5 w-5" /> },
    warning: { color: '#f59e0b', icon: <Icon3D name="toast_warning" className="h-5 w-5" /> },
    info: { color: '#38bdf8', icon: <Icon3D name="toast_info" className="h-5 w-5" /> },
  };
  return (
    <div className="fixed bottom-20 md:bottom-6 end-5 z-[60] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none no-print">
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => {
          const cfg = tone[t.kind];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="pointer-events-auto relative overflow-hidden rounded-2xl border px-4 py-3.5 text-xs sm:text-[13px] font-semibold flex items-center gap-3 backdrop-blur-xl shadow-2xl"
              style={{
                background: 'var(--bg-glass-strong)',
                borderColor: `color-mix(in srgb, ${cfg.color} 38%, var(--border-subtle))`,
              }}
            >
              <span
                className="absolute inset-y-0 start-0 w-1"
                style={{ background: cfg.color }}
              />
              {cfg.icon}
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="rounded-lg p-1 opacity-55 hover:opacity-100 transition-opacity cursor-pointer"
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function ImageLightbox() {
  const { lightboxImage, setLightboxImage } = useApp();
  useEffect(() => {
    if (!lightboxImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImage, setLightboxImage]);

  return (
    <AnimatePresence>
      {lightboxImage && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-xl p-4 no-print"
          onClick={() => setLightboxImage(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute -top-3 -end-3 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 backdrop-blur cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.caption || 'Preview'}
              className="max-h-[80vh] max-w-full rounded-2xl object-contain border border-white/15 shadow-2xl"
            />
            {lightboxImage.caption && (
              <p className="text-sm text-slate-200 font-semibold">{lightboxImage.caption}</p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ZoomableThumb({ src, alt, className = 'h-11 w-11' }: { src?: string; alt: string; className?: string }) {
  const { setLightboxImage } = useApp();
  if (!src) {
    return (
      <div
        className={`${className} rounded-xl flex items-center justify-center text-[10px] font-extrabold border shrink-0`}
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        {alt.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setLightboxImage({ src, caption: alt })}
      className={`${className} group relative rounded-xl overflow-hidden border shrink-0 cursor-zoom-in shadow-sm`}
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <img src={src} alt={alt} className="h-full w-full object-cover bravo-img-zoom" />
      <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
        <ZoomIn className="h-3.5 w-3.5 text-white" />
      </span>
    </button>
  );
}
