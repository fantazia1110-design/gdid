import {
  WORLD_CURRENCIES,
  formatDigits,
  getDefaultUsdRatesMap,
  type CurrencyDefinition,
  type NumeralFormatOptions,
  type NumeralStyle,
} from '@bravo/core/client';

export interface CurrencyVisualMeta {
  code: string;
  flag: string;
  shortAr: string;
  shortFr: string;
  coinText: string;
  coinTextEn: string;
  coinTextFr: string;
  gradient: [string, string, string];
  border: string;
  glow: string;
  regionAr: string;
  regionEn: string;
  regionFr: string;
  isAnchor?: boolean;
}

export const CURRENCY_VISUALS: Record<string, CurrencyVisualMeta> = {
  USD: {
    code: 'USD',
    flag: '🇺🇸',
    shortAr: 'دولار',
    shortFr: '$ US',
    coinText: 'دولار',
    coinTextEn: '$',
    coinTextFr: '$ US',
    gradient: ['#10b981', '#047857', '#064e3b'],
    border: 'rgba(110, 231, 183, 0.72)',
    glow: 'rgba(16, 185, 129, 0.56)',
    regionAr: 'المرجع العالمي',
    regionEn: 'Global Anchor',
    regionFr: 'Référence mondiale',
    isAnchor: true,
  },
  EGP: {
    code: 'EGP',
    flag: '🇪🇬',
    shortAr: 'ج.م',
    shortFr: 'LE',
    coinText: 'ج.م',
    coinTextEn: 'E£',
    coinTextFr: 'LE',
    gradient: ['#f59e0b', '#b45309', '#78350f'],
    border: 'rgba(253, 230, 138, 0.72)',
    glow: 'rgba(245, 158, 11, 0.54)',
    regionAr: 'مصر',
    regionEn: 'Egypt',
    regionFr: 'Égypte',
  },
  SAR: {
    code: 'SAR',
    flag: '🇸🇦',
    shortAr: 'ر.س',
    shortFr: 'RS',
    coinText: 'ر.س',
    coinTextEn: 'SR',
    coinTextFr: 'RS',
    gradient: ['#22c55e', '#15803d', '#14532d'],
    border: 'rgba(134, 239, 172, 0.68)',
    glow: 'rgba(34, 197, 94, 0.5)',
    regionAr: 'السعودية',
    regionEn: 'Saudi Arabia',
    regionFr: 'Arabie saoudite',
  },
  AED: {
    code: 'AED',
    flag: '🇦🇪',
    shortAr: 'د.إ',
    shortFr: 'DAE',
    coinText: 'د.إ',
    coinTextEn: 'DH',
    coinTextFr: 'DAE',
    gradient: ['#14b8a6', '#0f766e', '#115e59'],
    border: 'rgba(94, 234, 212, 0.68)',
    glow: 'rgba(20, 184, 166, 0.5)',
    regionAr: 'الإمارات',
    regionEn: 'UAE',
    regionFr: 'Émirats arabes unis',
  },
  EUR: {
    code: 'EUR',
    flag: '🇪🇺',
    shortAr: 'يورو',
    shortFr: '€',
    coinText: 'يورو',
    coinTextEn: '€',
    coinTextFr: '€',
    gradient: ['#3b82f6', '#1d4ed8', '#1e3a8a'],
    border: 'rgba(147, 197, 253, 0.72)',
    glow: 'rgba(59, 130, 246, 0.54)',
    regionAr: 'أوروبا',
    regionEn: 'Eurozone',
    regionFr: 'Zone euro',
  },
  GBP: {
    code: 'GBP',
    flag: '🇬🇧',
    shortAr: 'ج.إ',
    shortFr: '£',
    coinText: 'ج.إ',
    coinTextEn: '£',
    coinTextFr: '£',
    gradient: ['#8b5cf6', '#6d28d9', '#4c1d95'],
    border: 'rgba(216, 180, 254, 0.72)',
    glow: 'rgba(139, 92, 246, 0.52)',
    regionAr: 'بريطانيا',
    regionEn: 'UK',
    regionFr: 'Royaume-Uni',
  },
  KWD: {
    code: 'KWD',
    flag: '🇰🇼',
    shortAr: 'د.ك',
    shortFr: 'DK',
    coinText: 'د.ك',
    coinTextEn: 'KD',
    coinTextFr: 'DK',
    gradient: ['#06b6d4', '#0e7490', '#164e63'],
    border: 'rgba(103, 232, 249, 0.7)',
    glow: 'rgba(6, 182, 212, 0.5)',
    regionAr: 'الكويت',
    regionEn: 'Kuwait',
    regionFr: 'Koweït',
  },
  QAR: {
    code: 'QAR',
    flag: '🇶🇦',
    shortAr: 'ر.ق',
    shortFr: 'RQ',
    coinText: 'ر.ق',
    coinTextEn: 'QR',
    coinTextFr: 'RQ',
    gradient: ['#be123c', '#881337', '#4c0519'],
    border: 'rgba(253, 164, 175, 0.66)',
    glow: 'rgba(190, 18, 60, 0.5)',
    regionAr: 'قطر',
    regionEn: 'Qatar',
    regionFr: 'Qatar',
  },
  BHD: {
    code: 'BHD',
    flag: '🇧🇭',
    shortAr: 'د.ب',
    shortFr: 'DB',
    coinText: 'د.ب',
    coinTextEn: 'BD',
    coinTextFr: 'DB',
    gradient: ['#f43f5e', '#be123c', '#881337'],
    border: 'rgba(253, 164, 175, 0.68)',
    glow: 'rgba(244, 63, 94, 0.5)',
    regionAr: 'البحرين',
    regionEn: 'Bahrain',
    regionFr: 'Bahreïn',
  },
  OMR: {
    code: 'OMR',
    flag: '🇴🇲',
    shortAr: 'ر.ع',
    shortFr: 'RO',
    coinText: 'ر.ع',
    coinTextEn: 'OR',
    coinTextFr: 'RO',
    gradient: ['#f97316', '#c2410c', '#7c2d12'],
    border: 'rgba(253, 186, 116, 0.68)',
    glow: 'rgba(249, 115, 22, 0.5)',
    regionAr: 'عُمان',
    regionEn: 'Oman',
    regionFr: 'Oman',
  },
  JOD: {
    code: 'JOD',
    flag: '🇯🇴',
    shortAr: 'د.أ',
    shortFr: 'DJ',
    coinText: 'د.أ',
    coinTextEn: 'JD',
    coinTextFr: 'DJ',
    gradient: ['#6366f1', '#4338ca', '#312e81'],
    border: 'rgba(165, 180, 252, 0.68)',
    glow: 'rgba(99, 102, 241, 0.5)',
    regionAr: 'الأردن',
    regionEn: 'Jordan',
    regionFr: 'Jordanie',
  },
  MAD: {
    code: 'MAD',
    flag: '🇲🇦',
    shortAr: 'د.م',
    shortFr: 'DH',
    coinText: 'د.م',
    coinTextEn: 'DH',
    coinTextFr: 'DH',
    gradient: ['#ec4899', '#be185d', '#831843'],
    border: 'rgba(249, 168, 212, 0.68)',
    glow: 'rgba(236, 72, 153, 0.5)',
    regionAr: 'المغرب',
    regionEn: 'Morocco',
    regionFr: 'Maroc',
  },
  TRY: {
    code: 'TRY',
    flag: '🇹🇷',
    shortAr: 'ل.ت',
    shortFr: 'LT',
    coinText: 'ل.ت',
    coinTextEn: '₺',
    coinTextFr: 'LT',
    gradient: ['#ef4444', '#b91c1c', '#7f1d1d'],
    border: 'rgba(252, 165, 165, 0.68)',
    glow: 'rgba(239, 68, 68, 0.5)',
    regionAr: 'تركيا',
    regionEn: 'Turkey',
    regionFr: 'Turquie',
  },
  CHF: {
    code: 'CHF',
    flag: '🇨🇭',
    shortAr: 'ف.س',
    shortFr: 'FS',
    coinText: 'ف.س',
    coinTextEn: 'Fr',
    coinTextFr: 'FS',
    gradient: ['#64748b', '#334155', '#0f172a'],
    border: 'rgba(203, 213, 225, 0.68)',
    glow: 'rgba(100, 116, 139, 0.48)',
    regionAr: 'سويسرا',
    regionEn: 'Switzerland',
    regionFr: 'Suisse',
  },
};

