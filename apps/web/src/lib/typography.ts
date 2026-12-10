export type UiFontId =
  | 'ibm_plex'
  | 'tajawal'
  | 'almarai'
  | 'cairo'
  | 'rubik'
  | 'noto_kufi';

export type NumFontId =
  | 'inter'
  | 'ibm_plex'
  | 'dm_sans'
  | 'jakarta'
  | 'rubik'
  | 'inherit'
  | 'mono';

export interface UiFontPreset {
  id: UiFontId;
  nameAr: string;
  nameEn: string;
  tagAr: string;
  tagEn: string;
  sampleAr: string;
  cssFamily: string;
}

export interface NumFontPreset {
  id: NumFontId;
  nameAr: string;
  nameEn: string;
  tagAr: string;
  tagEn: string;
  cssFamily: string;
  letterSpacing: string;
}

export const DEFAULT_UI_FONT: UiFontId = 'ibm_plex';
export const DEFAULT_NUM_FONT: NumFontId = 'inter';
export const DEFAULT_FONT_SCALE = 100;
export const MIN_FONT_SCALE = 85;
export const MAX_FONT_SCALE = 135;

export type TextClarityMode = 'standard' | 'high';
export const DEFAULT_TEXT_CLARITY: TextClarityMode = 'high';

export interface FontScalePreset {
  value: number;
  labelAr: string;
  labelEn: string;
}

export const FONT_SCALE_PRESETS: FontScalePreset[] = [
  { value: 90, labelAr: 'مضغوط', labelEn: 'Compact' },
  { value: 100, labelAr: 'قياسي', labelEn: 'Standard' },
  { value: 110, labelAr: 'مريح', labelEn: 'Comfort' },
  { value: 120, labelAr: 'كبير', labelEn: 'Large' },
  { value: 130, labelAr: 'كبير جدًا', labelEn: 'XL' },
];

export function clampFontScale(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_FONT_SCALE;
  const rounded = Math.round(num / 5) * 5;
  return Math.max(MIN_FONT_SCALE, Math.min(MAX_FONT_SCALE, rounded));
}

export const UI_FONT_PRESETS: UiFontPreset[] = [
  {
    id: 'ibm_plex',
    nameAr: 'IBM Plex عربي',
    nameEn: 'IBM Plex Arabic',
    tagAr: 'مؤسسي · واضح',
    tagEn: 'Corporate',
    sampleAr: 'تركيبة متوازنة للإنتاج',
    cssFamily: "'IBM Plex Sans Arabic', 'IBM Plex Sans', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'tajawal',
    nameAr: 'تجوّل (Tajawal)',
    nameEn: 'Tajawal',
    tagAr: 'مريح · هادئ',
    tagEn: 'Clean & Airy',
    sampleAr: 'تركيبة متوازنة للإنتاج',
    cssFamily: "'Tajawal', 'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'almarai',
    nameAr: 'المراعي (Almarai)',
    nameEn: 'Almarai',
    tagAr: 'حاد · ERP',
    tagEn: 'Sharp ERP',
    sampleAr: 'تركيبة متوازنة للإنتاج',
    cssFamily: "'Almarai', 'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'cairo',
    nameAr: 'كايرو (Cairo)',
    nameEn: 'Cairo',
    tagAr: 'هندسي · حديث',
    tagEn: 'Geometric',
    sampleAr: 'تركيبة متوازنة للإنتاج',
    cssFamily: "'Cairo', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'rubik',
    nameAr: 'روبيك (Rubik)',
    nameEn: 'Rubik',
    tagAr: 'ناعم · عصري',
    tagEn: 'Modern Soft',
    sampleAr: 'تركيبة متوازنة للإنتاج',
    cssFamily: "'Rubik', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'noto_kufi',
    nameAr: 'نوتو كوفي',
    nameEn: 'Noto Kufi Arabic',
    tagAr: 'كوفي · رسمي',
    tagEn: 'Formal Kufi',
    sampleAr: 'تركيبة متوازنة للإنتاج',
    cssFamily: "'Noto Kufi Arabic', 'Inter', system-ui, -apple-system, sans-serif",
  },
];

export const NUM_FONT_PRESETS: NumFontPreset[] = [
  {
    id: 'inter',
    nameAr: 'Inter مالي',
    nameEn: 'Inter (Financial)',
    tagAr: 'افتراضي · صريح',
    tagEn: 'Crisp Tabular',
    cssFamily: "'Inter', var(--font-ui), system-ui, sans-serif",
    letterSpacing: '-0.01em',
  },
  {
    id: 'ibm_plex',
    nameAr: 'IBM Plex',
    nameEn: 'IBM Plex Sans',
    tagAr: 'صناعي · متزن',
    tagEn: 'Balanced',
    cssFamily: "'IBM Plex Sans', var(--font-ui), system-ui, sans-serif",
    letterSpacing: '-0.005em',
  },
  {
    id: 'dm_sans',
    nameAr: 'DM Sans',
    nameEn: 'DM Sans',
    tagAr: 'هندسي · ناعم',
    tagEn: 'Clean Rounded',
    cssFamily: "'DM Sans', var(--font-ui), system-ui, sans-serif",
    letterSpacing: '-0.01em',
  },
  {
    id: 'jakarta',
    nameAr: 'Plus Jakarta',
    nameEn: 'Plus Jakarta Sans',
    tagAr: 'عصري · بارز',
    tagEn: 'Modern',
    cssFamily: "'Plus Jakarta Sans', var(--font-ui), system-ui, sans-serif",
    letterSpacing: '-0.01em',
  },
  {
    id: 'rubik',
    nameAr: 'Rubik',
    nameEn: 'Rubik',
    tagAr: 'دائري · واضح',
    tagEn: 'Friendly Bold',
    cssFamily: "'Rubik', var(--font-ui), system-ui, sans-serif",
    letterSpacing: '0em',
  },
  {
    id: 'inherit',
    nameAr: 'نفس خط النظام',
    nameEn: 'Match UI Font',
    tagAr: 'موحد تلقائيًا',
    tagEn: 'Unified',
    cssFamily: 'var(--font-ui)',
    letterSpacing: '0em',
  },
  {
    id: 'mono',
    nameAr: 'JetBrains Mono',
    nameEn: 'JetBrains Mono',
    tagAr: 'أحادي العرض',
    tagEn: 'Monospace',
    cssFamily: "'JetBrains Mono', var(--font-ui), monospace",
    letterSpacing: '-0.02em',
  },
];

export function isValidUiFont(v: string | null | undefined): v is UiFontId {
  return UI_FONT_PRESETS.some((f) => f.id === v);
}

export function isValidNumFont(v: string | null | undefined): v is NumFontId {
  return NUM_FONT_PRESETS.some((f) => f.id === v);
}

export function getUiFontPreset(id: UiFontId): UiFontPreset {
  return UI_FONT_PRESETS.find((f) => f.id === id) || UI_FONT_PRESETS[0];
}

export function getNumFontPreset(id: NumFontId): NumFontPreset {
  return NUM_FONT_PRESETS.find((f) => f.id === id) || NUM_FONT_PRESETS[0];
}
