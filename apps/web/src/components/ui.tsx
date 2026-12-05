'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutGrid,
  Table2,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Printer,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  ZoomIn,
  ArrowUpLeft,
  Inbox,
  Check,
} from 'lucide-react';
import { splitCurrencyParts } from '@bravo/core/client';
import { useApp } from './AppContext';

/* ============================================================================
 * 1. BravoLogo — Crisp Minimal Swiss Geometric Monogram
 * ============================================================================ */
export function BravoLogo({ className = 'h-6 w-6', inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="7"
        fill={inverted ? 'var(--bg-surface)' : 'var(--btn-primary-bg)'}
      />
      <path
        d="M10 8.5h6.8c2.65 0 4.45 1.4 4.45 3.65 0 1.6-.95 2.75-2.45 3.25 1.9.45 3.1 1.85 3.1 3.75 0 2.6-2.05 4.35-5 4.35H10V8.5Zm3.2 5.75h3.1c1.1 0 1.75-.55 1.75-1.5s-.65-1.45-1.75-1.45h-3.1v2.95Zm0 6.45h3.45c1.25 0 2-.6 2-1.65s-.75-1.65-2-1.65H13.2v3.3Z"
        fill={inverted ? 'var(--text-primary)' : 'var(--btn-primary-fg)'}
      />
      <rect x="22.5" y="7" width="3" height="3" rx="0.8" fill="var(--accent-bright)" />
    </svg>
  );
}

/* ============================================================================
 * 2. MoneyDisplay & Smart Formatted Value — Editorial Financial Numerals
 * ============================================================================ */
export function MoneyDisplay({
  value,
  currency,
  decimals = 2,
  compact = false,
  hideZeroDecimals = true,
  signed = false,
  size = 'md',
  className = '',
}: {
  value: string | number | null | undefined;
  currency?: string;
  decimals?: number;
  compact?: boolean;
  hideZeroDecimals?: boolean;
  signed?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
}) {
  const { user, locale, numeralStyle } = useApp();
  const cur = currency || user?.baseCurrency || 'EGP';
  const num = Number(value ?? 0);
  const parts = splitCurrencyParts(value, cur, {
    decimals,
    numeralStyle,
    locale,
    compact,
    hideZeroDecimals,
  });

  const sizeMap = {
    xs: { main: 'text-[11px] font-semibold', frac: 'text-[9.5px]', sym: 'text-[9.5px]' },
    sm: { main: 'text-[13px] font-bold', frac: 'text-[10.5px]', sym: 'text-[10px]' },
    md: { main: 'text-[15px] font-bold', frac: 'text-[11px]', sym: 'text-[10.5px]' },
    lg: { main: 'text-xl font-extrabold', frac: 'text-[13px]', sym: 'text-[11px]' },
    xl: { main: 'text-[26px] sm:text-[28px] font-extrabold', frac: 'text-[15px]', sym: 'text-[12px]' },
    '2xl': { main: 'text-[32px] sm:text-[36px] font-extrabold', frac: 'text-[18px]', sym: 'text-[13px]' },
  }[size];

  const signStr = parts.sign || (signed && num > 0 ? '+' : '');

  return (
    <span
      dir="ltr"
      className={`bravo-figure inline-flex items-baseline gap-1 tracking-[-0.025em] leading-none whitespace-nowrap ${className}`}
    >
      {!parts.symbolAfter && (
        <span className={`${sizeMap.sym} font-semibold opacity-55 select-none`}>{parts.symbol}</span>
      )}
      <span className={sizeMap.main}>
        {signStr}
        {parts.integer}
        {parts.fraction && (
          <span className={`${sizeMap.frac} font-semibold opacity-45`}>{parts.fraction}</span>
        )}
        {parts.suffix && (
          <span className={`${sizeMap.sym} font-bold ms-0.5 opacity-70`}>{parts.suffix}</span>
        )}
      </span>
      {parts.symbolAfter && (
        <span
          className={`${sizeMap.sym} font-semibold opacity-55 select-none`}
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {parts.symbol}
        </span>
      )}
    </span>
  );
}

