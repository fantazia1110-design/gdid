'use client';

import React, { useId } from 'react';

export type Icon3DName =
  | 'dashboard'
  | 'formulations'
  | 'costing'
  | 'inventory'
  | 'manufacturing'
  | 'qc'
  | 'purchasing'
  | 'sales'
  | 'pos'
  | 'partners'
  | 'accounting'
  | 'reports'
  | 'courses'
  | 'control_plane'
  | 'sync_center'
  | 'update_center'
  | 'settings'
  | 'revenue'
  | 'profit'
  | 'wallet'
  | 'alert'
  | 'pie'
  | 'shield'
  | 'user_role'
  | 'building'
  | 'palette'
  | 'search'
  | 'online'
  | 'offline'
  | 'globe'
  | 'mail'
  | 'lock'
  | 'unlock'
  | 'cash'
  | 'card'
  | 'bank'
  | 'cart'
  | 'detergents'
  | 'cosmetics'
  | 'perfumes'
  | 'clock'
  | 'database'
  | 'backup'
  | 'history'
  | 'sparkles'
  | 'logout'
  | 'table'
  | 'grid'
  | 'toast_success'
  | 'toast_error'
  | 'toast_warning'
  | 'toast_info'
  | 'inbox'
  | 'printer'
  | 'scale'
  | 'star'
  | 'rocket'
  | 'warehouse'
  | 'download'
  | 'upload'
  | 'save'
  | 'package_check'
  | 'layers'
  | 'file_text'
  | 'folder_plus'
  | 'compare'
  | 'thermometer'
  | 'columns'
  | 'plus'
  | 'minus'
  | 'edit'
  | 'trash'
  | 'check'
  | 'close'
  | 'refresh'
  | 'reset'
  | 'exchange'
  | 'eye'
  | 'eye_off'
  | 'copy'
  | 'play'
  | 'pause'
  | 'power'
  | 'wrench'
  | 'gauge'
  | 'type_font'
  | 'box'
  | 'bottle'
  | 'ruler'
  | 'sliders'
  | 'calendar'
  | 'award'
  | 'menu'
  | 'lifebuoy'
  | 'user_check'
  | 'trending_up'
  | 'zoom_in'
  | 'command'
  | 'git_commit'
  | 'coins'
  | 'sidebar_collapse'
  | 'sidebar_expand'
  | 'arrow_go';

export type Icon3DSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const ICON_3D_SIZE_CLASS: Record<Icon3DSize, string> = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-6 w-6',
  xl: 'h-7 w-7',
  '2xl': 'h-9 w-9',
};

/**
 * Studio-grade colorful 3D SVG icons (Fluent / visionOS glass-clay style).
 * Zero external network calls — crisp at any DPI with multi-layer depth,
 * specular highlights, bevel edges, and ambient colored drop-shadows.
 */
