'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { bravoFetch } from '@/lib/static-preview';
import type { PrintBundle } from '@/lib/print-engine';
import {
  BUILTIN_UNITS,
  DEFAULT_NUMERAL_POLICY,
  clampDecimals,
  convertViaUsd,
  formatCurrency,
  formatDigits,
  formatNumber,
  formatUnitLabel,
  getDefaultUsdRatesMap,
  isRtlLocale,
  isValidArabicDecimalSep,
  isValidArabicPercentSign,
  isValidNumeralStyle,
  isValidThousandsSep,
  isValidUnitBadgeShape,
  isValidUnitLabelDisplay,
  parseLocalizedNumber,
  resolveNumeralStyle,
  t as translateKey,
  type LocaleCode,
  type NumeralFormatOptions,
  type NumeralFormatPolicy,
  type NumeralStyle,
  type ResolvedNumeralStyle,
  type ThemePresetId,
  type UnitBadgeShape,
  type UnitCategory,
  type UnitDefinition,
  type UnitDimension,
  type UnitLabelDisplay,
} from '@bravo/core/client';
import { createAutoNumeralEngine, type AutoNumeralController } from '@/lib/numeral-engine';
import {
  cacheApiResponse,
  cacheLicenseSnapshot,
  clearOfflineApiCache,
  clearSyncedBrowserOps,
  enqueueBrowserOp,
  getOrCreateDeviceId,
  hydrateOfflineStore,
  loadOfflineQueue,
  readCachedApiResponse,
  readCachedApiResponseAsync,
  registerBravoServiceWorker,
  saveOfflineQueue,
  type BrowserOfflineOp,
} from '@/lib/offline-client';
import { getWorldTitle, isValidWorld, type IndustrialWorld } from '@/lib/worlds';
import {
  deriveUsdRatesFromDbRows,
  fetchLiveUsdRates,
  getCurrencyDef,
  getCurrencyName,
  getCurrencyShortLabel,
  getCurrencyVisual,
  isSupportedCurrency,
  type LiveUsdFetchResult,
} from '@/lib/currency-meta';
import {
  DEFAULT_FONT_SCALE,
  DEFAULT_NUM_FONT,
  DEFAULT_TEXT_CLARITY,
  DEFAULT_UI_FONT,
  clampFontScale,
  getNumFontPreset,
  getUiFontPreset,
  isValidNumFont,
  isValidUiFont,
  type NumFontId,
  type TextClarityMode,
  type UiFontId,
} from '@/lib/typography';

export type NavSectionId =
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
  | 'settings';

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  isSuperAdmin: boolean;
  tenantSlug: string;
  tenantId: string;
  companyName: string;
  baseCurrency: string;
  language: string;
  numeralStyle: string;
}

export interface LicenseSnapshot {
  licenseKey: string;
  saleType: 'monthly' | 'annual' | 'lifetime';
  seatLimit: number;
  usedSeats: number;
  token: { payload: Record<string, unknown>; signatureB64: string };
  verification: {
    valid: boolean;
    accessMode: string;
    status: string;
    daysUntilGraceExpiry: number;
    daysUntilSubscriptionExpiry: number | null;
    cloudUpdatesEntitled: boolean;
    warnings: string[];
    dataPreserved: boolean;
  };
}

export interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export type CurrencyGleamSpeed = 'calm' | 'balanced' | 'lively';
export type CurrencyGleamIntensity = 'soft' | 'rich' | 'brilliant';
export type CurrencyBadgeLanguage = 'auto' | 'ar' | 'en' | 'fr';

export interface CurrencyUiPolicy {
  showChips: boolean;
  gleamEnabled: boolean;
  gleamSpeed: CurrencyGleamSpeed;
  gleamIntensity: CurrencyGleamIntensity;
  badgeLanguage: CurrencyBadgeLanguage;
}

export const DEFAULT_CURRENCY_POLICY: CurrencyUiPolicy = {
  showChips: true,
  gleamEnabled: true,
  gleamSpeed: 'balanced',
  gleamIntensity: 'rich',
  badgeLanguage: 'auto',
};

const GLEAM_SPEED_CSS: Record<CurrencyGleamSpeed, { badge: string; chip: string }> = {
  calm: { badge: '9.5s', chip: '11.5s' },
  balanced: { badge: '5.6s', chip: '6.8s' },
  lively: { badge: '3.6s', chip: '4.4s' },
};

const GLEAM_INTENSITY_CSS: Record<
  CurrencyGleamIntensity,
  { badgeAlpha: string; badgeEdge: string; chipAlpha: string; chipEdge: string }
> = {
  soft: { badgeAlpha: '0.30', badgeEdge: '0.09', chipAlpha: '0.24', chipEdge: '0.07' },
  rich: { badgeAlpha: '0.62', badgeEdge: '0.18', chipAlpha: '0.50', chipEdge: '0.16' },
  brilliant: { badgeAlpha: '0.86', badgeEdge: '0.28', chipAlpha: '0.72', chipEdge: '0.24' },
};

interface VisualConfig {
  theme: ThemePresetId;
  pageTransitions: boolean;
  hoverEffects: boolean;
  pressRipple: boolean;
  glowEffects: boolean;
  zoomPreview: boolean;
  skeletonShimmer: boolean;
  durationMs: number;
  glassmorphism: boolean;
  elevationShadows: boolean;
  ambientGradients: boolean;
  borderRadiusPx: number;
  density: 'compact' | 'comfortable' | 'spacious';
  maxWidth: string;
  deptColors: {
    detergents: string;
    cosmetics: string;
    perfumes: string;
    inventory: string;
    manufacturing: string;
    accounting: string;
  };
}

const DEFAULT_VISUAL: VisualConfig = {
  theme: 'dark_luxury',
  pageTransitions: true,
  hoverEffects: true,
  pressRipple: true,
  glowEffects: true,
  zoomPreview: true,
  skeletonShimmer: true,
  durationMs: 150,
  glassmorphism: true,
  elevationShadows: true,
  ambientGradients: true,
  borderRadiusPx: 14,
  density: 'comfortable',
  maxWidth: 'full',
  deptColors: {
    detergents: '#2563EB',
    cosmetics: '#9333EA',
    perfumes: '#D97706',
    inventory: '#059669',
    manufacturing: '#E11D48',
    accounting: '#1E3A8A',
  },
};

export interface FxMetaState {
  source: string;
  updatedAt: string | null;
  isLive: boolean;
  autoSync: boolean;
  refreshHours: number;
}

export type SettingsTabId =
  | 'appearance'
  | 'layout'
  | 'motion'
  | 'language'
  | 'typography'
  | 'numerals'
  | 'fx'
  | 'units'
  | 'workflow'
  | 'users'
  | 'network'
  | 'backups'
  | 'audit'
  | 'engines';

export interface RealtimeClientEvent {
  id: number;
  type: 'mutation' | 'presence' | 'sync' | 'license' | 'test' | 'ping';
  tenantSlug: string;
  module: string;
  method?: string;
  department?: string | null;
  actorUserId?: string;
  actorName?: string;
  deviceId?: string | null;
  summaryAr?: string;
  summaryEn?: string;
  at: string;
  peersCount: number;
}

export interface TenantUnitRecord {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  name_fr: string;
  dimension: UnitDimension;
  category: UnitCategory;
  factor_to_base: string;
  net_weight_g: string | null;
  net_volume_ml: string | null;
  units_per_pack: string | null;
  inner_unit_code: string | null;
  tare_weight_g: string | null;
  dimensions_cm: string | null;
  default_cost: string | null;
  notes: string | null;
  is_active: boolean;
  is_custom: boolean;
}

const DEFAULT_TENANT_UNITS: TenantUnitRecord[] = BUILTIN_UNITS.map((u) => ({
  id: `builtin-${u.code}`,
  code: u.code,
  name_ar: u.nameAr,
  name_en: u.nameEn,
  name_fr: u.nameFr,
  dimension: u.dimension,
  category: u.category ?? 'measure',
  factor_to_base: u.factorToBase,
  net_weight_g: u.netWeightG != null ? String(u.netWeightG) : null,
  net_volume_ml: u.netVolumeMl != null ? String(u.netVolumeMl) : null,
  units_per_pack: u.unitsPerPack != null ? String(u.unitsPerPack) : null,
  inner_unit_code: u.innerUnitCode ?? null,
  tare_weight_g: u.tareWeightG != null ? String(u.tareWeightG) : null,
  dimensions_cm: u.dimensionsCm ?? null,
  default_cost: u.defaultCost != null ? String(u.defaultCost) : null,
  notes: u.notes ?? null,
  is_active: true,
  is_custom: false,
}));

function normalizeUnitRow(raw: Record<string, unknown>): TenantUnitRecord {
  const code = String(raw.code || '').trim();
  const catRaw = String(raw.category || '');
  const category: UnitCategory =
    catRaw === 'container' || catRaw === 'carton' || catRaw === 'measure'
      ? catRaw
      : code === 'carton'
        ? 'carton'
        : code === 'pack'
          ? 'container'
          : 'measure';
  const dimRaw = String(raw.dimension || 'count');
  const dimension: UnitDimension =
    dimRaw === 'mass' || dimRaw === 'volume' || dimRaw === 'count' || dimRaw === 'length' || dimRaw === 'area'
      ? dimRaw
      : 'count';
  return {
    id: String(raw.id || `unit-${code}`),
    code,
    name_ar: String(raw.name_ar || raw.nameAr || code),
    name_en: String(raw.name_en || raw.nameEn || code),
    name_fr: String(raw.name_fr || raw.nameFr || raw.name_en || code),
    dimension,
    category,
    factor_to_base: String(raw.factor_to_base ?? raw.factorToBase ?? '1'),
    net_weight_g: raw.net_weight_g != null && raw.net_weight_g !== '' ? String(raw.net_weight_g) : null,
    net_volume_ml: raw.net_volume_ml != null && raw.net_volume_ml !== '' ? String(raw.net_volume_ml) : null,
    units_per_pack: raw.units_per_pack != null && raw.units_per_pack !== '' ? String(raw.units_per_pack) : null,
    inner_unit_code: raw.inner_unit_code ? String(raw.inner_unit_code) : null,
    tare_weight_g: raw.tare_weight_g != null && raw.tare_weight_g !== '' ? String(raw.tare_weight_g) : null,
    dimensions_cm: raw.dimensions_cm ? String(raw.dimensions_cm) : null,
    default_cost: raw.default_cost != null && raw.default_cost !== '' ? String(raw.default_cost) : null,
    notes: raw.notes ? String(raw.notes) : null,
    is_active: raw.is_active !== false,
    is_custom: Boolean(raw.is_custom),
  };
}

function toUnitDefinitions(rows: TenantUnitRecord[]): UnitDefinition[] {
  return rows.map((u) => ({
    code: u.code,
    nameAr: u.name_ar,
    nameEn: u.name_en,
    nameFr: u.name_fr,
    dimension: u.dimension,
    category: u.category,
    factorToBase: u.factor_to_base,
    netWeightG: u.net_weight_g,
    netVolumeMl: u.net_volume_ml,
    unitsPerPack: u.units_per_pack,
    innerUnitCode: u.inner_unit_code,
    tareWeightG: u.tare_weight_g,
    dimensionsCm: u.dimensions_cm,
    defaultCost: u.default_cost,
    notes: u.notes,
    isActive: u.is_active,
    isCustom: u.is_custom,
  }));
}

