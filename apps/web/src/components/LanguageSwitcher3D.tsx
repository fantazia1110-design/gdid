'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { useApp } from './AppContext';
import { CountryFlag3D, Icon3D, type Flag3DCountry } from './Icons3D';

interface LangOption {
  id: 'ar' | 'en' | 'fr';
  country: Flag3DCountry;
  native: string;
  shortLabel: string;
  countryAr: string;
  countryEn: string;
  countryFr: string;
  dirLabel: string;
  code: string;
  accent: string;
  gradient: string;
  glow: string;
}

const LANG_OPTIONS: LangOption[] = [
  {
    id: 'ar',
    country: 'eg',
    native: 'العربية',
    shortLabel: 'عربي',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    countryFr: 'Égypte',
    dirLabel: 'RTL',
    code: 'AR',
    accent: '#e11d48',
    gradient: 'linear-gradient(135deg, #be123c 0%, #881337 55%, #1e293b 100%)',
    glow: 'rgba(206, 17, 38, 0.36)',
  },
  {
    id: 'en',
    country: 'us',
    native: 'English',
    shortLabel: 'EN',
    countryAr: 'أمريكا',
    countryEn: 'United States',
    countryFr: 'États-Unis',
    dirLabel: 'LTR',
    code: 'EN',
    accent: '#2563eb',
    gradient: 'linear-gradient(135deg, #1d4ed8 0%, #1e3a8a 58%, #991b1b 100%)',
    glow: 'rgba(37, 99, 235, 0.36)',
  },
  {
    id: 'fr',
    country: 'fr',
    native: 'Français',
    shortLabel: 'FR',
    countryAr: 'فرنسا',
    countryEn: 'France',
    countryFr: 'France',
    dirLabel: 'LTR',
    code: 'FR',
    accent: '#4f46e5',
    gradient: 'linear-gradient(135deg, #1d4ed8 0%, #3730a3 54%, #be123c 100%)',
    glow: 'rgba(79, 70, 229, 0.36)',
  },
];

/**
 * Distinctive 3D Header Language Switcher featuring the app's 3D sapphire globe icon
 * and glossy 3D SVG country flags for Egypt (AR), USA (EN), and France (FR).
 */
