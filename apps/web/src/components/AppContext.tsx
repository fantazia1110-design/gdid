'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { bravoFetch } from '@/lib/static-preview';
import {
  formatCurrency,
  formatNumber,
  isRtlLocale,
  t as translateKey,
  type LocaleCode,
  type NumeralStyle,
  type ThemePresetId,
} from '@bravo/core/client';
import {
  cacheApiResponse,
  cacheLicenseSnapshot,
  clearSyncedBrowserOps,
  enqueueBrowserOp,
  getOrCreateDeviceId,
  loadOfflineQueue,
  readCachedApiResponse,
  saveOfflineQueue,
  type BrowserOfflineOp,
} from '@/lib/offline-client';
import { getWorldTitle, isValidWorld, type IndustrialWorld } from '@/lib/worlds';
import {
  DEFAULT_NUM_FONT,
  DEFAULT_UI_FONT,
  getNumFontPreset,
  getUiFontPreset,
  isValidNumFont,
  isValidUiFont,
  type NumFontId,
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
  durationMs: 220,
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
  setLocale: (l: LocaleCode) => void;
  rtl: boolean;
  numeralStyle: NumeralStyle;
  setNumeralStyle: (s: NumeralStyle) => void;
  uiFont: UiFontId;
  setUiFont: (f: UiFontId) => void;
  numFont: NumFontId;
  setNumFont: (f: NumFontId) => void;
  sectionTheming: boolean;
  setSectionTheming: (enabled: boolean) => void;
  visual: VisualConfig;
  setVisual: React.Dispatch<React.SetStateAction<VisualConfig>>;
  updateVisualPolicy: (patch: Partial<VisualConfig>, titleAr: string, summary?: string) => void;
  setTheme: (preset: ThemePresetId) => void;
  tr: (key: string) => string;
  fmtNum: (v: string | number | null | undefined, decimals?: number) => string;
  fmtMoney: (v: string | number | null | undefined, currency?: string, decimals?: number) => string;
  isOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (v: boolean) => void;
  offlineQueue: BrowserOfflineOp[];
  enqueueOffline: (op: Omit<BrowserOfflineOp, 'operationId' | 'createdAtClient' | 'status' | 'retryCount'> & { operationId?: string }) => BrowserOfflineOp;
  syncNow: () => Promise<void>;
  clearSyncedQueue: () => void;
  syncing: boolean;
  viewModes: Record<string, 'table' | 'grid'>;
  setSectionViewMode: (section: string, mode: 'table' | 'grid') => void;
  toast: (message: string, kind?: ToastItem['kind']) => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  apiFetch: <T = unknown>(url: string, init?: RequestInit & { cacheKey?: string; skipWorldScope?: boolean }) => Promise<T>;
  downloadExport: (dataset: string, format: 'xls' | 'csv') => Promise<void>;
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
  const [numeralStyle, setNumeralStyleState] = useState<NumeralStyle>('western');
  const [uiFont, setUiFontState] = useState<UiFontId>(DEFAULT_UI_FONT);
  const [numFont, setNumFontState] = useState<NumFontId>(DEFAULT_NUM_FONT);
  const [sectionTheming, setSectionThemingState] = useState<boolean>(true);
  const [visual, setVisual] = useState<VisualConfig>(DEFAULT_VISUAL);
  const [browserOnline, setBrowserOnline] = useState(true);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<BrowserOfflineOp[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [viewModes, setViewModes] = useState<Record<string, 'table' | 'grid'>>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [tenantSwitchCounter, setTenantSwitchCounter] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption?: string } | null>(null);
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
    root.setAttribute('data-ui-font', uiFont);
    root.setAttribute('data-num-font', numFont);
  }, [activeWorld, activeSection, user, sectionTheming, locale, rtl, visual, uiFont, numFont]);

  // Universal 60fps pointer-tracking radial spotlight across ALL 17 pages
  useEffect(() => {
    if (!visual.glowEffects && !visual.hoverEffects) return;
    let rafId = 0;
    let pendingEvent: PointerEvent | null = null;
    const selector = '.bravo-card, .bravo-kpi-card, .bravo-tile-interactive, .bravo-table-shell';

    const flush = () => {
      rafId = 0;
      const e = pendingEvent;
      pendingEvent = null;
      if (!e || !(e.target instanceof Element)) return;
      let node: Element | null = e.target.closest(selector);
      let depth = 0;
      while (node && depth < 2) {
        const el = node as HTMLElement;
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        el.style.setProperty('--my', `${e.clientY - rect.top}px`);
        node = el.parentElement ? el.parentElement.closest(selector) : null;
        depth += 1;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pendingEvent = e;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      document.removeEventListener('pointermove', onPointerMove);
      if (rafId) cancelAnimationFrame(rafId);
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
    const savedNum = readSafeStorage('local', 'bravo_numerals') as NumeralStyle | null;
    if (savedNum === 'western' || savedNum === 'arabic_indic') setNumeralStyleState(savedNum);
    const savedUiFont = readSafeStorage('local', 'bravo_ui_font_v1');
    if (isValidUiFont(savedUiFont)) setUiFontState(savedUiFont);
    const savedNumFont = readSafeStorage('local', 'bravo_num_font_v1');
    if (isValidNumFont(savedNumFont)) setNumFontState(savedNumFont);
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

  const setLocale = useCallback((l: LocaleCode) => {
    setLocaleState(l);
    writeSafeStorage('local', 'bravo_locale', l);
    logCentralUiChange(`تغيير لغة الواجهة إلى (${l.toUpperCase()})`, 'locale', { locale: l });
  }, [logCentralUiChange]);

  const setNumeralStyle = useCallback((s: NumeralStyle) => {
    setNumeralStyleState(s);
    writeSafeStorage('local', 'bravo_numerals', s);
    logCentralUiChange(
      `تغيير نمط الأرقام إلى ${s === 'arabic_indic' ? 'الأرقام العربية الهندية' : 'الأرقام اللاتينية القياسية'}`,
      'numerals',
      { numeralStyle: s }
    );
  }, [logCentralUiChange]);

  const setSectionTheming = useCallback((enabled: boolean) => {
    setSectionThemingState(enabled);
    writeSafeStorage('local', 'bravo_section_theming_v1', enabled ? 'on' : 'off');
    logCentralUiChange(
      enabled ? 'تفعيل محرك ألوان وخلفيات الـ 17 قسمًا' : 'إيقاف ألوان الأقسام المخصصة',
      'section_theming',
      { sectionTheming: enabled }
    );
  }, [logCentralUiChange]);

  const setUiFont = useCallback((f: UiFontId) => {
    setUiFontState(f);
    writeSafeStorage('local', 'bravo_ui_font_v1', f);
    logCentralUiChange(`تحديث خط الواجهة إلى (${f})`, 'fonts.ui', { uiFont: f });
  }, [logCentralUiChange]);

  const setNumFont = useCallback((f: NumFontId) => {
    setNumFontState(f);
    writeSafeStorage('local', 'bravo_num_font_v1', f);
    logCentralUiChange(`تحديث خط الأرقام إلى (${f})`, 'fonts.num', { numFont: f });
  }, [logCentralUiChange]);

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
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, init?: RequestInit & { cacheKey?: string; skipWorldScope?: boolean }): Promise<T> => {
      const method = (init?.method || 'GET').toUpperCase();
      const currentWorld = init?.skipWorldScope ? null : activeWorldRef.current;
      const rawCacheKey = init?.cacheKey || (method === 'GET' ? url : undefined);
      const cacheKey = rawCacheKey && currentWorld ? `${currentWorld}:${rawCacheKey}` : rawCacheKey;

      if (!isOnline && method === 'GET' && cacheKey) {
        const cached = readCachedApiResponse<T>(cacheKey);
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
    [applyServerSettingsMap]
  );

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
    async (dataset: string, format: 'xls' | 'csv') => {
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
        a.download = `BRAVO_${dataset}${w ? `_${w}` : ''}_${user?.tenantSlug || 'report'}.${format}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Export failed', 'error');
      }
    },
    [toast, user?.tenantSlug]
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
    authTokenRef.current = null;
    activeWorldRef.current = null;
    writeSafeStorage('session', SESSION_TOKEN_STORAGE_KEY, null);
    writeSafeStorage('session', ACTIVE_WORLD_STORAGE_KEY, null);
    setActiveWorldState(null);
    setFocusDepartment('all');
    setUser(null);
    setLicense(null);
    setAvailableTenants([]);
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

  const tr = useCallback((key: string) => translateKey(locale, key), [locale]);
  const fmtNum = useCallback(
    (v: string | number | null | undefined, decimals = 2) => formatNumber(v, { decimals, numeralStyle, locale }),
    [numeralStyle, locale]
  );
  const fmtMoney = useCallback(
    (v: string | number | null | undefined, currency?: string, decimals = 2) =>
      formatCurrency(v, currency || user?.baseCurrency || 'EGP', { decimals, numeralStyle, locale }),
    [numeralStyle, locale, user?.baseCurrency]
  );

  return (
    <AppContext.Provider
      value={{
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
        setNumeralStyle,
        uiFont,
        setUiFont,
        numFont,
        setNumFont,
        sectionTheming,
        setSectionTheming,
        visual,
        setVisual,
        updateVisualPolicy,
        setTheme,
        tr,
        fmtNum,
        fmtMoney,
        isOnline,
        simulatedOffline,
        setSimulatedOffline,
        offlineQueue,
        enqueueOffline,
        syncNow,
        clearSyncedQueue,
        syncing,
        viewModes,
        setSectionViewMode,
        toast,
        toasts,
        dismissToast,
        apiFetch,
        downloadExport,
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
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