interface AppContextValue {
  user: SessionUser | null;
  license: LicenseSnapshot | null;
  availableTenants: { id: string; slug: string; company_name: string; status: string }[];
  authLoading: boolean;
  activeSection: NavSectionId;
  setActiveSection: (s: NavSectionId) => void;
  activeWorld: IndustrialWorld | null;
  enterWorld: (world: IndustrialWorld, section?: NavSectionId) => void;
  exitToWorldSelector: () => void;
  worldSwitchCounter: number;
  locale: LocaleCode;
  setLocale: (l: LocaleCode, opts?: { skipServer?: boolean }) => void;
  rtl: boolean;
  numeralStyle: NumeralStyle;
  effectiveNumeralStyle: ResolvedNumeralStyle;
  setNumeralStyle: (s: NumeralStyle, opts?: { skipServer?: boolean }) => void;
  numeralPolicy: NumeralFormatPolicy;
  numeralFormatOpts: NumeralFormatOptions;
  updateNumeralPolicy: (
    patch: Partial<NumeralFormatPolicy>,
    titleAr?: string,
    opts?: { skipServer?: boolean }
  ) => void;
  resetNumeralPolicy: () => void;
  uiFont: UiFontId;
  setUiFont: (f: UiFontId, opts?: { skipServer?: boolean }) => void;
  numFont: NumFontId;
  setNumFont: (f: NumFontId, opts?: { skipServer?: boolean }) => void;
  fontScale: number;
  setFontScale: (pct: number, opts?: { skipServer?: boolean }) => void;
  textClarity: TextClarityMode;
  setTextClarity: (mode: TextClarityMode, opts?: { skipServer?: boolean }) => void;
  units: TenantUnitRecord[];
  activeUnits: TenantUnitRecord[];
  containerUnits: TenantUnitRecord[];
  cartonUnits: TenantUnitRecord[];
  unitLabelDisplay: UnitLabelDisplay;
  setUnitLabelDisplay: (mode: UnitLabelDisplay, opts?: { skipServer?: boolean }) => void;
  unitBadgeShape: UnitBadgeShape;
  setUnitBadgeShape: (shape: UnitBadgeShape, opts?: { skipServer?: boolean }) => void;
  setUnitsFromServer: (rows: Record<string, unknown>[]) => void;
  refreshUnits: () => Promise<void>;
  fmtUnit: (code: string | null | undefined, opts?: { compact?: boolean }) => string;
  activeCurrency: string;
  setActiveCurrency: (code: string) => void;
  currencyPolicy: CurrencyUiPolicy;
  currencyDisplayLocale: LocaleCode;
  updateCurrencyPolicy: (patch: Partial<CurrencyUiPolicy>, titleAr?: string, opts?: { skipServer?: boolean }) => void;
  resetCurrencyPolicy: () => void;
  usdRates: Record<string, number>;
  fxMeta: FxMetaState;
  fxSyncing: boolean;
  setAutoSyncFx: (enabled: boolean) => void;
  refreshFxRates: (opts?: { silent?: boolean }) => Promise<LiveUsdFetchResult>;
  updateSingleUsdRate: (code: string, ratePerUsd: number) => Promise<void>;
  convertAmount: (v: string | number | null | undefined, fromCode?: string, toCode?: string) => number;
  settingsTabHint: SettingsTabId | null;
  openSettingsTab: (tab: SettingsTabId) => void;
  clearSettingsTabHint: () => void;
  sectionTheming: boolean;
  setSectionTheming: (enabled: boolean) => void;
  visual: VisualConfig;
  setVisual: React.Dispatch<React.SetStateAction<VisualConfig>>;
  updateVisualPolicy: (patch: Partial<VisualConfig>, titleAr: string, summary?: string) => void;
  setTheme: (preset: ThemePresetId) => void;
  tr: (key: string) => string;
  fmtNum: (v: string | number | null | undefined, decimals?: number) => string;
  fmtDigits: (input: string) => string;
  parseNum: (value: unknown, fallback?: number) => number;
  fmtMoney: (v: string | number | null | undefined, currency?: string, decimals?: number) => React.ReactNode;
  fmtMoneyText: (v: string | number | null | undefined, currency?: string, decimals?: number) => string;
  isOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (v: boolean) => void;
  offlineQueue: BrowserOfflineOp[];
  enqueueOffline: (op: Omit<BrowserOfflineOp, 'operationId' | 'createdAtClient' | 'status' | 'retryCount'> & { operationId?: string }) => BrowserOfflineOp;
  syncNow: () => Promise<void>;
  clearSyncedQueue: () => void;
  syncing: boolean;
  realtimeStatus: 'connected' | 'connecting' | 'offline' | 'static';
  realtimePeers: number;
  lastRealtimeEvent: RealtimeClientEvent | null;
  realtimePendingRefresh: boolean;
  applyRealtimeRefresh: () => void;
  swStatus: 'active' | 'installing' | 'unsupported' | 'unregistered';
  canInstallPwa: boolean;
  triggerPwaInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  deviceId: string;
  offlineBackend: 'indexeddb' | 'localstorage' | 'memory';
  viewModes: Record<string, 'table' | 'grid'>;
  setSectionViewMode: (section: string, mode: 'table' | 'grid') => void;
  toast: (message: string, kind?: ToastItem['kind']) => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  apiFetch: <T = unknown>(url: string, init?: RequestInit & { cacheKey?: string; skipWorldScope?: boolean }) => Promise<T>;
  downloadExport: (dataset: string, format?: 'xlsx' | 'xls' | 'csv') => Promise<void>;
  activePrintBundle: PrintBundle | null;
  openPrintPreview: (bundle: PrintBundle) => void;
  closePrintPreview: () => void;
  completeLogin: (payload: {
    token?: string;
    user: SessionUser;
    license: LicenseSnapshot | null;
    availableTenants?: { id: string; slug: string; company_name: string; status: string }[];
  }) => Promise<void>;
  refreshAuth: () => Promise<void>;
  logoutUser: () => Promise<void>;
  switchTenant: (slug: string) => Promise<void>;
  tenantSwitchCounter: number;
  lightboxImage: { src: string; caption?: string } | null;
  setLightboxImage: (img: { src: string; caption?: string } | null) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  focusDepartment: string;
  setFocusDepartment: (d: string) => void;
  applyServerSettingsMap: (values: Record<string, { value: unknown; enabled: boolean }>) => void;
}

const SESSION_TOKEN_STORAGE_KEY = 'bravo_session_token_v1';
const ACTIVE_WORLD_STORAGE_KEY = 'bravo_active_world_v1';
const SESSION_HEADER_NAME = 'X-Bravo-Session';
const WORLD_HEADER_NAME = 'X-Bravo-World';
const DEVICE_HEADER_NAME = 'X-Bravo-Device';

function readSafeStorage(kind: 'local' | 'session', key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (kind === 'session' ? window.sessionStorage : window.localStorage).getItem(key);
  } catch {
    return null;
  }
}