/** Auto-enhances plain string metric values like "125,400.50 ج.م" across all 17 views */
function renderStyledMetricString(raw: string) {
  const m = raw.trim().match(/^([+\-−]?[\d,٬٠-٩]+)([.٫][\d٠-٩]+)?(?:\s+([^\d\s].*))?$/);
  if (!m) return <span>{raw}</span>;
  const [, intPart, fracPart, unitPart] = m;
  const hideFrac = fracPart && /^[.٫][0٠]+$/.test(fracPart);
  return (
    <span className="inline-flex items-baseline gap-1.5 flex-wrap">
      <span dir="ltr" className="bravo-figure tracking-[-0.03em]">
        {intPart}
        {fracPart && !hideFrac && (
          <span className="text-[0.58em] font-semibold opacity-45">{fracPart}</span>
        )}
      </span>
      {unitPart && (
        <span
          className="text-[0.44em] font-semibold opacity-55 tracking-normal"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {unitPart}
        </span>
      )}
    </span>
  );
}

/* ============================================================================
 * 3. CodeTag — Technical Identifier Box (SKUs, MO#, Invoice#, Lot#, GL Codes)
 * ============================================================================ */
export function CodeTag({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      dir="ltr"
      className={`font-code inline-flex items-center rounded-[5px] border px-1.5 py-[2px] text-[11px] font-medium leading-tight whitespace-nowrap ${className}`}
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-secondary)',
      }}
    >
      {children}
    </span>
  );
}

/* ============================================================================
 * 4. SpotlightCard — Clean Matte Architectural Surface with Subtle Hover Sheen
 * ============================================================================ */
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

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
      className={`bravo-card bravo-spotlight ${className}`}
      style={{
        ...(spotColor ? ({ '--spot-color': spotColor } as React.CSSProperties) : {}),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/* ============================================================================
 * 5. MiniSparkline — Razor-Sharp Minimal Trend Line
 * ============================================================================ */
export function MiniSparkline({
  points,
  color = 'var(--accent)',
  height = 24,
}: {
  points: number[];
  color?: string;
  height?: number;
}) {
  const uid = useId().replace(/:/g, '');
  if (points.length < 2) return null;
  const w = 100;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * w;
    const y = height - 3 - ((p - min) / span) * (height - 6);
    return [x, y] as const;
  });

  let line = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const [x0, y0] = coords[i - 1];
    const [x1, y1] = coords[i];
    const cx = ((x0 + x1) / 2).toFixed(1);
    line += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  const area = `${line} L ${w} ${height} L 0 ${height} Z`;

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
          <stop offset="0%" stopColor={color} stopOpacity="0.16" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${uid})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.65"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/* ============================================================================
 * 6. SegmentedTabs — Crisp Swiss Flat Sheet / Editorial Underline Tabs
 * ============================================================================ */