export const Icon3D = React.memo(function Icon3D({
  name,
  size,
  className,
  glow = true,
}: {
  name: Icon3DName;
  size?: Icon3DSize;
  className?: string;
  glow?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const g = (k: string) => `i3d_${uid}_${k}`;
  const resolvedSizeClass = size
    ? `${ICON_3D_SIZE_CLASS[size]}${className ? ` ${className}` : ''}`
    : className || 'h-5 w-5';

  const renderBody = (): { shadow: string; node: React.ReactNode } => {
    switch (name) {
      case 'dashboard':
        return {
          shadow: 'rgba(245, 196, 81, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('a')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="55%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id={g('b')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
                <linearGradient id={g('c')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#e9d5ff" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
                <linearGradient id={g('d')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              {/* Top-left tall gold tile */}
              <rect x="5" y="7" width="17" height="22" rx="5.5" fill="#78350f" opacity="0.5" transform="translate(0 2)" />
              <rect x="5" y="5" width="17" height="22" rx="5.5" fill={`url(#${g('a')})`} />
              <rect x="6.2" y="6.2" width="14.6" height="8" rx="3.5" fill="#fff" opacity="0.32" />
              {/* Top-right sky cube */}
              <rect x="26" y="7" width="17" height="14" rx="5" fill="#075985" opacity="0.45" transform="translate(0 2)" />
              <rect x="26" y="5" width="17" height="14" rx="5" fill={`url(#${g('b')})`} />
              <rect x="27.2" y="6.2" width="14.6" height="5" rx="2.5" fill="#fff" opacity="0.38" />
              {/* Bottom-left violet tile */}
              <rect x="5" y="32" width="17" height="12" rx="4.5" fill="#4c1d95" opacity="0.45" transform="translate(0 1.5)" />
              <rect x="5" y="31" width="17" height="12" rx="4.5" fill={`url(#${g('c')})`} />
              <rect x="6.5" y="32.2" width="14" height="4" rx="2" fill="#fff" opacity="0.35" />
              {/* Bottom-right emerald tall tile */}
              <rect x="26" y="24" width="17" height="20" rx="5.5" fill="#064e3b" opacity="0.45" transform="translate(0 1.8)" />
              <rect x="26" y="23" width="17" height="20" rx="5.5" fill={`url(#${g('d')})`} />
              <rect x="27.2" y="24.2" width="14.6" height="6.5" rx="3" fill="#fff" opacity="0.35" />
            </>
          ),
        };

      case 'formulations':
        return {
          shadow: 'rgba(192, 132, 252, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('glass')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
                  <stop offset="50%" stopColor="#e2e8f0" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#94a3b8" stopOpacity="0.7" />
                </linearGradient>
                <linearGradient id={g('liq')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f0abfc" />
                  <stop offset="50%" stopColor="#a855f7" />
                  <stop offset="100%" stopColor="#581c87" />
                </linearGradient>
                <linearGradient id={g('rim')} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#c4b5fd" />
                  <stop offset="50%" stopColor="#f5f3ff" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
              </defs>
              {/* Flask body shadow */}
              <ellipse cx="24" cy="43" rx="14" ry="3" fill="#581c87" opacity="0.35" />
              {/* Glass Erlenmeyer silhouette */}
              <path d="M18 9h12v9.5l10.2 17.6A5.2 5.2 0 0 1 35.7 43H12.3a5.2 5.2 0 0 1-4.5-6.9L18 18.5V9Z" fill={`url(#${g('glass')})`} stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" />
              {/* Glowing violet potion liquid */}
              <path d="M14.2 26.5c4.2-2.2 7.5 2.4 12.2 0.8 3.2-1 5.6-1.4 7.4-.8l5.2 9.2A4 4 0 0 1 35.5 41.5h-23A4 4 0 0 1 9 35.7l5.2-9.2Z" fill={`url(#${g('liq')})`} />
              {/* Specular reflection strip */}
              <path d="M19.5 14v5l-7 12.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />
              {/* Floating glossy bubbles */}
              <circle cx="20" cy="34" r="2.4" fill="#fde68a" opacity="0.9" />
              <circle cx="28" cy="31.5" r="1.9" fill="#67e8f9" opacity="0.95" />
              <circle cx="25" cy="21" r="2" fill="#f0abfc" />
              <circle cx="22.5" cy="4.2" r="1.7" fill="#67e8f9" />
              {/* Metallic neck collar */}
              <rect x="15.5" y="6.5" width="17" height="4.4" rx="2.2" fill={`url(#${g('rim')})`} />
            </>
          ),
        };

      case 'costing':
        return {
          shadow: 'rgba(245, 158, 11, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('body')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="45%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
                <linearGradient id={g('scr')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#0f172a" />
                  <stop offset="100%" stopColor="#1e293b" />
                </linearGradient>
                <linearGradient id={g('eq')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <rect x="9" y="6" width="30" height="38" rx="7.5" fill="#78350f" opacity="0.55" transform="translate(0 1.8)" />
              <rect x="9" y="4.5" width="30" height="38" rx="7.5" fill={`url(#${g('body')})`} stroke="#fef3c7" strokeOpacity="0.6" strokeWidth="1" />
              {/* Glossy LED screen */}
              <rect x="13.5" y="9" width="21" height="9.5" rx="3" fill={`url(#${g('scr')})`} />
              <rect x="21" y="12.5" width="10.5" height="2.6" rx="1.3" fill="#34d399" />
              {/* Tactile 3D pearl buttons */}
              <circle cx="16.5" cy="24" r="2.7" fill="#fffbeb" />
              <circle cx="24" cy="24" r="2.7" fill="#fffbeb" />
              <circle cx="16.5" cy="31" r="2.7" fill="#fffbeb" />
              <circle cx="24" cy="31" r="2.7" fill="#fffbeb" />
              <circle cx="16.5" cy="37.2" r="2.2" fill="#fde68a" />
              <circle cx="24" cy="37.2" r="2.2" fill="#fde68a" />
              {/* Tall emerald = key */}
              <rect x="29" y="21.4" width="5.6" height="17.8" rx="2.8" fill={`url(#${g('eq')})`} />
              <rect x="30.2" y="22.8" width="3.2" height="5" rx="1.6" fill="#fff" opacity="0.4" />
            </>
          ),
        };

      case 'inventory':
        return {
          shadow: 'rgba(20, 184, 166, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('top')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#99f6e4" />
                  <stop offset="100%" stopColor="#14b8a6" />
                </linearGradient>
                <linearGradient id={g('left')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d9488" />
                  <stop offset="100%" stopColor="#115e59" />
                </linearGradient>
                <linearGradient id={g('right')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2dd4bf" />
                  <stop offset="100%" stopColor="#0f766e" />
                </linearGradient>
                <linearGradient id={g('tape')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#eab308" />
                </linearGradient>
              </defs>
              {/* True isometric 3D box */}
              <ellipse cx="24" cy="43" rx="15" ry="2.8" fill="#042f2e" opacity="0.35" />
              <polygon points="24,6 42,15.5 24,25 6,15.5" fill={`url(#${g('top')})`} />
              <polygon points="6,15.5 24,25 24,42 6,32.5" fill={`url(#${g('left')})`} />
              <polygon points="42,15.5 24,25 24,42 42,32.5" fill={`url(#${g('right')})`} />
              {/* Gold sealing ribbon across top & front */}
              <polygon points="14,11.2 19,8.6 34.5,19.5 29.5,22.1" fill={`url(#${g('tape')})`} />
              <polygon points="29.5,22.1 34.5,19.5 34.5,29 29.5,31.6" fill="#ca8a04" />
              {/* Specular edge line */}
              <polyline points="6,15.5 24,25 42,15.5" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" />
              <line x1="24" y1="25" x2="24" y2="42" stroke="#fff" strokeOpacity="0.3" strokeWidth="1.2" />
            </>
          ),
        };

      case 'manufacturing':
        return {
          shadow: 'rgba(244, 63, 94, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('wall')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fda4af" />
                  <stop offset="45%" stopColor="#f43f5e" />
                  <stop offset="100%" stopColor="#9f1239" />
                </linearGradient>
                <linearGradient id={g('pipe')} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#cbd5e1" />
                  <stop offset="50%" stopColor="#f8fafc" />
                  <stop offset="100%" stopColor="#64748b" />
                </linearGradient>
                <linearGradient id={g('win')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>
              {/* Steam puffs */}
              <circle cx="14" cy="9" r="3" fill="#e2e8f0" opacity="0.85" />
              <circle cx="19" cy="6.5" r="2.2" fill="#f8fafc" opacity="0.7" />
              {/* Metallic chimney */}
              <rect x="8.5" y="12" width="7.5" height="20" rx="2" fill={`url(#${g('pipe')})`} />
              {/* Saw-tooth factory body */}
              <path d="M6 24.5V39a4 4 0 0 0 4 4h28a4 4 0 0 0 4-4V18l-11 7.5V18l-11 7.5V22a2.5 2.5 0 0 0-4-1.9L6 24.5Z" fill={`url(#${g('wall')})`} stroke="#ffe4e6" strokeOpacity="0.45" strokeWidth="1" />
              {/* Warm lit windows */}
              <rect x="12" y="31" width="5.5" height="6" rx="1.5" fill={`url(#${g('win')})`} />
              <rect x="21.2" y="31" width="5.5" height="6" rx="1.5" fill={`url(#${g('win')})`} />
              <rect x="30.5" y="31" width="5.5" height="6" rx="1.5" fill={`url(#${g('win')})`} />
            </>
          ),
        };

      case 'qc':
        return {
          shadow: 'rgba(56, 189, 248, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('board')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="50%" stopColor="#0284c7" />
                  <stop offset="100%" stopColor="#075985" />
                </linearGradient>
                <linearGradient id={g('paper')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#dbeafe" />
                </linearGradient>
                <linearGradient id={g('chk')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <rect x="8.5" y="7" width="31" height="36" rx="6" fill={`url(#${g('board')})`} />
              <rect x="12.5" y="11" width="23" height="28" rx="3" fill={`url(#${g('paper')})`} />
              {/* Gold top clip */}
              <rect x="17" y="4.5" width="14" height="6" rx="3" fill="#fbbf24" stroke="#fef3c7" strokeWidth="0.9" />
              {/* Document lines */}
              <rect x="16" y="17" width="13" height="2.4" rx="1.2" fill="#94a3b8" />
              <rect x="16" y="22.5" width="10" height="2.4" rx="1.2" fill="#cbd5e1" />
              <rect x="16" y="28" width="8" height="2.4" rx="1.2" fill="#cbd5e1" />
              {/* 3D Floating emerald check medallion */}
              <circle cx="33.5" cy="33.5" r="9.5" fill={`url(#${g('chk')})`} stroke="#ecfdf5" strokeWidth="1.4" />
              <path d="M29.2 33.6l2.9 2.9 5.8-5.8" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'purchasing':
        return {
          shadow: 'rgba(251, 146, 60, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('bag')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fdba74" />
                  <stop offset="45%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#9a3412" />
                </linearGradient>
                <linearGradient id={g('h')} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>
              <path d="M16 17v-3a8 8 0 0 1 16 0v3" fill="none" stroke={`url(#${g('h')})`} strokeWidth="4" strokeLinecap="round" />
              <path d="M9.5 16.5h29l2.8 21a5 5 0 0 1-5 5.5H11.7a5 5 0 0 1-5-5.5l2.8-21Z" fill={`url(#${g('bag')})`} stroke="#ffedd5" strokeOpacity="0.5" strokeWidth="1" />
              <path d="M11 19h26l.8 7H10.2l.8-7Z" fill="#fff" opacity="0.22" />
              <circle cx="17" cy="22" r="2" fill="#fef3c7" />
              <circle cx="31" cy="22" r="2" fill="#fef3c7" />
            </>
          ),
        };

      case 'sales':
        return {
          shadow: 'rgba(99, 102, 241, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('rec')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#e0e7ff" />
                  <stop offset="50%" stopColor="#a5b4fc" />
                  <stop offset="100%" stopColor="#4f46e5" />
                </linearGradient>
                <linearGradient id={g('coin')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              <path d="M10 8a3.5 3.5 0 0 1 3.5-3.5h19A3.5 3.5 0 0 1 36 8v34l-4.5-3-4 3-4.5-3-4 3-4.5-3-4.5 3V8Z" fill={`url(#${g('rec')})`} stroke="#fff" strokeOpacity="0.55" strokeWidth="1" />
              <rect x="15" y="12" width="16" height="3" rx="1.5" fill="#fff" opacity="0.9" />
              <rect x="15" y="19" width="12" height="2.6" rx="1.3" fill="#fff" opacity="0.7" />
              <rect x="15" y="25" width="9" height="2.6" rx="1.3" fill="#fff" opacity="0.55" />
              {/* Gold 3D coin stamp */}
              <circle cx="34.5" cy="31.5" r="8.5" fill={`url(#${g('coin')})`} stroke="#fef9c3" strokeWidth="1.3" />
              <path d="M34.5 27.5v8M32 30c0-1.2 1.1-2 2.5-2s2.5.8 2.5 2-1.1 1.7-2.5 2-2.5.8-2.5 2 1.1 1.8 2.5 1.8 2.5-.8 2.5-1.8" fill="none" stroke="#78350f" strokeWidth="1.7" strokeLinecap="round" />
            </>
          ),
        };

      case 'pos':
        return {
          shadow: 'rgba(16, 185, 129, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('pos')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#065f46" />
                </linearGradient>
              </defs>
              <rect x="5.5" y="8" width="37" height="32" rx="8" fill={`url(#${g('pos')})`} stroke="#d1fae5" strokeOpacity="0.55" strokeWidth="1" />
              <rect x="10" y="13" width="28" height="22" rx="4" fill="#064e3b" opacity="0.55" />
              {/* Crisp barcode bars */}
              <rect x="13" y="16" width="2.5" height="16" rx="1" fill="#fff" />
              <rect x="17.5" y="16" width="1.5" height="16" rx="0.7" fill="#fff" opacity="0.85" />
              <rect x="21" y="16" width="3.5" height="16" rx="1" fill="#fff" />
              <rect x="26.5" y="16" width="1.8" height="16" rx="0.8" fill="#fff" opacity="0.85" />
              <rect x="30.5" y="16" width="3.5" height="16" rx="1" fill="#fff" />
              {/* Glowing ruby/gold scanner laser */}
              <rect x="7" y="22.8" width="34" height="2.6" rx="1.3" fill="#fde047" />
            </>
          ),
        };

      case 'partners':
        return {
          shadow: 'rgba(236, 72, 153, 0.42)',
          node: (
            <>
              <defs>
                <linearGradient id={g('p1')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
                <linearGradient id={g('p2')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f9a8d4" />
                  <stop offset="50%" stopColor="#ec4899" />
                  <stop offset="100%" stopColor="#9d174d" />
                </linearGradient>
              </defs>
              {/* Back right blue person */}
              <circle cx="31.5" cy="17.5" r="6" fill={`url(#${g('p1')})`} />
              <path d="M21.5 36.5c0-5.5 4.5-9.5 10-9.5s10 4 10 9.5v2a2.5 2.5 0 0 1-2.5 2.5H24a2.5 2.5 0 0 1-2.5-2.5v-2Z" fill={`url(#${g('p1')})`} />
              {/* Front left rose-violet person */}
              <circle cx="18" cy="15.5" r="7.5" fill={`url(#${g('p2')})`} stroke="#fce7f3" strokeOpacity="0.6" strokeWidth="1" />
              <circle cx="15.5" cy="13" r="2.2" fill="#fff" opacity="0.45" />
              <path d="M5.5 37.5c0-6.8 5.6-11.5 12.5-11.5s12.5 4.7 12.5 11.5v2a3 3 0 0 1-3 3h-19a3 3 0 0 1-3-3v-2Z" fill={`url(#${g('p2')})`} stroke="#fce7f3" strokeOpacity="0.45" strokeWidth="1" />
            </>
          ),
        };

      case 'accounting':
        return {
          shadow: 'rgba(59, 130, 246, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cov')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" />
                  <stop offset="50%" stopColor="#2563eb" />
                  <stop offset="100%" stopColor="#1e3a8a" />
                </linearGradient>
                <linearGradient id={g('gld')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              {/* Pages block */}
              <rect x="11" y="7" width="29" height="35" rx="5" fill="#f8fafc" />
              {/* Leather hardcover */}
              <rect x="7" y="5" width="30" height="35" rx="5.5" fill={`url(#${g('cov')})`} stroke="#bfdbfe" strokeOpacity="0.55" strokeWidth="1" />
              {/* Spine shade */}
              <rect x="7" y="5" width="7" height="35" rx="3" fill="#172554" opacity="0.45" />
              {/* Gold emblem plate */}
              <rect x="18" y="13" width="14" height="8" rx="2.5" fill={`url(#${g('gld')})`} />
              <rect x="18" y="25" width="12" height="2.4" rx="1.2" fill="#bfdbfe" opacity="0.8" />
              <rect x="18" y="30" width="9" height="2.4" rx="1.2" fill="#bfdbfe" opacity="0.55" />
              {/* Gold bookmark ribbon */}
              <path d="M29 38v7l-3-2-3 2v-7h6Z" fill={`url(#${g('gld')})`} />
            </>
          ),
        };

      case 'reports':
        return {
          shadow: 'rgba(56, 189, 248, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('r1')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
                <linearGradient id={g('r2')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e9d5ff" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
                <linearGradient id={g('r3')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
                <linearGradient id={g('r4')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <rect x="5" y="39" width="38" height="4" rx="2" fill="#475569" opacity="0.5" />
              <rect x="7" y="26" width="7.2" height="14" rx="3" fill={`url(#${g('r1')})`} />
              <rect x="16.2" y="19" width="7.2" height="21" rx="3" fill={`url(#${g('r2')})`} />
              <rect x="25.4" y="13" width="7.2" height="27" rx="3" fill={`url(#${g('r3')})`} />
              <rect x="34.6" y="7" width="7.2" height="33" rx="3" fill={`url(#${g('r4')})`} />
              {/* Gloss caps */}
              <rect x="8.2" y="27.2" width="4.8" height="3" rx="1.5" fill="#fff" opacity="0.4" />
              <rect x="17.4" y="20.2" width="4.8" height="3.5" rx="1.5" fill="#fff" opacity="0.4" />
              <rect x="26.6" y="14.2" width="4.8" height="4" rx="1.5" fill="#fff" opacity="0.4" />
              <rect x="35.8" y="8.2" width="4.8" height="4.5" rx="1.5" fill="#fff" opacity="0.45" />
            </>
          ),
        };

      case 'courses':
        return {
          shadow: 'rgba(245, 158, 11, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cap')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#818cf8" />
                  <stop offset="50%" stopColor="#4f46e5" />
                  <stop offset="100%" stopColor="#1e1b4b" />
                </linearGradient>
                <linearGradient id={g('tas')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              <path d="M12.5 24.5v8.5c0 3.5 5.1 6.5 11.5 6.5s11.5-3 11.5-6.5v-8.5L24 30.5l-11.5-6Z" fill="#312e81" />
              <polygon points="24,9 44,19.5 24,30 4,19.5" fill={`url(#${g('cap')})`} stroke="#c7d2fe" strokeOpacity="0.6" strokeWidth="1" />
              <path d="M24 19.5l14 4v9.5" fill="none" stroke={`url(#${g('tas')})`} strokeWidth="2.8" strokeLinecap="round" />
              <circle cx="38" cy="34.5" r="3" fill={`url(#${g('tas')})`} />
              <circle cx="24" cy="19.5" r="2.2" fill="#fef08a" />
            </>
          ),
        };

      case 'control_plane':
        return {
          shadow: 'rgba(250, 204, 21, 0.55)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cr')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef9c3" />
                  <stop offset="40%" stopColor="#facc15" />
                  <stop offset="100%" stopColor="#a16207" />
                </linearGradient>
              </defs>
              <path d="M6 17l8.5 7.5L24 11l9.5 13.5L42 17l-3.5 19.5a3 3 0 0 1-3 2.5H12.5a3 3 0 0 1-3-2.5L6 17Z" fill={`url(#${g('cr')})`} stroke="#fef9c3" strokeOpacity="0.7" strokeWidth="1.1" />
              <rect x="9.5" y="34" width="29" height="5.5" rx="2.7" fill="#b45309" opacity="0.65" />
              <circle cx="6" cy="15.5" r="2.7" fill="#38bdf8" />
              <circle cx="24" cy="9.8" r="3.2" fill="#f43f5e" />
              <circle cx="42" cy="15.5" r="2.7" fill="#10b981" />
              <circle cx="24" cy="29.5" r="2.6" fill="#38bdf8" stroke="#fff" strokeWidth="0.7" />
              <circle cx="15.5" cy="30" r="1.9" fill="#10b981" />
              <circle cx="32.5" cy="30" r="1.9" fill="#f43f5e" />
            </>
          ),
        };

      case 'sync_center':
        return {
          shadow: 'rgba(6, 182, 212, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('sy')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#67e8f9" />
                  <stop offset="50%" stopColor="#06b6d4" />
                  <stop offset="100%" stopColor="#1d4ed8" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="24" r="19" fill={`url(#${g('sy')})`} stroke="#cffafe" strokeOpacity="0.55" strokeWidth="1.1" />
              <ellipse cx="19" cy="13" rx="9" ry="4.5" fill="#fff" opacity="0.28" transform="rotate(-18 19 13)" />
              <path d="M33 21a9.5 9.5 0 0 0-16.8-3.8M15 27a9.5 9.5 0 0 0 16.8 3.8" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
              <polygon points="34.5,14.5 34.5,22 27.5,20.5" fill="#fff" />
              <polygon points="13.5,33.5 13.5,26 20.5,27.5" fill="#fff" />
            </>
          ),
        };

      case 'update_center':
        return {
          shadow: 'rgba(96, 165, 250, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cl')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f0f9ff" />
                  <stop offset="55%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
                <linearGradient id={g('ar')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <path d="M14 33h21a8 8 0 0 0 1.4-15.9A11 11 0 0 0 15.2 15 8.5 8.5 0 0 0 14 33Z" fill={`url(#${g('cl')})`} stroke="#fff" strokeOpacity="0.65" strokeWidth="1" />
              <circle cx="24" cy="32" r="9.5" fill={`url(#${g('ar')})`} stroke="#ecfdf5" strokeWidth="1.4" />
              <path d="M24 27.5v8M20.2 32.5L24 36.3l3.8-3.8" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'settings':
        return {
          shadow: 'rgba(148, 163, 184, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#64748b" />
                  <stop offset="100%" stopColor="#1e293b" />
                </linearGradient>
                <linearGradient id={g('k1')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
                <linearGradient id={g('k2')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
                <linearGradient id={g('k3')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <rect x="6" y="11" width="36" height="4.5" rx="2.2" fill={`url(#${g('bg')})`} />
              <rect x="6" y="21.8" width="36" height="4.5" rx="2.2" fill={`url(#${g('bg')})`} />
              <rect x="6" y="32.5" width="36" height="4.5" rx="2.2" fill={`url(#${g('bg')})`} />
              <circle cx="17" cy="13.2" r="5.5" fill={`url(#${g('k1')})`} stroke="#fef9c3" strokeWidth="1.2" />
              <circle cx="32" cy="24" r="5.5" fill={`url(#${g('k2')})`} stroke="#e0f2fe" strokeWidth="1.2" />
              <circle cx="20" cy="34.7" r="5.5" fill={`url(#${g('k3')})`} stroke="#d1fae5" strokeWidth="1.2" />
            </>
          ),
        };

      case 'revenue':
        return {
          shadow: 'rgba(16, 185, 129, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('rv')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#065f46" />
                </linearGradient>
              </defs>
              <rect x="5" y="6" width="38" height="36" rx="10" fill={`url(#${g('rv')})`} stroke="#d1fae5" strokeOpacity="0.6" strokeWidth="1" />
              <rect x="8" y="8.5" width="32" height="10" rx="5" fill="#fff" opacity="0.22" />
              <polyline points="12,31 20,23 26,27 36,16" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="29,16 36,16 36,23" fill="none" stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'profit':
      case 'toast_success':
        return {
          shadow: 'rgba(245, 196, 81, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('pf')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={name === 'profit' ? '#fef08a' : '#6ee7b7'} />
                  <stop offset="50%" stopColor={name === 'profit' ? '#f59e0b' : '#10b981'} />
                  <stop offset="100%" stopColor={name === 'profit' ? '#b45309' : '#047857'} />
                </linearGradient>
              </defs>
              <circle cx="24" cy="24" r="19" fill={`url(#${g('pf')})`} stroke="#fff" strokeOpacity="0.6" strokeWidth="1.2" />
              <ellipse cx="18.5" cy="13.5" rx="8.5" ry="4" fill="#fff" opacity="0.34" transform="rotate(-22 18.5 13.5)" />
              <path d="M15.5 24.5l5.8 5.8L33.5 18" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'wallet':
        return {
          shadow: 'rgba(56, 189, 248, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('wl')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="45%" stopColor="#0284c7" />
                  <stop offset="100%" stopColor="#0c4a6e" />
                </linearGradient>
                <linearGradient id={g('cl')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              {/* Gold banknote peeking out */}
              <rect x="11" y="7" width="24" height="12" rx="3" fill={`url(#${g('cl')})`} transform="rotate(-5 23 13)" />
              {/* Main sculpted wallet */}
              <rect x="5" y="13" width="38" height="28" rx="7.5" fill={`url(#${g('wl')})`} stroke="#bae6fd" strokeOpacity="0.6" strokeWidth="1" />
              <rect x="7" y="15" width="34" height="7" rx="3.5" fill="#fff" opacity="0.22" />
              {/* Gold clasp */}
              <rect x="29" y="22.5" width="15" height="9.5" rx="4.5" fill={`url(#${g('cl')})`} stroke="#fef9c3" strokeWidth="1" />
              <circle cx="34.5" cy="27.2" r="2.2" fill="#78350f" />
            </>
          ),
        };

      case 'alert':
      case 'toast_warning':
        return {
          shadow: 'rgba(245, 158, 11, 0.52)',
          node: (
            <>
              <defs>
                <linearGradient id={g('al')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="45%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#c2410c" />
                </linearGradient>
              </defs>
              <path d="M20.8 8.8a3.7 3.7 0 0 1 6.4 0l15.4 26.8A3.7 3.7 0 0 1 39.4 41H8.6a3.7 3.7 0 0 1-3.2-5.4L20.8 8.8Z" fill={`url(#${g('al')})`} stroke="#fef3c7" strokeOpacity="0.65" strokeWidth="1.2" />
              <rect x="21.9" y="18" width="4.2" height="11.5" rx="2.1" fill="#fff" />
              <circle cx="24" cy="34.2" r="2.4" fill="#fff" />
            </>
          ),
        };

      case 'toast_error':
        return {
          shadow: 'rgba(244, 63, 94, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('er')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fda4af" />
                  <stop offset="50%" stopColor="#f43f5e" />
                  <stop offset="100%" stopColor="#9f1239" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="24" r="19" fill={`url(#${g('er')})`} stroke="#ffe4e6" strokeWidth="1.2" />
              <path d="M17 17l14 14M31 17L17 31" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
            </>
          ),
        };

      case 'toast_info':
        return {
          shadow: 'rgba(56, 189, 248, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('in')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="50%" stopColor="#0ea5e9" />
                  <stop offset="100%" stopColor="#1d4ed8" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="24" r="19" fill={`url(#${g('in')})`} stroke="#e0f2fe" strokeWidth="1.2" />
              <circle cx="24" cy="15.5" r="2.5" fill="#fff" />
              <rect x="21.8" y="21" width="4.4" height="13" rx="2.2" fill="#fff" />
            </>
          ),
        };

      case 'pie':
        return {
          shadow: 'rgba(245, 196, 81, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('pa')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
                <linearGradient id={g('pb')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#e9d5ff" />
                  <stop offset="100%" stopColor="#9333ea" />
                </linearGradient>
                <linearGradient id={g('pc')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
              </defs>
              {/* Main gold lower slice */}
              <path d="M22.5 25.5L22.5 8A17.5 17.5 0 1 0 40 25.5H22.5Z" fill={`url(#${g('pb')})`} />
              <path d="M22.5 25.5H40A17.5 17.5 0 0 1 11 38.6L22.5 25.5Z" fill={`url(#${g('pc')})`} />
              {/* Popped-out top-right gold 3D wedge */}
              <path d="M26 22V5A17 17 0 0 1 43 22H26Z" fill={`url(#${g('pa')})`} stroke="#fef9c3" strokeWidth="1" />
              <circle cx="22.5" cy="25.5" r="6" fill="#0f172a" opacity="0.65" />
            </>
          ),
        };

      case 'shield':
        return {
          shadow: 'rgba(16, 185, 129, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('sh')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#065f46" />
                </linearGradient>
              </defs>
              <path d="M24 4.5L39.5 10.5v12.8c0 9.6-6.4 17-15.5 20.2C14.9 40.3 8.5 32.9 8.5 23.3V10.5L24 4.5Z" fill={`url(#${g('sh')})`} stroke="#d1fae5" strokeOpacity="0.65" strokeWidth="1.2" />
              <path d="M24 6v35.5C16.2 38.6 10.5 31.8 10.5 23.3V11.8L24 6Z" fill="#fff" opacity="0.14" />
              <path d="M17.5 24l4.5 4.5 8.8-9.2" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'user_role':
        return {
          shadow: 'rgba(245, 196, 81, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ur')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id={g('ub')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <circle cx="21" cy="15.5" r="8" fill={`url(#${g('ur')})`} stroke="#fef9c3" strokeWidth="1" />
              <path d="M7.5 38c0-7 6-12 13.5-12s13.5 5 13.5 12v1.5a2.5 2.5 0 0 1-2.5 2.5H10a2.5 2.5 0 0 1-2.5-2.5V38Z" fill={`url(#${g('ur')})`} />
              <circle cx="35.5" cy="34.5" r="8" fill={`url(#${g('ub')})`} stroke="#fff" strokeWidth="1.2" />
              <path d="M32 34.5l2.4 2.4 4.8-4.8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'building':
        return {
          shadow: 'rgba(56, 189, 248, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('b1')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#93c5fd" />
                  <stop offset="50%" stopColor="#3b82f6" />
                  <stop offset="100%" stopColor="#1e3a8a" />
                </linearGradient>
                <linearGradient id={g('b2')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              <rect x="8" y="6" width="21" height="36" rx="4" fill={`url(#${g('b1')})`} stroke="#dbeafe" strokeOpacity="0.5" strokeWidth="1" />
              <rect x="26" y="17" width="14" height="25" rx="3.5" fill={`url(#${g('b2')})`} stroke="#fef3c7" strokeOpacity="0.6" strokeWidth="1" />
              <rect x="12.5" y="11" width="4" height="4" rx="1" fill="#fef9c3" />
              <rect x="19.5" y="11" width="4" height="4" rx="1" fill="#fef9c3" />
              <rect x="12.5" y="18" width="4" height="4" rx="1" fill="#e0f2fe" />
              <rect x="19.5" y="18" width="4" height="4" rx="1" fill="#fef9c3" />
              <rect x="12.5" y="25" width="4" height="4" rx="1" fill="#e0f2fe" />
              <rect x="19.5" y="25" width="4" height="4" rx="1" fill="#e0f2fe" />
              <rect x="30" y="22" width="6" height="3.5" rx="1" fill="#fff" opacity="0.85" />
              <rect x="30" y="28.5" width="6" height="3.5" rx="1" fill="#fff" opacity="0.65" />
              <rect x="15.5" y="34" width="6" height="8" rx="1.5" fill="#0f172a" opacity="0.55" />
            </>
          ),
        };

      case 'palette':
        return {
          shadow: 'rgba(192, 132, 252, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('pl')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef3c7" />
                  <stop offset="55%" stopColor="#e2e8f0" />
                  <stop offset="100%" stopColor="#94a3b8" />
                </linearGradient>
              </defs>
              <path d="M24 6C13.8 6 6 13.7 6 23.6c0 9.6 7.5 17.4 17 17.4 2.8 0 4.8-1.9 4.8-4.4 0-1.2-.5-2.2-1.1-3-.6-.8-.9-1.5-.9-2.3 0-1.9 1.5-3.4 3.4-3.4h4.1c5 0 8.7-3.8 8.7-8.8C42 11.7 34 6 24 6Z" fill={`url(#${g('pl')})`} stroke="#fff" strokeWidth="1.2" />
              <circle cx="15" cy="21" r="3.4" fill="#f43f5e" />
              <circle cx="21" cy="13.5" r="3.4" fill="#f59e0b" />
              <circle cx="30" cy="14" r="3.4" fill="#10b981" />
              <circle cx="34.5" cy="21" r="3.2" fill="#3b82f6" />
              <circle cx="16.5" cy="30" r="3.2" fill="#a855f7" />
            </>
          ),
        };

      case 'search':
        return {
          shadow: 'rgba(56, 189, 248, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('sl')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#bae6fd" />
                  <stop offset="50%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
                <linearGradient id={g('sh')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>
              <line x1="30.5" y1="30.5" x2="41.5" y2="41.5" stroke={`url(#${g('sh')})`} strokeWidth="6.5" strokeLinecap="round" />
              <circle cx="21" cy="21" r="14" fill={`url(#${g('sl')})`} stroke="#f0f9ff" strokeWidth="2.4" />
              <circle cx="21" cy="21" r="9.5" fill="#fff" opacity="0.28" />
              <path d="M15 16.5a7.5 7.5 0 0 1 6.5-3.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
            </>
          ),
        };

      case 'online':
      case 'offline':
        return {
          shadow: name === 'online' ? 'rgba(16, 185, 129, 0.55)' : 'rgba(245, 158, 11, 0.55)',
          node: (
            <>
              <defs>
                <radialGradient id={g('on')} cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor={name === 'online' ? '#a7f3d0' : '#fef08a'} />
                  <stop offset="55%" stopColor={name === 'online' ? '#10b981' : '#f59e0b'} />
                  <stop offset="100%" stopColor={name === 'online' ? '#065f46' : '#b45309'} />
                </radialGradient>
              </defs>
              <circle cx="24" cy="24" r="17" fill={`url(#${g('on')})`} stroke="#fff" strokeOpacity="0.6" strokeWidth="1.4" />
              <ellipse cx="18" cy="15" rx="6" ry="3.5" fill="#fff" opacity="0.45" transform="rotate(-25 18 15)" />
              {name === 'offline' && <line x1="14" y1="14" x2="34" y2="34" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />}
            </>
          ),
        };

      case 'globe':
        return {
          shadow: 'rgba(56, 189, 248, 0.45)',
          node: (
            <>
              <defs>
                <radialGradient id={g('gl')} cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="55%" stopColor="#0284c7" />
                  <stop offset="100%" stopColor="#1e3a8a" />
                </radialGradient>
              </defs>
              <circle cx="24" cy="24" r="18.5" fill={`url(#${g('gl')})`} stroke="#bae6fd" strokeWidth="1.2" />
              <path d="M12 19c4-3 8-2 9 2s-2 7-5 9-6-1-6-5 0-4 2-6Z" fill="#34d399" opacity="0.9" />
              <path d="M27 11c5 1 10 5 10 10 0 4-3 5-5 4s-2-4-5-5-3-8 0-9Z" fill="#10b981" opacity="0.9" />
              <ellipse cx="24" cy="24" rx="18" ry="6.5" fill="none" stroke="#fff" strokeOpacity="0.3" strokeWidth="1.2" />
            </>
          ),
        };

      case 'mail':
        return {
          shadow: 'rgba(56, 189, 248, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ml')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#bae6fd" />
                  <stop offset="50%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#0369a1" />
                </linearGradient>
              </defs>
              <rect x="5" y="10" width="38" height="28" rx="6.5" fill={`url(#${g('ml')})`} stroke="#e0f2fe" strokeWidth="1.1" />
              <path d="M7.5 13l16.5 13L40.5 13" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'lock':
      case 'unlock':
        return {
          shadow: name === 'lock' ? 'rgba(245, 196, 81, 0.48)' : 'rgba(16, 185, 129, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('lk')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={name === 'lock' ? '#fef08a' : '#6ee7b7'} />
                  <stop offset="50%" stopColor={name === 'lock' ? '#f59e0b' : '#10b981'} />
                  <stop offset="100%" stopColor={name === 'lock' ? '#92400e' : '#065f46'} />
                </linearGradient>
              </defs>
              {name === 'lock' ? (
                <path d="M15.5 21v-6a8.5 8.5 0 0 1 17 0v6" fill="none" stroke="#e2e8f0" strokeWidth="4.5" strokeLinecap="round" />
              ) : (
                <path d="M15.5 21v-6a8.5 8.5 0 0 1 16.2-3.5" fill="none" stroke="#e2e8f0" strokeWidth="4.5" strokeLinecap="round" />
              )}
              <rect x="8.5" y="20" width="31" height="22" rx="6.5" fill={`url(#${g('lk')})`} stroke="#fff" strokeOpacity="0.6" strokeWidth="1.1" />
              <circle cx="24" cy="29.5" r="3" fill="#0f172a" opacity="0.65" />
              <rect x="22.6" y="31" width="2.8" height="5.5" rx="1.4" fill="#0f172a" opacity="0.65" />
            </>
          ),
        };

      case 'cash':
        return {
          shadow: 'rgba(16, 185, 129, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cs')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="55%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
              </defs>
              <rect x="7" y="16" width="36" height="22" rx="5" fill="#065f46" opacity="0.7" />
              <rect x="5" y="11" width="36" height="22" rx="5" fill={`url(#${g('cs')})`} stroke="#d1fae5" strokeWidth="1" />
              <rect x="19" y="11" width="8" height="22" fill="#facc15" opacity="0.85" />
              <circle cx="23" cy="22" r="4.8" fill="#fef9c3" />
            </>
          ),
        };

      case 'card':
        return {
          shadow: 'rgba(99, 102, 241, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cd')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#a5b4fc" />
                  <stop offset="50%" stopColor="#4f46e5" />
                  <stop offset="100%" stopColor="#1e1b4b" />
                </linearGradient>
              </defs>
              <rect x="5" y="10" width="38" height="27" rx="6" fill={`url(#${g('cd')})`} stroke="#e0e7ff" strokeWidth="1" />
              <rect x="5" y="16" width="38" height="5" fill="#0f172a" opacity="0.5" />
              <rect x="10" y="25" width="9" height="6.5" rx="1.8" fill="#facc15" />
              <circle cx="32" cy="28" r="3.5" fill="#f43f5e" opacity="0.9" />
              <circle cx="36" cy="28" r="3.5" fill="#fbbf24" opacity="0.9" />
            </>
          ),
        };

      case 'bank':
        return {
          shadow: 'rgba(245, 196, 81, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('bk')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              <polygon points="24,6 42,16 6,16" fill={`url(#${g('bk')})`} />
              <rect x="8" y="16" width="32" height="3.5" rx="1" fill="#e2e8f0" />
              <rect x="11" y="19.5" width="4.5" height="15" fill="#f8fafc" />
              <rect x="21.7" y="19.5" width="4.5" height="15" fill="#f8fafc" />
              <rect x="32.5" y="19.5" width="4.5" height="15" fill="#f8fafc" />
              <rect x="6" y="34.5" width="36" height="6" rx="2" fill={`url(#${g('bk')})`} />
            </>
          ),
        };

      case 'cart':
        return {
          shadow: 'rgba(245, 196, 81, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ct')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>
              <path d="M5 10h6l4.5 20h21l4.5-14H14" fill={`url(#${g('ct')})`} stroke="#fef3c7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="18" cy="38" r="4" fill="#38bdf8" stroke="#fff" strokeWidth="1.2" />
              <circle cx="34" cy="38" r="4" fill="#10b981" stroke="#fff" strokeWidth="1.2" />
            </>
          ),
        };

      case 'detergents':
        return {
          shadow: 'rgba(56, 189, 248, 0.55)',
          node: (
            <>
              <defs>
                <linearGradient id={g('dt')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#bae6fd" />
                  <stop offset="45%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#0369a1" />
                </linearGradient>
              </defs>
              <rect x="19" y="5" width="10" height="6" rx="2.5" fill="#f8fafc" />
              <path d="M17 11h14l4 8v18a6 6 0 0 1-6 6H19a6 6 0 0 1-6-6V19l4-8Z" fill={`url(#${g('dt')})`} stroke="#e0f2fe" strokeWidth="1.1" />
              <rect x="17" y="23" width="14" height="10" rx="3" fill="#fff" opacity="0.32" />
              <circle cx="37" cy="11" r="3" fill="#67e8f9" />
              <circle cx="11" cy="14" r="2.2" fill="#e0f2fe" />
            </>
          ),
        };

      case 'cosmetics':
        return {
          shadow: 'rgba(192, 132, 252, 0.55)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cm')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f5d0fe" />
                  <stop offset="45%" stopColor="#c084fc" />
                  <stop offset="100%" stopColor="#6b21a8" />
                </linearGradient>
              </defs>
              {/* Dropper bulb & rose-gold collar */}
              <rect x="20.5" y="4.5" width="7" height="7" rx="3.5" fill="#f9a8d4" />
              <rect x="17.5" y="10.5" width="13" height="5" rx="2" fill="#fbbf24" />
              {/* Frosted violet serum bottle */}
              <rect x="12" y="15.5" width="24" height="27.5" rx="7.5" fill={`url(#${g('cm')})`} stroke="#fae8ff" strokeWidth="1.1" />
              <rect x="15" y="19" width="4" height="18" rx="2" fill="#fff" opacity="0.4" />
              <rect x="21" y="24" width="10" height="8" rx="2" fill="#fff" opacity="0.28" />
            </>
          ),
        };

      case 'perfumes':
        return {
          shadow: 'rgba(245, 196, 81, 0.58)',
          node: (
            <>
              <defs>
                <linearGradient id={g('pr')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef9c3" />
                  <stop offset="42%" stopColor="#f5c451" />
                  <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
              </defs>
              {/* Gold cap */}
              <rect x="18" y="5" width="12" height="7" rx="2.5" fill="#fde047" stroke="#fef9c3" strokeWidth="1" />
              <rect x="20.5" y="12" width="7" height="4" fill="#d97706" />
              {/* Faceted crystal perfume flacon */}
              <path d="M12 19a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4l3 16a6 6 0 0 1-6 7H15a6 6 0 0 1-6-7l3-16Z" fill={`url(#${g('pr')})`} stroke="#fef9c3" strokeWidth="1.2" />
              <rect x="16" y="23" width="16" height="10" rx="2.5" fill="#0f172a" opacity="0.45" />
              <rect x="19" y="27" width="10" height="2" rx="1" fill="#fde68a" />
              <path d="M14.5 20l-2 12" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.55" />
            </>
          ),
        };

      case 'clock':
        return {
          shadow: 'rgba(16, 185, 129, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ck')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="24" r="18.5" fill={`url(#${g('ck')})`} stroke="#ecfdf5" strokeWidth="1.4" />
              <circle cx="24" cy="24" r="13.5" fill="#0f172a" opacity="0.4" />
              <path d="M24 15v9.5l6.5 3.8" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="24" cy="24" r="2.2" fill="#fde047" />
            </>
          ),
        };

      case 'database':
      case 'backup':
        return {
          shadow: 'rgba(20, 184, 166, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('db')} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#0f766e" />
                  <stop offset="45%" stopColor="#2dd4bf" />
                  <stop offset="100%" stopColor="#0d9488" />
                </linearGradient>
              </defs>
              <path d="M9 12v24c0 4 6.7 7 15 7s15-3 15-7V12H9Z" fill={`url(#${g('db')})`} />
              <ellipse cx="24" cy="12" rx="15" ry="6.5" fill="#99f6e4" stroke="#fff" strokeOpacity="0.6" strokeWidth="1" />
              <path d="M9 21c0 3.8 6.7 6.5 15 6.5s15-2.7 15-6.5" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.6" />
              <path d="M9 29.5c0 3.8 6.7 6.5 15 6.5s15-2.7 15-6.5" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.6" />
              {name === 'backup' && <circle cx="36" cy="35" r="7.5" fill="#f59e0b" stroke="#fff" strokeWidth="1.3" />}
            </>
          ),
        };

      case 'history':
        return {
          shadow: 'rgba(129, 140, 248, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('hs')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#c4b5fd" />
                  <stop offset="100%" stopColor="#4f46e5" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="24" r="18" fill={`url(#${g('hs')})`} stroke="#ede9fe" strokeWidth="1.2" />
              <path d="M24 14v10l7 4" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'sparkles':
        return {
          shadow: 'rgba(250, 204, 21, 0.55)',
          node: (
            <>
              <defs>
                <linearGradient id={g('sp')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef9c3" />
                  <stop offset="50%" stopColor="#facc15" />
                  <stop offset="100%" stopColor="#ea580c" />
                </linearGradient>
              </defs>
              <path d="M22 6l4 13 13 4-13 4-4 13-4-13L5 23l13-4 4-13Z" fill={`url(#${g('sp')})`} stroke="#fff" strokeOpacity="0.6" strokeWidth="1" />
              <path d="M36 6l1.7 5.3L43 13l-5.3 1.7L36 20l-1.7-5.3L29 13l5.3-1.7L36 6Z" fill="#67e8f9" />
            </>
          ),
        };

      case 'logout':
        return {
          shadow: 'rgba(244, 63, 94, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('lo')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fda4af" />
                  <stop offset="100%" stopColor="#e11d48" />
                </linearGradient>
              </defs>
              <rect x="6" y="7" width="22" height="34" rx="5.5" fill={`url(#${g('lo')})`} stroke="#ffe4e6" strokeWidth="1" />
              <path d="M22 24h18M33 17l7 7-7 7" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'table':
        return {
          shadow: 'rgba(56, 189, 248, 0.4)',
          node: (
            <>
              <defs>
                <linearGradient id={g('tb')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
              </defs>
              <rect x="6" y="8" width="36" height="32" rx="6" fill={`url(#${g('tb')})`} stroke="#e0f2fe" strokeWidth="1" />
              <rect x="10" y="13" width="28" height="5" rx="2" fill="#fff" opacity="0.9" />
              <rect x="10" y="21.5" width="12" height="4" rx="1.5" fill="#fff" opacity="0.55" />
              <rect x="25" y="21.5" width="13" height="4" rx="1.5" fill="#fde047" opacity="0.85" />
              <rect x="10" y="29" width="12" height="4" rx="1.5" fill="#fff" opacity="0.55" />
              <rect x="25" y="29" width="13" height="4" rx="1.5" fill="#6ee7b7" opacity="0.85" />
            </>
          ),
        };

      case 'grid':
        return {
          shadow: 'rgba(192, 132, 252, 0.45)',
          node: (
            <>
              <rect x="6" y="6" width="16" height="16" rx="5" fill="#f59e0b" />
              <rect x="26" y="6" width="16" height="16" rx="5" fill="#38bdf8" />
              <rect x="6" y="26" width="16" height="16" rx="5" fill="#c084fc" />
              <rect x="26" y="26" width="16" height="16" rx="5" fill="#10b981" />
              <rect x="8" y="8" width="12" height="4.5" rx="2" fill="#fff" opacity="0.35" />
              <rect x="28" y="8" width="12" height="4.5" rx="2" fill="#fff" opacity="0.35" />
              <rect x="8" y="28" width="12" height="4.5" rx="2" fill="#fff" opacity="0.35" />
              <rect x="28" y="28" width="12" height="4.5" rx="2" fill="#fff" opacity="0.35" />
            </>
          ),
        };

      case 'printer':
        return {
          shadow: 'rgba(148, 163, 184, 0.4)',
          node: (
            <>
              <rect x="12" y="6" width="24" height="12" rx="3" fill="#e2e8f0" />
              <rect x="6" y="15" width="36" height="18" rx="5.5" fill="#3b82f6" />
              <circle cx="35" cy="21" r="2" fill="#4ade80" />
              <rect x="12" y="26" width="24" height="15" rx="2.5" fill="#fff" />
              <rect x="16" y="30" width="16" height="2.4" rx="1" fill="#94a3b8" />
              <rect x="16" y="35" width="11" height="2.4" rx="1" fill="#cbd5e1" />
            </>
          ),
        };

      case 'scale':
        return {
          shadow: 'rgba(245, 196, 81, 0.45)',
          node: (
            <>
              <rect x="21.5" y="10" width="5" height="28" rx="2.5" fill="#f59e0b" />
              <rect x="13" y="36" width="22" height="5" rx="2.5" fill="#d97706" />
              <rect x="8" y="13" width="32" height="4" rx="2" fill="#fde047" />
              <path d="M8 26h10l-5-10-5 10Z" fill="#38bdf8" />
              <path d="M30 26h10l-5-10-5 10Z" fill="#c084fc" />
            </>
          ),
        };

      case 'star':
        return {
          shadow: 'rgba(250, 204, 21, 0.55)',
          node: (
            <>
              <defs>
                <linearGradient id={g('st')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef9c3" />
                  <stop offset="45%" stopColor="#facc15" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              <path d="M24 5.5l5.4 11.2 12.3 1.7-9 8.6 2.2 12.2L24 33.4 13.1 39.2l2.2-12.2-9-8.6 12.3-1.7L24 5.5Z" fill={`url(#${g('st')})`} stroke="#fef08a" strokeWidth="1.2" strokeLinejoin="round" />
              <path d="M24 9l3.6 7.4 7.8 1.1-5.6 5.3" fill="none" stroke="#fff" strokeOpacity="0.48" strokeWidth="1.8" strokeLinecap="round" />
            </>
          ),
        };

      case 'rocket':
        return {
          shadow: 'rgba(249, 115, 22, 0.52)',
          node: (
            <>
              <defs>
                <linearGradient id={g('rk')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="55%" stopColor="#cbd5e1" />
                  <stop offset="100%" stopColor="#64748b" />
                </linearGradient>
                <linearGradient id={g('rf')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fb7185" />
                  <stop offset="100%" stopColor="#e11d48" />
                </linearGradient>
                <linearGradient id={g('fl')} x1="1" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="50%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#dc2626" />
                </linearGradient>
              </defs>
              <path d="M10 38c1.5-5 4-8 8-8s5 1 2 5-5 4.5-10 3Z" fill={`url(#${g('fl')})`} />
              <path d="M16 24l-8 2 5-8 7 1-4 5ZM24 32l-2 8 8-5-1-7-5 4Z" fill={`url(#${g('rf')})`} />
              <path d="M40 8c-9 0-17 4-23 11l-3 5 10 10 5-3c7-6 11-14 11-23Z" fill={`url(#${g('rk')})`} stroke="#fff" strokeOpacity="0.65" strokeWidth="1.1" />
              <path d="M40 8c-3.5 0-7 .8-10.2 2.2l8 8C39.2 15 40 11.5 40 8Z" fill={`url(#${g('rf')})`} />
              <circle cx="28" cy="20" r="4.2" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.5" />
            </>
          ),
        };

      case 'warehouse':
        return {
          shadow: 'rgba(14, 165, 233, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('wh')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#0369a1" />
                </linearGradient>
                <linearGradient id={g('wr')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6366f1" />
                  <stop offset="100%" stopColor="#312e81" />
                </linearGradient>
              </defs>
              <path d="M7 20L24 8l17 12v21H7V20Z" fill={`url(#${g('wh')})`} stroke="#e0f2fe" strokeOpacity="0.55" strokeWidth="1" />
              <path d="M4 21L24 6l20 15-3 3.4L24 12 7 24.4 4 21Z" fill={`url(#${g('wr')})`} />
              <rect x="13" y="24" width="22" height="17" rx="2.5" fill="#0f172a" fillOpacity="0.6" />
              <path d="M13 29h22M13 34h22" stroke="#bae6fd" strokeOpacity="0.45" strokeWidth="1.4" />
              <rect x="17" y="34.5" width="6" height="6.5" rx="1.2" fill="#fbbf24" />
              <rect x="24.5" y="32" width="6.5" height="9" rx="1.2" fill="#f59e0b" />
            </>
          ),
        };

      case 'download':
        return {
          shadow: 'rgba(16, 185, 129, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('dl')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="55%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
              </defs>
              <rect x="7" y="31" width="34" height="10" rx="5" fill="#1e293b" stroke="#6ee7b7" strokeOpacity="0.5" strokeWidth="1.2" />
              <rect x="20" y="7" width="8" height="17" rx="3.5" fill={`url(#${g('dl')})`} />
              <path d="M13.5 20.5L24 31.5l10.5-11h-21Z" fill={`url(#${g('dl')})`} stroke="#d1fae5" strokeOpacity="0.6" strokeWidth="1" strokeLinejoin="round" />
              <circle cx="34" cy="36" r="1.8" fill="#34d399" />
            </>
          ),
        };

      case 'upload':
        return {
          shadow: 'rgba(56, 189, 248, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ul')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#bae6fd" />
                  <stop offset="55%" stopColor="#0ea5e9" />
                  <stop offset="100%" stopColor="#0369a1" />
                </linearGradient>
              </defs>
              <rect x="7" y="31" width="34" height="10" rx="5" fill="#1e293b" stroke="#7dd3fc" strokeOpacity="0.5" strokeWidth="1.2" />
              <rect x="20" y="17" width="8" height="17" rx="3.5" fill={`url(#${g('ul')})`} />
              <path d="M13.5 19.5L24 8.5l10.5 11h-21Z" fill={`url(#${g('ul')})`} stroke="#e0f2fe" strokeOpacity="0.6" strokeWidth="1" strokeLinejoin="round" />
            </>
          ),
        };

      case 'save':
        return {
          shadow: 'rgba(99, 102, 241, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('sv')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#a5b4fc" />
                  <stop offset="50%" stopColor="#6366f1" />
                  <stop offset="100%" stopColor="#3730a3" />
                </linearGradient>
              </defs>
              <path d="M8 11a4 4 0 0 1 4-4h22l6 6v24a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V11Z" fill={`url(#${g('sv')})`} stroke="#e0e7ff" strokeOpacity="0.6" strokeWidth="1.1" />
              <rect x="14" y="7" width="16" height="11" rx="2" fill="#f8fafc" />
              <rect x="24" y="9.5" width="3.5" height="6" rx="1" fill="#4f46e5" />
              <rect x="13" y="25" width="22" height="13" rx="2.5" fill="#fef3c7" />
              <path d="M17 30h14M17 34h9" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
            </>
          ),
        };

      case 'package_check':
        return {
          shadow: 'rgba(16, 185, 129, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('pk')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id={g('pc')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <path d="M22 6l15 7.5v17L22 38 7 30.5v-17L22 6Z" fill={`url(#${g('pk')})`} stroke="#fef3c7" strokeOpacity="0.55" strokeWidth="1" />
              <path d="M7 13.5L22 21l15-7.5M22 21v17" stroke="#78350f" strokeOpacity="0.45" strokeWidth="1.8" />
              <circle cx="34" cy="34" r="9" fill={`url(#${g('pc')})`} stroke="#d1fae5" strokeWidth="1.3" />
              <path d="M30 34.2l2.6 2.7 5.4-5.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'layers':
        return {
          shadow: 'rgba(168, 85, 247, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('l1')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#e879f9" />
                  <stop offset="100%" stopColor="#9333ea" />
                </linearGradient>
                <linearGradient id={g('l2')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
                <linearGradient id={g('l3')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fbbf24" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              <path d="M24 27L6 34.5 24 42l18-7.5L24 27Z" fill={`url(#${g('l3')})`} />
              <path d="M24 17L6 24.5 24 32l18-7.5L24 17Z" fill={`url(#${g('l2')})`} />
              <path d="M24 7L6 14.5 24 22l18-7.5L24 7Z" fill={`url(#${g('l1')})`} stroke="#fae8ff" strokeOpacity="0.7" strokeWidth="1" />
            </>
          ),
        };

      case 'file_text':
        return {
          shadow: 'rgba(56, 189, 248, 0.42)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ft')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f0f9ff" />
                  <stop offset="100%" stopColor="#bae6fd" />
                </linearGradient>
              </defs>
              <path d="M12 6h16l10 10v24a3.5 3.5 0 0 1-3.5 3.5h-22A3.5 3.5 0 0 1 9 40V9.5A3.5 3.5 0 0 1 12.5 6Z" fill={`url(#${g('ft')})`} stroke="#7dd3fc" strokeWidth="1.2" />
              <path d="M28 6v10h10L28 6Z" fill="#0284c7" />
              <path d="M15 22h17M15 28.5h17M15 35h11" stroke="#0369a1" strokeWidth="2.6" strokeLinecap="round" />
            </>
          ),
        };

      case 'folder_plus':
        return {
          shadow: 'rgba(245, 158, 11, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('fp')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="55%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>
              <path d="M6 14a4 4 0 0 1 4-4h10l4 4h14a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V14Z" fill={`url(#${g('fp')})`} stroke="#fef3c7" strokeOpacity="0.6" strokeWidth="1" />
              <circle cx="34" cy="33" r="8" fill="#10b981" stroke="#d1fae5" strokeWidth="1.3" />
              <path d="M34 29.2v7.6M30.2 33h7.6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
            </>
          ),
        };

      case 'compare':
        return {
          shadow: 'rgba(139, 92, 246, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cm1')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#c4b5fd" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
                <linearGradient id={g('cm2')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#5eead4" />
                  <stop offset="100%" stopColor="#0d9488" />
                </linearGradient>
              </defs>
              <rect x="6" y="9" width="18" height="26" rx="4.5" fill={`url(#${g('cm1')})`} stroke="#ede9fe" strokeOpacity="0.6" strokeWidth="1" />
              <rect x="24" y="13" width="18" height="26" rx="4.5" fill={`url(#${g('cm2')})`} stroke="#ccfbf1" strokeOpacity="0.6" strokeWidth="1" />
              <path d="M18 22h12m0 0l-3.5-3.5M30 22l-3.5 3.5" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'thermometer':
        return {
          shadow: 'rgba(244, 63, 94, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('th')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fb923c" />
                  <stop offset="100%" stopColor="#e11d48" />
                </linearGradient>
              </defs>
              <path d="M19 10a5 5 0 0 1 10 0v17.2a9 9 0 1 1-10 0V10Z" fill="#e2e8f0" stroke="#fff" strokeWidth="1.2" />
              <rect x="22" y="16" width="4" height="16" rx="2" fill={`url(#${g('th')})`} />
              <circle cx="24" cy="34" r="5.5" fill={`url(#${g('th')})`} />
              <circle cx="22.3" cy="32.2" r="1.5" fill="#fff" opacity="0.65" />
            </>
          ),
        };

      case 'columns':
        return {
          shadow: 'rgba(56, 189, 248, 0.42)',
          node: (
            <>
              <defs>
                <linearGradient id={g('c1')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
                <linearGradient id={g('c2')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
                <linearGradient id={g('c3')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c084fc" />
                  <stop offset="100%" stopColor="#7e22ce" />
                </linearGradient>
              </defs>
              <rect x="7" y="9" width="9.5" height="30" rx="3.2" fill={`url(#${g('c1')})`} />
              <rect x="19.2" y="9" width="9.5" height="30" rx="3.2" fill={`url(#${g('c2')})`} />
              <rect x="31.5" y="9" width="9.5" height="30" rx="3.2" fill={`url(#${g('c3')})`} />
            </>
          ),
        };

      case 'plus':
        return {
          shadow: 'rgba(16, 185, 129, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('plb')} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
                <linearGradient id={g('plh')} x1="24" y1="5" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <rect x="6" y="8" width="36" height="36" rx="11" fill="#064e3b" fillOpacity="0.45" />
              <rect x="6" y="5" width="36" height="36" rx="11" fill={`url(#${g('plb')})`} />
              <rect x="8.5" y="7" width="31" height="16" rx="8" fill={`url(#${g('plh')})`} />
              <rect x="20.5" y="13.5" width="7" height="21" rx="3.5" fill="#064e3b" fillOpacity="0.28" />
              <rect x="13.5" y="20.5" width="21" height="7" rx="3.5" fill="#064e3b" fillOpacity="0.28" />
              <rect x="20.5" y="12" width="7" height="21" rx="3.5" fill="#ffffff" />
              <rect x="13.5" y="19" width="21" height="7" rx="3.5" fill="#ffffff" />
            </>
          ),
        };

      case 'minus':
        return {
          shadow: 'rgba(100, 116, 139, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('mnb')} x1="6" y1="5" x2="42" y2="41" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#cbd5e1" />
                  <stop offset="55%" stopColor="#64748b" />
                  <stop offset="100%" stopColor="#334155" />
                </linearGradient>
              </defs>
              <rect x="6" y="8" width="36" height="36" rx="11" fill="#0f172a" fillOpacity="0.45" />
              <rect x="6" y="5" width="36" height="36" rx="11" fill={`url(#${g('mnb')})`} />
              <rect x="8.5" y="7" width="31" height="14" rx="7" fill="#ffffff" fillOpacity="0.32" />
              <rect x="13.5" y="20.5" width="21" height="6.5" rx="3.25" fill="#0f172a" fillOpacity="0.28" />
              <rect x="13.5" y="19.2" width="21" height="6.5" rx="3.25" fill="#ffffff" />
            </>
          ),
        };

      case 'check':
        return {
          shadow: 'rgba(16, 185, 129, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ckb')} x1="6" y1="4" x2="42" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="48%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="26" r="18" fill="#064e3b" fillOpacity="0.42" />
              <circle cx="24" cy="23" r="18" fill={`url(#${g('ckb')})`} />
              <ellipse cx="24" cy="14" rx="12" ry="6" fill="#ffffff" fillOpacity="0.36" />
              <path d="M15.5 24l5.8 5.8L33 17.8" stroke="#064e3b" strokeOpacity="0.28" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M15.5 22.8l5.8 5.8L33 16.6" stroke="#ffffff" strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'close':
        return {
          shadow: 'rgba(244, 63, 94, 0.44)',
          node: (
            <>
              <defs>
                <linearGradient id={g('clb')} x1="6" y1="5" x2="42" y2="41" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fda4af" />
                  <stop offset="48%" stopColor="#f43f5e" />
                  <stop offset="100%" stopColor="#9f1239" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="26" r="17.5" fill="#4c0519" fillOpacity="0.4" />
              <circle cx="24" cy="23" r="17.5" fill={`url(#${g('clb')})`} />
              <ellipse cx="24" cy="14" rx="11" ry="5.5" fill="#ffffff" fillOpacity="0.38" />
              <path d="M17.2 16.8l13.6 13.6M30.8 16.8L17.2 30.4" stroke="#4c0519" strokeOpacity="0.26" strokeWidth="4.8" strokeLinecap="round" />
              <path d="M17.2 15.8l13.6 13.6M30.8 15.8L17.2 29.4" stroke="#ffffff" strokeWidth="4.4" strokeLinecap="round" />
            </>
          ),
        };

      case 'edit':
        return {
          shadow: 'rgba(245, 158, 11, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('edb')} x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id={g('edc')} x1="28" y1="6" x2="42" y2="20" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fb7185" />
                  <stop offset="100%" stopColor="#be123c" />
                </linearGradient>
              </defs>
              <path d="M8 41l2.5-10.5L29.5 11.5l9 9L19.5 39.5 8 41Z" fill="#78350f" fillOpacity="0.35" transform="translate(0,2)" />
              <path d="M29.5 9.5l3.6-3.6a4.2 4.2 0 0 1 6 0l3 3a4.2 4.2 0 0 1 0 6l-3.6 3.6-9-9Z" fill={`url(#${g('edc')})`} />
              <path d="M10.5 28.5l19-19 9 9-19 19-9-9Z" fill={`url(#${g('edb')})`} />
              <path d="M13 27l17-17 3 3-17 17-3-3Z" fill="#ffffff" fillOpacity="0.42" />
              <path d="M26.5 12.5l9 9 3-3-9-9-3 3Z" fill="#e2e8f0" />
              <path d="M10.5 28.5l9 9-10.5 2.5a1.6 1.6 0 0 1-1.9-1.9l3.4-9.6Z" fill="#fef3c7" />
              <path d="M7.6 37l4.3 2.7-4.8 1.1a1 1 0 0 1-1.1-1.1L7.6 37Z" fill="#1e293b" />
            </>
          ),
        };

      case 'trash':
        return {
          shadow: 'rgba(244, 63, 94, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('trb')} x1="11" y1="14" x2="37" y2="43" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fda4af" />
                  <stop offset="45%" stopColor="#f43f5e" />
                  <stop offset="100%" stopColor="#9f1239" />
                </linearGradient>
                <linearGradient id={g('trl')} x1="8" y1="9" x2="40" y2="15" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fecdd3" />
                  <stop offset="100%" stopColor="#e11d48" />
                </linearGradient>
              </defs>
              <path d="M12.5 17h23l-2 24a4 4 0 0 1-4 3.6h-11a4 4 0 0 1-4-3.6l-2-24Z" fill="#4c0519" fillOpacity="0.35" />
              <path d="M12.5 14.5h23l-2 24a4 4 0 0 1-4 3.6h-11a4 4 0 0 1-4-3.6l-2-24Z" fill={`url(#${g('trb')})`} />
              <rect x="18" y="6" width="12" height="5" rx="2.5" fill="#be123c" />
              <rect x="8.5" y="10" width="31" height="5.5" rx="2.75" fill={`url(#${g('trl')})`} />
              <rect x="11" y="11" width="26" height="1.6" rx="0.8" fill="#ffffff" fillOpacity="0.5" />
              <rect x="18" y="20" width="3.2" height="16.5" rx="1.6" fill="#ffffff" fillOpacity="0.72" />
              <rect x="26.8" y="20" width="3.2" height="16.5" rx="1.6" fill="#ffffff" fillOpacity="0.72" />
            </>
          ),
        };

      case 'refresh':
        return {
          shadow: 'rgba(14, 165, 233, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('rf1')} x1="8" y1="6" x2="40" y2="26" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
                <linearGradient id={g('rf2')} x1="8" y1="22" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <path d="M39 20A15.5 15.5 0 0 0 11.5 14" stroke={`url(#${g('rf1')})`} strokeWidth="5.4" strokeLinecap="round" />
              <path d="M39.5 10.5l.6 10.2-10.2-.6 9.6-9.6Z" fill="#0ea5e9" />
              <path d="M9 28a15.5 15.5 0 0 0 27.5 6" stroke={`url(#${g('rf2')})`} strokeWidth="5.4" strokeLinecap="round" />
              <path d="M8.5 37.5l-.6-10.2 10.2.6-9.6 9.6Z" fill="#10b981" />
              <circle cx="24" cy="24" r="3.6" fill="#e0f2fe" />
            </>
          ),
        };

      case 'reset':
        return {
          shadow: 'rgba(245, 158, 11, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('rsb')} x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#c2410c" />
                </linearGradient>
              </defs>
              <path d="M12 19a14.5 14.5 0 1 1 2 16.5" stroke={`url(#${g('rsb')})`} strokeWidth="5.5" strokeLinecap="round" />
              <path d="M8 10l1.2 12 11.8-1.5L8 10Z" fill="#fbbf24" />
              <circle cx="25" cy="24" r="4" fill="#fef3c7" />
            </>
          ),
        };

      case 'exchange':
        return {
          shadow: 'rgba(99, 102, 241, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ex1')} x1="6" y1="10" x2="42" y2="22" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
                <linearGradient id={g('ex2')} x1="6" y1="26" x2="42" y2="38" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#c4b5fd" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
              </defs>
              <path d="M8 16.5h26" stroke={`url(#${g('ex1')})`} strokeWidth="5.2" strokeLinecap="round" />
              <path d="M29 9.5l10.5 7-10.5 7V9.5Z" fill="#38bdf8" />
              <path d="M40 32.5H14" stroke={`url(#${g('ex2')})`} strokeWidth="5.2" strokeLinecap="round" />
              <path d="M19 25.5l-10.5 7 10.5 7v-14Z" fill="#a78bfa" />
            </>
          ),
        };

      case 'eye':
        return {
          shadow: 'rgba(59, 130, 246, 0.42)',
          node: (
            <>
              <defs>
                <linearGradient id={g('eyw')} x1="5" y1="13" x2="43" y2="35" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="100%" stopColor="#cbd5e1" />
                </linearGradient>
                <radialGradient id={g('eyi')} cx="45%" cy="38%" r="58%">
                  <stop offset="0%" stopColor="#60a5fa" />
                  <stop offset="65%" stopColor="#2563eb" />
                  <stop offset="100%" stopColor="#1e3a8a" />
                </radialGradient>
              </defs>
              <path d="M4.5 25.5C9.5 16 16.2 12 24 12s14.5 4 19.5 13.5C38.5 35 31.8 39 24 39S9.5 35 4.5 25.5Z" fill="#0f172a" fillOpacity="0.28" />
              <path d="M4.5 24C9.5 14.5 16.2 10.5 24 10.5s14.5 4 19.5 13.5c-5 9.5-11.7 13.5-19.5 13.5S9.5 33.5 4.5 24Z" fill={`url(#${g('eyw')})`} />
              <circle cx="24" cy="24" r="8.2" fill={`url(#${g('eyi')})`} />
              <circle cx="24" cy="24" r="3.6" fill="#0f172a" />
              <circle cx="21.5" cy="21" r="2.1" fill="#ffffff" />
            </>
          ),
        };

      case 'eye_off':
        return {
          shadow: 'rgba(100, 116, 139, 0.4)',
          node: (
            <>
              <path d="M5 24c4.8-9 11.4-13 19-13s14.2 4 19 13c-4.8 9-11.4 13-19 13S9.8 33 5 24Z" fill="#94a3b8" fillOpacity="0.65" />
              <circle cx="24" cy="24" r="6.5" fill="#475569" />
              <path d="M10 38L38 10" stroke="#f43f5e" strokeWidth="5" strokeLinecap="round" />
              <path d="M10 38L38 10" stroke="#fecdd3" strokeWidth="1.5" strokeLinecap="round" />
            </>
          ),
        };

      case 'copy':
        return {
          shadow: 'rgba(14, 165, 233, 0.4)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cp1')} x1="8" y1="6" x2="32" y2="34" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#93c5fd" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
                <linearGradient id={g('cp2')} x1="16" y1="14" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="100%" stopColor="#cbd5e1" />
                </linearGradient>
              </defs>
              <rect x="8" y="6" width="24" height="28" rx="5.5" fill={`url(#${g('cp1')})`} />
              <rect x="16" y="14" width="24" height="28" rx="5.5" fill={`url(#${g('cp2')})`} stroke="#94a3b8" strokeOpacity="0.4" />
              <rect x="21" y="21" width="14" height="3" rx="1.5" fill="#38bdf8" />
              <rect x="21" y="27.5" width="10" height="3" rx="1.5" fill="#94a3b8" />
            </>
          ),
        };

      case 'play':
        return {
          shadow: 'rgba(16, 185, 129, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('pyb')} x1="10" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="26" r="18" fill="#064e3b" fillOpacity="0.4" />
              <circle cx="24" cy="23" r="18" fill={`url(#${g('pyb')})`} />
              <ellipse cx="24" cy="14" rx="11" ry="5.5" fill="#ffffff" fillOpacity="0.34" />
              <path d="M19.5 14.8l14 8.2-14 8.2V14.8Z" fill="#ffffff" />
            </>
          ),
        };

      case 'pause':
        return {
          shadow: 'rgba(245, 158, 11, 0.46)',
          node: (
            <>
              <defs>
                <linearGradient id={g('psb')} x1="10" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="26" r="18" fill="#78350f" fillOpacity="0.4" />
              <circle cx="24" cy="23" r="18" fill={`url(#${g('psb')})`} />
              <ellipse cx="24" cy="14" rx="11" ry="5.5" fill="#ffffff" fillOpacity="0.38" />
              <rect x="17" y="15" width="5.2" height="16" rx="2.6" fill="#ffffff" />
              <rect x="25.8" y="15" width="5.2" height="16" rx="2.6" fill="#ffffff" />
            </>
          ),
        };

      case 'power':
        return {
          shadow: 'rgba(16, 185, 129, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('pwb')} x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="25.5" r="17.5" fill="#0f172a" fillOpacity="0.36" />
              <circle cx="24" cy="23" r="17.5" fill={`url(#${g('pwb')})`} />
              <path d="M17.2 15.8a10 10 0 1 0 13.6 0" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
              <path d="M24 12v10" stroke="#fef08a" strokeWidth="4.2" strokeLinecap="round" />
            </>
          ),
        };

      case 'wrench':
        return {
          shadow: 'rgba(56, 189, 248, 0.4)',
          node: (
            <>
              <defs>
                <linearGradient id={g('wrb')} x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#e2e8f0" />
                  <stop offset="50%" stopColor="#64748b" />
                  <stop offset="100%" stopColor="#1e293b" />
                </linearGradient>
              </defs>
              <path d="M35.5 18.5a10 10 0 0 1-11.9 1.6L12.8 39a4.2 4.2 0 1 1-6-6L25.6 22a10 10 0 0 1 11.4-14l-5.8 5.8 3.6 3.6 5.8-5.8a10 10 0 0 1-5.1 6.9Z" fill={`url(#${g('wrb')})`} />
              <circle cx="10.2" cy="36" r="2.1" fill="#38bdf8" />
            </>
          ),
        };

      case 'gauge':
        return {
          shadow: 'rgba(14, 165, 233, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ggb')} x1="6" y1="8" x2="42" y2="40" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="25.5" r="18" fill="#0f172a" fillOpacity="0.4" />
              <circle cx="24" cy="24" r="18" fill="#1e293b" stroke={`url(#${g('ggb')})`} strokeWidth="4.5" />
              <path d="M24 24l9-9" stroke="#fbbf24" strokeWidth="3.8" strokeLinecap="round" />
              <circle cx="24" cy="24" r="4" fill="#f8fafc" />
            </>
          ),
        };

      case 'type_font':
        return {
          shadow: 'rgba(139, 92, 246, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('tfb')} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#c4b5fd" />
                  <stop offset="50%" stopColor="#7c3aed" />
                  <stop offset="100%" stopColor="#4338ca" />
                </linearGradient>
              </defs>
              <rect x="6" y="8" width="36" height="36" rx="10" fill="#1e1b4b" fillOpacity="0.45" />
              <rect x="6" y="5" width="36" height="36" rx="10" fill={`url(#${g('tfb')})`} />
              <rect x="8.5" y="7" width="31" height="14" rx="7" fill="#ffffff" fillOpacity="0.3" />
              <path d="M13 15h22M24 15v17M19 32h10" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" />
            </>
          ),
        };

      case 'box':
        return {
          shadow: 'rgba(217, 119, 6, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('bxt')} x1="8" y1="5" x2="40" y2="21" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
                <linearGradient id={g('bxl')} x1="6" y1="16" x2="24" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fbbf24" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id={g('bxr')} x1="24" y1="16" x2="42" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#d97706" />
                  <stop offset="100%" stopColor="#78350f" />
                </linearGradient>
              </defs>
              <path d="M24 6l17 9.5L24 25 7 15.5 24 6Z" fill={`url(#${g('bxt')})`} />
              <path d="M7 15.5L24 25v17L7 32.5v-17Z" fill={`url(#${g('bxl')})`} />
              <path d="M41 15.5L24 25v17l17-9.5v-17Z" fill={`url(#${g('bxr')})`} />
              <path d="M15.5 10.7l17 9.5-4.5 2.5-17-9.5 4.5-2.5Z" fill="#ffffff" fillOpacity="0.55" />
            </>
          ),
        };

      case 'bottle':
        return {
          shadow: 'rgba(124, 58, 237, 0.45)',
          node: (
            <>
              <defs>
                <linearGradient id={g('btb')} x1="12" y1="14" x2="36" y2="43" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#c4b5fd" />
                  <stop offset="50%" stopColor="#7c3aed" />
                  <stop offset="100%" stopColor="#3730a3" />
                </linearGradient>
                <linearGradient id={g('btc')} x1="18" y1="5" x2="30" y2="12" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
              </defs>
              <rect x="18" y="5" width="12" height="7" rx="2.5" fill={`url(#${g('btc')})`} />
              <rect x="19.5" y="11" width="9" height="4" fill="#a78bfa" />
              <rect x="12" y="14.5" width="24" height="28.5" rx="7" fill={`url(#${g('btb')})`} />
              <rect x="15" y="18" width="4.5" height="20" rx="2.2" fill="#ffffff" fillOpacity="0.4" />
              <rect x="15" y="25" width="18" height="10" rx="2.5" fill="#f8fafc" fillOpacity="0.88" />
              <rect x="18.5" y="28.5" width="11" height="2.8" rx="1.4" fill="#7c3aed" />
            </>
          ),
        };

      case 'ruler':
        return {
          shadow: 'rgba(245, 158, 11, 0.42)',
          node: (
            <>
              <defs>
                <linearGradient id={g('rlb')} x1="6" y1="20" x2="42" y2="28" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="55%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>
              <g transform="rotate(-38 24 24)">
                <rect x="3" y="17" width="42" height="14" rx="4" fill={`url(#${g('rlb')})`} />
                <path d="M11 17v6M17 17v4M23 17v6M29 17v4M35 17v6" stroke="#78350f" strokeWidth="2.4" strokeLinecap="round" />
                <rect x="6" y="26.5" width="36" height="2" rx="1" fill="#ffffff" fillOpacity="0.4" />
              </g>
            </>
          ),
        };

      case 'sliders':
        return {
          shadow: 'rgba(99, 102, 241, 0.44)',
          node: (
            <>
              <rect x="7" y="11" width="34" height="4.5" rx="2.25" fill="#475569" />
              <rect x="7" y="22" width="34" height="4.5" rx="2.25" fill="#475569" />
              <rect x="7" y="33" width="34" height="4.5" rx="2.25" fill="#475569" />
              <circle cx="17" cy="13.2" r="5.5" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.5" />
              <circle cx="31" cy="24.2" r="5.5" fill="#a78bfa" stroke="#ede9fe" strokeWidth="1.5" />
              <circle cx="21" cy="35.2" r="5.5" fill="#34d399" stroke="#d1fae5" strokeWidth="1.5" />
            </>
          ),
        };

      case 'calendar':
        return {
          shadow: 'rgba(244, 63, 94, 0.38)',
          node: (
            <>
              <rect x="6" y="12" width="36" height="31" rx="7" fill="#e2e8f0" />
              <path d="M6 17a7 7 0 0 1 7-7h22a7 7 0 0 1 7 7v4H6v-4Z" fill="#e11d48" />
              <rect x="14" y="6" width="4.5" height="9" rx="2.2" fill="#94a3b8" />
              <rect x="29.5" y="6" width="4.5" height="9" rx="2.2" fill="#94a3b8" />
              <rect x="13" y="26" width="6" height="5" rx="1.5" fill="#3b82f6" />
              <rect x="21" y="26" width="6" height="5" rx="1.5" fill="#94a3b8" />
              <rect x="29" y="26" width="6" height="5" rx="1.5" fill="#94a3b8" />
              <rect x="13" y="33" width="6" height="5" rx="1.5" fill="#94a3b8" />
              <rect x="21" y="33" width="6" height="5" rx="1.5" fill="#10b981" />
            </>
          ),
        };

      case 'award':
        return {
          shadow: 'rgba(245, 158, 11, 0.5)',
          node: (
            <>
              <defs>
                <radialGradient id={g('awg')} cx="40%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="55%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </radialGradient>
              </defs>
              <path d="M16 28l-3 15 11-5.5L35 43l-3-15H16Z" fill="#2563eb" />
              <circle cx="24" cy="19" r="13" fill={`url(#${g('awg')})`} />
              <path d="M24 11.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2L24 23.3l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7L24 11.5Z" fill="#ffffff" />
            </>
          ),
        };

      case 'menu':
        return {
          shadow: 'rgba(56, 189, 248, 0.42)',
          node: (
            <>
              <rect x="7" y="10" width="34" height="6.2" rx="3.1" fill="#38bdf8" />
              <rect x="7" y="20.9" width="28" height="6.2" rx="3.1" fill="#818cf8" />
              <rect x="7" y="31.8" width="34" height="6.2" rx="3.1" fill="#34d399" />
              <rect x="10" y="11.2" width="16" height="1.6" rx="0.8" fill="#ffffff" fillOpacity="0.6" />
              <rect x="10" y="22.1" width="13" height="1.6" rx="0.8" fill="#ffffff" fillOpacity="0.6" />
              <rect x="10" y="33" width="16" height="1.6" rx="0.8" fill="#ffffff" fillOpacity="0.6" />
            </>
          ),
        };

      case 'lifebuoy':
        return {
          shadow: 'rgba(244, 63, 94, 0.45)',
          node: (
            <>
              <circle cx="24" cy="24" r="17" fill="none" stroke="#f8fafc" strokeWidth="8" />
              <circle cx="24" cy="24" r="17" fill="none" stroke="#f43f5e" strokeWidth="8" strokeDasharray="13 13.7" strokeDashoffset="6" />
              <circle cx="24" cy="24" r="12.8" fill="none" stroke="#0f172a" strokeOpacity="0.2" strokeWidth="1.5" />
            </>
          ),
        };

      case 'user_check':
        return {
          shadow: 'rgba(16, 185, 129, 0.45)',
          node: (
            <>
              <circle cx="19" cy="15" r="8" fill="#60a5fa" />
              <path d="M6 39c0-7.2 5.8-12 13-12s13 4.8 13 12v2H6v-2Z" fill="#2563eb" />
              <circle cx="35" cy="33" r="9" fill="#10b981" />
              <path d="M31 33l2.8 2.8 5.2-5.5" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'trending_up':
        return {
          shadow: 'rgba(16, 185, 129, 0.48)',
          node: (
            <>
              <defs>
                <linearGradient id={g('tub')} x1="6" y1="36" x2="42" y2="10" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#059669" />
                  <stop offset="100%" stopColor="#6ee7b7" />
                </linearGradient>
              </defs>
              <path d="M7 34l11-11 7 7L39 14" stroke={`url(#${g('tub')})`} strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M29 13h11v11L29 13Z" fill="#34d399" />
            </>
          ),
        };

      case 'zoom_in':
        return {
          shadow: 'rgba(14, 165, 233, 0.45)',
          node: (
            <>
              <path d="M30 30l11 11" stroke="#0369a1" strokeWidth="6.5" strokeLinecap="round" />
              <circle cx="21" cy="21" r="14" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="2.5" />
              <path d="M15.5 21h11M21 15.5v11" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
            </>
          ),
        };

      case 'command':
        return {
          shadow: 'rgba(139, 92, 246, 0.45)',
          node: (
            <>
              <rect x="6" y="7" width="36" height="36" rx="10" fill="#4f46e5" />
              <rect x="6" y="5" width="36" height="36" rx="10" fill="#7c3aed" />
              <path d="M19 19h10v10H19V19Zm0 0v-3.5a3.5 3.5 0 1 0-3.5 3.5H19Zm10 0h3.5a3.5 3.5 0 1 0-3.5-3.5V19Zm0 10v3.5a3.5 3.5 0 1 0 3.5-3.5H29Zm-10 0h-3.5a3.5 3.5 0 1 0 3.5 3.5V29Z" stroke="#fef08a" strokeWidth="3" strokeLinejoin="round" />
            </>
          ),
        };

      case 'git_commit':
        return {
          shadow: 'rgba(16, 185, 129, 0.45)',
          node: (
            <>
              <path d="M5 24h38" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" />
              <circle cx="24" cy="24" r="9.5" fill="#10b981" stroke="#d1fae5" strokeWidth="3" />
            </>
          ),
        };

      case 'coins':
        return {
          shadow: 'rgba(245, 158, 11, 0.5)',
          node: (
            <>
              <defs>
                <linearGradient id={g('cnb')} x1="8" y1="8" x2="36" y2="40" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>
              <circle cx="29" cy="28" r="13" fill="#d97706" />
              <circle cx="29" cy="26" r="13" fill={`url(#${g('cnb')})`} stroke="#fef9c3" strokeWidth="1.5" />
              <circle cx="19" cy="21" r="13" fill="#b45309" />
              <circle cx="19" cy="19" r="13" fill={`url(#${g('cnb')})`} stroke="#fef9c3" strokeWidth="1.8" />
              <circle cx="19" cy="19" r="8" fill="none" stroke="#92400e" strokeOpacity="0.35" strokeWidth="2" />
            </>
          ),
        };

      case 'sidebar_collapse':
      case 'sidebar_expand':
        return {
          shadow: 'rgba(56, 189, 248, 0.38)',
          node: (
            <>
              <rect x="6" y="9" width="36" height="30" rx="7" fill="#334155" stroke="#64748b" strokeWidth="2" />
              <rect x="8" y="11" width="12" height="26" rx="5" fill="#38bdf8" />
              <path
                d={name === 'sidebar_collapse' ? 'M32 19l-5 5 5 5' : 'M27 19l5 5-5 5'}
                stroke="#f8fafc"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          ),
        };

      case 'arrow_go':
        return {
          shadow: 'rgba(56, 189, 248, 0.42)',
          node: (
            <>
              <defs>
                <linearGradient id={g('agb')} x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#7dd3fc" />
                  <stop offset="50%" stopColor="#0ea5e9" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="25.5" r="17" fill="#1e3a8a" fillOpacity="0.35" />
              <circle cx="24" cy="23.5" r="17" fill={`url(#${g('agb')})`} />
              <ellipse cx="24" cy="14.5" rx="10" ry="4.5" fill="#ffffff" fillOpacity="0.34" />
              <path d="M30 30L17.5 17.5M17.5 27V17.5H27" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };

      case 'inbox':
      default:
        return {
          shadow: 'rgba(148, 163, 184, 0.4)',
          node: (
            <>
              <defs>
                <linearGradient id={g('ib')} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#94a3b8" />
                  <stop offset="100%" stopColor="#334155" />
                </linearGradient>
              </defs>
              <path d="M10 10h28l5 16v11a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V26l5-16Z" fill={`url(#${g('ib')})`} />
              <path d="M6 26h11l3 5h8l3-5h11" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="2.5" />
            </>
          ),
        };
    }
  };

  const { shadow, node } = renderBody();

  // Skip expensive live SVG Gaussian drop-shadow on tiny inline icons (xs/sm) for 120fps scrolling & interaction
  const applyGlow = glow && size !== 'xs' && size !== 'sm';
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={`bravo-icon-3d shrink-0 inline-block select-none align-middle ${resolvedSizeClass}`}
      style={applyGlow ? { filter: `drop-shadow(0 3px 6px ${shadow})` } : undefined}
      aria-hidden="true"
    >
      {node}
    </svg>
  );
});