function writeSafeStorage(kind: 'local' | 'session', key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const store = kind === 'session' ? window.sessionStorage : window.localStorage;
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
  } catch {
    // ignore storage errors in restricted cross-origin preview iframes
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const authTokenRef = useRef<string | null>(null);
  const activeWorldRef = useRef<IndustrialWorld | null>(null);
  const loginGenRef = useRef(0);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [license, setLicense] = useState<LicenseSnapshot | null>(null);
  const [availableTenants, setAvailableTenants] = useState<{ id: string; slug: string; company_name: string; status: string }[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeWorld, setActiveWorldState] = useState<IndustrialWorld | null>(null);
  const [worldSwitchCounter, setWorldSwitchCounter] = useState(0);
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [locale, setLocaleState] = useState<LocaleCode>('ar');
  const [numeralPolicy, setNumeralPolicyState] = useState<NumeralFormatPolicy>(DEFAULT_NUMERAL_POLICY);
  const numeralPolicyRef = useRef<NumeralFormatPolicy>(DEFAULT_NUMERAL_POLICY);
  const numeralStyle: NumeralStyle = numeralPolicy.style;
  const effectiveNumeralStyle: ResolvedNumeralStyle = resolveNumeralStyle(numeralPolicy.style, locale);
  const numeralFormatOpts = useMemo<NumeralFormatOptions>(
    () => ({
      arabicDecimalSep: numeralPolicy.arabicDecimalSep,
      thousandsSep: numeralPolicy.thousandsSep,
      arabicPercentSign: numeralPolicy.arabicPercentSign,
    }),
    [numeralPolicy.arabicDecimalSep, numeralPolicy.thousandsSep, numeralPolicy.arabicPercentSign]
  );
  const numeralEngineRef = useRef<AutoNumeralController | null>(null);
  const [units, setUnitsState] = useState<TenantUnitRecord[]>(DEFAULT_TENANT_UNITS);
  const [unitLabelDisplay, setUnitLabelDisplayState] = useState<UnitLabelDisplay>('auto');
  const [unitBadgeShape, setUnitBadgeShapeState] = useState<UnitBadgeShape>('plain');
  const [uiFont, setUiFontState] = useState<UiFontId>(DEFAULT_UI_FONT);
  const [numFont, setNumFontState] = useState<NumFontId>(DEFAULT_NUM_FONT);
  const [fontScale, setFontScaleState] = useState<number>(DEFAULT_FONT_SCALE);
  const [textClarity, setTextClarityState] = useState<TextClarityMode>(DEFAULT_TEXT_CLARITY);
  const fontScaleLogTimerRef = useRef<number | null>(null);
  const [activeCurrency, setActiveCurrencyState] = useState<string>('EGP');
  const [hasExplicitCurrency, setHasExplicitCurrency] = useState<boolean>(false);
  const [currencyPolicy, setCurrencyPolicyState] = useState<CurrencyUiPolicy>(DEFAULT_CURRENCY_POLICY);
  const currencyPolicyRef = useRef<CurrencyUiPolicy>(DEFAULT_CURRENCY_POLICY);
  const currencyDisplayLocale: LocaleCode =
    currencyPolicy.badgeLanguage === 'auto' ? locale : currencyPolicy.badgeLanguage;
  const [usdRates, setUsdRatesState] = useState<Record<string, number>>(() => getDefaultUsdRatesMap());
  const usdRatesRef = useRef<Record<string, number>>(usdRates);
  const [fxMeta, setFxMeta] = useState<FxMetaState>({
    source: 'usd_peg_default',
    updatedAt: null,
    isLive: false,
    autoSync: true,
    refreshHours: 1,
  });
  const [fxSyncing, setFxSyncing] = useState(false);
  const fxSyncInFlightRef = useRef(false);
  const [settingsTabHint, setSettingsTabHint] = useState<SettingsTabId | null>(null);
  const [sectionTheming, setSectionThemingState] = useState<boolean>(true);
  const [visual, setVisual] = useState<VisualConfig>(DEFAULT_VISUAL);
  const [browserOnline, setBrowserOnline] = useState(true);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<BrowserOfflineOp[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'connecting' | 'offline' | 'static'>('offline');
  const [realtimePeers, setRealtimePeers] = useState(1);
  const [lastRealtimeEvent, setLastRealtimeEvent] = useState<RealtimeClientEvent | null>(null);
  const [realtimePendingRefresh, setRealtimePendingRefresh] = useState(false);
  const [swStatus, setSwStatus] = useState<'active' | 'installing' | 'unsupported' | 'unregistered'>('unregistered');
  const [offlineBackend, setOfflineBackend] = useState<'indexeddb' | 'localstorage' | 'memory'>('localstorage');
  const [deviceId, setDeviceId] = useState<string>('web-ssr');
  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const deferredInstallPromptRef = useRef<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> } | null>(null);
  const lastSseIdRef = useRef<number>(0);
  const sseRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [viewModes, setViewModes] = useState<Record<string, 'table' | 'grid'>>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [tenantSwitchCounter, setTenantSwitchCounter] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption?: string } | null>(null);
  const [activePrintBundle, setActivePrintBundle] = useState<PrintBundle | null>(null);
  const openPrintPreview = useCallback((bundle: PrintBundle) => setActivePrintBundle(bundle), []);
  const closePrintPreview = useCallback(() => setActivePrintBundle(null), []);
  const [globalSearch, setGlobalSearch] = useState('');
  const [focusDepartment, setFocusDepartment] = useState('all');

  const isOnline = browserOnline && !simulatedOffline;
  const rtl = isRtlLocale(locale);

  const toast = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-4), { id, kind, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Apply CSS vars & HTML attributes for Theme, RTL/LTR, Animations, and Visual Effects
  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = rtl ? 'rtl' : 'ltr';
    root.setAttribute('data-theme', visual.theme);
    root.setAttribute('data-world', activeWorld || 'hub');
    root.setAttribute('data-section', user && activeWorld && sectionTheming ? activeSection : 'none');
    root.setAttribute('data-page-anim', visual.pageTransitions ? 'on' : 'off');
    root.setAttribute('data-hover', visual.hoverEffects ? 'on' : 'off');
    root.setAttribute('data-press', visual.pressRipple ? 'on' : 'off');
    root.setAttribute('data-glow', visual.glowEffects ? 'on' : 'off');
    root.setAttribute('data-zoom', visual.zoomPreview ? 'on' : 'off');
    root.setAttribute('data-shimmer', visual.skeletonShimmer ? 'on' : 'off');
    root.setAttribute('data-glass', visual.glassmorphism ? 'on' : 'off');
    root.setAttribute('data-shadows', visual.elevationShadows ? 'on' : 'off');
    root.setAttribute('data-ambient', visual.ambientGradients ? 'on' : 'off');
    root.style.setProperty('--anim-ms', `${visual.durationMs}ms`);
    root.style.setProperty('--radius-card', `${visual.borderRadiusPx}px`);
    root.style.setProperty('--dept-detergents', visual.deptColors.detergents);
    root.style.setProperty('--dept-cosmetics', visual.deptColors.cosmetics);
    root.style.setProperty('--dept-perfumes', visual.deptColors.perfumes);
    root.style.setProperty('--dept-inventory', visual.deptColors.inventory);
    root.style.setProperty('--dept-manufacturing', visual.deptColors.manufacturing);
    root.style.setProperty('--dept-accounting', visual.deptColors.accounting);
    const uiPreset = getUiFontPreset(uiFont);
    const numPreset = getNumFontPreset(numFont);
    root.style.setProperty('--font-ui', uiPreset.cssFamily);
    root.style.setProperty('--font-num', numPreset.cssFamily);
    root.style.setProperty('--font-num-tracking', numPreset.letterSpacing);
    root.style.setProperty('--font-scale', (fontScale / 100).toFixed(3));
    root.setAttribute('data-ui-font', uiFont);
    root.setAttribute('data-num-font', numFont);
    root.setAttribute('data-font-scale', String(fontScale));
    root.setAttribute('data-text-clarity', textClarity);
    root.setAttribute('data-numeral-mode', numeralStyle);
    root.setAttribute('data-numeral-style', effectiveNumeralStyle);
    const currVis = getCurrencyVisual(activeCurrency);
    root.style.setProperty('--active-curr-g0', currVis.gradient[0]);
    root.style.setProperty('--active-curr-g1', currVis.gradient[1]);
    root.style.setProperty('--active-curr-g2', currVis.gradient[2]);
    root.style.setProperty('--active-curr-border', currVis.border);
    root.style.setProperty('--active-curr-glow', currVis.glow);
    root.setAttribute('data-currency', activeCurrency);
    root.setAttribute('data-curr-chips', currencyPolicy.showChips ? 'on' : 'off');
    root.setAttribute('data-curr-gleam', currencyPolicy.gleamEnabled ? 'on' : 'off');
    const spdCss = GLEAM_SPEED_CSS[currencyPolicy.gleamSpeed] || GLEAM_SPEED_CSS.balanced;
    const intCss = GLEAM_INTENSITY_CSS[currencyPolicy.gleamIntensity] || GLEAM_INTENSITY_CSS.rich;
    root.style.setProperty('--curr-gleam-dur', spdCss.badge);
    root.style.setProperty('--curr-chip-dur', spdCss.chip);
    root.style.setProperty('--curr-gleam-alpha', intCss.badgeAlpha);
    root.style.setProperty('--curr-gleam-edge', intCss.badgeEdge);
    root.style.setProperty('--curr-chip-alpha', intCss.chipAlpha);
    root.style.setProperty('--curr-chip-edge', intCss.chipEdge);
  }, [activeWorld, activeSection, user, sectionTheming, locale, rtl, numeralStyle, effectiveNumeralStyle, visual, uiFont, numFont, fontScale, textClarity, activeCurrency, currencyPolicy]);

  // Global Automatic Numeral Synchronization Engine:
  // Converts all rendered numbers across the entire DOM (tables, cards, badges, SVG charts,
  // modals, toasts, dates, AND any future/newly created items) + normalizes Arabic/Persian
  // digits typed or pasted into numeric inputs according to the Central Numeral Policy.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const cfg = {
      style: effectiveNumeralStyle,
      arabicDecimalSep: numeralPolicy.arabicDecimalSep,
      thousandsSep: numeralPolicy.thousandsSep,
      arabicPercentSign: numeralPolicy.arabicPercentSign,
      autoConvertDom: numeralPolicy.autoConvertDom,
      normalizeArabicInput: numeralPolicy.normalizeArabicInput,
    };
    if (!numeralEngineRef.current) {
      numeralEngineRef.current = createAutoNumeralEngine(cfg);
    } else {
      numeralEngineRef.current.setConfig(cfg);
    }
  }, [
    effectiveNumeralStyle,
    numeralPolicy.arabicDecimalSep,
    numeralPolicy.thousandsSep,
    numeralPolicy.arabicPercentSign,
    numeralPolicy.autoConvertDom,
    numeralPolicy.normalizeArabicInput,
  ]);

  useEffect(() => {
    return () => {
      numeralEngineRef.current?.destroy();
      numeralEngineRef.current = null;
    };
  }, []);

  // Universal 120fps pointer-tracking radial spotlight (event delegation — automatically covers
  // ALL existing AND newly created cards, summary tiles, buttons, links, and table shells)
  useEffect(() => {
    if (!visual.glowEffects && !visual.hoverEffects) return;
    let rafId = 0;
    let scrollTimer = 0;
    let isScrolling = false;
    let pendingEvent: PointerEvent | null = null;
    let rectCache = new WeakMap<HTMLElement, { left: number; top: number; ts: number }>();
    const outerSelector = '.bravo-card, .bravo-spotlight, .bravo-table-shell';
    const innerSelector = [
      '.bravo-kpi-card',
      '.bravo-tile-interactive',
      '.bravo-fx-tile',
      'button:not(.bravo-no-hover):not(:disabled)',
      'a[href]:not(.bravo-no-hover)',
      '[role="button"]:not(.bravo-no-hover)',
      'article.border:not(.bravo-no-hover)',
      'li.border:not(.bravo-no-hover)',
      'div.border[class*="rounded-"]:not(.bravo-card):not(.bravo-table-shell):not(.bravo-modal-panel):not(.bravo-modal-backdrop):not(.bravo-select-menu):not(.bravo-input-group):not(.bravo-seg-track-3d):not(.bravo-no-hover):not(.fixed):not(.sticky)',
    ].join(', ');

    const invalidateRects = () => {
      rectCache = new WeakMap();
    };

    const setPointerVars = (el: HTMLElement, x: number, y: number, now: number) => {
      let cached = rectCache.get(el);
      if (!cached || now - cached.ts > 280) {
        const rect = el.getBoundingClientRect();
        if (rect.width < 20 || rect.height < 16) return;
        cached = { left: rect.left, top: rect.top, ts: now };
        rectCache.set(el, cached);
      }
      el.style.setProperty('--mx', `${Math.round(x - cached.left)}px`);
      el.style.setProperty('--my', `${Math.round(y - cached.top)}px`);
    };

    const onScroll = () => {
      isScrolling = true;
      invalidateRects();
      if (scrollTimer) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        isScrolling = false;
        scrollTimer = 0;
      }, 120);
    };

    const flush = () => {
      rafId = 0;
      if (isScrolling) {
        pendingEvent = null;
        return;
      }
      const e = pendingEvent;
      pendingEvent = null;
      if (!e || !(e.target instanceof Element)) return;
      if (e.target.closest('#bravo-print-host, .bravo-no-hover, .recharts-wrapper')) return;
      const now = performance.now();
      const inner = e.target.closest(innerSelector) as HTMLElement | null;
      const outer = e.target.closest(outerSelector) as HTMLElement | null;
      if (inner && !inner.classList.contains('bravo-no-hover')) {
        setPointerVars(inner, e.clientX, e.clientY, now);
      }
      if (outer && outer !== inner && !outer.classList.contains('bravo-no-hover')) {
        setPointerVars(outer, e.clientX, e.clientY, now);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isScrolling || e.pointerType === 'touch') return;
      pendingEvent = e;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', invalidateRects, { passive: true });
    return () => {
      document.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', invalidateRects);
      if (rafId) cancelAnimationFrame(rafId);
      if (scrollTimer) window.clearTimeout(scrollTimer);
    };
  }, [visual.glowEffects, visual.hoverEffects]);

  // Network listeners + initial queue load
  useEffect(() => {
    setBrowserOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    setOfflineQueue(loadOfflineQueue());
    const savedVisualRaw = readSafeStorage('local', 'bravo_visual_v1');
    if (savedVisualRaw) {
      try {
        const parsed = JSON.parse(savedVisualRaw) as Partial<VisualConfig>;
        if (parsed && typeof parsed === 'object') {
          setVisual((v) => ({ ...v, ...parsed, deptColors: { ...v.deptColors, ...(parsed.deptColors || {}) } }));
        }
      } catch { /* ignore */ }
    }
    const savedTheme = readSafeStorage('local', 'bravo_theme') as ThemePresetId | null;
    if (savedTheme) setVisual((v) => ({ ...v, theme: savedTheme }));
    const savedLoc = readSafeStorage('local', 'bravo_locale') as LocaleCode | null;
    if (savedLoc === 'ar' || savedLoc === 'en' || savedLoc === 'fr') setLocaleState(savedLoc);
    const savedNumPolRaw = readSafeStorage('local', 'bravo_numeral_policy_v1');
    const loadedPol: NumeralFormatPolicy = { ...DEFAULT_NUMERAL_POLICY };
    if (savedNumPolRaw) {
      try {
        const p = JSON.parse(savedNumPolRaw) as Partial<NumeralFormatPolicy>;
        if (isValidNumeralStyle(p.style)) loadedPol.style = p.style;
        if (isValidArabicDecimalSep(p.arabicDecimalSep)) loadedPol.arabicDecimalSep = p.arabicDecimalSep;
        if (isValidThousandsSep(p.thousandsSep)) loadedPol.thousandsSep = p.thousandsSep;
        if (isValidArabicPercentSign(p.arabicPercentSign)) loadedPol.arabicPercentSign = p.arabicPercentSign;
        if (typeof p.autoConvertDom === 'boolean') loadedPol.autoConvertDom = p.autoConvertDom;
        if (typeof p.normalizeArabicInput === 'boolean') loadedPol.normalizeArabicInput = p.normalizeArabicInput;
        if (p.moneyDecimalsMode === 'auto' || p.moneyDecimalsMode === 'fixed') loadedPol.moneyDecimalsMode = p.moneyDecimalsMode;
        if (p.moneyDecimals !== undefined) loadedPol.moneyDecimals = clampDecimals(p.moneyDecimals, 2);
        if (p.qtyDecimals !== undefined) loadedPol.qtyDecimals = clampDecimals(p.qtyDecimals, 2);
      } catch {
        // ignore
      }
    }
    const savedNum = readSafeStorage('local', 'bravo_numerals');
    if (isValidNumeralStyle(savedNum)) loadedPol.style = savedNum;
    // One-time migration when default numeral script changed from 'auto' to 'western' (123)
    const migratedWestern = readSafeStorage('local', 'bravo_numeral_default_western_v1');
    if (!migratedWestern) {
      if (loadedPol.style === 'auto') {
        loadedPol.style = 'western';
        writeSafeStorage('local', 'bravo_numerals', 'western');
        writeSafeStorage('local', 'bravo_numeral_policy_v1', JSON.stringify(loadedPol));
      }
      writeSafeStorage('local', 'bravo_numeral_default_western_v1', '1');
    }
    numeralPolicyRef.current = loadedPol;
    setNumeralPolicyState(loadedPol);
    const savedUnitDisplay = readSafeStorage('local', 'bravo_unit_label_display_v1');
    if (isValidUnitLabelDisplay(savedUnitDisplay)) setUnitLabelDisplayState(savedUnitDisplay);
    const savedUnitShape = readSafeStorage('local', 'bravo_unit_badge_shape_v1');
    if (isValidUnitBadgeShape(savedUnitShape)) {
      setUnitBadgeShapeState(savedUnitShape);
      if (typeof document !== 'undefined') document.documentElement.dataset.unitShape = savedUnitShape;
    } else if (typeof document !== 'undefined') {
      document.documentElement.dataset.unitShape = 'plain';
    }
    const savedUnitsRaw = readSafeStorage('local', 'bravo_units_cache_v1');
    if (savedUnitsRaw) {
      try {
        const parsedU = JSON.parse(savedUnitsRaw);
        if (Array.isArray(parsedU) && parsedU.length > 0) {
          setUnitsState(parsedU.map((r) => normalizeUnitRow(r as Record<string, unknown>)));
        }
      } catch {
        // ignore
      }
    }
    const savedUiFont = readSafeStorage('local', 'bravo_ui_font_v1');
    if (isValidUiFont(savedUiFont)) setUiFontState(savedUiFont);
    const savedNumFont = readSafeStorage('local', 'bravo_num_font_v1');
    if (isValidNumFont(savedNumFont)) setNumFontState(savedNumFont);
    const savedScale = readSafeStorage('local', 'bravo_font_scale_v1');
    if (savedScale !== null) setFontScaleState(clampFontScale(savedScale));
    const savedClarity = readSafeStorage('local', 'bravo_text_clarity_v1');
    if (savedClarity === 'standard' || savedClarity === 'high') setTextClarityState(savedClarity);
    const savedCurrency = readSafeStorage('local', 'bravo_active_currency_v1');
    if (isSupportedCurrency(savedCurrency)) {
      setActiveCurrencyState(savedCurrency.toUpperCase());
      setHasExplicitCurrency(true);
    }
    const savedUsdRaw = readSafeStorage('local', 'bravo_usd_rates_v1');
    if (savedUsdRaw) {
      try {
        const parsed = JSON.parse(savedUsdRaw) as {
          rates?: Record<string, number>;
          source?: string;
          updatedAt?: string;
          isLive?: boolean;
        };
        if (parsed?.rates && typeof parsed.rates === 'object') {
          const merged = { ...getDefaultUsdRatesMap(), ...parsed.rates, USD: 1 };
          usdRatesRef.current = merged;
          setUsdRatesState(merged);
          setFxMeta((prev) => ({
            ...prev,
            source: parsed.source || prev.source,
            updatedAt: parsed.updatedAt || prev.updatedAt,
            isLive: Boolean(parsed.isLive),
          }));
        }
      } catch {
        /* ignore */
      }
    }
    const savedAutoFx = readSafeStorage('local', 'bravo_fx_auto_sync_v1');
    if (savedAutoFx === 'off') setFxMeta((prev) => ({ ...prev, autoSync: false }));
    else if (savedAutoFx === 'on') setFxMeta((prev) => ({ ...prev, autoSync: true }));
    const savedCurrPol = readSafeStorage('local', 'bravo_currency_policy_v1');
    if (savedCurrPol) {
      try {
        const parsed = JSON.parse(savedCurrPol) as Partial<CurrencyUiPolicy>;
        const validSpeeds: CurrencyGleamSpeed[] = ['calm', 'balanced', 'lively'];
        const validInt: CurrencyGleamIntensity[] = ['soft', 'rich', 'brilliant'];
        const validLang: CurrencyBadgeLanguage[] = ['auto', 'ar', 'en', 'fr'];
        const mergedPol: CurrencyUiPolicy = {
          showChips: typeof parsed.showChips === 'boolean' ? parsed.showChips : DEFAULT_CURRENCY_POLICY.showChips,
          gleamEnabled: typeof parsed.gleamEnabled === 'boolean' ? parsed.gleamEnabled : DEFAULT_CURRENCY_POLICY.gleamEnabled,
          gleamSpeed: parsed.gleamSpeed && validSpeeds.includes(parsed.gleamSpeed) ? parsed.gleamSpeed : DEFAULT_CURRENCY_POLICY.gleamSpeed,
          gleamIntensity: parsed.gleamIntensity && validInt.includes(parsed.gleamIntensity) ? parsed.gleamIntensity : DEFAULT_CURRENCY_POLICY.gleamIntensity,
          badgeLanguage: parsed.badgeLanguage && validLang.includes(parsed.badgeLanguage) ? parsed.badgeLanguage : DEFAULT_CURRENCY_POLICY.badgeLanguage,
        };
        currencyPolicyRef.current = mergedPol;
        setCurrencyPolicyState(mergedPol);
      } catch {
        /* ignore */
      }
    }
    const savedSecTheme = readSafeStorage('local', 'bravo_section_theming_v1');
    if (savedSecTheme === 'off') setSectionThemingState(false);
    else if (savedSecTheme === 'on') setSectionThemingState(true);
    const savedViews = readSafeStorage('local', 'bravo_view_modes');
    if (savedViews) {
      try { setViewModes(JSON.parse(savedViews)); } catch { /* ignore */ }
    }

    const onUp = () => setBrowserOnline(true);
    const onDown = () => setBrowserOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  const logCentralUiChange = useCallback(
    (titleAr: string, targetId: string, after: unknown, summary?: string) => {
      const token = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
      if (!token) return;
      const headers = new Headers({ 'Content-Type': 'application/json' });
      headers.set(SESSION_HEADER_NAME, token);
      if (activeWorldRef.current) headers.set(WORLD_HEADER_NAME, activeWorldRef.current);
      void bravoFetch('/api/v1/control-plane', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          action: 'log_change',
          source: 'ui_policy',
          actionCode: 'UI_PREFERENCE_UPDATED',
          module: 'settings',
          targetType: 'ui_policy',
          targetId,
          department: activeWorldRef.current || null,
          titleAr,
          summary,
          after,
        }),
      }).catch(() => {
        // Non-blocking audit telemetry
      });
    },
    []
  );

  const setLocale = useCallback((l: LocaleCode, opts?: { skipServer?: boolean }) => {
    setLocaleState(l);
    writeSafeStorage('local', 'bravo_locale', l);
    logCentralUiChange(`تغيير لغة الواجهة إلى (${l.toUpperCase()})`, 'locale', { locale: l });
    if (!opts?.skipServer) {
      const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
      if (tok) {
        void bravoFetch('/api/v1/settings', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', [SESSION_HEADER_NAME]: tok },
          body: JSON.stringify({ engine: 'localization', key: 'language', value: l, enabled: true }),
        }).catch(() => {});
      }
    }
  }, [logCentralUiChange]);

  const persistSingleSetting = useCallback((engine: string, key: string, value: unknown) => {
    const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
    if (!tok) return;
    void bravoFetch('/api/v1/settings', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', [SESSION_HEADER_NAME]: tok },
      body: JSON.stringify({ engine, key, value, enabled: true }),
    }).catch(() => {});
  }, []);

  const updateNumeralPolicy = useCallback(
    (patch: Partial<NumeralFormatPolicy>, titleAr?: string, opts?: { skipServer?: boolean }) => {
      const prev = numeralPolicyRef.current;
      const next: NumeralFormatPolicy = {
        ...prev,
        ...patch,
        style: patch.style !== undefined && isValidNumeralStyle(patch.style) ? patch.style : prev.style,
        arabicDecimalSep:
          patch.arabicDecimalSep !== undefined && isValidArabicDecimalSep(patch.arabicDecimalSep)
            ? patch.arabicDecimalSep
            : prev.arabicDecimalSep,
        thousandsSep:
          patch.thousandsSep !== undefined && isValidThousandsSep(patch.thousandsSep)
            ? patch.thousandsSep
            : prev.thousandsSep,
        arabicPercentSign:
          patch.arabicPercentSign !== undefined && isValidArabicPercentSign(patch.arabicPercentSign)
            ? patch.arabicPercentSign
            : prev.arabicPercentSign,
        moneyDecimalsMode:
          patch.moneyDecimalsMode === 'auto' || patch.moneyDecimalsMode === 'fixed'
            ? patch.moneyDecimalsMode
            : prev.moneyDecimalsMode,
        moneyDecimals:
          patch.moneyDecimals !== undefined ? clampDecimals(patch.moneyDecimals, prev.moneyDecimals) : prev.moneyDecimals,
        qtyDecimals:
          patch.qtyDecimals !== undefined ? clampDecimals(patch.qtyDecimals, prev.qtyDecimals) : prev.qtyDecimals,
      };
      numeralPolicyRef.current = next;
      setNumeralPolicyState(next);
      writeSafeStorage('local', 'bravo_numeral_policy_v1', JSON.stringify(next));
      writeSafeStorage('local', 'bravo_numerals', next.style);

      const parts: string[] = [];
      if (patch.style !== undefined) parts.push(`النظام: ${next.style}`);
      if (patch.arabicDecimalSep !== undefined) parts.push(`الفاصلة العشرية العربية: ${next.arabicDecimalSep}`);
      if (patch.thousandsSep !== undefined) parts.push(`فاصل الآلاف: ${next.thousandsSep}`);
      if (patch.arabicPercentSign !== undefined) parts.push(`علامة %: ${next.arabicPercentSign}`);
      if (patch.autoConvertDom !== undefined) parts.push(`تحويل تلقائي شامل: ${next.autoConvertDom ? 'مفعّل' : 'موقوف'}`);
      if (patch.normalizeArabicInput !== undefined) parts.push(`تطبيع الإدخال العربي: ${next.normalizeArabicInput ? 'مفعّل' : 'موقوف'}`);
      if (patch.moneyDecimalsMode !== undefined) parts.push(`دقة المبالغ: ${next.moneyDecimalsMode}`);
      if (patch.moneyDecimals !== undefined) parts.push(`عشريات المبالغ: ${next.moneyDecimals}`);
      if (patch.qtyDecimals !== undefined) parts.push(`عشريات الكميات: ${next.qtyDecimals}`);

      logCentralUiChange(
        titleAr || 'تحديث إعدادات وشكل الأرقام المركزية',
        'localization.numeralPolicy',
        patch as Record<string, unknown>,
        parts.join(' · ') || 'تحديث سياسة الأرقام العربية والإنجليزية'
      );

      if (!opts?.skipServer) {
        if (patch.style !== undefined) persistSingleSetting('localization', 'numeralStyle', next.style);
        if (patch.arabicDecimalSep !== undefined) persistSingleSetting('localization', 'arabicDecimalSep', next.arabicDecimalSep);
        if (patch.thousandsSep !== undefined) persistSingleSetting('localization', 'thousandsSep', next.thousandsSep);
        if (patch.arabicPercentSign !== undefined) persistSingleSetting('localization', 'arabicPercentSign', next.arabicPercentSign);
        if (patch.autoConvertDom !== undefined) persistSingleSetting('localization', 'autoConvertDomDigits', next.autoConvertDom);
        if (patch.normalizeArabicInput !== undefined) persistSingleSetting('localization', 'normalizeArabicInput', next.normalizeArabicInput);
        if (patch.moneyDecimalsMode !== undefined) persistSingleSetting('currency_units', 'moneyDecimalsMode', next.moneyDecimalsMode);
        if (patch.moneyDecimals !== undefined) persistSingleSetting('currency_units', 'moneyDecimals', next.moneyDecimals);
        if (patch.qtyDecimals !== undefined) persistSingleSetting('currency_units', 'qtyDecimals', next.qtyDecimals);
      }
    },
    [logCentralUiChange, persistSingleSetting]
  );

  const resetNumeralPolicy = useCallback(() => {
    updateNumeralPolicy(DEFAULT_NUMERAL_POLICY, 'استعادة الإعدادات الافتراضية لنظام وشكل الأرقام');
  }, [updateNumeralPolicy]);

  const setNumeralStyle = useCallback(
    (s: NumeralStyle, opts?: { skipServer?: boolean }) => {
      const safe: NumeralStyle = isValidNumeralStyle(s) ? s : 'auto';
      const labelAr =
        safe === 'auto'
          ? 'الوضع التلقائي (عربي ١٢٣ / إنجليزي 123)'
          : safe === 'arabic_indic'
            ? 'الأرقام العربية المشرقية دائمًا (١٢٣)'
            : 'الأرقام الإنجليزية القياسية دائمًا (123)';
      updateNumeralPolicy({ style: safe }, `تغيير نظام الأرقام إلى ${labelAr}`, opts);
    },
    [updateNumeralPolicy]
  );

  const setUnitLabelDisplay = useCallback(
    (mode: UnitLabelDisplay, opts?: { skipServer?: boolean }) => {
      const safe: UnitLabelDisplay = isValidUnitLabelDisplay(mode) ? mode : 'auto';
      setUnitLabelDisplayState(safe);
      writeSafeStorage('local', 'bravo_unit_label_display_v1', safe);
      logCentralUiChange(
        `تغيير طريقة عرض وحدات القياس والعبوات إلى (${safe})`,
        'currency_units.unitLabelDisplay',
        { unitLabelDisplay: safe }
      );
      if (!opts?.skipServer) {
        persistSingleSetting('currency_units', 'unitLabelDisplay', safe);
      }
    },
    [logCentralUiChange, persistSingleSetting]
  );

  const setUnitBadgeShape = useCallback(
    (shape: UnitBadgeShape, opts?: { skipServer?: boolean }) => {
      const safe: UnitBadgeShape = isValidUnitBadgeShape(shape) ? shape : 'plain';
      setUnitBadgeShapeState(safe);
      writeSafeStorage('local', 'bravo_unit_badge_shape_v1', safe);
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.unitShape = safe;
      }
      logCentralUiChange(
        `تغيير شكل عرض شارات وحدات القياس إلى (${safe})`,
        'currency_units.unitBadgeShape',
        { unitBadgeShape: safe }
      );
      if (!opts?.skipServer) {
        persistSingleSetting('currency_units', 'unitBadgeShape', safe);
      }
    },
    [logCentralUiChange, persistSingleSetting]
  );

  const setUnitsFromServer = useCallback((rows: Record<string, unknown>[]) => {
    if (!Array.isArray(rows)) return;
    const normalized = rows.map(normalizeUnitRow);
    if (normalized.length > 0) {
      setUnitsState(normalized);
      writeSafeStorage('local', 'bravo_units_cache_v1', JSON.stringify(normalized));
    }
  }, []);

  const setSectionTheming = useCallback((enabled: boolean) => {
    setSectionThemingState(enabled);
    writeSafeStorage('local', 'bravo_section_theming_v1', enabled ? 'on' : 'off');
    logCentralUiChange(
      enabled ? 'تفعيل محرك ألوان وخلفيات الـ 17 قسمًا' : 'إيقاف ألوان الأقسام المخصصة',
      'section_theming',
      { sectionTheming: enabled }
    );
  }, [logCentralUiChange]);

  const setUiFont = useCallback((f: UiFontId, opts?: { skipServer?: boolean }) => {
    setUiFontState(f);
    writeSafeStorage('local', 'bravo_ui_font_v1', f);
    logCentralUiChange(`تحديث خط الواجهة إلى (${f})`, 'fonts.ui', { uiFont: f });
    if (!opts?.skipServer) persistSingleSetting('theme', 'uiFont', f);
  }, [logCentralUiChange, persistSingleSetting]);

  const setNumFont = useCallback((f: NumFontId, opts?: { skipServer?: boolean }) => {
    setNumFontState(f);
    writeSafeStorage('local', 'bravo_num_font_v1', f);
    logCentralUiChange(`تحديث خط الأرقام إلى (${f})`, 'fonts.num', { numFont: f });
    if (!opts?.skipServer) persistSingleSetting('theme', 'numFont', f);
  }, [logCentralUiChange, persistSingleSetting]);

  const setFontScale = useCallback((pct: number, opts?: { skipServer?: boolean }) => {
    const clamped = clampFontScale(pct);
    setFontScaleState(clamped);
    writeSafeStorage('local', 'bravo_font_scale_v1', String(clamped));
    if (typeof window !== 'undefined') {
      if (fontScaleLogTimerRef.current) window.clearTimeout(fontScaleLogTimerRef.current);
      fontScaleLogTimerRef.current = window.setTimeout(() => {
        logCentralUiChange(`تغيير حجم خط البرنامج بالكامل إلى ${clamped}%`, 'theme.fontScale', { fontScale: clamped });
        if (!opts?.skipServer) persistSingleSetting('theme', 'fontScale', clamped);
      }, 550);
    }
  }, [logCentralUiChange, persistSingleSetting]);

  const setTextClarity = useCallback((mode: TextClarityMode, opts?: { skipServer?: boolean }) => {
    setTextClarityState(mode);
    writeSafeStorage('local', 'bravo_text_clarity_v1', mode);
    logCentralUiChange(
      mode === 'high' ? 'تفعيل وضع توضيح النصوص العالي' : 'تعيين وضوح النصوص للوضع القياسي',
      'theme.highContrastText',
      { textClarity: mode, highContrastText: mode === 'high' }
    );
    if (!opts?.skipServer) persistSingleSetting('theme', 'highContrastText', mode === 'high');
  }, [logCentralUiChange, persistSingleSetting]);

  const persistUsdRatesToServer = useCallback(async (rates: Record<string, number>, source: string) => {
    const token = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
    if (!token) return;
    try {
      const headers = new Headers({ 'Content-Type': 'application/json' });
      headers.set(SESSION_HEADER_NAME, token);
      if (activeWorldRef.current) headers.set(WORLD_HEADER_NAME, activeWorldRef.current);
      await bravoFetch('/api/v1/settings', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ action: 'sync_fx_usd', usdRates: rates, source }),
      });
    } catch {
      // Non-blocking (e.g. non-admin role or offline)
    }
  }, []);

  const setActiveCurrency = useCallback(
    (code: string) => {
      const upper = (code || 'EGP').toUpperCase();
      if (!isSupportedCurrency(upper)) return;
      setActiveCurrencyState(upper);
      setHasExplicitCurrency(true);
      writeSafeStorage('local', 'bravo_active_currency_v1', upper);
      const def = getCurrencyDef(upper);
      const perUsd = upper === 'USD' ? 1 : usdRatesRef.current[upper] || Number(def.defaultRateToUsd) || 1;
      logCentralUiChange(
        `تغيير عملة البرنامج بالكامل إلى ${def.nameAr} (${upper})`,
        'currency.activeDisplay',
        { activeCurrency: upper, ratePerUsd: perUsd, anchor: 'USD' },
        upper === 'USD'
          ? 'العرض بالعملة المرجعية الدولار الأمريكي (1.00 USD)'
          : `تحويل تلقائي مربوط بالدولار: 1 USD = ${perUsd.toFixed(perUsd >= 10 ? 2 : 4)} ${upper}`
      );
      const shortLbl = getCurrencyShortLabel(upper, locale);
      const pegText = perUsd >= 10 ? perUsd.toFixed(2) : perUsd.toFixed(3);
      toast(
        locale === 'ar'
          ? upper === 'USD'
            ? 'تم تحويل عملة البرنامج إلى الدولار الأمريكي'
            : `تم تحويل عملة البرنامج إلى ${def.nameAr} · 1 دولار = ${pegText} ${shortLbl}`
          : locale === 'fr'
            ? upper === 'USD'
              ? 'Devise du programme définie sur Dollar américain ($ US)'
              : `Devise définie sur ${def.nameFr} · 1 $ US = ${pegText} ${shortLbl}`
            : `Display currency set to ${def.nameEn} (${upper})`,
        'success'
      );
    },
    [locale, logCentralUiChange, toast]
  );

  const setAutoSyncFx = useCallback(
    (enabled: boolean) => {
      setFxMeta((prev) => ({ ...prev, autoSync: enabled }));
      writeSafeStorage('local', 'bravo_fx_auto_sync_v1', enabled ? 'on' : 'off');
      logCentralUiChange(
        enabled ? 'تفعيل التحديث التلقائي لأسعار الصرف المربوطة بالدولار' : 'إيقاف التحديث التلقائي لأسعار الصرف',
        'currency_units.autoSyncFx',
        { autoSyncFx: enabled }
      );
    },
    [logCentralUiChange]
  );

  const updateCurrencyPolicy = useCallback(
    (patch: Partial<CurrencyUiPolicy>, titleAr?: string, opts?: { skipServer?: boolean }) => {
      const next: CurrencyUiPolicy = { ...currencyPolicyRef.current, ...patch };
      currencyPolicyRef.current = next;
      setCurrencyPolicyState(next);
      writeSafeStorage('local', 'bravo_currency_policy_v1', JSON.stringify(next));
      const summaryParts: string[] = [];
      if (patch.showChips !== undefined) summaryParts.push(`شارات الأسعار: ${patch.showChips ? 'مفعّلة' : 'نص عادي'}`);
      if (patch.gleamEnabled !== undefined) summaryParts.push(`اللمعان المتحرك: ${patch.gleamEnabled ? 'مفعّل' : 'ثابت'}`);
      if (patch.gleamSpeed !== undefined) summaryParts.push(`السرعة: ${patch.gleamSpeed}`);
      if (patch.gleamIntensity !== undefined) summaryParts.push(`الشدة: ${patch.gleamIntensity}`);
      if (patch.badgeLanguage !== undefined) summaryParts.push(`لغة الشارة: ${patch.badgeLanguage}`);
      logCentralUiChange(
        titleAr || 'تحديث سياسة شارات ولمعان العملات المركزية',
        'currency_units.badgePolicy',
        patch as Record<string, unknown>,
        summaryParts.join(' · ') || 'تحديث إعدادات عرض العملات على مستوى الـ 17 وحدة'
      );
      if (!opts?.skipServer) {
        const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
        if (tok) {
          const headers: Record<string, string> = { 'Content-Type': 'application/json', [SESSION_HEADER_NAME]: tok };
          const entries: Array<[string, unknown]> = [];
          if (patch.showChips !== undefined) entries.push(['showCurrencyChips', patch.showChips]);
          if (patch.gleamEnabled !== undefined) entries.push(['currencyGleamEnabled', patch.gleamEnabled]);
          if (patch.gleamSpeed !== undefined) entries.push(['currencyGleamSpeed', patch.gleamSpeed]);
          if (patch.gleamIntensity !== undefined) entries.push(['currencyGleamIntensity', patch.gleamIntensity]);
          if (patch.badgeLanguage !== undefined) entries.push(['currencyBadgeLanguage', patch.badgeLanguage]);
          for (const [k, v] of entries) {
            void bravoFetch('/api/v1/settings', {
              method: 'POST',
              credentials: 'include',
              headers,
              body: JSON.stringify({ engine: 'currency_units', key: k, value: v, enabled: true }),
            }).catch(() => {});
          }
        }
      }
    },
    [logCentralUiChange]
  );

  const resetCurrencyPolicy = useCallback(() => {
    updateCurrencyPolicy(DEFAULT_CURRENCY_POLICY, 'استعادة السياسة الافتراضية لشارات ولمعان العملات');
  }, [updateCurrencyPolicy]);

  const refreshFxRates = useCallback(
    async (opts?: { silent?: boolean }): Promise<LiveUsdFetchResult> => {
      if (fxSyncInFlightRef.current) {
        return {
          rates: usdRatesRef.current,
          source: fxMeta.source,
          fetchedAt: fxMeta.updatedAt || new Date().toISOString(),
          isLive: fxMeta.isLive,
        };
      }
      fxSyncInFlightRef.current = true;
      setFxSyncing(true);
      try {
        const res = await fetchLiveUsdRates(usdRatesRef.current);
        usdRatesRef.current = res.rates;
        setUsdRatesState(res.rates);
        setFxMeta((prev) => ({
          ...prev,
          source: res.isLive ? res.source : prev.isLive ? prev.source : res.source,
          updatedAt: res.isLive ? res.fetchedAt : prev.updatedAt || res.fetchedAt,
          isLive: res.isLive ? true : prev.isLive,
        }));
        if (res.isLive) {
          writeSafeStorage(
            'local',
            'bravo_usd_rates_v1',
            JSON.stringify({ rates: res.rates, source: res.source, updatedAt: res.fetchedAt, isLive: true })
          );
          await persistUsdRatesToServer(res.rates, `live:${res.source}`);
          if (!opts?.silent) {
            toast(
              locale === 'ar'
                ? `تم تحديث أسعار الصرف تلقائيًا من الدولار (${res.source})`
                : locale === 'fr'
                  ? `Taux de change mis à jour depuis le dollar (${res.source})`
                  : `Live USD rates updated (${res.source})`,
              'success'
            );
          }
        } else if (!opts?.silent) {
          toast(
            locale === 'ar'
              ? 'تعذّر الوصول لمزوّد الأسعار الحي حاليًا — تم الإبقاء على أحدث أسعار الدولار المحفوظة (يمكنك التعديل يدويًا)'
              : locale === 'fr'
                ? 'Flux des taux indisponible — derniers taux enregistrés conservés'
                : 'Live FX feed unreachable — kept latest saved USD-pegged rates',
            'warning'
          );
        }
        return res;
      } finally {
        fxSyncInFlightRef.current = false;
        setFxSyncing(false);
      }
    },
    [fxMeta.isLive, fxMeta.source, fxMeta.updatedAt, locale, persistUsdRatesToServer, toast]
  );

  const updateSingleUsdRate = useCallback(
    async (code: string, ratePerUsd: number) => {
      const upper = (code || '').toUpperCase();
      if (!isSupportedCurrency(upper) || upper === 'USD') return;
      if (!Number.isFinite(ratePerUsd) || ratePerUsd <= 0) return;
      const clean = Number(ratePerUsd.toFixed(6));
      const next = { ...usdRatesRef.current, USD: 1, [upper]: clean };
      const nowIso = new Date().toISOString();
      usdRatesRef.current = next;
      setUsdRatesState(next);
      setFxMeta((prev) => ({ ...prev, source: 'manual_usd_peg', updatedAt: nowIso, isLive: false }));
      writeSafeStorage(
        'local',
        'bravo_usd_rates_v1',
        JSON.stringify({ rates: next, source: 'manual_usd_peg', updatedAt: nowIso, isLive: false })
      );
      await persistUsdRatesToServer(next, 'manual_usd_peg');
      const def = getCurrencyDef(upper);
      logCentralUiChange(
        `تعديل سعر ${def.nameAr} (${upper}) مقابل الدولار إلى ${clean}`,
        `fx.USD_${upper}`,
        { code: upper, ratePerUsd: clean, anchor: 'USD' },
        `تم إعادة حساب كل أسعار الصرف المتقاطعة تلقائيًا بناءً على الدولار`
      );
      toast(
        locale === 'ar'
          ? `تم تحديث 1 USD = ${clean} ${upper} وإعادة حساب الأسعار في البرنامج كله`
          : `Updated 1 USD = ${clean} ${upper} and recalculated all cross rates`,
        'success'
      );
    },
    [locale, logCentralUiChange, persistUsdRatesToServer, toast]
  );

  const openSettingsTab = useCallback((tab: SettingsTabId) => {
    setSettingsTabHint(tab);
    setActiveSection('settings');
  }, []);

  const clearSettingsTabHint = useCallback(() => setSettingsTabHint(null), []);

  const setTheme = useCallback((preset: ThemePresetId) => {
    setVisual((v) => {
      const next = { ...v, theme: preset };
      writeSafeStorage('local', 'bravo_visual_v1', JSON.stringify(next));
      return next;
    });
    writeSafeStorage('local', 'bravo_theme', preset);
    logCentralUiChange(`تغيير سمة النظام إلى (${preset})`, 'theme.preset', { theme: preset });
  }, [logCentralUiChange]);

  const updateVisualPolicy = useCallback(
    (patch: Partial<VisualConfig>, titleAr: string, summary?: string) => {
      setVisual((prev) => {
        const next: VisualConfig = {
          ...prev,
          ...patch,
          deptColors: patch.deptColors ? { ...prev.deptColors, ...patch.deptColors } : prev.deptColors,
        };
        writeSafeStorage('local', 'bravo_visual_v1', JSON.stringify(next));
        if (patch.theme) writeSafeStorage('local', 'bravo_theme', patch.theme);
        return next;
      });
      logCentralUiChange(titleAr, `policy.${Object.keys(patch).join(',') || 'visual'}`, patch, summary);
    },
    [logCentralUiChange]
  );

  const applyServerSettingsMap = useCallback((values: Record<string, { value: unknown; enabled: boolean }>) => {
    const getBool = (k: string, fb: boolean) => (values[k] ? values[k].enabled && Boolean(values[k].value) : fb);
    const getVal = <T,>(k: string, fb: T): T => (values[k] && values[k].enabled ? (values[k].value as T) : fb);
    setVisual((prev) => ({
      ...prev,
      theme: getVal('theme.preset', prev.theme),
      pageTransitions: getBool('animation.pageTransitions', prev.pageTransitions),
      hoverEffects: getBool('animation.hoverEffects', prev.hoverEffects),
      pressRipple: getBool('animation.pressRipple', prev.pressRipple),
      glowEffects: getBool('animation.glowEffects', prev.glowEffects),
      zoomPreview: getBool('animation.zoomPreview', prev.zoomPreview),
      skeletonShimmer: getBool('animation.skeletonShimmer', prev.skeletonShimmer),
      durationMs: Number(getVal('animation.durationMs', prev.durationMs)),
      glassmorphism: getBool('visual_effects.glassmorphism', prev.glassmorphism),
      elevationShadows: getBool('visual_effects.elevationShadows', prev.elevationShadows),
      ambientGradients: getBool('visual_effects.ambientGradients', prev.ambientGradients),
      borderRadiusPx: Number(getVal('visual_effects.borderRadiusPx', prev.borderRadiusPx)),
      density: getVal('layout.density', prev.density),
      maxWidth: String(getVal('layout.maxWidth', prev.maxWidth)),
      deptColors: {
        detergents: String(getVal('theme.deptColorDetergents', prev.deptColors.detergents)),
        cosmetics: String(getVal('theme.deptColorCosmetics', prev.deptColors.cosmetics)),
        perfumes: String(getVal('theme.deptColorPerfumes', prev.deptColors.perfumes)),
        inventory: String(getVal('theme.deptColorInventory', prev.deptColors.inventory)),
        manufacturing: String(getVal('theme.deptColorManufacturing', prev.deptColors.manufacturing)),
        accounting: String(getVal('theme.deptColorAccounting', prev.deptColors.accounting)),
      },
    }));
    if (values['localization.language']) {
      const srvLoc = String(values['localization.language'].value);
      if (values['localization.language'].enabled && (srvLoc === 'ar' || srvLoc === 'en' || srvLoc === 'fr')) {
        setLocaleState(srvLoc);
        writeSafeStorage('local', 'bravo_locale', srvLoc);
      }
    }
    const numPatch: Partial<NumeralFormatPolicy> = {};
    if (values['localization.numeralStyle']) {
      const srvNum = String(values['localization.numeralStyle'].value);
      if (isValidNumeralStyle(srvNum)) {
        numPatch.style = values['localization.numeralStyle'].enabled ? srvNum : 'western';
      }
    }
    if (values['localization.arabicDecimalSep']) {
      const d = String(values['localization.arabicDecimalSep'].value);
      if (isValidArabicDecimalSep(d)) {
        numPatch.arabicDecimalSep = values['localization.arabicDecimalSep'].enabled ? d : 'momayyez';
      }
    }
    if (values['localization.thousandsSep']) {
      const th = String(values['localization.thousandsSep'].value);
      if (isValidThousandsSep(th)) {
        numPatch.thousandsSep = values['localization.thousandsSep'].enabled ? th : 'auto';
      }
    }
    if (values['localization.arabicPercentSign']) {
      const pc = String(values['localization.arabicPercentSign'].value);
      if (isValidArabicPercentSign(pc)) {
        numPatch.arabicPercentSign = values['localization.arabicPercentSign'].enabled ? pc : 'standard';
      }
    }
    if (values['localization.autoConvertDomDigits']) {
      numPatch.autoConvertDom =
        values['localization.autoConvertDomDigits'].enabled &&
        Boolean(values['localization.autoConvertDomDigits'].value);
    }
    if (values['localization.normalizeArabicInput']) {
      numPatch.normalizeArabicInput =
        values['localization.normalizeArabicInput'].enabled &&
        Boolean(values['localization.normalizeArabicInput'].value);
    }
    if (values['currency_units.moneyDecimalsMode']) {
      const m = String(values['currency_units.moneyDecimalsMode'].value);
      if (m === 'auto' || m === 'fixed') {
        numPatch.moneyDecimalsMode = values['currency_units.moneyDecimalsMode'].enabled ? m : 'auto';
      }
    }
    if (values['currency_units.moneyDecimals']) {
      numPatch.moneyDecimals = values['currency_units.moneyDecimals'].enabled
        ? clampDecimals(values['currency_units.moneyDecimals'].value, 2)
        : 2;
    }
    if (values['currency_units.qtyDecimals']) {
      numPatch.qtyDecimals = values['currency_units.qtyDecimals'].enabled
        ? clampDecimals(values['currency_units.qtyDecimals'].value, 2)
        : 2;
    }
    if (Object.keys(numPatch).length > 0) {
      const mergedNum = { ...numeralPolicyRef.current, ...numPatch };
      numeralPolicyRef.current = mergedNum;
      setNumeralPolicyState(mergedNum);
      writeSafeStorage('local', 'bravo_numeral_policy_v1', JSON.stringify(mergedNum));
      writeSafeStorage('local', 'bravo_numerals', mergedNum.style);
    }
    if (values['currency_units.unitLabelDisplay']) {
      const ud = String(values['currency_units.unitLabelDisplay'].value);
      if (isValidUnitLabelDisplay(ud)) {
        const nextUd: UnitLabelDisplay = values['currency_units.unitLabelDisplay'].enabled ? ud : 'auto';
        setUnitLabelDisplayState(nextUd);
        writeSafeStorage('local', 'bravo_unit_label_display_v1', nextUd);
      }
    }
    if (values['currency_units.unitBadgeShape']) {
      const us = String(values['currency_units.unitBadgeShape'].value);
      if (isValidUnitBadgeShape(us)) {
        const nextUs: UnitBadgeShape = values['currency_units.unitBadgeShape'].enabled ? us : 'plain';
        setUnitBadgeShapeState(nextUs);
        writeSafeStorage('local', 'bravo_unit_badge_shape_v1', nextUs);
        if (typeof document !== 'undefined') document.documentElement.dataset.unitShape = nextUs;
      }
    }
    if (values['theme.uiFont']) {
      const uf = String(values['theme.uiFont'].value);
      if (isValidUiFont(uf) && values['theme.uiFont'].enabled) {
        setUiFontState(uf);
        writeSafeStorage('local', 'bravo_ui_font_v1', uf);
      }
    }
    if (values['theme.numFont']) {
      const nf = String(values['theme.numFont'].value);
      if (isValidNumFont(nf) && values['theme.numFont'].enabled) {
        setNumFontState(nf);
        writeSafeStorage('local', 'bravo_num_font_v1', nf);
      }
    }
    if (values['theme.fontScale']) {
      const nextScale = values['theme.fontScale'].enabled ? clampFontScale(values['theme.fontScale'].value) : DEFAULT_FONT_SCALE;
      setFontScaleState(nextScale);
      writeSafeStorage('local', 'bravo_font_scale_v1', String(nextScale));
    }
    if (values['theme.highContrastText']) {
      const isHigh = values['theme.highContrastText'].enabled && Boolean(values['theme.highContrastText'].value);
      const nextMode: TextClarityMode = isHigh ? 'high' : 'standard';
      setTextClarityState(nextMode);
      writeSafeStorage('local', 'bravo_text_clarity_v1', nextMode);
    }
    if (values['currency_units.autoSyncFx']) {
      const autoOn = values['currency_units.autoSyncFx'].enabled && Boolean(values['currency_units.autoSyncFx'].value);
      setFxMeta((prev) => ({ ...prev, autoSync: autoOn }));
    }
    if (values['currency_units.fxRefreshHours']) {
      const hrs = Math.max(1, Math.min(168, Number(values['currency_units.fxRefreshHours'].value) || 1));
      setFxMeta((prev) => ({ ...prev, refreshHours: hrs }));
    }
    const polPatch: Partial<CurrencyUiPolicy> = {};
    if (values['currency_units.showCurrencyChips']) {
      polPatch.showChips = values['currency_units.showCurrencyChips'].enabled && Boolean(values['currency_units.showCurrencyChips'].value);
    }
    if (values['currency_units.currencyGleamEnabled']) {
      polPatch.gleamEnabled = values['currency_units.currencyGleamEnabled'].enabled && Boolean(values['currency_units.currencyGleamEnabled'].value);
    }
    if (values['currency_units.currencyGleamSpeed']) {
      const sp = String(values['currency_units.currencyGleamSpeed'].value) as CurrencyGleamSpeed;
      if (['calm', 'balanced', 'lively'].includes(sp)) {
        polPatch.gleamSpeed = values['currency_units.currencyGleamSpeed'].enabled ? sp : 'balanced';
      }
    }
    if (values['currency_units.currencyGleamIntensity']) {
      const it = String(values['currency_units.currencyGleamIntensity'].value) as CurrencyGleamIntensity;
      if (['soft', 'rich', 'brilliant'].includes(it)) {
        polPatch.gleamIntensity = values['currency_units.currencyGleamIntensity'].enabled ? it : 'rich';
      }
    }
    if (values['currency_units.currencyBadgeLanguage']) {
      const lg = String(values['currency_units.currencyBadgeLanguage'].value) as CurrencyBadgeLanguage;
      if (['auto', 'ar', 'en', 'fr'].includes(lg)) {
        polPatch.badgeLanguage = values['currency_units.currencyBadgeLanguage'].enabled ? lg : 'auto';
      }
    }
    if (Object.keys(polPatch).length > 0) {
      const mergedPol = { ...currencyPolicyRef.current, ...polPatch };
      currencyPolicyRef.current = mergedPol;
      setCurrencyPolicyState(mergedPol);
      writeSafeStorage('local', 'bravo_currency_policy_v1', JSON.stringify(mergedPol));
    }
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, init?: RequestInit & { cacheKey?: string; skipWorldScope?: boolean }): Promise<T> => {
      const method = (init?.method || 'GET').toUpperCase();
      const currentWorld = init?.skipWorldScope ? null : activeWorldRef.current;
      const rawCacheKey = init?.cacheKey || (method === 'GET' ? url : undefined);
      const cacheKey = rawCacheKey && currentWorld ? `${currentWorld}:${rawCacheKey}` : rawCacheKey;

      if (!isOnline && method === 'GET' && cacheKey) {
        const cached = (await readCachedApiResponseAsync<T>(cacheKey)) ?? readCachedApiResponse<T>(cacheKey);
        if (cached) return cached.data;
        throw new Error(locale === 'ar' ? 'لا يوجد اتصال بالإنترنت ولا توجد نسخة مخبأة لهذه الصفحة بعد.' : 'Offline and no local cached snapshot yet.');
      }

      if (!isOnline && method !== 'GET') {
        throw new Error(locale === 'ar' ? 'النظام في وضع Offline — تم حفظ التعديلات أو يمكنك إضافتها لقائمة المزامنة.' : 'Currently offline — queue operations via the Sync Center.');
      }

      const headers = new Headers(init?.headers);
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const token = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
      if (token && !headers.has(SESSION_HEADER_NAME)) {
        authTokenRef.current = token;
        headers.set(SESSION_HEADER_NAME, token);
      }
      if (currentWorld && !headers.has(WORLD_HEADER_NAME)) {
        headers.set(WORLD_HEADER_NAME, currentWorld);
      }
      const devId = getOrCreateDeviceId();
      if (devId && !headers.has(DEVICE_HEADER_NAME)) {
        headers.set(DEVICE_HEADER_NAME, devId);
      }

      const { cacheKey: _ck, skipWorldScope: _sw, ...fetchInit } = init || {};
      const res = await bravoFetch(url, { ...fetchInit, headers, credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error?.message || `HTTP ${res.status}`;
        // Only drop local session if this exact token was rejected by our API (avoids stale-request logout races)
        if (res.status === 401 && data?.error?.code === 'UNAUTHORIZED' && (!token || authTokenRef.current === token)) {
          authTokenRef.current = null;
          writeSafeStorage('session', SESSION_TOKEN_STORAGE_KEY, null);
          setUser(null);
          toast(
            locale === 'ar'
              ? `انتهت الجلسة، يرجى تسجيل الدخول مرة أخرى (${msg})`
              : `Session expired — please sign in again (${msg})`,
            'warning'
          );
        }
        throw new Error(msg);
      }
      if (method === 'GET' && cacheKey) {
        cacheApiResponse(cacheKey, data);
      }
      return data as T;
    },
    [isOnline, locale, toast]
  );

  const hydrateTenantSettings = useCallback(
    async (explicitToken?: string | null) => {
      try {
        const headers: Record<string, string> = {};
        const tok = explicitToken || authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
        if (tok) headers[SESSION_HEADER_NAME] = tok;
        const stRes = await bravoFetch('/api/v1/settings', { credentials: 'include', headers });
        if (stRes.ok) {
          const stData = await stRes.json();
          if (stData.values) applyServerSettingsMap(stData.values);
          if (Array.isArray(stData.units) && stData.units.length > 0) {
            setUnitsFromServer(stData.units as Record<string, unknown>[]);
          }
          if (Array.isArray(stData.currencies) && stData.currencies.length > 0) {
            const hasSavedLocal = Boolean(readSafeStorage('local', 'bravo_usd_rates_v1'));
            if (!hasSavedLocal) {
              const derived = deriveUsdRatesFromDbRows(stData.currencies);
              usdRatesRef.current = derived;
              setUsdRatesState(derived);
            }
          }
          if (stData.viewPrefs) {
            const vm: Record<string, 'table' | 'grid'> = {};
            for (const [k, v] of Object.entries(stData.viewPrefs as Record<string, { viewMode: 'table' | 'grid' }>)) {
              vm[k] = v.viewMode;
            }
            setViewModes((prev) => ({ ...prev, ...vm }));
          }
        }
      } catch {
        // ignore if offline
      }
    },
    [applyServerSettingsMap, setUnitsFromServer]
  );

  const refreshUnits = useCallback(async () => {
    await hydrateTenantSettings();
  }, [hydrateTenantSettings]);

  const completeLogin = useCallback(
    async (payload: {
      token?: string;
      user: SessionUser;
      license: LicenseSnapshot | null;
      availableTenants?: { id: string; slug: string; company_name: string; status: string }[];
    }) => {
      loginGenRef.current += 1;
      if (payload.token) {
        authTokenRef.current = payload.token;
        writeSafeStorage('session', SESSION_TOKEN_STORAGE_KEY, payload.token);
      }
      // Always show the 3-World Selection Gateway immediately after logging in
      activeWorldRef.current = null;
      writeSafeStorage('session', ACTIVE_WORLD_STORAGE_KEY, null);
      setActiveWorldState(null);
      setFocusDepartment('all');
      setActiveSection('dashboard');

      setUser(payload.user);
      setLicense(payload.license);
      if (payload.availableTenants) {
        setAvailableTenants(payload.availableTenants);
      }
      cacheLicenseSnapshot(payload.license);
      setAuthLoading(false);
      await hydrateTenantSettings(payload.token);
    },
    [hydrateTenantSettings]
  );

  const enterWorld = useCallback(
    (world: IndustrialWorld, section?: NavSectionId) => {
      activeWorldRef.current = world;
      setActiveWorldState(world);
      setFocusDepartment(world);
      setGlobalSearch('');
      setActiveSection(section ?? 'dashboard');
      setWorldSwitchCounter((c) => c + 1);
      if (user?.tenantSlug) {
        writeSafeStorage('session', ACTIVE_WORLD_STORAGE_KEY, `${user.tenantSlug}:${world}`);
      }
      toast(
        locale === 'ar'
          ? `تم فتح قسم ${getWorldTitle(world, locale)}`
          : `Opened ${getWorldTitle(world, locale)}`,
        'info'
      );
    },
    [locale, toast, user?.tenantSlug]
  );

  const exitToWorldSelector = useCallback(() => {
    activeWorldRef.current = null;
    writeSafeStorage('session', ACTIVE_WORLD_STORAGE_KEY, null);
    setActiveWorldState(null);
    setFocusDepartment('all');
    setGlobalSearch('');
    setActiveSection('dashboard');
  }, []);

  const downloadExport = useCallback(
    async (dataset: string, format: 'xlsx' | 'xls' | 'csv' = 'xlsx') => {
      try {
        const headers: Record<string, string> = {};
        const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
        if (tok) headers[SESSION_HEADER_NAME] = tok;
        const w = activeWorldRef.current;
        if (w) headers[WORLD_HEADER_NAME] = w;
        const deptQ = w ? `&department=${encodeURIComponent(w)}` : '';
        const res = await bravoFetch(
          `/api/v1/reports/export?dataset=${encodeURIComponent(dataset)}&format=${encodeURIComponent(format)}${deptQ}`,
          { credentials: 'include', headers }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const cd = res.headers.get('content-disposition') || '';
        const cdMatch = cd.match(/filename="?([^";\n]+)"?/i);
        const fallbackExt = format === 'csv' ? 'csv' : format === 'xls' ? 'xls' : 'xlsx';
        const fileName = cdMatch?.[1] || `BRAVO_${dataset}${w ? `_${w}` : ''}_${user?.tenantSlug || 'report'}.${fallbackExt}`;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        toast(
          locale === 'ar'
            ? `تم تنزيل الملف بنجاح (${fileName})`
            : `Downloaded export (${fileName})`,
          'success'
        );
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Export failed', 'error');
      }
    },
    [locale, toast, user?.tenantSlug]
  );

  const refreshAuth = useCallback(async () => {
    const startGen = loginGenRef.current;
    setAuthLoading(true);
    try {
      const headers: Record<string, string> = {};
      const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
      if (tok) {
        authTokenRef.current = tok;
        headers[SESSION_HEADER_NAME] = tok;
      }
      const res = await bravoFetch('/api/v1/auth', { credentials: 'include', headers });
      if (loginGenRef.current !== startGen) return;
      if (res.ok) {
        const data = await res.json();
        if (loginGenRef.current !== startGen) return;
        setUser(data.user);
        setLicense(data.license);
        setAvailableTenants(data.availableTenants || []);
        const savedWorld = readSafeStorage('session', ACTIVE_WORLD_STORAGE_KEY);
        if (savedWorld && data.user?.tenantSlug && savedWorld.startsWith(`${data.user.tenantSlug}:`)) {
          const w = savedWorld.slice(data.user.tenantSlug.length + 1);
          if (isValidWorld(w)) {
            activeWorldRef.current = w;
            setActiveWorldState(w);
            setFocusDepartment(w);
          }
        }
        cacheLicenseSnapshot(data.license);
        await hydrateTenantSettings(tok);
      } else {
        authTokenRef.current = null;
        writeSafeStorage('session', SESSION_TOKEN_STORAGE_KEY, null);
        setUser(null);
      }
    } catch {
      // ignore if offline
    } finally {
      if (loginGenRef.current === startGen) {
        setAuthLoading(false);
      }
    }
  }, [hydrateTenantSettings]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const enqueueOffline = useCallback(
    (op: Omit<BrowserOfflineOp, 'operationId' | 'createdAtClient' | 'status' | 'retryCount'> & { operationId?: string }) => {
      const created = enqueueBrowserOp(op);
      setOfflineQueue(loadOfflineQueue());
      toast(
        locale === 'ar'
          ? `تم حفظ العملية في قائمة المزامنة المحلية (${created.operationId.slice(0, 8)})`
          : `Queued offline operation (${created.operationId.slice(0, 8)})`,
        'warning'
      );
      return created;
    },
    [locale, toast]
  );

  const syncNow = useCallback(async () => {
    if (!isOnline || !user || syncing) return;
    const queue = loadOfflineQueue();
    const pending = queue.filter((q) => q.status === 'pending' || q.status === 'failed');
    if (pending.length === 0) {
      toast(locale === 'ar' ? 'جميع العمليات متزامنة بالفعل.' : 'Everything is already synced.', 'success');
      return;
    }
    setSyncing(true);
    try {
      const deviceId = getOrCreateDeviceId();
      const syncHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
      if (tok) syncHeaders[SESSION_HEADER_NAME] = tok;
      const res = await bravoFetch('/api/v1/sync', {
        method: 'POST',
        credentials: 'include',
        headers: syncHeaders,
        body: JSON.stringify({
          deviceId,
          operations: pending.map((p) => ({
            operationId: p.operationId,
            entityType: p.entityType,
            entityId: p.entityId,
            action: p.action,
            baseVersion: p.baseVersion,
            payload: p.payload,
            createdAtClient: p.createdAtClient,
            safeThresholdWarning: p.safeThresholdWarning,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || 'Sync failed');

      const mapRes = new Map<string, { status: string; message: string }>();
      for (const r of data.results || []) {
        mapRes.set(r.operationId, r);
      }
      const updated = queue.map((item) => {
        const out = mapRes.get(item.operationId);
        if (!out) return item;
        if (out.status === 'applied' || out.status === 'duplicate_ignored') {
          return { ...item, status: 'synced' as const, lastMessage: out.message };
        }
        if (out.status === 'conflict') {
          return { ...item, status: 'conflict' as const, lastMessage: out.message };
        }
        return { ...item, status: 'failed' as const, retryCount: item.retryCount + 1, lastMessage: out.message };
      });
      saveOfflineQueue(updated);
      setOfflineQueue(updated);
      setTenantSwitchCounter((c) => c + 1);
      toast(
        locale === 'ar'
          ? `اكتملت المزامنة: ${data.applied} مطبّقة | ${data.duplicates} مكررة تم تجاهلها | ${data.conflicts} تعارض`
          : `Sync finished: ${data.applied} applied, ${data.duplicates} deduplicated, ${data.conflicts} conflict(s)`,
        data.conflicts > 0 ? 'warning' : 'success'
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Sync error', 'error');
    } finally {
      setSyncing(false);
    }
  }, [isOnline, user, syncing, locale, toast]);

  // Automatic synchronization when internet connection returns!
  useEffect(() => {
    if (isOnline && user) {
      const pending = loadOfflineQueue().filter((q) => q.status === 'pending');
      if (pending.length > 0) {
        void syncNow();
      }
    }
  }, [isOnline, user, syncNow]);

  const clearSyncedQueue = useCallback(() => {
    setOfflineQueue(clearSyncedBrowserOps());
  }, []);

  const setSectionViewMode = useCallback(
    (section: string, mode: 'table' | 'grid') => {
      setViewModes((prev) => {
        const next = { ...prev, [section]: mode };
        writeSafeStorage('local', 'bravo_view_modes', JSON.stringify(next));
        return next;
      });
      if (isOnline && user) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
        if (tok) headers[SESSION_HEADER_NAME] = tok;
        void bravoFetch('/api/v1/settings', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ action: 'save_view_pref', sectionCode: section, viewMode: mode }),
        }).catch(() => {});
      }
    },
    [isOnline, user]
  );

  const applyRealtimeRefresh = useCallback(() => {
    setRealtimePendingRefresh(false);
    setTenantSwitchCounter((c) => c + 1);
  }, []);

  const triggerPwaInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const deferred = deferredInstallPromptRef.current;
    if (!deferred) return 'unavailable';
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === 'accepted') {
        deferredInstallPromptRef.current = null;
        setCanInstallPwa(false);
      }
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  }, []);

  // Boot: Hydrate IndexedDB offline store, register PWA Service Worker, and listen for beforeinstallprompt
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setDeviceId(getOrCreateDeviceId());
    void hydrateOfflineStore().then(({ queue, backend }) => {
      setOfflineBackend(backend);
      if (queue.length > 0) setOfflineQueue(queue);
    });
    void registerBravoServiceWorker().then((st) => setSwStatus(st));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredInstallPromptRef.current = e as unknown as {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
      };
      setCanInstallPwa(true);
    };
    const onInstalled = () => {
      deferredInstallPromptRef.current = null;
      setCanInstallPwa(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Live Multi-Employee Real-Time Stream (SSE, strictly isolated per tenantSlug & department)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (process.env.NEXT_PUBLIC_STATIC_PREVIEW === '1') {
      setRealtimeStatus('static');
      setRealtimePeers(1);
      return;
    }
    if (!user || !isOnline || typeof EventSource === 'undefined') {
      setRealtimeStatus('offline');
      return;
    }

    const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
    if (!tok) {
      setRealtimeStatus('offline');
      return;
    }

    let disposed = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    const myDeviceId = getOrCreateDeviceId();

    const isEditingField = () => {
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
    };

    const handleIncoming = (raw: string) => {
      try {
        const ev = JSON.parse(raw) as RealtimeClientEvent;
        if (!ev || ev.tenantSlug !== user.tenantSlug) return;
        if (typeof ev.id === 'number' && ev.id > lastSseIdRef.current) {
          lastSseIdRef.current = ev.id;
        }
        if (typeof ev.peersCount === 'number' && ev.peersCount >= 1) {
          setRealtimePeers(ev.peersCount);
        }
        if (ev.type === 'presence' || ev.type === 'ping') return;

        setLastRealtimeEvent(ev);
        window.dispatchEvent(new CustomEvent('bravo:realtime', { detail: ev }));

        if (ev.type === 'test') {
          toast(locale === 'ar' ? ev.summaryAr || 'إشارة بث لحظي' : ev.summaryEn || 'Live ping received', 'info');
          return;
        }

        // Ignore echo from the exact same browser device that initiated the mutation
        if (ev.deviceId && ev.deviceId === myDeviceId) return;

        // Respect strict 3-world isolation when event belongs to a specific industrial world
        if (ev.department && activeWorldRef.current && ev.department !== activeWorldRef.current) {
          return;
        }

        if (isEditingField()) {
          setRealtimePendingRefresh(true);
          return;
        }

        if (sseRefreshTimerRef.current) clearTimeout(sseRefreshTimerRef.current);
        sseRefreshTimerRef.current = setTimeout(() => {
          if (disposed) return;
          if (isEditingField()) {
            setRealtimePendingRefresh(true);
          } else {
            setTenantSwitchCounter((c) => c + 1);
            if (ev.summaryAr || ev.summaryEn) {
              toast(locale === 'ar' ? ev.summaryAr || 'تم تحديث البيانات لحظيًا' : ev.summaryEn || 'Data updated live', 'info');
            }
          }
        }, 450);
      } catch {
        // ignore malformed event chunk
      }
    };

    const connect = () => {
      if (disposed) return;
      setRealtimeStatus('connecting');
      const params = new URLSearchParams();
      params.set('token', tok);
      params.set('device', myDeviceId);
      if (activeWorldRef.current) params.set('department', activeWorldRef.current);
      if (lastSseIdRef.current > 0) params.set('sinceId', String(lastSseIdRef.current));

      es = new EventSource(`/api/v1/realtime?${params.toString()}`);
      es.addEventListener('ready', (e) => {
        attempt = 0;
        setRealtimeStatus('connected');
        try {
          const d = JSON.parse((e as MessageEvent).data) as { peersCount?: number };
          if (typeof d.peersCount === 'number' && d.peersCount >= 1) setRealtimePeers(d.peersCount);
        } catch {
          // ignore
        }
      });
      for (const evtName of ['mutation', 'presence', 'sync', 'license', 'test']) {
        es.addEventListener(evtName, (e) => handleIncoming((e as MessageEvent).data));
      }
      es.onerror = () => {
        es?.close();
        es = null;
        if (disposed) return;
        setRealtimeStatus('connecting');
        const delay = Math.min(15_000, 1500 * Math.pow(2, attempt));
        attempt = Math.min(attempt + 1, 5);
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      disposed = true;
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (sseRefreshTimerRef.current) clearTimeout(sseRefreshTimerRef.current);
    };
  }, [user, isOnline, locale, toast]);

  const logoutUser = useCallback(async () => {
    loginGenRef.current += 1;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const tok = authTokenRef.current || readSafeStorage('session', SESSION_TOKEN_STORAGE_KEY);
    if (tok) headers[SESSION_HEADER_NAME] = tok;
    await bravoFetch('/api/v1/auth', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({ action: 'logout' }),
    }).catch(() => {});
    // Clear offline API cache & SW API cache so shared devices never leak previous tenant snapshots
    void clearOfflineApiCache();
    lastSseIdRef.current = 0;
    authTokenRef.current = null;
    activeWorldRef.current = null;
    writeSafeStorage('session', SESSION_TOKEN_STORAGE_KEY, null);
    writeSafeStorage('session', ACTIVE_WORLD_STORAGE_KEY, null);
    setActiveWorldState(null);
    setFocusDepartment('all');
    setUser(null);
    setLicense(null);
    setAvailableTenants([]);
    setRealtimePendingRefresh(false);
    setRealtimeStatus('offline');
  }, []);

  const switchTenant = useCallback(
    async (slug: string) => {
      try {
        const res = await apiFetch<{ tenant: { id: string; slug: string; company_name: string; base_currency: string }; license: LicenseSnapshot }>('/api/v1/auth', {
          method: 'POST',
          body: JSON.stringify({ action: 'switch_tenant', tenantSlug: slug }),
        });
        setUser((prev) =>
          prev
            ? {
                ...prev,
                tenantSlug: res.tenant.slug,
                tenantId: res.tenant.id,
                companyName: res.tenant.company_name,
                baseCurrency: res.tenant.base_currency,
              }
            : null
        );
        setLicense(res.license);
        void clearOfflineApiCache();
        lastSseIdRef.current = 0;
        setRealtimePendingRefresh(false);
        if (activeWorldRef.current) {
          writeSafeStorage('session', ACTIVE_WORLD_STORAGE_KEY, `${res.tenant.slug}:${activeWorldRef.current}`);
        }
        setTenantSwitchCounter((c) => c + 1);
        toast(
          locale === 'ar'
            ? `تم التبديل إلى قاعدة بيانات: ${res.tenant.company_name} (${res.tenant.slug})`
            : `Switched to isolated database: ${res.tenant.company_name}`,
          'success'
        );
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Switch failed', 'error');
      }
    },
    [apiFetch, locale, toast]
  );

  // Sync default display currency with tenant baseCurrency until user explicitly picks one
  useEffect(() => {
    if (!hasExplicitCurrency && user?.baseCurrency && isSupportedCurrency(user.baseCurrency)) {
      setActiveCurrencyState(user.baseCurrency.toUpperCase());
    }
  }, [hasExplicitCurrency, user?.baseCurrency]);

  // Automatic live USD exchange rate sync on open & periodic interval
  useEffect(() => {
    if (!user || !isOnline || !fxMeta.autoSync) return;
    const ttlMs = Math.max(1, fxMeta.refreshHours) * 3600 * 1000;
    const lastMs = fxMeta.updatedAt ? Date.parse(fxMeta.updatedAt) : 0;
    const isStale = !fxMeta.isLive || !Number.isFinite(lastMs) || Date.now() - lastMs >= ttlMs;
    if (isStale) {
      void refreshFxRates({ silent: true });
    }
    const timer = window.setInterval(() => {
      const savedRaw = readSafeStorage('local', 'bravo_usd_rates_v1');
      let ts = 0;
      if (savedRaw) {
        try {
          const p = JSON.parse(savedRaw) as { updatedAt?: string };
          ts = p.updatedAt ? Date.parse(p.updatedAt) : 0;
        } catch {
          ts = 0;
        }
      }
      if (!Number.isFinite(ts) || Date.now() - ts >= ttlMs) {
        void refreshFxRates({ silent: true });
      }
    }, Math.min(ttlMs, 15 * 60 * 1000));
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email, isOnline, fxMeta.autoSync, fxMeta.refreshHours]);

  const activeUnits = useMemo(() => units.filter((u) => u.is_active !== false), [units]);
  const containerUnits = useMemo(
    () => activeUnits.filter((u) => u.category === 'container'),
    [activeUnits]
  );
  const cartonUnits = useMemo(
    () => activeUnits.filter((u) => u.category === 'carton'),
    [activeUnits]
  );
  const unitDefs = useMemo(() => toUnitDefinitions(units), [units]);
  const fmtUnit = useCallback(
    (code: string | null | undefined, opts?: { compact?: boolean }) =>
      formatUnitLabel(code, unitDefs, {
        locale,
        display: unitLabelDisplay,
        compact: opts?.compact ?? true,
      }),
    [locale, unitDefs, unitLabelDisplay]
  );

  const tr = useCallback((key: string) => translateKey(locale, key), [locale]);
  const fmtDigits = useCallback(
    (input: string) => formatDigits(input, effectiveNumeralStyle, locale, numeralFormatOpts),
    [effectiveNumeralStyle, locale, numeralFormatOpts]
  );
  const parseNum = useCallback(
    (value: unknown, fallback = 0) => parseLocalizedNumber(value, fallback),
    []
  );
  const fmtNum = useCallback(
    (v: string | number | null | undefined, decimals?: number) =>
      formatNumber(v, {
        decimals: decimals ?? numeralPolicy.qtyDecimals,
        numeralStyle: effectiveNumeralStyle,
        locale,
        ...numeralFormatOpts,
      }),
    [effectiveNumeralStyle, locale, numeralFormatOpts, numeralPolicy.qtyDecimals]
  );
  const convertAmount = useCallback(
    (v: string | number | null | undefined, fromCode?: string, toCode?: string) => {
      const src = (fromCode || user?.baseCurrency || 'EGP').toUpperCase();
      const dst = (toCode || activeCurrency || user?.baseCurrency || 'EGP').toUpperCase();
      return convertViaUsd(v, src, dst, usdRates);
    },
    [activeCurrency, usdRates, user?.baseCurrency]
  );
  const fmtMoneyText = useCallback(
    (v: string | number | null | undefined, currency?: string, decimals?: number) => {
      const sourceCode = (currency || user?.baseCurrency || 'EGP').toUpperCase();
      const targetCode = (activeCurrency || user?.baseCurrency || 'EGP').toUpperCase();
      const converted = convertViaUsd(v, sourceCode, targetCode, usdRates);
      const dec =
        decimals !== undefined
          ? decimals
          : numeralPolicy.moneyDecimalsMode === 'fixed'
            ? numeralPolicy.moneyDecimals
            : getCurrencyDef(targetCode).decimals;
      return formatCurrency(converted, targetCode, {
        decimals: dec,
        numeralStyle: effectiveNumeralStyle,
        locale: currencyDisplayLocale,
        ...numeralFormatOpts,
      });
    },
    [
      activeCurrency,
      currencyDisplayLocale,
      effectiveNumeralStyle,
      numeralFormatOpts,
      numeralPolicy.moneyDecimals,
      numeralPolicy.moneyDecimalsMode,
      usdRates,
      user?.baseCurrency,
    ]
  );
  const fmtMoney = useCallback(
    (v: string | number | null | undefined, currency?: string, decimals?: number): React.ReactNode => {
      const sourceCode = (currency || user?.baseCurrency || 'EGP').toUpperCase();
      const targetCode = (activeCurrency || user?.baseCurrency || 'EGP').toUpperCase();
      const converted = convertViaUsd(v, sourceCode, targetCode, usdRates);
      const def = getCurrencyDef(targetCode);
      const dec =
        decimals !== undefined
          ? decimals
          : numeralPolicy.moneyDecimalsMode === 'fixed'
            ? numeralPolicy.moneyDecimals
            : def.decimals;
      const numStr = formatNumber(converted, {
        decimals: dec,
        numeralStyle: effectiveNumeralStyle,
        locale,
        ...numeralFormatOpts,
      });
      const chipLabel = getCurrencyShortLabel(targetCode, currencyDisplayLocale);
      const currTitle = getCurrencyName(targetCode, currencyDisplayLocale);
      return (
        <span className="bravo-money-inline" title={currTitle}>
          {currencyDisplayLocale === 'en' ? (
            <>
              <span className="bravo-curr-chip">{chipLabel}</span>
              <span className="bravo-money-num">{numStr}</span>
            </>
          ) : (
            <>
              <span className="bravo-money-num">{numStr}</span>
              <span className="bravo-curr-chip">{chipLabel}</span>
            </>
          )}
        </span>
      );
    },
    [
      activeCurrency,
      currencyDisplayLocale,
      effectiveNumeralStyle,
      locale,
      numeralFormatOpts,
      numeralPolicy.moneyDecimals,
      numeralPolicy.moneyDecimalsMode,
      usdRates,
      user?.baseCurrency,
    ]
  );

  const contextValue = useMemo(
    () => ({
      user,
      license,
      availableTenants,
      authLoading,
      activeSection,
      setActiveSection,
      activeWorld,
      enterWorld,
      exitToWorldSelector,
      worldSwitchCounter,
      locale,
      setLocale,
      rtl,
      numeralStyle,
      effectiveNumeralStyle,
      setNumeralStyle,
      numeralPolicy,
      numeralFormatOpts,
      updateNumeralPolicy,
      resetNumeralPolicy,
      uiFont,
      setUiFont,
      numFont,
      setNumFont,
      fontScale,
      setFontScale,
      textClarity,
      setTextClarity,
      units,
      activeUnits,
      containerUnits,
      cartonUnits,
      unitLabelDisplay,
      setUnitLabelDisplay,
      unitBadgeShape,
      setUnitBadgeShape,
      setUnitsFromServer,
      refreshUnits,
      fmtUnit,
      activeCurrency,
      setActiveCurrency,
      currencyPolicy,
      currencyDisplayLocale,
      updateCurrencyPolicy,
      resetCurrencyPolicy,
      usdRates,
      fxMeta,
      fxSyncing,
      setAutoSyncFx,
      refreshFxRates,
      updateSingleUsdRate,
      convertAmount,
      settingsTabHint,
      openSettingsTab,
      clearSettingsTabHint,
      sectionTheming,
      setSectionTheming,
      visual,
      setVisual,
      updateVisualPolicy,
      setTheme,
      tr,
      fmtNum,
      fmtDigits,
      parseNum,
      fmtMoney,
      fmtMoneyText,
      isOnline,
      simulatedOffline,
      setSimulatedOffline,
      offlineQueue,
      enqueueOffline,
      syncNow,
      clearSyncedQueue,
      syncing,
      realtimeStatus,
      realtimePeers,
      lastRealtimeEvent,
      realtimePendingRefresh,
      applyRealtimeRefresh,
      swStatus,
      canInstallPwa,
      triggerPwaInstall,
      deviceId,
      offlineBackend,
      viewModes,
      setSectionViewMode,
      toast,
      toasts,
      dismissToast,
      apiFetch,
      downloadExport,
      activePrintBundle,
      openPrintPreview,
      closePrintPreview,
      completeLogin,
      refreshAuth,
      logoutUser,
      switchTenant,
      tenantSwitchCounter,
      lightboxImage,
      setLightboxImage,
      globalSearch,
      setGlobalSearch,
      focusDepartment,
      setFocusDepartment,
      applyServerSettingsMap,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      user,
      license,
      availableTenants,
      authLoading,
      activeSection,
      activeWorld,
      worldSwitchCounter,
      locale,
      rtl,
      numeralStyle,
      effectiveNumeralStyle,
      numeralPolicy,
      numeralFormatOpts,
      uiFont,
      numFont,
      fontScale,
      textClarity,
      units,
      activeUnits,
      containerUnits,
      cartonUnits,
      unitLabelDisplay,
      unitBadgeShape,
      setUnitBadgeShape,
      activeCurrency,
      currencyPolicy,
      currencyDisplayLocale,
      usdRates,
      fxMeta,
      fxSyncing,
      settingsTabHint,
      sectionTheming,
      visual,
      isOnline,
      simulatedOffline,
      offlineQueue,
      syncing,
      realtimeStatus,
      realtimePeers,
      lastRealtimeEvent,
      realtimePendingRefresh,
      swStatus,
      canInstallPwa,
      deviceId,
      offlineBackend,
      viewModes,
      toasts,
      tenantSwitchCounter,
      lightboxImage,
      globalSearch,
      focusDepartment,
      tr,
      fmtNum,
      fmtDigits,
      parseNum,
      fmtMoney,
      fmtMoneyText,
      fmtUnit,
      convertAmount,
      apiFetch,
      downloadExport,
      activePrintBundle,
      openPrintPreview,
      closePrintPreview,
      setTheme,
      toast,
      dismissToast,
      enterWorld,
      exitToWorldSelector,
      openSettingsTab,
      clearSettingsTabHint,
      updateVisualPolicy,
      updateNumeralPolicy,
      resetNumeralPolicy,
      updateCurrencyPolicy,
      resetCurrencyPolicy,
      setUnitsFromServer,
      refreshUnits,
      setAutoSyncFx,
      refreshFxRates,
      updateSingleUsdRate,
      enqueueOffline,
      syncNow,
      clearSyncedQueue,
      applyRealtimeRefresh,
      triggerPwaInstall,
      setSectionViewMode,
      completeLogin,
      refreshAuth,
      logoutUser,
      switchTenant,
      applyServerSettingsMap,
    ]
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