export function SegmentedTabs<T extends string>({
  tabs,
  options,
  value,
  onChange,
  layoutGroup,
  layoutId,
  size = 'md',
  variant = 'pill',
  className = '',
}: {
  tabs?: { id: T; label: string; icon?: React.ReactNode; badge?: string | number; count?: string | number; color?: string }[];
  options?: { id: T; label: string; icon?: React.ReactNode; badge?: string | number; count?: string | number; color?: string }[];
  value: T;
  onChange: (id: T) => void;
  layoutGroup?: string;
  layoutId?: string;
  size?: 'sm' | 'md';
  variant?: 'pill' | 'underline';
  className?: string;
}) {
  const autoId = useId();
  const group = layoutId || layoutGroup || autoId;
  const list = options || tabs || [];
  const padClass = size === 'sm' ? 'px-2.5 py-1 text-[11.5px]' : 'px-3 py-1.5 text-[12.5px]';

  if (variant === 'underline') {
    return (
      <div
        className={`flex flex-wrap items-center gap-1 border-b ${className}`}
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {list.map((tab) => {
          const active = tab.id === value;
          const badgeVal = tab.badge ?? tab.count;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className="relative inline-flex items-center gap-1.5 px-3 py-2.5 text-[12.5px] font-semibold transition-colors cursor-pointer"
              style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {badgeVal !== undefined && (
                <span
                  className="font-num rounded-[4px] px-1.5 py-[1px] text-[10px] font-bold"
                  style={{
                    background: active ? 'var(--surface-active)' : 'var(--bg-elevated)',
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {badgeVal}
                </span>
              )}
              {active && (
                <motion.span
                  layoutId={`seg-ul-${group}`}
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-x-1 -bottom-px h-[2px] rounded-full"
                  style={{ background: tab.color || 'var(--text-primary)' }}
                />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-0.5 rounded-[10px] p-[3px] border max-w-full ${className}`}
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {list.map((tab) => {
        const active = tab.id === value;
        const badgeVal = tab.badge ?? tab.count;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative inline-flex items-center justify-center gap-1.5 rounded-[7px] ${padClass} font-semibold transition-colors cursor-pointer`}
            style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
          >
            {active && (
              <motion.span
                layoutId={`seg-${group}`}
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 rounded-[7px] border"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-medium)',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.color && (
                <span
                  className="h-1.5 w-1.5 rounded-[2px] shrink-0"
                  style={{ background: tab.color, opacity: active ? 1 : 0.55 }}
                />
              )}
              {tab.icon}
              <span>{tab.label}</span>
              {badgeVal !== undefined && (
                <span
                  className="font-num rounded-[4px] px-1.5 py-[1px] text-[10px] leading-none font-bold"
                  style={{
                    background: active ? 'var(--bg-elevated)' : 'var(--surface-pill)',
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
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

/* ============================================================================
 * 7. SectionHeader — Calm Swiss Editorial Page Header with Hairline Rule
 * ============================================================================ */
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
  const color = accentVar || 'var(--accent)';
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between pb-5 border-b"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="min-w-0 space-y-1.5">
        {(kicker || icon) && (
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-wide" style={{ color }}>
            <span className="h-[14px] w-[3px] rounded-full" style={{ background: color }} />
            {icon && <span className="[&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>}
            {kicker && <span className="uppercase tracking-[0.1em] font-code text-[10.5px]">{kicker}</span>}
          </div>
        )}
        <h1 className="font-display text-xl sm:text-[24px] font-bold tracking-[-0.025em] leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[12.5px] leading-relaxed max-w-3xl" style={{ color: 'var(--text-muted)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">{actions}</div>
      )}
    </motion.div>
  );
}

/* ============================================================================
 * 8. KpiCard — Crisp Matte Financial Metric Tile (auto-formats currency numbers)
 * ============================================================================ */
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
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: index * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
      <div
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
        className={`group bravo-card h-full p-4 sm:p-5 flex flex-col justify-between gap-3 ${
          onClick ? 'bravo-card-interactive cursor-pointer' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-[11.5px] font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
            <span className="h-2 w-2 rounded-[2px] shrink-0" style={{ background: color }} />
            <span className="truncate">{label}</span>
          </span>
          {badge ? (
            <span
              className="font-num rounded-[5px] border px-1.5 py-[2px] text-[10px] font-bold shrink-0"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {badge}
            </span>
          ) : icon ? (
            <span className="opacity-40 group-hover:opacity-80 transition-opacity shrink-0 [&>svg]:h-4 [&>svg]:w-4">
              {icon}
            </span>
          ) : null}
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="text-[22px] sm:text-[26px] font-extrabold leading-none truncate">
            {renderStyledMetricString(value)}
          </div>
          {onClick && (
            <ArrowUpLeft
              className="h-3.5 w-3.5 shrink-0 opacity-0 group-hover:opacity-65 transition-all duration-150"
              style={{ color: 'var(--text-primary)' }}
            />
          )}
        </div>

        {sparkline && sparkline.length >= 2 && (
          <div className="pt-0.5">
            <MiniSparkline points={sparkline} color={color} height={22} />
          </div>
        )}

        {sub && (
          <div
            className="text-[11px] truncate pt-2.5 border-t"
            style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
          >
            {sub}
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ============================================================================
 * 9. StatusBadge — Architectural Swiss Micro-Tag (NO noisy neon pill bubbles!)
 * ============================================================================ */
type StatusTone = { dot: string; labelAr: string; labelEn: string; live?: boolean };

const STATUS_MAP: Record<string, StatusTone> = {
  active: { dot: '#0f766e', labelAr: 'نشط', labelEn: 'Active', live: true },
  approved: { dot: '#0f766e', labelAr: 'معتمد', labelEn: 'Approved' },
  passed: { dot: '#0f766e', labelAr: 'مطابق', labelEn: 'Passed' },
  completed: { dot: '#0f766e', labelAr: 'مكتمل', labelEn: 'Completed' },
  paid: { dot: '#0f766e', labelAr: 'مدفوعة', labelEn: 'Paid' },
  posted: { dot: '#0f766e', labelAr: 'مرحّل', labelEn: 'Posted' },
  released: { dot: '#0f766e', labelAr: 'مفرج عنه', labelEn: 'Released' },
  received: { dot: '#0f766e', labelAr: 'مستلم', labelEn: 'Received' },
  synced: { dot: '#0f766e', labelAr: 'متزامن', labelEn: 'Synced' },
  verified: { dot: '#0f766e', labelAr: 'موثّق', labelEn: 'Verified' },
  open: { dot: '#0f766e', labelAr: 'مفتوح', labelEn: 'Open', live: true },
  favorable: { dot: '#0f766e', labelAr: 'وفر', labelEn: 'Favorable' },

  pending: { dot: '#b45309', labelAr: 'قيد الانتظار', labelEn: 'Pending', live: true },
  in_progress: { dot: '#0284c7', labelAr: 'قيد التنفيذ', labelEn: 'In Progress', live: true },
  partial: { dot: '#b45309', labelAr: 'جزئي', labelEn: 'Partial' },
  partially_paid: { dot: '#b45309', labelAr: 'مدفوعة جزئيًا', labelEn: 'Part Paid' },
  scheduled: { dot: '#1d4ed8', labelAr: 'مجدول', labelEn: 'Scheduled' },
  issued: { dot: '#1d4ed8', labelAr: 'صادرة', labelEn: 'Issued' },
  draft: { dot: '#71717a', labelAr: 'مسودة', labelEn: 'Draft' },
  closed: { dot: '#71717a', labelAr: 'مغلق', labelEn: 'Closed' },
  archived: { dot: '#71717a', labelAr: 'مؤرشف', labelEn: 'Archived' },

  failed: { dot: '#be123c', labelAr: 'فشل', labelEn: 'Failed' },
  rejected: { dot: '#be123c', labelAr: 'مرفوض', labelEn: 'Rejected' },
  quarantined: { dot: '#be123c', labelAr: 'معزول QC', labelEn: 'Quarantined' },
  suspended: { dot: '#be123c', labelAr: 'معلّق', labelEn: 'Suspended' },
  cancelled: { dot: '#be123c', labelAr: 'ملغي', labelEn: 'Cancelled' },
  reversed: { dot: '#be123c', labelAr: 'معكوس', labelEn: 'Reversed' },
  conflict: { dot: '#be123c', labelAr: 'تعارض', labelEn: 'Conflict', live: true },
  unfavorable: { dot: '#be123c', labelAr: 'تجاوز', labelEn: 'Unfavorable' },
  expired: { dot: '#be123c', labelAr: 'منتهي', labelEn: 'Expired' },
  trial: { dot: '#7c3aed', labelAr: 'تجريبي', labelEn: 'Trial' },
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { locale } = useApp();
  const key = (status || '').toLowerCase();
  const tone = STATUS_MAP[key] || { dot: '#71717a', labelAr: status, labelEn: status };
  const text = label || (locale === 'ar' ? tone.labelAr : tone.labelEn);

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-[5px] border px-2 py-[3px] text-[10.5px] font-semibold leading-none whitespace-nowrap"
      style={{
        background: `color-mix(in srgb, ${tone.dot} 7%, var(--bg-surface))`,
        borderColor: `color-mix(in srgb, ${tone.dot} 22%, var(--border-subtle))`,
        color: 'var(--text-primary)',
      }}
    >
      <span
        className={`h-[6px] w-[6px] rounded-[1.5px] shrink-0 ${tone.live ? 'bravo-dot-live' : ''}`}
        style={{ background: tone.dot }}
      />
      <span>{text}</span>
    </span>
  );
}

/* ============================================================================
 * 10. DeptBadge — Minimal Striped Division Label (No neon bubbles!)
 * ============================================================================ */
export function DeptBadge({ department }: { department: string }) {
  const { locale } = useApp();
  const map: Record<string, { ar: string; en: string; color: string }> = {
    detergents: { ar: 'المنظفات', en: 'Detergents', color: 'var(--dept-detergents)' },
    cosmetics: { ar: 'التجميل', en: 'Cosmetics', color: 'var(--dept-cosmetics)' },
    perfumes: { ar: 'العطور', en: 'Perfumes', color: 'var(--dept-perfumes)' },
    general: { ar: 'عام', en: 'General', color: '#71717a' },
  };
  const d = map[department] || map.general;
  return (
    <span
      className="inline-flex items-center rounded-[4px] border border-s-[3px] px-2 py-[2.5px] text-[10.5px] font-semibold leading-none whitespace-nowrap"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
        borderInlineStartColor: d.color,
        color: 'var(--text-secondary)',
      }}
    >
      {locale === 'ar' ? d.ar : d.en}
    </span>
  );
}

/* ============================================================================
 * 11. ViewToggle — Clean Table / Grid Switcher
 * ============================================================================ */
export function ViewToggle({ sectionCode }: { sectionCode: string }) {
  const { viewModes, setSectionViewMode, tr } = useApp();
  const mode = viewModes[sectionCode] || 'table';
  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-[9px] border p-[2.5px]"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      {(
        [
          { id: 'table', icon: <Table2 className="h-3.5 w-3.5" />, label: tr('tableView') },
          { id: 'grid', icon: <LayoutGrid className="h-3.5 w-3.5" />, label: tr('gridView') },
        ] as const
      ).map((opt) => {
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setSectionViewMode(sectionCode, opt.id)}
            className="relative inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold cursor-pointer transition-colors"
            style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
          >
            {active && (
              <motion.span
                layoutId={`vt-${sectionCode}`}
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 rounded-[6px] border"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-medium)',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1">
              {opt.icon}
              <span className="hidden sm:inline">{opt.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
 * 12. Modal — Crisp Architectural Dialog Sheet
 * ============================================================================ */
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
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[3px] p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={`w-full ${maxWidth} max-h-[92vh] flex flex-col rounded-t-[18px] sm:rounded-[14px] border overflow-hidden`}
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-medium)',
              boxShadow: 'var(--shadow-pop)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full" style={{ background: 'var(--border-medium)' }} />
            <div
              className="flex items-center justify-between gap-3 px-5 py-4 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <h3 className="font-display text-[15px] font-bold tracking-tight truncate">{title}</h3>
                {subtitle && (
                  <p className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="bravo-btn rounded-[7px] p-1.5 transition-colors hover:bg-[var(--surface-hover)]"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 13. DataTable — Swiss Enterprise Ledger Table
 * ============================================================================ */
export interface DataColumn<T> {
  key: string;
  header: string;
  align?: 'start' | 'center' | 'end';
  defaultVisible?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T extends object>({
  rows,
  columns,
  pageSize = 15,
  searchPlaceholder,
  searchableText,
  emptyMessage,
  enablePrint,
  onRowClick,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  pageSize?: number;
  searchPlaceholder?: string;
  searchableText?: (row: T) => string;
  emptyMessage?: string;
  enablePrint?: boolean;
  onRowClick?: (row: T) => void;
}) {
  const { locale, fmtNum } = useApp();
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState<string[]>(() =>
    columns.filter((c) => c.defaultVisible !== false).map((c) => c.key)
  );
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setColMenuOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      if (searchableText) return searchableText(r).toLowerCase().includes(q);
      return JSON.stringify(r).toLowerCase().includes(q);
    });
  }, [rows, query, searchableText]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const getter = col.sortValue;
    return [...filtered].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (typeof av === 'number' && typeof bv === 'number') return sortDir === 'asc' ? av - bv : bv - av;
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv), 'ar')
        : String(bv).localeCompare(String(av), 'ar');
    });
  }, [filtered, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);
  const activeCols = columns.filter((c) => visibleKeys.includes(c.key));

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="bravo-card overflow-hidden">
      {/* Compact Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 border-b no-print"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
      >
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search
            className="h-3.5 w-3.5 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder || (locale === 'ar' ? 'تصفية السجلات...' : 'Filter records...')}
            className="bravo-input w-full ps-8 pe-7 py-1.5 text-[12px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute end-2 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-num text-[11px] font-medium px-2" style={{ color: 'var(--text-muted)' }}>
            {fmtNum(sorted.length, 0)} {locale === 'ar' ? 'سجل' : 'rows'}
          </span>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setColMenuOpen((v) => !v)}
              className="bravo-btn bravo-btn-ghost rounded-[8px] px-2.5 py-1.5 text-[11.5px] inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{locale === 'ar' ? 'الأعمدة' : 'Columns'}</span>
            </button>
            <AnimatePresence>
              {colMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.14 }}
                  className="absolute top-9 end-0 z-30 w-48 rounded-[10px] border p-1.5 space-y-0.5"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-medium)',
                    boxShadow: 'var(--shadow-pop)',
                  }}
                >
                  {columns.map((c) => {
                    const checked = visibleKeys.includes(c.key);
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() =>
                          setVisibleKeys((prev) =>
                            checked ? (prev.length > 1 ? prev.filter((k) => k !== c.key) : prev) : [...prev, c.key]
                          )
                        }
                        className="w-full flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-[11.5px] font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <span className="truncate">{c.header}</span>
                        <span
                          className="h-4 w-4 rounded-[4px] border flex items-center justify-center shrink-0"
                          style={{
                            background: checked ? 'var(--btn-primary-bg)' : 'transparent',
                            borderColor: checked ? 'var(--btn-primary-bg)' : 'var(--border-medium)',
                            color: 'var(--btn-primary-fg)',
                          }}
                        >
                          {checked && <Check className="h-2.5 w-2.5" />}
                        </span>
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {enablePrint && (
            <button
              type="button"
              onClick={() => window.print()}
              className="bravo-btn bravo-btn-ghost rounded-[8px] px-2.5 py-1.5 text-[11.5px] inline-flex items-center gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{locale === 'ar' ? 'طباعة' : 'Print'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Desktop Swiss Ledger Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-[12.5px] border-collapse">
          <thead>
            <tr
              className="border-b"
              style={{ background: 'var(--table-head)', borderColor: 'var(--border-subtle)' }}
            >
              {activeCols.map((c) => {
                const isSorted = sortKey === c.key;
                const align = c.align === 'end' ? 'text-end' : c.align === 'center' ? 'text-center' : 'text-start';
                return (
                  <th
                    key={c.key}
                    className={`px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.03em] whitespace-nowrap ${align}`}
                    style={{ color: isSorted ? 'var(--text-primary)' : 'var(--text-muted)' }}
                  >
                    {c.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(c.key)}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)] transition-colors"
                      >
                        <span>{c.header}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3" />
                          ) : (
                            <ArrowDown className="h-3 w-3" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-35" />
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
            {slice.length === 0 ? (
              <tr>
                <td colSpan={activeCols.length} className="py-14 text-center">
                  <div className="inline-flex flex-col items-center gap-2" style={{ color: 'var(--text-muted)' }}>
                    <Inbox className="h-6 w-6 opacity-35" />
                    <span className="text-[12px] font-medium">
                      {emptyMessage || (locale === 'ar' ? 'لا توجد سجلات مطابقة' : 'No matching records')}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              slice.map((row, idx) => (
                <tr
                  key={idx}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`border-b last:border-b-0 transition-colors hover:bg-[var(--surface-hover)] ${
                    onRowClick ? 'cursor-pointer' : ''
                  }`}
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {activeCols.map((c) => {
                    const align = c.align === 'end' ? 'text-end' : c.align === 'center' ? 'text-center' : 'text-start';
                    return (
                      <td key={c.key} className={`px-4 py-3 align-middle ${align}`}>
                        {c.render(row)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact Stacked Cards */}
      <div className="md:hidden divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
        {slice.length === 0 ? (
          <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            {emptyMessage || (locale === 'ar' ? 'لا توجد سجلات' : 'No records')}
          </div>
        ) : (
          slice.map((row, idx) => (
            <div
              key={idx}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className="p-4 space-y-2 text-xs"
            >
              {activeCols.map((c) => (
                <div key={c.key} className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-medium shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {c.header}
                  </span>
                  <div className="text-end min-w-0">{c.render(row)}</div>
                </div>
              ))}
            </div>
          ))
        )}
      </div>

      {/* Minimalist Pagination */}
      {totalPages > 1 && (
        <div
          className="flex items-center justify-between px-4 py-2.5 border-t text-[11.5px] no-print"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--table-head)' }}
        >
          <span className="font-num" style={{ color: 'var(--text-muted)' }}>
            {locale === 'ar'
              ? `صفحة ${fmtNum(safePage, 0)} من ${fmtNum(totalPages, 0)}`
              : `Page ${safePage} of ${totalPages}`}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="bravo-btn bravo-btn-ghost rounded-[6px] p-1 disabled:opacity-35"
              aria-label="Previous"
            >
              {locale === 'ar' ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="bravo-btn bravo-btn-ghost rounded-[6px] p-1 disabled:opacity-35"
              aria-label="Next"
            >
              {locale === 'ar' ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 14. SkeletonGrid, ToastContainer, ImageLightbox, ZoomableThumb
 * ============================================================================ */
export function SkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bravo-card p-5 space-y-3">
          <div className="h-3 w-24 rounded bravo-skeleton" />
          <div className="h-7 w-36 rounded bravo-skeleton" />
          <div className="h-2.5 w-full rounded bravo-skeleton" />
        </div>
      ))}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  const styles = {
    success: { bar: '#0f766e', icon: <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: '#0f766e' }} /> },
    error: { bar: '#be123c', icon: <XCircle className="h-4 w-4 shrink-0" style={{ color: '#be123c' }} /> },
    warning: { bar: '#b45309', icon: <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: '#b45309' }} /> },
    info: { bar: '#1d4ed8', icon: <Info className="h-4 w-4 shrink-0" style={{ color: '#1d4ed8' }} /> },
  };

  return (
    <div className="fixed bottom-20 sm:bottom-5 end-4 z-[80] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none no-print">
      <AnimatePresence>
        {toasts.map((t) => {
          const st = styles[t.kind] || styles.info;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto relative overflow-hidden rounded-[10px] border border-s-[3px] px-3.5 py-3 flex items-start gap-2.5 text-[12px] font-medium"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-medium)',
                borderInlineStartColor: st.bar,
                boxShadow: 'var(--shadow-pop)',
                color: 'var(--text-primary)',
              }}
            >
              {st.icon}
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="opacity-45 hover:opacity-100 cursor-pointer shrink-0"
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
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setLightboxImage(null)}
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            className="relative max-w-4xl max-h-[88vh] rounded-[14px] overflow-hidden border border-white/15 bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            <img src={lightboxImage.src} alt={lightboxImage.caption || ''} className="max-h-[80vh] w-auto object-contain" />
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute top-3 end-3 rounded-[8px] bg-black/70 text-white p-2 hover:bg-black cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {lightboxImage.caption && (
              <div className="px-4 py-2.5 text-xs text-white/90 font-medium border-t border-white/10">
                {lightboxImage.caption}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ZoomableThumb({
  src,
  alt,
  className = 'h-10 w-10',
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const { setLightboxImage } = useApp();
  const imgSrc = src || '/images/dept-perfumes.png';
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setLightboxImage({ src: imgSrc, caption: alt });
      }}
      className={`group relative ${className} rounded-[8px] overflow-hidden border shrink-0 cursor-zoom-in`}
      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
      title={alt}
    >
      <img src={imgSrc} alt={alt} className="h-full w-full object-cover bravo-img-zoom" />
      <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
        <ZoomIn className="h-3.5 w-3.5" />
      </span>
    </button>
  );
}