const TILE_DIM: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', { box: string; icon: Icon3DSize }> = {
  xs: { box: 'h-6 w-6 rounded-lg', icon: 'xs' },
  sm: { box: 'h-8 w-8 rounded-xl', icon: 'sm' },
  md: { box: 'h-9 w-9 rounded-xl', icon: 'md' },
  lg: { box: 'h-11 w-11 rounded-2xl', icon: 'lg' },
  xl: { box: 'h-12 w-12 rounded-2xl', icon: 'xl' },
};

/**
 * Calibrated visionOS-style 3D beveled icon tile ensuring uniform size,
 * radius harmony, top specular rim, and soft ambient glow across the entire app.
 */
export const Icon3DTile = React.memo(function Icon3DTile({
  name,
  size = 'md',
  accent,
  solid = false,
  className = '',
}: {
  name: Icon3DName;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  accent?: string;
  solid?: boolean;
  className?: string;
}) {
  const cfg = TILE_DIM[size];
  const color = accent || 'var(--accent)';
  return (
    <span
      className={`bravo-icon-tile-3d ${cfg.box} ${className}`}
      style={
        solid
          ? {
              background: `linear-gradient(145deg, color-mix(in srgb, ${color} 82%, #ffffff), ${color} 55%, color-mix(in srgb, ${color} 68%, #000000))`,
              borderColor: 'rgba(255,255,255,0.34)',
              boxShadow: `0 10px 22px -8px color-mix(in srgb, ${color} 72%, transparent), inset 0 1.5px 0 rgba(255,255,255,0.42), inset 0 -2px 0 rgba(0,0,0,0.28)`,
            }
          : {
              background: `linear-gradient(145deg, color-mix(in srgb, ${color} 22%, var(--bg-elevated)), color-mix(in srgb, ${color} 8%, var(--bg-surface)))`,
              borderColor: `color-mix(in srgb, ${color} 36%, var(--border-medium))`,
              boxShadow: `0 6px 14px -6px color-mix(in srgb, ${color} 45%, transparent), inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1.5px 0 rgba(0,0,0,0.22)`,
            }
      }
    >
      <Icon3D name={name} size={cfg.icon} glow={!solid} />
    </span>
  );
});