export function getCurrencyDef(code: string): CurrencyDefinition {
  const c = (code || 'EGP').toUpperCase();
  return WORLD_CURRENCIES.find((x) => x.code === c) || WORLD_CURRENCIES[0];
}

export function getCurrencyVisual(code: string): CurrencyVisualMeta {
  const c = (code || 'EGP').toUpperCase();
  return (
    CURRENCY_VISUALS[c] || {
      code: c,
      flag: '',
      shortAr: c,
      shortFr: c,
      coinText: c.slice(0, 3),
      coinTextEn: c.slice(0, 3),
      coinTextFr: c.slice(0, 3),
      gradient: ['#d97706', '#92400e', '#451a03'],
      border: 'rgba(253, 230, 138, 0.6)',
      glow: 'rgba(217, 119, 6, 0.45)',
      regionAr: 'عالمي',
      regionEn: 'Global',
      regionFr: 'Mondial',
    }
  );
}

/** Strict single-language short chip symbol matching active UI locale (AR / EN / FR). */
export function getCurrencyShortLabel(code: string, locale: 'ar' | 'en' | 'fr' = 'ar'): string {
  const upper = (code || 'EGP').toUpperCase();
  const vis = getCurrencyVisual(upper);
  if (locale === 'ar') return vis.shortAr;
  if (locale === 'fr') return vis.shortFr;
  return upper;
}

