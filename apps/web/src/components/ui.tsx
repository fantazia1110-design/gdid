'use client';

import React, { useMemo, useState } from 'react';
import {
  LayoutGrid,
  Table2,
  X,
  ArrowUpDown,
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
  Columns3,
  Printer,
  ZoomIn,
} from 'lucide-react';
import { useApp } from './AppContext';

export function SectionHeader({
  title,
  subtitle,
  accentVar,
  icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  accentVar?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3 min-w-0">
        {icon && (
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
            style={{
              background: accentVar
                ? `color-mix(in srgb, ${accentVar} 16%, transparent)`
                : 'color-mix(in srgb, var(--accent) 16%, transparent)',
              borderColor: accentVar
                ? `color-mix(in srgb, ${accentVar} 38%, transparent)`
                : 'var(--border-strong)',
              color: accentVar || 'var(--accent)',
            }}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">{title}</h1>
          {subtitle && (
            <p className="text-xs sm:text-sm mt-0.5 line-clamp-2" style={{ color: 'var(--text-muted)' }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  icon,
  accent,
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: React.ReactNode;
  accent?: string;
  onClick?: () => void;
}) {
  const color = accent || 'var(--accent)';
  return (
    <div
      onClick={onClick}
      className={`bravo-card bravo-card-interactive p-4 flex flex-col justify-between gap-2 relative overflow-hidden ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div
        className="absolute inset-x-0 top-0 h-[2.5px]"
        style={{ background: `linear-gradient(90deg, ${color}, transparent)` }}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
          {label}
        </span>
        {icon && (
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="font-num text-xl sm:text-2xl font-extrabold tracking-tight truncate">{value}</div>
      {sub && (
        <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
          {sub}
        </div>
      )}
    </div>
  );
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { tr } = useApp();
  const s = (status || '').toLowerCase();
  const styles: Record<string, string> = {
    active: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    approved: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    completed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    paid: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    posted: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    installed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    verified: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    synced: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    applied: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    available: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    open: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    received: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    in_progress: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    rolling_out: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    running: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    pending: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    qc_pending: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    partial: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    quoted: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    ordered: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    draft: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    archived: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    closed: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    depleted: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    duplicate_ignored: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    paused: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    reversed: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    conflict: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    rejected: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    quarantined: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    cancelled: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    suspended: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    expired: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    rolled_back: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    failed: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    lifetime: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    annual: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40',
    monthly: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    security_critical: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
    stable: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    beta: 'bg-purple-500/20 text-purple-300 border-purple-400/40',
  };
  const cls = styles[s] || 'bg-slate-500/15 text-slate-300 border-slate-500/30';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label ?? tr(s)}
    </span>
  );
}

export function DeptBadge({ department }: { department: string }) {
  const { tr } = useApp();
  const map: Record<string, { color: string; label: string }> = {
    detergents: { color: 'var(--dept-detergents)', label: tr('detergents') },
    cosmetics: { color: 'var(--dept-cosmetics)', label: tr('cosmetics') },
    perfumes: { color: 'var(--dept-perfumes)', label: tr('perfumes') },
    general: { color: '#64748b', label: 'عام / General' },
  };
  const info = map[department] || map.general;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap"
      style={{
        background: `color-mix(in srgb, ${info.color} 16%, transparent)`,
        borderColor: `color-mix(in srgb, ${info.color} 38%, transparent)`,
        color: info.color,
      }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: info.color }} />
      {info.label}
    </span>
  );
}

export function ViewToggle({ sectionCode }: { sectionCode: string }) {
  const { viewModes, setSectionViewMode, tr } = useApp();
  const mode = viewModes[sectionCode] || 'table';
  return (
    <div className="inline-flex rounded-xl p-0.5 border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
      <button
        type="button"
        onClick={() => setSectionViewMode(sectionCode, 'table')}
        className={`bravo-btn flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold ${mode === 'table' ? 'bravo-btn-primary' : ''}`}
        style={mode === 'table' ? undefined : { color: 'var(--text-muted)' }}
      >
        <Table2 className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{tr('tableView')}</span>
      </button>
      <button
        type="button"
        onClick={() => setSectionViewMode(sectionCode, 'grid')}
        className={`bravo-btn flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold ${mode === 'grid' ? 'bravo-btn-primary' : ''}`}
        style={mode === 'grid' ? undefined : { color: 'var(--text-muted)' }}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{tr('gridView')}</span>
      </button>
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
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        className={`w-full ${maxWidth} max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl border overflow-hidden bravo-page-enter`}
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-strong)', boxShadow: '0 24px 70px rgba(0,0,0,0.6)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold truncate">{title}</h3>
            {subtitle && <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bravo-btn rounded-lg p-1.5 hover:bg-white/10 no-print"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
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
 * - On Desktop/Tablet (`md:`+): Sticky header, sortable columns, column chooser, multi-select, pagination.
 * - On Mobile (`<md`): Automatically converts into interactive touch cards (never cramped horizontal squish!).
 */
export function DataTable<T extends object>({
  rows,
  columns,
  emptyText = 'لا توجد بيانات مطابقة',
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
      <div className="bravo-card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="hidden md:flex items-center justify-between text-xs no-print" style={{ color: 'var(--text-muted)' }}>
        <div className="flex items-center gap-3">
          <span>{sorted.length} سجل</span>
          {selected.size > 0 && <span className="font-bold text-amber-400">محدد: {selected.size}</span>}
        </div>
        <div className="relative flex items-center gap-2">
          {enablePrint && (
            <button
              type="button"
              onClick={() => window.print()}
              className="bravo-btn inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-white/5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Printer className="h-3.5 w-3.5" /> طباعة
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowColMenu((v) => !v)}
            className="bravo-btn inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-white/5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Columns3 className="h-3.5 w-3.5" /> الأعمدة
          </button>
          {showColMenu && (
            <div
              className="absolute top-8 end-0 z-30 w-48 rounded-xl border p-2 shadow-xl space-y-1"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            >
              {columns.map((c) => (
                <label key={c.key} className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs cursor-pointer hover:bg-white/5">
                  <input
                    type="checkbox"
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
                  <span style={{ color: 'var(--text-primary)' }}>{c.header}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Touch Cards (<768px) */}
      <div className="grid grid-cols-1 gap-2.5 md:hidden">
        {paged.map((row, idx) => {
          const rid = String((row as Record<string, unknown>).id ?? idx);
          return mobileCard ? (
            <div key={rid}>{mobileCard(row)}</div>
          ) : (
            <div key={rid} className="bravo-card p-3.5 space-y-2">
              {visibleCols.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-2 text-xs">
                  <span className="shrink-0 font-medium" style={{ color: 'var(--text-muted)' }}>
                    {c.header}
                  </span>
                  <div className="min-w-0 text-end">{c.render(row)}</div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Desktop / Tablet Sticky-Header Table */}
      <div className="hidden md:block bravo-card overflow-hidden">
        <div className="overflow-x-auto max-h-[68vh]">
          <table className="w-full text-xs sm:text-[13px] border-collapse">
            <thead className="sticky top-0 z-10" style={{ background: 'var(--bg-elevated)' }}>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <th className="w-9 px-3 py-3 text-center no-print">
                  <input
                    type="checkbox"
                    checked={paged.length > 0 && paged.every((r, i) => selected.has(String((r as Record<string, unknown>).id ?? i)))}
                    onChange={(e) => {
                      if (e.target.checked) setSelected(new Set(paged.map((r, i) => String((r as Record<string, unknown>).id ?? i))));
                      else setSelected(new Set());
                    }}
                  />
                </th>
                {visibleCols.map((c) => (
                  <th
                    key={c.key}
                    className={`px-3.5 py-3 font-bold whitespace-nowrap ${
                      c.align === 'center' ? 'text-center' : c.align === 'end' ? 'text-end' : 'text-start'
                    }`}
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {c.sortValue ? (
                      <button type="button" onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-white">
                        {c.header}
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {paged.map((row, idx) => {
                const rid = String((row as Record<string, unknown>).id ?? idx);
                return (
                  <tr
                    key={rid}
                    className="transition-colors hover:bg-white/[0.035]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="px-3 py-2.5 text-center no-print">
                      <input
                        type="checkbox"
                        checked={selected.has(rid)}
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
                        className={`px-3.5 py-2.5 ${
                          c.align === 'center' ? 'text-center' : c.align === 'end' ? 'text-end' : 'text-start'
                        }`}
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
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs no-print" style={{ color: 'var(--text-muted)' }}>
          <span>
            صفحة {safePage} من {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="bravo-btn rounded-lg border px-3 py-1 disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              السابق
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="bravo-btn rounded-lg border px-3 py-1 disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              التالي
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bravo-card p-5 space-y-3">
          <div className="h-3 w-24 rounded bravo-shimmer" />
          <div className="h-7 w-36 rounded bravo-shimmer" />
          <div className="h-2.5 w-20 rounded bravo-shimmer" />
        </div>
      ))}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;
  const iconMap = {
    success: <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />,
    error: <XCircle className="h-4 w-4 text-rose-400 shrink-0" />,
    warning: <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />,
    info: <Info className="h-4 w-4 text-sky-400 shrink-0" />,
  };
  return (
    <div className="fixed bottom-20 md:bottom-5 end-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="bravo-card flex items-center gap-2.5 px-4 py-3 text-xs sm:text-sm font-medium border"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {iconMap[t.kind]}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button type="button" onClick={() => dismissToast(t.id)} className="opacity-60 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ImageLightbox() {
  const { lightboxImage, setLightboxImage } = useApp();
  if (!lightboxImage) return null;
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 no-print"
      onClick={() => setLightboxImage(null)}
    >
      <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => setLightboxImage(null)}
          className="absolute -top-3 -end-3 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
        >
          <X className="h-5 w-5" />
        </button>
        <img
          src={lightboxImage.src}
          alt={lightboxImage.caption || 'Preview'}
          className="max-h-[80vh] max-w-full rounded-2xl object-contain border border-white/15 shadow-2xl"
        />
        {lightboxImage.caption && <p className="text-sm text-slate-200 font-medium">{lightboxImage.caption}</p>}
      </div>
    </div>
  );
}

export function ZoomableThumb({ src, alt, className = 'h-10 w-10' }: { src?: string; alt: string; className?: string }) {
  const { setLightboxImage } = useApp();
  if (!src) {
    return (
      <div
        className={`${className} rounded-lg flex items-center justify-center text-[10px] font-bold border shrink-0`}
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
      className={`${className} group relative rounded-lg overflow-hidden border shrink-0 cursor-zoom-in`}
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <img src={src} alt={alt} className="h-full w-full object-cover bravo-img-zoom" />
      <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
        <ZoomIn className="h-3.5 w-3.5 text-white" />
      </span>
    </button>
  );
}