export type Flag3DCountry = 'eg' | 'us' | 'fr';

const FLAG_3D_DIM: Record<'xs' | 'sm' | 'md' | 'lg', { w: number; h: number; cls: string }> = {
  xs: { w: 20, h: 14, cls: 'w-[20px] h-[14px]' },
  sm: { w: 24, h: 17, cls: 'w-[24px] h-[17px]' },
  md: { w: 32, h: 23, cls: 'w-[32px] h-[23px]' },
  lg: { w: 42, h: 30, cls: 'w-[42px] h-[30px]' },
};

/**
 * Glossy 3D-beveled inline SVG country flags (Egypt, USA, France).
 * Renders true vibrant flags on every OS/browser (unlike emoji flags on Windows).
 */
export const CountryFlag3D = React.memo(function CountryFlag3D({
  country,
  size = 'sm',
  className = '',
  shadow = true,
}: {
  country: Flag3DCountry;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  shadow?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const dim = FLAG_3D_DIM[size];
  const clipId = `bravo-flag-clip-${country}-${uid}`;
  const glossId = `bravo-flag-gloss-${country}-${uid}`;
  const shadeId = `bravo-flag-shade-${country}-${uid}`;
  const titleMap: Record<Flag3DCountry, string> = {
    eg: 'Egypt · مصر',
    us: 'United States · أمريكا',
    fr: 'France · فرنسا',
  };

  return (
    <svg
      viewBox="0 0 36 26"
      width={dim.w}
      height={dim.h}
      role="img"
      aria-label={titleMap[country]}
      className={`inline-block shrink-0 select-none ${dim.cls} ${className}`}
      style={{
        filter: shadow ? 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.34))' : undefined,
      }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0.75" y="0.75" width="34.5" height="24.5" rx="4.2" />
        </clipPath>
        <linearGradient id={glossId} x1="0%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.44" />
          <stop offset="38%" stopColor="#ffffff" stopOpacity="0.12" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={shadeId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="16%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="82%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.24" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {country === 'eg' && (
          <>
            {/* Red, White, Black tricolor */}
            <rect x="0" y="0" width="36" height="9" fill="#CE1126" />
            <rect x="0" y="9" width="36" height="8" fill="#FFFFFF" />
            <rect x="0" y="17" width="36" height="9" fill="#111827" />
            {/* Stylized Golden Eagle of Saladin */}
            <g transform="translate(18, 13)">
              <path
                d="M-3.5,-1.5 L-1.4,-1.8 L0,-2.8 L1.4,-1.8 L3.5,-1.5 L2.9,1.2 L1.3,1.8 L1.8,2.7 L-1.8,2.7 L-1.3,1.8 L-2.9,1.2 Z"
                fill="#C8960C"
                stroke="#8A6100"
                strokeWidth="0.28"
              />
              <rect x="-1.05" y="-1.1" width="2.1" height="2.4" rx="0.45" fill="#F5C542" />
              <line x1="-0.35" y1="-1" x2="-0.35" y2="1.2" stroke="#9A6D00" strokeWidth="0.28" />
              <line x1="0.35" y1="-1" x2="0.35" y2="1.2" stroke="#9A6D00" strokeWidth="0.28" />
              <circle cx="0" cy="-2.25" r="0.62" fill="#D4A017" />
              <rect x="-2.1" y="2.25" width="4.2" height="0.72" rx="0.25" fill="#B58306" />
            </g>
          </>
        )}

        {country === 'us' && (
          <>
            <rect x="0" y="0" width="36" height="26" fill="#FFFFFF" />
            {/* 7 Crimson Stripes over White */}
            <rect x="0" y="0" width="36" height="2.1" fill="#B22234" />
            <rect x="0" y="4" width="36" height="2" fill="#B22234" />
            <rect x="0" y="8" width="36" height="2" fill="#B22234" />
            <rect x="0" y="12" width="36" height="2" fill="#B22234" />
            <rect x="0" y="16" width="36" height="2" fill="#B22234" />
            <rect x="0" y="20" width="36" height="2" fill="#B22234" />
            <rect x="0" y="24" width="36" height="2" fill="#B22234" />
            {/* Navy Blue Canton */}
            <rect x="0" y="0" width="16" height="14" fill="#0F2D6B" />
            {/* Crisp Staggered Stars */}
            <g fill="#FFFFFF" opacity="0.96">
              {[2.4, 5.2, 8.0, 10.8, 13.6].map((cx) => (
                <React.Fragment key={`r-${cx}`}>
                  <circle cx={cx} cy="2.6" r="0.68" />
                  <circle cx={cx} cy="7.0" r="0.68" />
                  <circle cx={cx} cy="11.4" r="0.68" />
                </React.Fragment>
              ))}
              {[3.8, 6.6, 9.4, 12.2].map((cx) => (
                <React.Fragment key={`m-${cx}`}>
                  <circle cx={cx} cy="4.8" r="0.65" />
                  <circle cx={cx} cy="9.2" r="0.65" />
                </React.Fragment>
              ))}
            </g>
          </>
        )}

        {country === 'fr' && (
          <>
            <rect x="0" y="0" width="12.2" height="26" fill="#00267F" />
            <rect x="12.2" y="0" width="11.6" height="26" fill="#FFFFFF" />
            <rect x="23.8" y="0" width="12.2" height="26" fill="#ED2939" />
          </>
        )}

        {/* 3D Specular Glass Gloss & Depth Shading */}
        <rect x="0" y="0" width="36" height="26" fill={`url(#${glossId})`} />
        <rect x="0" y="0" width="36" height="26" fill={`url(#${shadeId})`} />
      </g>

      {/* Crisp 3D Beveled Outer Rim */}
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="24.5"
        rx="4.2"
        fill="none"
        stroke="rgba(255,255,255,0.58)"
        strokeWidth="1"
      />
      <rect
        x="0.35"
        y="0.35"
        width="35.3"
        height="25.3"
        rx="4.5"
        fill="none"
        stroke="rgba(15,23,42,0.28)"
        strokeWidth="0.65"
      />
    </svg>
  );
});