/** Strict single-language embossed coin text matching active UI locale (AR / EN / FR). */
export function getCurrencyCoinLabel(code: string, locale: 'ar' | 'en' | 'fr' = 'ar'): string {
  const upper = (code || 'EGP').toUpperCase();
  const vis = getCurrencyVisual(upper);
  if (locale === 'ar') return vis.coinText;
  if (locale === 'fr') return vis.coinTextFr;
  return vis.coinTextEn;
}

/** Strict single-language full currency name matching active UI locale (AR / EN / FR). */
export function getCurrencyName(code: string, locale: 'ar' | 'en' | 'fr' = 'ar'): string {
  const def = getCurrencyDef(code);
  return locale === 'ar' ? def.nameAr : locale === 'fr' ? def.nameFr : def.nameEn;
}

/** Strict single-language country/region label matching active UI locale (AR / EN / FR). */
export function getCurrencyRegion(code: string, locale: 'ar' | 'en' | 'fr' = 'ar'): string {
  const vis = getCurrencyVisual(code);
  return locale === 'ar' ? vis.regionAr : locale === 'fr' ? vis.regionFr : vis.regionEn;
}

/** Localized 1-USD peg pill text (zero mixed languages, numeral-system aware). */
export function formatUsdPegLabel(
  code: string,
  rate: number,
  locale: 'ar' | 'en' | 'fr' = 'ar',
  numeralStyle: NumeralStyle = 'western',
  fmtOpts?: NumeralFormatOptions
): string {
  const upper = (code || 'EGP').toUpperCase();
  const rawVal = upper === 'USD' ? '1.00' : rate >= 10 ? rate.toFixed(2) : rate.toFixed(3);
  const one = formatDigits('1', numeralStyle, locale, fmtOpts);
  const valStr = formatDigits(rawVal, numeralStyle, locale, fmtOpts);
  if (locale === 'ar') return `${one} دولار = ${valStr}`;
  if (locale === 'fr') return `${one} $ US = ${valStr}`;
  return `${one} USD = ${valStr}`;
}

export function isSupportedCurrency(code: string | null | undefined): code is string {
  if (!code) return false;
  const upper = code.toUpperCase();
  return WORLD_CURRENCIES.some((c) => c.code === upper);
}