export function LanguageSwitcher3D({
  onOpen,
  compact = false,
}: {
  onOpen?: () => void;
  compact?: boolean;
}) {
  const { locale, setLocale, visual } = useApp();
  const isLight = visual.theme === 'light_professional';
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const current = LANG_OPTIONS.find((o) => o.id === locale) || LANG_OPTIONS[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  const headerTitle =
    locale === 'ar'
      ? 'لغة الواجهة'
      : locale === 'fr'
        ? 'Langue de l’interface'
        : 'Interface Language';

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && onOpen) onOpen();
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={headerTitle}
        title={`${headerTitle}: ${current.native}`}
        className={`group relative inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border transition-all duration-200 hover:-translate-y-[1px] active:scale-[0.98] cursor-pointer whitespace-nowrap ${
          compact ? 'h-8 sm:h-9 ps-1.5 pe-2 sm:ps-2 sm:pe-2.5' : 'h-8 sm:h-9 ps-1.5 pe-2 sm:ps-2 sm:pe-3'
        }`}
        style={
          isLight
            ? {
                background: open
                  ? 'linear-gradient(145deg, #ffffff 0%, #e0f2fe 100%)'
                  : 'linear-gradient(145deg, #ffffff 0%, #f1f5f9 62%, #e2e8f0 100%)',
                borderColor: open
                  ? '#0284c7'
                  : 'color-mix(in srgb, var(--accent) 44%, #94a3b8)',
                color: '#0f172a',
                boxShadow: open
                  ? '0 8px 20px -10px rgba(2, 132, 199, 0.55), inset 0 1px 0 #ffffff'
                  : '0 4px 12px -6px rgba(15, 23, 42, 0.2), inset 0 1px 0 #ffffff, inset 0 -1.5px 0 rgba(15, 23, 42, 0.08)',
              }
            : {
                background: open
                  ? 'linear-gradient(145deg, color-mix(in srgb, #0284c7 28%, var(--bg-elevated)) 0%, var(--bg-surface) 100%)'
                  : 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 16%, var(--bg-elevated)) 0%, var(--bg-surface) 100%)',
                borderColor: open
                  ? '#38bdf8'
                  : 'color-mix(in srgb, var(--accent) 42%, var(--border-medium))',
                color: '#f8fafc',
                boxShadow: open
                  ? '0 8px 22px -10px rgba(56, 189, 248, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.22)'
                  : '0 6px 14px -8px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 -1.5px 0 rgba(0, 0, 0, 0.35)',
              }
        }
      >
        {/* Mini 3D Sapphire Globe Icon Tile */}
        <span
          className="flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-105"
          style={
            isLight
              ? {
                  background: 'linear-gradient(145deg, #e0f2fe 0%, #bae6fd 100%)',
                  borderColor: 'rgba(2, 132, 199, 0.35)',
                  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 2px 6px -3px rgba(2, 132, 199, 0.45)',
                }
              : {
                  background: 'linear-gradient(145deg, rgba(56, 189, 248, 0.24) 0%, rgba(14, 116, 144, 0.32) 100%)',
                  borderColor: 'rgba(125, 211, 252, 0.38)',
                  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.26), 0 2px 8px -3px rgba(56, 189, 248, 0.5)',
                }
          }
        >
          <Icon3D name="globe" className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </span>

        {/* Glossy 3D Active Country Flag */}
        <CountryFlag3D country={current.country} size="xs" className="sm:w-[23px] sm:h-[16px]" />

        {/* Language Name */}
        <span className="text-[11px] sm:text-xs font-extrabold leading-none">
          <span className="hidden min-[390px]:inline sm:hidden">{current.shortLabel}</span>
          <span className="hidden sm:inline">{current.native}</span>
        </span>

        <ChevronDown
          className={`h-3 w-3 shrink-0 opacity-75 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label={headerTitle}
            initial={{ opacity: 0, y: 7, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 5, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="bravo-popover fixed inset-x-3 top-[calc(3.75rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-[276px] p-2.5 z-[75] space-y-1.5"
          >
            {/* Popover Header */}
            <div
              className="flex items-center justify-between gap-2 px-2 py-1.5 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <span className="inline-flex items-center gap-2 text-[11px] font-black" style={{ color: 'var(--text-primary)' }}>
                <Icon3D name="globe" className="h-4 w-4" />
                <span>{headerTitle}</span>
              </span>
              <span
                className="font-num rounded-full px-2 py-0.5 text-[9.5px] font-extrabold text-white shadow-xs"
                style={{ background: 'linear-gradient(135deg, #0284c7 0%, #1e3a8a 100%)' }}
              >
                3
              </span>
            </div>

            {/* 3 Flag Option Cards: Egypt · USA · France */}
            <div className="space-y-1.5 pt-0.5">
              {LANG_OPTIONS.map((opt) => {
                const isCur = opt.id === locale;
                const countryName =
                  locale === 'ar' ? opt.countryAr : locale === 'fr' ? opt.countryFr : opt.countryEn;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isCur}
                    onClick={() => {
                      setOpen(false);
                      if (!isCur) setLocale(opt.id);
                    }}
                    className={`group/item w-full flex items-center gap-3 rounded-xl border px-2.5 py-2.5 text-start transition-all duration-150 cursor-pointer ${
                      isCur
                        ? 'text-white border-white/25'
                        : 'border-transparent hover:bg-[var(--surface-hover)] hover:border-[var(--border-subtle)]'
                    }`}
                    style={
                      isCur
                        ? {
                            background: opt.gradient,
                            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 10px 22px -12px ${opt.glow}`,
                          }
                        : undefined
                    }
                  >
                    {/* Elevated 3D Flag Frame */}
                    <span
                      className="flex h-9 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform duration-150 group-hover/item:scale-105"
                      style={
                        isCur
                          ? {
                              background: 'rgba(255, 255, 255, 0.16)',
                              borderColor: 'rgba(255, 255, 255, 0.34)',
                            }
                          : {
                              background: isLight ? '#f1f5f9' : 'var(--bg-elevated)',
                              borderColor: isLight ? '#cbd5e1' : 'var(--border-medium)',
                            }
                      }
                    >
                      <CountryFlag3D country={opt.country} size="md" />
                    </span>

                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-xs sm:text-[13px] font-black truncate"
                          style={{ color: isCur ? '#ffffff' : 'var(--text-primary)' }}
                        >
                          {opt.native}
                        </span>
                        <span
                          className="font-num rounded-md px-1.5 py-[1px] text-[9px] font-extrabold border"
                          style={
                            isCur
                              ? {
                                  background: 'rgba(2, 6, 23, 0.34)',
                                  borderColor: 'rgba(255, 255, 255, 0.34)',
                                  color: '#ffffff',
                                }
                              : {
                                  background: 'var(--surface-pill)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }
                          }
                        >
                          {opt.code}
                        </span>
                      </div>
                      <div
                        className="text-[10.5px] font-semibold mt-1 truncate"
                        style={{ color: isCur ? 'rgba(255, 255, 255, 0.88)' : 'var(--text-muted)' }}
                      >
                        {countryName} · {opt.dirLabel}
                      </div>
                    </div>

                    {isCur && (
                      <span className="bravo-option-check shrink-0">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