/**
 * Derive USD-pegged rates (1 USD = X <CODE>) from tenant DB currencies rows
 * where `rate_to_base` means how many baseCurrency units equal 1 unit of <CODE>.
 */
export function deriveUsdRatesFromDbRows(
  rows: { code: string; rate_to_base: string | number; is_base?: boolean }[],
  fallbackBase = 'EGP'
): Record<string, number> {
  const defaults = getDefaultUsdRatesMap();
  if (!Array.isArray(rows) || rows.length === 0) return defaults;
  const baseRow = rows.find((r) => r.is_base);
  const baseCode = (baseRow?.code || fallbackBase || 'EGP').toUpperCase();
  const usdRow = rows.find((r) => r.code.toUpperCase() === 'USD');
  const basePerUsd =
    baseCode === 'USD'
      ? 1
      : usdRow && Number(usdRow.rate_to_base) > 0
        ? Number(usdRow.rate_to_base)
        : defaults[baseCode] || 1;

  const out: Record<string, number> = { ...defaults, USD: 1, [baseCode]: basePerUsd };
  for (const r of rows) {
    const code = r.code.toUpperCase();
    if (code === 'USD') {
      out.USD = 1;
      continue;
    }
    const rtb = Number(r.rate_to_base);
    if (Number.isFinite(rtb) && rtb > 0) {
      out[code] = Number((basePerUsd / rtb).toFixed(6));
    }
  }
  return out;
}

export interface LiveUsdFetchResult {
  rates: Record<string, number>;
  source: string;
  fetchedAt: string;
  isLive: boolean;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 5500): Promise<unknown> {
  const ctrl = new AbortController();
  const id = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    window.clearTimeout(id);
  }
}

/**
 * Fetch live USD-anchored exchange rates from free keyless public FX APIs in the browser.
 * Tries 3 reliable providers in sequence and merges only our 14 supported currencies.
 */
export async function fetchLiveUsdRates(currentRates?: Record<string, number>): Promise<LiveUsdFetchResult> {
  const base = { ...getDefaultUsdRatesMap(), ...(currentRates || {}), USD: 1 };
  const providers: { name: string; url: string; extract: (d: unknown) => Record<string, unknown> | null }[] = [
    {
      name: 'open.er-api.com',
      url: 'https://open.er-api.com/v6/latest/USD',
      extract: (d) => (d && typeof d === 'object' && 'rates' in d ? (d as { rates: Record<string, unknown> }).rates : null),
    },
    {
      name: 'exchangerate-api.com',
      url: 'https://api.exchangerate-api.com/v4/latest/USD',
      extract: (d) => (d && typeof d === 'object' && 'rates' in d ? (d as { rates: Record<string, unknown> }).rates : null),
    },
    {
      name: 'currency-api (jsDelivr)',
      url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      extract: (d) => {
        if (!d || typeof d !== 'object' || !('usd' in d)) return null;
        const raw = (d as { usd: Record<string, unknown> }).usd;
        const upper: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(raw || {})) upper[k.toUpperCase()] = v;
        return upper;
      },
    },
  ];

  for (const p of providers) {
    try {
      const json = await fetchJsonWithTimeout(p.url, 5500);
      const rawRates = p.extract(json);
      if (!rawRates) continue;
      let matched = 0;
      const merged: Record<string, number> = { ...base, USD: 1 };
      for (const c of WORLD_CURRENCIES) {
        if (c.code === 'USD') continue;
        const v = Number(rawRates[c.code]);
        if (Number.isFinite(v) && v > 0 && v < 1_000_000) {
          merged[c.code] = Number(v.toFixed(6));
          matched += 1;
        }
      }
      if (matched >= 5) {
        return {
          rates: merged,
          source: p.name,
          fetchedAt: new Date().toISOString(),
          isLive: true,
        };
      }
    } catch {
      // Try next FX provider
    }
  }

  return {
    rates: base,
    source: 'cached_usd_peg',
    fetchedAt: new Date().toISOString(),
    isLive: false,
  };
}
