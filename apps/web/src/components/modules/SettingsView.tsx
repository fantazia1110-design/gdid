'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import {
  LUXURY_THEMES,
  SETTINGS_ENGINES,
  WORLD_COUNTRIES,
  WORLD_CURRENCIES,
  convertViaUsd,
  formatNumber,
  formatDigits as coreFormatDigits,
  type ArabicDecimalSep,
  type ArabicPercentSign,
  type SettingItemSpec,
  type SettingsEngineId,
  type ThousandsSepMode,
  type UnitLabelDisplay,
} from '@bravo/core/client';
import { useApp, type NavSectionId, type SettingsTabId } from '../AppContext';
import { UnitsPackagingStudio } from './UnitsPackagingStudio';
import { NetworkHubPanel } from './NetworkHubPanel';
import { ConfirmDeleteModal, CurrencyBadge, DataTable, Modal, QuickEditModal, RowActionButtons, SectionFilterBar, SectionHeader, SegmentedTabs, StatusBadge, BravoSelect, matchesAnyField } from '../ui';
import { getCurrencyDef, getCurrencyName, getCurrencyRegion, getCurrencyShortLabel, getCurrencyVisual } from '@/lib/currency-meta';
import {
  DEFAULT_FONT_SCALE,
  FONT_SCALE_PRESETS,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  NUM_FONT_PRESETS,
  UI_FONT_PRESETS,
} from '@/lib/typography';
import { getSectionTheme } from '@/lib/section-themes';

export function SettingsView() {
  const {
    apiFetch,
    locale,
    visual,
    setTheme,
    setLocale,
    numeralStyle,
    effectiveNumeralStyle,
    setNumeralStyle,
    numeralPolicy,
    numeralFormatOpts,
    updateNumeralPolicy,
    resetNumeralPolicy,
    fmtDigits,
    units: globalUnits,
    setUnitsFromServer,
    setUnitLabelDisplay,
    uiFont,
    setUiFont,
    numFont,
    setNumFont,
    fontScale,
    setFontScale,
    textClarity,
    setTextClarity,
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
    settingsTabHint,
    clearSettingsTabHint,
    fmtMoney,
    fmtNum,
    user,
    sectionTheming,
    setSectionTheming,
    activeWorld,
    activeSection,
    setActiveSection,
    tr,
    applyServerSettingsMap,
    toast,
    tenantSwitchCounter,
  } = useApp();
  const [section, setSection] = useState<SettingsTabId>('engines');
  const [activeEngine, setActiveEngine] = useState<SettingsEngineId>('theme');

  const [specs, setSpecs] = useState<SettingItemSpec[]>([]);
  const [values, setValues] = useState<Record<string, { value: unknown; defaultValue: unknown; enabled: boolean; updatedBy: string; updatedAt: string }>>({});
  const [changelog, setChangelog] = useState<{ engine: string; setting_key: string; old_value_json: string; new_value_json: string; changed_by: string; changed_at: string }[]>([]);
  const [currencies, setCurrencies] = useState<{ code: string; name_ar: string; symbol: string; rate_to_base: string; is_base: boolean }[]>([]);
  const [units, setUnits] = useState<Record<string, unknown>[]>([]);

  const [usersData, setUsersData] = useState<{
    users: { id: string; email: string; full_name: string; role_code: string; is_active: boolean; last_login_at: string | null }[];
    roles: { code: string; name_ar: string }[];
    seatLimit: number;
    usedSeats: number;
  } | null>(null);
  const [backups, setBackups] = useState<{ id: string; label: string; trigger_type: string; file_path: string; size_bytes: number; sha256: string; status: string; created_by: string; created_at: string }[]>([]);
  const [auditLogs, setAuditLogs] = useState<{ id: string; user_email: string; module: string; action: string; entity_type: string; entity_id: string; created_at: string }[]>([]);

  const [userOpen, setUserOpen] = useState(false);
  const [editUser, setEditUser] = useState<{ id: string; full_name: string; email: string; role_code: string; is_active: boolean } | null>(null);
  const [delSettingTarget, setDelSettingTarget] = useState<{ kind: 'user' | 'backup'; id: string; name: string } | null>(null);
  const [uForm, setUForm] = useState({ fullName: '', email: '', password: '', roleCode: 'accountant' });
  const [usdEdits, setUsdEdits] = useState<Record<string, string>>({});
  const [fxHistory, setFxHistory] = useState<{ currency_code: string; rate_to_base: string; source: string; recorded_by: string; recorded_at: string }[]>([]);
  const [convAmt, setConvAmt] = useState('100');
  const [convFrom, setConvFrom] = useState('USD');
  const [convTo, setConvTo] = useState('EGP');
  const [fxQuery, setFxQuery] = useState('');
  const [fxRegion, setFxRegion] = useState('all');
  const [specQuery, setSpecQuery] = useState('');
  const [specScope, setSpecScope] = useState<'active' | 'all'>('active');

  const loadSettings = async () => {
    try {
      const res = await apiFetch<{
        specs: SettingItemSpec[];
        values: typeof values;
        changelog: typeof changelog;
        currencies: typeof currencies;
        fxHistory?: typeof fxHistory;
        units: typeof units;
      }>('/api/v1/settings');
      setSpecs(res.specs || []);
      setValues(res.values || {});
      setChangelog(res.changelog || []);
      setCurrencies(res.currencies || []);
      setFxHistory(res.fxHistory || []);
      setUnits(res.units || []);
      if (Array.isArray(res.units) && res.units.length > 0) setUnitsFromServer(res.units);
      if (res.values) applyServerSettingsMap(res.values);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const loadOthers = async () => {
    try {
      if (section === 'users') {
        const res = await apiFetch<typeof usersData>('/api/v1/users');
        setUsersData(res);
      } else if (section === 'backups') {
        const res = await apiFetch<{ backups: typeof backups }>('/api/v1/backups');
        setBackups(res.backups || []);
      } else if (section === 'audit') {
        const res = await apiFetch<{ logs: typeof auditLogs }>('/api/v1/media?kind=audit');
        setAuditLogs(res.logs || []);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  useEffect(() => {
    if (settingsTabHint && ['engines', 'users', 'backups', 'fx', 'units', 'audit'].includes(settingsTabHint)) {
      setSection(settingsTabHint);
      clearSettingsTabHint();
    }
  }, [settingsTabHint, clearSettingsTabHint]);

  useEffect(() => {
    void loadOthers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, tenantSwitchCounter]);

  const saveSetting = async (engine: SettingsEngineId, key: string, value: unknown, enabled = true) => {
    const fullKey = `${engine}.${key}`;
    const nextMap = {
      ...values,
      [fullKey]: {
        ...(values[fullKey] || { defaultValue: value, updatedBy: 'you', updatedAt: new Date().toISOString() }),
        value,
        enabled,
      },
    };
    setValues(nextMap);
    applyServerSettingsMap(nextMap);

    if (fullKey === 'localization.default_language' || fullKey === 'localization.language') {
      setLocale(String(value) as 'ar' | 'en' | 'fr', { skipServer: true });
    }
    if (fullKey === 'localization.numeral_style' || fullKey === 'localization.numeralStyle') {
      setNumeralStyle(String(value) as 'auto' | 'western' | 'arabic_indic', { skipServer: true });
    }
    if (fullKey === 'localization.arabicDecimalSep') {
      updateNumeralPolicy({ arabicDecimalSep: (enabled ? String(value) : 'momayyez') as ArabicDecimalSep }, undefined, { skipServer: true });
    }
    if (fullKey === 'localization.thousandsSep') {
      updateNumeralPolicy({ thousandsSep: (enabled ? String(value) : 'auto') as ThousandsSepMode }, undefined, { skipServer: true });
    }
    if (fullKey === 'localization.arabicPercentSign') {
      updateNumeralPolicy({ arabicPercentSign: (enabled ? String(value) : 'standard') as ArabicPercentSign }, undefined, { skipServer: true });
    }
    if (fullKey === 'localization.autoConvertDomDigits') {
      updateNumeralPolicy({ autoConvertDom: enabled && Boolean(value) }, undefined, { skipServer: true });
    }
    if (fullKey === 'localization.normalizeArabicInput') {
      updateNumeralPolicy({ normalizeArabicInput: enabled && Boolean(value) }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.moneyDecimalsMode') {
      updateNumeralPolicy({ moneyDecimalsMode: (enabled ? String(value) : 'auto') as 'auto' | 'fixed' }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.moneyDecimals') {
      updateNumeralPolicy({ moneyDecimals: enabled ? Number(value) : 2 }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.qtyDecimals') {
      updateNumeralPolicy({ qtyDecimals: enabled ? Number(value) : 2 }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.unitLabelDisplay') {
      setUnitLabelDisplay((enabled ? String(value) : 'auto') as UnitLabelDisplay, { skipServer: true });
    }
    if (fullKey === 'theme.uiFont' && enabled) {
      setUiFont(String(value) as typeof uiFont, { skipServer: true });
    }
    if (fullKey === 'theme.numFont' && enabled) {
      setNumFont(String(value) as typeof numFont, { skipServer: true });
    }
    if (fullKey === 'theme.fontScale' && enabled) {
      setFontScale(Number(value), { skipServer: true });
    }
    if (fullKey === 'theme.highContrastText') {
      setTextClarity(enabled && Boolean(value) ? 'high' : 'standard', { skipServer: true });
    }
    if (fullKey === 'currency_units.baseCurrency') setActiveCurrency(String(value));
    if (fullKey === 'currency_units.autoSyncFx') setAutoSyncFx(Boolean(value));
    if (fullKey === 'currency_units.showCurrencyChips') {
      updateCurrencyPolicy({ showChips: enabled && Boolean(value) }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.currencyGleamEnabled') {
      updateCurrencyPolicy({ gleamEnabled: enabled && Boolean(value) }, undefined, { skipServer: true });
    }
    if (fullKey === 'currency_units.currencyGleamSpeed') {
      updateCurrencyPolicy(
        { gleamSpeed: (enabled ? String(value) : 'balanced') as 'calm' | 'balanced' | 'lively' },
        undefined,
        { skipServer: true }
      );
    }
    if (fullKey === 'currency_units.currencyGleamIntensity') {
      updateCurrencyPolicy(
        { gleamIntensity: (enabled ? String(value) : 'rich') as 'soft' | 'rich' | 'brilliant' },
        undefined,
        { skipServer: true }
      );
    }
    if (fullKey === 'currency_units.currencyBadgeLanguage') {
      updateCurrencyPolicy(
        { badgeLanguage: (enabled ? String(value) : 'auto') as 'auto' | 'ar' | 'en' | 'fr' },
        undefined,
        { skipServer: true }
      );
    }

    try {
      await apiFetch('/api/v1/settings', {
        method: 'POST',
        body: JSON.stringify({ engine, key, value, enabled }),
      });
      toast(`تم حفظ الإعداد (${fullKey}) وتوثيقه في سجل التغييرات`, 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Save failed', 'error');
    }
  };

  const resetEngine = async (engine?: SettingsEngineId) => {
    try {
      await apiFetch('/api/v1/settings', { method: 'POST', body: JSON.stringify({ action: 'reset', engine }) });
      toast('تمت استعادة الإعدادات الافتراضية بنجاح', 'info');
      void loadSettings();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/users', { method: 'POST', body: JSON.stringify(uForm) });
      toast('تم إنشاء المستخدم وتخصيص مقعد مرخّص له!', 'success');
      setUserOpen(false);
      setUForm({ fullName: '', email: '', password: '', roleCode: 'accountant' });
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Seat limit reached or invalid input', 'error');
    }
  };

  const toggleUser = async (userId: string, activate: boolean) => {
    try {
      await apiFetch('/api/v1/users', { method: 'POST', body: JSON.stringify({ action: 'toggle_seat', userId, activate }) });
      toast(activate ? 'تم تفعيل الحساب واستهلاك مقعد' : 'تم تعطيل الحساب وتحرير المقعد', 'info');
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const createBackup = async () => {
    try {
      const res = await apiFetch<{ filePath: string }>('/api/v1/backups', {
        method: 'POST',
        body: JSON.stringify({ label: 'manual_admin_backup', triggerType: 'manual' }),
      });
      const fileName = res.filePath ? res.filePath.split(/[\\/]/).pop() : 'backup.bravo.enc';
      toast(`تم إنشاء نسخة مشفّرة AES-256-GCM: ${fileName}`, 'success');
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const verifyBackup = async (backupId: string) => {
    try {
      const res = await apiFetch<{ verified: boolean; sha256Match: boolean; aesGcmAuthenticated: boolean; tableCount: number }>('/api/v1/backups', {
        method: 'POST',
        body: JSON.stringify({ action: 'verify', backupId }),
      });
      toast(
        res.verified
          ? `النسخة سليمة 100%! فك التشفير AES-GCM + SHA-256 مطابق (${res.tableCount} جدول)`
          : 'تحذير: فشل التحقق من سلامة النسخة الاحتياطية!',
        res.verified ? 'success' : 'error'
      );
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Verify failed', 'error');
    }
  };

  const seatStats = usersData
    ? {
        seatLimit: usersData.seatLimit,
        usedSeats: usersData.usedSeats,
        remaining: Math.max(0, usersData.seatLimit - usersData.usedSeats),
      }
    : null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="الإعدادات"
        subtitle="المظهر، الأرقام، العملات، الوحدات، المستخدمون والنسخ الاحتياطي"
        icon={<Icon3D name="settings" className="h-7 w-7" />}
      />

      <SegmentedTabs
        layoutId="settings-main-tabs"
        value={section}
        onChange={(v) => setSection(v as typeof section)}
        options={[
          { id: 'engines', label: 'محركات الإعدادات (10)', icon: <Icon3D name="settings" className="h-4 w-4" glow={false} /> },
          { id: 'network', label: 'الشبكة والأوفلاين والتراخيص', icon: <Icon3D name="online" className="h-4 w-4" glow={false} /> },
          { id: 'users', label: 'المستخدمون والمقاعد وRBAC', icon: <Icon3D name="partners" className="h-4 w-4" glow={false} /> },
          { id: 'backups', label: 'النسخ الاحتياطي المشفر', icon: <Icon3D name="backup" className="h-4 w-4" glow={false} /> },
          { id: 'fx', label: 'العملات والدول', icon: <Icon3D name="globe" className="h-4 w-4" glow={false} /> },
          { id: 'units', label: `الوحدات والعبوات والكراتين (${globalUnits.length})`, icon: <Icon3D name="inventory" className="h-4 w-4" glow={false} /> },
          { id: 'audit', label: 'سجل التدقيق (Audit Log)', icon: <Icon3D name="history" className="h-4 w-4" glow={false} /> },
        ]}
      />

      {/* Zero-Cost Local-First Network, Real-Time SSE, Offline PWA & Ed25519 Licensing Hub */}
      {section === 'network' && <NetworkHubPanel />}

      {/* 10 Central Settings Engines */}
      {section === 'engines' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-1.5">
            {SETTINGS_ENGINES.map((eng) => (
              <button
                key={eng.id}
                type="button"
                onClick={() => setActiveEngine(eng.id)}
                className={`bravo-btn w-full text-start rounded-xl border px-3.5 py-2.5 text-xs font-bold flex items-center justify-between ${
                  activeEngine === eng.id ? 'bravo-btn-primary border-transparent' : ''
                }`}
                style={activeEngine === eng.id ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <span>{locale === 'ar' ? eng.nameAr : locale === 'fr' ? eng.nameFr : eng.nameEn}</span>
                <span className="font-num text-[10px] opacity-70">{specs.filter((s) => s.engine === eng.id).length}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => void resetEngine()}
              className="bravo-btn w-full rounded-xl border border-rose-500/35 text-rose-300 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 mt-2"
            >
              <Icon3D name="reset" size="sm" glow={false} /> استعادة كل الإعدادات الافتراضية
            </button>
          </div>

          <div className="lg:col-span-8 space-y-4">
            {activeEngine === 'theme' && (
              <>
                <div className="bravo-card rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold">
                        {locale === 'ar'
                          ? 'نظام الهوية اللونية المخصصة لكل قسم (17 قسمًا)'
                          : 'Dedicated Per-Section Color Engine (17 Modules)'}
                      </h3>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'ar'
                          ? 'يمنح كل قسم في القائمة الجانبية خلفية ليلية/نهارية مخصصة، وتدرج أزرار ورؤوس جداول ونوافذ وتوهج محيطي فريد — اضغط على أي قسم للانتقال والمعاينة فورًا.'
                          : 'Gives every sidebar module its own dark & light canvas, ambient glows, buttons, table headers, dropdowns, and modals — click any swatch to preview.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSectionTheming(!sectionTheming)}
                      className={`bravo-btn rounded-xl px-4 py-2 text-xs font-extrabold border ${
                        sectionTheming ? 'bravo-btn-primary' : 'bravo-btn-ghost'
                      }`}
                    >
                      {sectionTheming
                        ? locale === 'ar' ? 'مُفعّل (17 لونًا)' : 'Enabled (17 Colors)'
                        : locale === 'ar' ? 'مُعطّل (لون موحد)' : 'Disabled (Unified)'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
                    {(
                      [
                        ['dashboard', 'dashboard'],
                        ['formulations', 'formulations'],
                        ['costing', 'costing'],
                        ['inventory', 'inventory'],
                        ['manufacturing', 'manufacturing'],
                        ['qc', 'qc'],
                        ['purchasing', 'purchasing'],
                        ['sales', 'sales'],
                        ['pos', 'pos'],
                        ['partners', 'partners'],
                        ['accounting', 'accounting'],
                        ['reports', 'reports'],
                        ['courses', 'courses'],
                        ['control_plane', 'controlPlane'],
                        ['sync_center', 'syncCenter'],
                        ['update_center', 'updateCenter'],
                        ['settings', 'settings'],
                      ] as [NavSectionId, string][]
                    ).map(([sid, labelKey]) => {
                      const st = getSectionTheme(sid, activeWorld);
                      const isCur = sid === activeSection;
                      return (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => {
                            if (!sectionTheming) setSectionTheming(true);
                            setActiveSection(sid);
                          }}
                          className="rounded-xl border border-white/25 p-2.5 text-start text-white transition-transform hover:scale-[1.03] cursor-pointer relative overflow-hidden"
                          style={{
                            background: st.gradient,
                            boxShadow: isCur
                              ? `0 0 0 2px #ffffff, 0 10px 24px -10px ${st.glow}`
                              : `0 8px 18px -12px ${st.glow}, inset 0 1px 0 rgba(255,255,255,0.28)`,
                            opacity: sectionTheming ? 1 : 0.55,
                          }}
                        >
                          <div className="text-[11px] font-extrabold truncate leading-tight">{tr(labelKey)}</div>
                          <div className="text-[9.5px] font-semibold text-white/85 truncate mt-0.5">
                            {locale === 'ar' ? st.toneNameAr : st.toneNameEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {LUXURY_THEMES.map((th) => {
                  const active = visual.theme === th.id;
                  const [bgHex, accentHex, secHex] = th.previewSwatches;
                  const isLight = th.id === 'light_professional';
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => {
                        setTheme(th.id);
                        void saveSetting('theme', 'preset', th.id);
                      }}
                      className="bravo-card bravo-card-interactive p-3.5 text-start space-y-3 cursor-pointer transition-all"
                      style={{
                        borderColor: active ? 'var(--accent)' : undefined,
                        boxShadow: active
                          ? '0 0 0 1.5px var(--accent), 0 16px 36px -18px color-mix(in srgb, var(--accent) 60%, transparent)'
                          : undefined,
                      }}
                    >
                      {/* Realistic Mini App UI Wireframe Preview */}
                      <div
                        className="h-20 rounded-xl overflow-hidden border flex p-1.5 gap-1.5"
                        style={{
                          background: bgHex,
                          borderColor: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)',
                        }}
                      >
                        <div
                          className="w-6 rounded-lg p-1 flex flex-col gap-1"
                          style={{ background: isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.06)' }}
                        >
                          <span className="h-2 w-full rounded-sm" style={{ background: accentHex }} />
                          <span className="h-1 w-full rounded-full opacity-35" style={{ background: isLight ? '#0f172a' : '#fff' }} />
                          <span className="h-1 w-3/4 rounded-full opacity-25" style={{ background: isLight ? '#0f172a' : '#fff' }} />
                        </div>
                        <div className="flex-1 flex flex-col gap-1.5">
                          <div className="flex gap-1">
                            <span className="h-5 flex-1 rounded-md" style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.07)' }} />
                            <span className="h-5 flex-1 rounded-md" style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.07)' }} />
                          </div>
                          <div
                            className="flex-1 rounded-md p-1.5 flex items-end gap-1"
                            style={{ background: isLight ? '#fff' : 'rgba(255,255,255,0.05)' }}
                          >
                            <span className="h-2/5 flex-1 rounded-sm" style={{ background: accentHex, opacity: 0.45 }} />
                            <span className="h-3/4 flex-1 rounded-sm" style={{ background: accentHex }} />
                            <span className="h-3/5 flex-1 rounded-sm" style={{ background: secHex || accentHex, opacity: 0.7 }} />
                            <span className="h-full flex-1 rounded-sm" style={{ background: accentHex }} />
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-extrabold truncate">
                          {locale === 'ar' ? th.nameAr : locale === 'fr' ? th.nameFr : th.nameEn}
                        </div>
                        {active && <Icon3D name="toast_success" className="h-4 w-4" glow={false} />}
                      </div>
                    </button>
                  );
                })}
                </div>
              </>
            )}

            {activeEngine === 'theme' && (
              <div className="bravo-table-shell">
                <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-xl border"
                      style={{
                        background: 'color-mix(in srgb, var(--accent) 18%, var(--bg-elevated))',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--accent-bright)',
                      }}
                    >
                      <Icon3D name="type_font" size="sm" glow={false} />
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold">
                        {locale === 'ar' ? 'استوديو الخطوط والأرقام (معاينة فورية)' : 'Typography & Numerals Studio'}
                      </h3>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'ar'
                          ? 'اختر خط الواجهة العربية وخط الأرقام بشكل مستقل — يتطبق فورًا على كل الجداول والبطاقات'
                          : 'Pick Arabic UI font and tabular numeral font independently with live preview'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTextClarity(textClarity === 'high' ? 'standard' : 'high')}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer transition-all"
                      style={
                        textClarity === 'high'
                          ? { background: 'var(--accent)', borderColor: 'var(--accent-bright)', color: 'var(--accent-contrast)' }
                          : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                      }
                      title="رفع تباين ووضوح النصوص والجداول والحقول في الوضع الليلي والنهاري"
                    >
                      <span className={`h-2 w-2 rounded-full ${textClarity === 'high' ? 'bg-white' : 'bg-slate-400'}`} />
                      <span>{textClarity === 'high' ? 'وضوح النصوص: عالٍ ✓' : 'وضوح النصوص: قياسي'}</span>
                    </button>
                    <div
                      className="inline-flex items-center rounded-xl border p-1 text-xs font-extrabold"
                      style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                      data-numeral-raw="true"
                    >
                      <button
                        type="button"
                        onClick={() => setNumeralStyle('auto')}
                        className="rounded-lg border px-3 py-1 cursor-pointer transition-colors"
                        style={{
                          background: numeralStyle === 'auto' ? 'var(--accent)' : 'var(--bg-surface)',
                          borderColor: numeralStyle === 'auto' ? 'var(--accent-deep)' : 'var(--border-subtle)',
                          color: numeralStyle === 'auto' ? '#ffffff' : 'var(--text-primary)',
                        }}
                        title="يتحوّل تلقائيًا: عربي (١٢٣) عند اللغة العربية · إنجليزي (123) عند الإنجليزية والفرنسية"
                      >
                        تلقائي ({effectiveNumeralStyle === 'arabic_indic' ? '١٢٣' : '123'})
                      </button>
                      <button
                        type="button"
                        onClick={() => setNumeralStyle('western')}
                        className="rounded-lg border px-3 py-1 cursor-pointer transition-colors"
                        style={{
                          background: numeralStyle === 'western' ? 'var(--accent)' : 'var(--bg-surface)',
                          borderColor: numeralStyle === 'western' ? 'var(--accent-deep)' : 'var(--border-subtle)',
                          color: numeralStyle === 'western' ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        123 إنجليزي
                      </button>
                      <button
                        type="button"
                        onClick={() => setNumeralStyle('arabic_indic')}
                        className="rounded-lg border px-3 py-1 cursor-pointer transition-colors"
                        style={{
                          background: numeralStyle === 'arabic_indic' ? 'var(--accent)' : 'var(--bg-surface)',
                          borderColor: numeralStyle === 'arabic_indic' ? 'var(--accent-deep)' : 'var(--border-subtle)',
                          color: numeralStyle === 'arabic_indic' ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        ١٢٣ عربي
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-5 space-y-5">
                  {/* Live Sample Preview Strip */}
                  <div
                    className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
                  >
                    <div>
                      <div className="text-[10.5px] font-bold mb-1" style={{ color: 'var(--text-muted)' }}>
                        معاينة مباشرة للخط والحجم ({fontScale}%) والوضوح ({textClarity === 'high' ? 'عالٍ' : 'قياسي'}) · الأرقام ({numeralStyle === 'auto' ? 'تلقائي' : effectiveNumeralStyle === 'arabic_indic' ? 'عربي' : 'إنجليزي'})
                      </div>
                      <div className="text-[15px] font-extrabold">
                        ماء منزوع الأيونات (RO) · <span className="bravo-code-chip" dir="ltr">RM-WTR-01</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm font-extrabold">
                      <span>
                        <span className="font-num">{fmtNum(72.5, 2)}%</span>
                      </span>
                      <span>
                        <span className="font-num">{fmtNum(72500, 1)}</span>
                        <span className="bravo-unit-tag">جم</span>
                      </span>
                      <span style={{ color: 'var(--accent-bright)' }}>
                        {fmtMoney(2534.15)}
                      </span>
                    </div>
                  </div>

                  {/* Global Application Font Size Control (85% - 135%) */}
                  <div
                    className="rounded-xl border p-4 space-y-3"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-medium)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold">
                          {locale === 'ar' ? 'حجم خط البرنامج بالكامل (يشمل الجداول والبطاقات والقوائم)' : 'Global Font Size Scale (All 17 Modules)'}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {locale === 'ar'
                            ? 'تكبير أو تصغير فوري لكل النصوص والأرقام من 85% حتى 135% مع حفظ تلقائي'
                            : 'Smoothly scales all labels, tables, inputs, and headings from 85% to 135%'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFontScale(fontScale - 5)}
                          disabled={fontScale <= MIN_FONT_SCALE}
                          className="rounded-lg border px-2.5 py-1 text-xs font-extrabold cursor-pointer disabled:opacity-40 transition-colors hover:bg-[var(--surface-hover)]"
                          style={{ borderColor: 'var(--border-medium)', background: 'var(--bg-elevated)' }}
                          title="تصغير الخط 5%"
                        >
                          A−
                        </button>
                        <span
                          className="font-num min-w-[56px] text-center rounded-lg border px-2.5 py-1 text-xs font-black"
                          style={{
                            background: 'color-mix(in srgb, var(--accent) 18%, var(--bg-elevated))',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent-bright)',
                          }}
                        >
                          {fontScale}%
                        </span>
                        <button
                          type="button"
                          onClick={() => setFontScale(fontScale + 5)}
                          disabled={fontScale >= MAX_FONT_SCALE}
                          className="rounded-lg border px-2.5 py-1 text-xs font-extrabold cursor-pointer disabled:opacity-40 transition-colors hover:bg-[var(--surface-hover)]"
                          style={{ borderColor: 'var(--border-medium)', background: 'var(--bg-elevated)' }}
                          title="تكبير الخط 5%"
                        >
                          A+
                        </button>
                        {fontScale !== DEFAULT_FONT_SCALE && (
                          <button
                            type="button"
                            onClick={() => setFontScale(DEFAULT_FONT_SCALE)}
                            className="rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors hover:bg-[var(--surface-hover)]"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            {locale === 'ar' ? 'افتراضي 100%' : 'Reset'}
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="range"
                      min={MIN_FONT_SCALE}
                      max={MAX_FONT_SCALE}
                      step={5}
                      value={fontScale}
                      onChange={(e) => setFontScale(Number(e.target.value))}
                      aria-label="حجم خط البرنامج بالكامل"
                      className="w-full cursor-pointer"
                      style={{ accentColor: 'var(--accent)' }}
                    />

                    <div className="grid grid-cols-5 gap-2">
                      {FONT_SCALE_PRESETS.map((p) => {
                        const active = fontScale === p.value;
                        return (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => setFontScale(p.value)}
                            className="rounded-xl border px-2 py-2 text-center cursor-pointer transition-all"
                            style={
                              active
                                ? {
                                    background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)',
                                    borderColor: 'var(--accent-bright)',
                                    color: '#ffffff',
                                  }
                                : {
                                    background: 'var(--bg-elevated)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                  }
                            }
                          >
                            <div className="font-num text-xs font-black">{p.value}%</div>
                            <div className="text-[10px] font-bold opacity-90 truncate">
                              {locale === 'ar' ? p.labelAr : p.labelEn}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Arabic UI Font Grid (6 fonts) */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                      خط النظام والنصوص ({UI_FONT_PRESETS.length} خطوط)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {UI_FONT_PRESETS.map((fp) => {
                        const active = uiFont === fp.id;
                        return (
                          <button
                            key={fp.id}
                            type="button"
                            onClick={() => setUiFont(fp.id)}
                            className="text-start rounded-xl border-2 p-3.5 space-y-1.5 transition-colors cursor-pointer"
                            style={{
                              fontFamily: fp.cssFamily,
                              background: active ? 'var(--bg-elevated-2)' : 'var(--bg-surface)',
                              borderColor: active ? 'var(--accent)' : 'var(--border-medium)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                                {active && <Icon3D name="check" size="sm" glow={false} />}
                                {fp.nameAr}
                              </span>
                              <span
                                className="rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold"
                                style={{
                                  background: 'var(--surface-pill)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {fp.tagAr}
                              </span>
                            </div>
                            <div className="text-[12.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
                              {fp.sampleAr}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Numeral Font Grid (7 fonts) */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                      خط الأرقام والجداول المالية ({NUM_FONT_PRESETS.length} خطوط)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {NUM_FONT_PRESETS.map((np) => {
                        const active = numFont === np.id;
                        return (
                          <button
                            key={np.id}
                            type="button"
                            onClick={() => setNumFont(np.id)}
                            className="text-start rounded-xl border-2 p-3.5 space-y-1.5 transition-colors cursor-pointer"
                            style={{
                              background: active ? 'var(--bg-elevated-2)' : 'var(--bg-surface)',
                              borderColor: active ? 'var(--accent)' : 'var(--border-medium)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                                {active && <Icon3D name="check" size="sm" glow={false} />}
                                {np.nameAr}
                              </span>
                              <span className="text-[9.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                {np.tagAr}
                              </span>
                            </div>
                            <div
                              className="text-[14px] font-bold tracking-tight"
                              dir="ltr"
                              style={{
                                fontFamily: np.cssFamily,
                                letterSpacing: np.letterSpacing,
                                fontVariantNumeric: 'tabular-nums lining-nums',
                                color: active ? 'var(--accent-bright)' : 'var(--text-primary)',
                              }}
                            >
                              {`${fmtDigits('012345')} · ${fmtNum(72500, 1)}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Numeral & Arabic Numeral Formatting Studio — live app-wide */}
            {(activeEngine === 'theme' || activeEngine === 'localization' || activeEngine === 'currency_units') && (
              <div
                className="bravo-card p-5 space-y-4 text-xs"
                style={{
                  background:
                    'linear-gradient(135deg, color-mix(in srgb, var(--accent) 10%, var(--bg-surface)) 0%, var(--bg-surface) 70%, color-mix(in srgb, #0284c7 8%, var(--bg-surface)) 100%)',
                  borderColor: 'color-mix(in srgb, var(--accent) 30%, var(--border-subtle))',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <h3 className="text-sm font-black flex items-center gap-2">
                      <Icon3D name="sparkles" size="sm" glow={false} />
                      <span>استوديو شكل الأرقام والأرقام العربية والخانات العشرية</span>
                    </h3>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      تحكم كامل في شكل الأرقام العربية والإنجليزية، الفاصلة العشرية، فاصل الآلاف، علامة النسبة، ودقة الكسور — يسري فورًا وتلقائيًا على كل شاشة وجدول وأي سجل جديد.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSection('units')}
                      className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold"
                    >
                      إدارة الوحدات والعبوات والكراتين ({globalUnits.length}) ←
                    </button>
                    <button
                      type="button"
                      onClick={resetNumeralPolicy}
                      className="bravo-btn bravo-btn-ghost rounded-xl px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Icon3D name="reset" size="xs" glow={false} /> استعادة الافتراضي
                    </button>
                  </div>
                </div>

                {/* Row 1: Numeral System Mode */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5" data-numeral-raw="1">
                    <label className="text-[11px] font-extrabold block" style={{ color: 'var(--text-secondary)' }}>
                      ١. نظام الأرقام العام
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'auto', title: 'تلقائي ذكي', sample: 'ع: ١٢٣ / EN: 123' },
                          { id: 'arabic_indic', title: 'عربي مشرقي', sample: '٠١٢٣٤٥٦٧٨٩' },
                          { id: 'western', title: 'إنجليزي قياسي', sample: '0123456789' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setNumeralStyle(m.id)}
                          className={`rounded-xl border p-2.5 text-center cursor-pointer transition-all ${
                            numeralStyle === m.id ? 'bravo-btn-primary border-transparent' : ''
                          }`}
                          style={
                            numeralStyle === m.id
                              ? undefined
                              : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                          }
                        >
                          <div className="font-extrabold text-[11px]">{m.title}</div>
                          <div className="font-num text-[10.5px] opacity-85 mt-0.5">{m.sample}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Arabic Decimal Separator */}
                  <div className="space-y-1.5" data-numeral-raw="1">
                    <label className="text-[11px] font-extrabold block" style={{ color: 'var(--text-secondary)' }}>
                      ٢. الفاصلة العشرية للأرقام العربية
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'momayyez', title: 'مميز عربي (٫)', sample: '٢٤٩٫٧٥' },
                          { id: 'dot', title: 'نقطة قياسية (.)', sample: '٢٤٩.٧٥' },
                          { id: 'comma', title: 'فاصلة (,)', sample: '٢٤٩,٧٥' },
                        ] as const
                      ).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            updateNumeralPolicy(
                              { arabicDecimalSep: d.id },
                              `تغيير الفاصلة العشرية للأرقام العربية إلى (${d.title})`
                            )
                          }
                          className={`rounded-xl border p-2.5 text-center cursor-pointer transition-all ${
                            numeralPolicy.arabicDecimalSep === d.id ? 'bravo-btn-primary border-transparent' : ''
                          }`}
                          style={
                            numeralPolicy.arabicDecimalSep === d.id
                              ? undefined
                              : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                          }
                        >
                          <div className="font-extrabold text-[11px]">{d.title}</div>
                          <div className="font-num text-[11px] opacity-90 mt-0.5">{d.sample}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Row 2: Thousands Separator + Percent Sign */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                  <div className="lg:col-span-8 space-y-1.5" data-numeral-raw="1">
                    <label className="text-[11px] font-extrabold block" style={{ color: 'var(--text-secondary)' }}>
                      ٣. فاصل الآلاف (Grouping)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'تلقائي (٬ / ,)', sample: effectiveNumeralStyle === 'arabic_indic' ? '١٢٬٤٥٠' : '12,450' },
                          { id: 'arabic_comma', label: 'عربي (٬)', sample: '١٢٬٤٥٠' },
                          { id: 'comma', label: 'لاتيني (,)', sample: '١٢,٤٥٠' },
                          { id: 'space', label: 'مسافة رفيعة', sample: '١٢\u202F٤٥٠' },
                          { id: 'none', label: 'بدون فاصل', sample: '١٢٤٥٠' },
                        ] as const
                      ).map((th) => (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() =>
                            updateNumeralPolicy(
                              { thousandsSep: th.id },
                              `تغيير فاصل الآلاف إلى (${th.label})`
                            )
                          }
                          className={`rounded-xl border px-3 py-1.5 text-[10.5px] font-extrabold cursor-pointer ${
                            numeralPolicy.thousandsSep === th.id ? 'bravo-btn-primary border-transparent' : ''
                          }`}
                          style={
                            numeralPolicy.thousandsSep === th.id
                              ? undefined
                              : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                          }
                        >
                          {th.label} <span className="font-num opacity-80 ms-1">({th.sample})</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-4 space-y-1.5" data-numeral-raw="1">
                    <label className="text-[11px] font-extrabold block" style={{ color: 'var(--text-secondary)' }}>
                      ٤. علامة النسبة المئوية
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'standard', label: 'قياسية % (١٤%)' },
                          { id: 'arabic', label: 'عربية ٪ (١٤٪)' },
                        ] as const
                      ).map((pc) => (
                        <button
                          key={pc.id}
                          type="button"
                          onClick={() =>
                            updateNumeralPolicy(
                              { arabicPercentSign: pc.id },
                              `تغيير رمز النسبة المئوية إلى (${pc.label})`
                            )
                          }
                          className={`rounded-xl border px-2.5 py-2 text-[10.5px] font-extrabold cursor-pointer ${
                            numeralPolicy.arabicPercentSign === pc.id ? 'bravo-btn-primary border-transparent' : ''
                          }`}
                          style={
                            numeralPolicy.arabicPercentSign === pc.id
                              ? undefined
                              : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }
                          }
                        >
                          {pc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Row 3: Decimal Precision + Automation Switches */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-extrabold">٥. دقة المبالغ والأسعار</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateNumeralPolicy({ moneyDecimalsMode: 'auto' }, 'تعيين عشرية المبالغ تلقائيًا حسب العملة')}
                          className={`rounded-lg px-2 py-1 text-[10px] font-extrabold border cursor-pointer ${
                            numeralPolicy.moneyDecimalsMode === 'auto' ? 'bravo-btn-primary border-transparent' : ''
                          }`}
                          style={numeralPolicy.moneyDecimalsMode === 'auto' ? undefined : { borderColor: 'var(--border-subtle)' }}
                        >
                          تلقائي حسب العملة
                        </button>
                        {[0, 1, 2, 3, 4].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() =>
                              updateNumeralPolicy(
                                { moneyDecimalsMode: 'fixed', moneyDecimals: d },
                                `تثبيت الخانات العشرية للمبالغ على ${d}`
                              )
                            }
                            className={`rounded-lg px-2 py-1 text-[10px] font-num font-extrabold border cursor-pointer ${
                              numeralPolicy.moneyDecimalsMode === 'fixed' && numeralPolicy.moneyDecimals === d
                                ? 'bravo-btn-primary border-transparent'
                                : ''
                            }`}
                            style={
                              numeralPolicy.moneyDecimalsMode === 'fixed' && numeralPolicy.moneyDecimals === d
                                ? undefined
                                : { borderColor: 'var(--border-subtle)' }
                            }
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span className="text-[11px] font-extrabold">٦. دقة الكميات والأوزان الافتراضية</span>
                      <div className="flex items-center gap-1">
                        {[0, 1, 2, 3, 4].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() =>
                              updateNumeralPolicy(
                                { qtyDecimals: d },
                                `تغيير الخانات العشرية للكميات إلى ${d}`
                              )
                            }
                            className={`rounded-lg px-2.5 py-1 text-[10px] font-num font-extrabold border cursor-pointer ${
                              numeralPolicy.qtyDecimals === d ? 'bravo-btn-primary border-transparent' : ''
                            }`}
                            style={numeralPolicy.qtyDecimals === d ? undefined : { borderColor: 'var(--border-subtle)' }}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border p-3 space-y-2.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-[11px]">تحويل تلقائي شامل لكل نصوص الواجهة</div>
                        <div className="text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                          يطبق شكل الأرقام على كل جدول ومخطط وبطاقة وأي عنصر جديد (مع حماية الأكواد والروابط)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateNumeralPolicy({ autoConvertDom: !numeralPolicy.autoConvertDom })}
                        className={`w-11 h-6 rounded-full transition relative shrink-0 cursor-pointer ${
                          numeralPolicy.autoConvertDom ? 'bg-emerald-500' : 'bg-slate-600'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                            numeralPolicy.autoConvertDom ? 'end-0.5' : 'start-0.5'
                          }`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div>
                        <div className="font-extrabold text-[11px]">تطبيع الأرقام العربية داخل حقول الإدخال</div>
                        <div className="text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                          يقبل كتابة ولصق ٠-٩ و ٫ داخل كل حقول الأرقام والأسعار والحاسبات تلقائيًا
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateNumeralPolicy({ normalizeArabicInput: !numeralPolicy.normalizeArabicInput })}
                        className={`w-11 h-6 rounded-full transition relative shrink-0 cursor-pointer ${
                          numeralPolicy.normalizeArabicInput ? 'bg-emerald-500' : 'bg-slate-600'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                            numeralPolicy.normalizeArabicInput ? 'end-0.5' : 'start-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Preview Strip */}
                <div
                  className="rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  style={{ background: 'var(--bg-base)', borderColor: 'color-mix(in srgb, var(--accent) 32%, var(--border-subtle))' }}
                  data-numeral-raw="1"
                >
                  <span className="text-[10.5px] font-black text-amber-400">معاينة حية:</span>
                  <div className="flex flex-wrap items-center gap-4 font-num text-xs font-extrabold">
                    <span>مبلغ: {fmtMoney(12450.75, activeCurrency)}</span>
                    <span>
                      كمية:{' '}
                      {formatNumber(1250.5, {
                        decimals: numeralPolicy.qtyDecimals,
                        numeralStyle: effectiveNumeralStyle,
                        locale,
                        ...numeralFormatOpts,
                      })}{' '}
                      كجم
                    </span>
                    <span>
                      ضريبة:{' '}
                      {coreFormatDigits('14%', effectiveNumeralStyle, locale, numeralFormatOpts)}
                    </span>
                    <span>
                      تاريخ:{' '}
                      {coreFormatDigits('2027-04-15', effectiveNumeralStyle, locale, numeralFormatOpts)}
                    </span>
                    <span className="text-[10.5px] opacity-75" dir="ltr">
                      كود محمي: WH-DET-01 · RM-WTR-01
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="bravo-card p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="text-sm font-extrabold">
                  {SETTINGS_ENGINES.find((c) => c.id === activeEngine)?.nameAr}
                </h3>
                <button type="button" onClick={() => void resetEngine(activeEngine)} className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-[11px] font-extrabold cursor-pointer">
                  إعادة ضبط المحرك
                </button>
              </div>
              <SectionFilterBar
                query={specQuery}
                onQueryChange={setSpecQuery}
                placeholder="ابحث في الإعدادات (الاسم العربي، الإنجليزي، أو المفتاح)..."
                totalCount={(specScope === 'all' || specQuery.trim() ? specs : specs.filter((s) => s.engine === activeEngine)).length}
                filteredCount={
                  specs
                    .filter((s) => (specScope === 'all' || specQuery.trim() ? true : s.engine === activeEngine))
                    .filter((s) => matchesAnyField([s.labelAr, s.labelEn, s.key, s.engine, `${s.engine}.${s.key}`], specQuery))
                    .length
                }
                countLabel="إعداد"
                filters={[
                  {
                    id: 'spec-scope',
                    label: 'نطاق البحث',
                    value: specScope,
                    onChange: (v) => setSpecScope(v as 'active' | 'all'),
                    options: [
                      { value: 'active', label: 'المحرك الحالي فقط' },
                      { value: 'all', label: 'كل المحركات (10)' },
                    ],
                  },
                ]}
              />
              {specs
                .filter((s) => (specScope === 'all' || specQuery.trim() ? true : s.engine === activeEngine))
                .filter((s) => matchesAnyField([s.labelAr, s.labelEn, s.key, s.engine, `${s.engine}.${s.key}`], specQuery))
                .map((s) => {
                  const fullKey = `${s.engine}.${s.key}`;
                  const entry = values[fullKey];
                  const val = entry ? entry.value : s.defaultValue;
                  return (
                    <div key={fullKey} className="flex flex-wrap items-center justify-between gap-3 py-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div>
                        <div className="font-bold">{locale === 'ar' ? s.labelAr : s.labelEn}</div>
                        <div className="font-num text-[10px] opacity-55">
                          {fullKey} · الافتراضي: {String(s.defaultValue)}
                        </div>
                      </div>
                      {s.type === 'boolean' ? (
                        <button
                          type="button"
                          onClick={() => void saveSetting(s.engine, s.key, !val)}
                          className={`w-12 h-6 rounded-full transition relative ${val ? 'bg-emerald-500' : 'bg-slate-600'}`}
                        >
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${val ? 'end-0.5' : 'start-0.5'}`} />
                        </button>
                      ) : s.type === 'select' && s.options ? (
                        <BravoSelect
                          value={String(val)}
                          onChange={(e) => void saveSetting(s.engine, s.key, e.target.value)}
                          className="bravo-input px-3 py-1.5 text-xs font-bold"
                          rawNumerals={['numeralStyle', 'arabicDecimalSep', 'thousandsSep', 'arabicPercentSign'].includes(s.key)}
                        >
                          {s.options.map((o) => (
                            <option key={o.value} value={o.value}>
                              {locale === 'ar' ? o.labelAr : locale === 'fr' ? (o.labelFr ?? o.labelEn) : o.labelEn}
                            </option>
                          ))}
                        </BravoSelect>
                      ) : s.type === 'color' ? (
                        <input
                          type="color"
                          value={String(val)}
                          onChange={(e) => void saveSetting(s.engine, s.key, e.target.value)}
                          className="h-8 w-12 rounded-lg cursor-pointer bg-transparent border border-white/20"
                        />
                      ) : (
                        <input
                          type={s.type === 'number' ? 'number' : 'text'}
                          min={s.min}
                          max={s.max}
                          defaultValue={String(val)}
                          onBlur={(e) => void saveSetting(s.engine, s.key, s.type === 'number' ? Number(e.target.value) : e.target.value)}
                          className="bravo-input font-num w-32 px-2.5 py-1.5 text-end"
                        />
                      )}
                    </div>
                  );
                })}
            </div>

            {changelog.length > 0 && (
              <div className="bravo-card p-4 space-y-1.5 text-[11px]">
                <h4 className="font-extrabold text-xs mb-2">سجل تغييرات الإعدادات (Changelog)</h4>
                {changelog.slice(0, 8).map((c, i) => (
                  <div key={i} className="flex justify-between px-2 py-1 rounded" style={{ background: 'var(--bg-elevated)' }}>
                    <span>
                      <strong className="font-num">{c.engine}.{c.setting_key}</strong>: {c.old_value_json} → <span className="text-amber-300">{c.new_value_json}</span>
                    </span>
                    <span className="opacity-60">{c.changed_by}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Users, RBAC & Hard Seat Cap */}
      {section === 'users' && usersData && (
        <div className="space-y-4">
          <div className="bravo-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <Icon3D name="shield" className="h-6 w-6" />
              <div>
                <div className="font-extrabold">حماية المقاعد المدفوعة (Hard Seat Cap)</div>
                {seatStats && (
                  <div style={{ color: 'var(--text-muted)' }}>
                    مستخدم: <strong className="font-num text-white">{seatStats.usedSeats}</strong> من أصل <strong className="font-num text-amber-400">{seatStats.seatLimit}</strong> مقعد (متبقي: {seatStats.remaining})
                  </div>
                )}
              </div>
            </div>
            <button type="button" onClick={() => setUserOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="plus" size="sm" glow={false} /> مستخدم جديد
            </button>
          </div>
          <DataTable
            rows={usersData.users}
            columns={[
              { key: 'n', header: 'الاسم', render: (r) => <span className="font-bold">{r.full_name}</span> },
              { key: 'e', header: 'البريد', render: (r) => <span className="font-num text-xs">{r.email}</span> },
              {
                key: 'r',
                header: 'الدور (RBAC)',
                render: (r) => (
                  <span
                    className="rounded-md border px-2 py-0.5 text-[11px] font-bold"
                    style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    {r.role_code}
                  </span>
                ),
              },
              { key: 's', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'suspended'} label={r.is_active ? 'نشط (يستهلك مقعد)' : 'معطّل (محرّر)'} /> },
              {
                key: 'a', header: 'إجراء', align: 'center',
                render: (r) => (
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <button type="button" onClick={() => void toggleUser(r.id, !r.is_active)} className="bravo-btn rounded-lg border px-2 py-1 text-[10.5px] font-bold" style={{ borderColor: 'var(--border-subtle)' }}>
                      {r.is_active ? 'تعطيل' : 'تفعيل'}
                    </button>
                    <RowActionButtons
                      size="xs"
                      onEdit={() => setEditUser(r)}
                      onDelete={() => setDelSettingTarget({ kind: 'user', id: r.id, name: `${r.full_name} (${r.email})` })}
                    />
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Encrypted Backups */}
      {section === 'backups' && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>نسخة مستقلة لكل شركة مشفّرة بـ AES-256-GCM مع تحقق سلامة SHA-256 — تُؤخذ تلقائيًا قبل أي Migration.</p>
            <button type="button" onClick={() => void createBackup()} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="backup" className="h-4 w-4" /> إنشاء نسخة مشفرة الآن
            </button>
          </div>
          <DataTable
            rows={backups}
            columns={[
              { key: 'f', header: 'الملف المشفر (.enc)', render: (r) => <span className="font-num font-bold text-xs">{String(r.file_path || '').split(/[\\/]/).pop()}</span> },
              { key: 'sz', header: 'الحجم', align: 'end', render: (r) => <span className="font-num">{(Number(r.size_bytes || 0) / 1024).toFixed(1)} KB</span> },
              { key: 'sh', header: 'SHA-256', render: (r) => <span className="font-num text-[10px] opacity-65">{String(r.sha256 || '').slice(0, 20)}…</span> },
              { key: 'rs', header: 'الوصف / السبب', render: (r) => r.label || r.trigger_type || 'manual' },
              { key: 'v', header: 'التحقق', align: 'center', render: (r) => r.status === 'verified' ? <span className="text-emerald-400 font-bold text-xs inline-flex items-center gap-1"><Icon3D name="toast_success" className="h-3.5 w-3.5" glow={false} /> موثّقة</span> : <StatusBadge status={r.status || 'pending'} /> },
              {
                key: 'a', header: 'إجراءات', align: 'center',
                render: (r) => {
                  const isProtected = r.id === '4212b003-d655-4faf-96f2-c9b471a7fa82' || String(r.file_path || '').includes('1796609483908-4212b0');
                  return (
                    <div className="inline-flex items-center justify-center gap-1.5">
                      <button type="button" onClick={() => void verifyBackup(r.id)} className="bravo-btn rounded-lg border border-emerald-500/40 text-emerald-300 px-2 py-1 text-[10.5px] font-bold">
                        تحقق
                      </button>
                      {!isProtected && (
                        <RowActionButtons
                          size="xs"
                          onDelete={() => setDelSettingTarget({ kind: 'backup', id: r.id, name: String(r.file_path || '').split(/[\\/]/).pop() || r.id })}
                        />
                      )}
                    </div>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {/* FX, Units & Countries — USD-Anchored Gleaming Currency Studio */}
      {section === 'fx' && (
        <div className="space-y-4 text-xs">
          {/* Top Gleaming USD Anchor Hero Bar */}
          <div
            className="bravo-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border"
            style={{
              background:
                'linear-gradient(135deg, color-mix(in srgb, #10b981 18%, var(--bg-surface)) 0%, var(--bg-surface) 55%, color-mix(in srgb, var(--accent) 16%, var(--bg-surface)) 100%)',
              borderColor: 'rgba(110, 231, 183, 0.35)',
            }}
          >
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CurrencyBadge code="USD" size="md" gleam live locale={currencyDisplayLocale} />
                <span className="text-sm font-black">
                  <Icon3D name="sparkles" size="sm" glow={false} className="inline me-1" />
                  {locale === 'ar'
                    ? 'محرك العملات المربوط بالدولار الأمريكي'
                    : locale === 'fr'
                      ? 'Moteur de devises indexé sur le dollar américain'
                      : 'USD-Anchored Currency Engine'}
                </span>
              </div>
              <p className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                {locale === 'ar'
                  ? 'كل أسعار الصرف مترابطة تلقائيًا بسعر الدولار — اختيار أي عملة يحوّل كل الأسعار والفواتير والبطاقات والتقارير في البرنامج كله فورًا.'
                  : locale === 'fr'
                    ? 'Tous les taux de change sont liés automatiquement au dollar américain — changer de devise convertit instantanément tous les prix, factures et rapports.'
                    : 'All exchange rates stay anchored to the US Dollar — switching currency instantly converts every price, invoice, card, and report across the platform.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                <span style={{ color: 'var(--text-muted)' }}>
                  {locale === 'ar' ? 'العملة النشطة حاليًا:' : locale === 'fr' ? 'Devise active :' : 'Active currency:'}
                </span>
                <CurrencyBadge
                  code={activeCurrency}
                  size="sm"
                  gleam
                  showName
                  usdRate={activeCurrency === 'USD' ? 1 : usdRates[activeCurrency] || 1}
                  locale={currencyDisplayLocale}
                />
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${fxMeta.isLive ? 'text-white shadow-xs' : ''}`}
                  style={{
                    background: fxMeta.isLive ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' : 'var(--surface-pill)',
                    borderColor: fxMeta.isLive ? '#34d399' : 'var(--border-subtle)',
                    ...(fxMeta.isLive ? {} : { color: 'var(--text-secondary)' }),
                  }}
                >
                  {fxMeta.isLive
                    ? locale === 'ar'
                      ? `حي · ${fxMeta.source}`
                      : locale === 'fr'
                        ? `En direct · ${fxMeta.source}`
                        : `Live · ${fxMeta.source}`
                    : fxMeta.source === 'manual_usd_peg'
                      ? locale === 'ar'
                        ? 'تحديث يدوي مربوط بالدولار'
                        : locale === 'fr'
                          ? 'Mise à jour manuelle · référence dollar'
                          : 'Manual USD-pegged rates'
                      : locale === 'ar'
                        ? 'مرجع الدولار المحفوظ'
                        : locale === 'fr'
                          ? 'Taux de référence enregistrés'
                          : 'Saved USD-pegged rates'}
                  {fxMeta.updatedAt ? ` · ${fxMeta.updatedAt.slice(0, 16).replace('T', ' ')}` : ''}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAutoSyncFx(!fxMeta.autoSync)}
                className="bravo-btn inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-extrabold cursor-pointer transition-all"
                style={
                  fxMeta.autoSync
                    ? {
                        background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                        borderColor: '#065f46',
                        color: '#ffffff',
                      }
                    : {
                        background: 'var(--bg-elevated-2)',
                        borderColor: 'var(--border-medium)',
                        color: 'var(--text-primary)',
                      }
                }
              >
                <span className={fxMeta.autoSync ? 'bravo-currency-live-dot' : 'h-2 w-2 rounded-full bg-slate-400'} />
                <span>
                  {locale === 'ar'
                    ? `تحديث تلقائي: ${fxMeta.autoSync ? 'مُفعّل ✓' : 'موقوف'}`
                    : locale === 'fr'
                      ? `Synchro auto : ${fxMeta.autoSync ? 'active ✓' : 'inactive'}`
                      : `Auto-sync: ${fxMeta.autoSync ? 'ON ✓' : 'OFF'}`}
                </span>
              </button>
              <button
                type="button"
                disabled={fxSyncing}
                onClick={async () => {
                  await refreshFxRates();
                  await loadSettings();
                }}
                className="bravo-currency-badge bravo-currency-gleam inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #047857 55%, #064e3b 100%)',
                  borderColor: 'rgba(110, 231, 183, 0.78)',
                  ['--curr-glow' as string]: 'rgba(16, 185, 129, 0.56)',
                }}
              >
                <Icon3D name="refresh" size="sm" glow={false} className={`relative z-10 ${fxSyncing ? 'animate-spin' : ''}`} />
                <span className="relative z-10">
                  {fxSyncing
                    ? locale === 'ar'
                      ? 'جارٍ التحديث من الدولار...'
                      : locale === 'fr'
                        ? 'Actualisation en cours...'
                        : 'Syncing USD rates...'
                    : locale === 'ar'
                      ? 'تحديث تلقائي للأسعار الآن'
                      : locale === 'fr'
                        ? 'Actualiser les taux maintenant'
                        : 'Sync live rates now'}
                </span>
              </button>
            </div>
          </div>

          {/* Central Currency Badge & Gleam Control Studio */}
          <div className="bravo-card p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 font-extrabold text-xs">
                  <Icon3D name="sparkles" size="sm" glow={false} />
                  <span>
                    {locale === 'ar'
                      ? 'التحكم المركزي في شكل ولمعان ولغة شارات العملات'
                      : locale === 'fr'
                        ? 'Contrôle central des badges, reflets et langue des devises'
                        : 'Central Currency Badge, Gleam & Language Controls'}
                  </span>
                </div>
                <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {locale === 'ar'
                    ? 'تُطبَّق فوريًا على كل الأسعار وحقول الإدخال في الـ 17 وحدة وتُحفظ وتُوثَّق في النظام المركزي'
                    : locale === 'fr'
                      ? 'Appliqué instantanément aux 17 modules et journalisé dans le système central'
                      : 'Applies instantly across all 17 modules and persists to the Central Control System'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="rounded-xl border px-3 py-1.5 inline-flex items-center gap-2 text-sm font-black"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
                >
                  <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    {locale === 'ar' ? 'معاينة حية:' : locale === 'fr' ? 'Aperçu :' : 'Live:'}
                  </span>
                  {fmtMoney(196756)}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetCurrencyPolicy();
                    toast(locale === 'ar' ? 'تمت استعادة إعدادات شارة العملة الافتراضية' : locale === 'fr' ? 'Paramètres des badges réinitialisés' : 'Currency badge defaults restored', 'info');
                  }}
                  className="bravo-btn bravo-btn-ghost rounded-xl px-2.5 py-1.5 text-[10.5px] font-extrabold inline-flex items-center gap-1"
                >
                  <Icon3D name="reset" size="xs" glow={false} />
                  <span>{locale === 'ar' ? 'افتراضي' : locale === 'fr' ? 'Défaut' : 'Reset'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {/* Toggle: Show Chips Everywhere */}
              <button
                type="button"
                onClick={() =>
                  updateCurrencyPolicy(
                    { showChips: !currencyPolicy.showChips },
                    !currencyPolicy.showChips ? 'تفعيل شارة العملة بجانب كل الأسعار' : 'تحويل شارة العملة إلى نص عادي'
                  )
                }
                className="rounded-xl border p-3 text-start flex items-center justify-between gap-2 cursor-pointer transition-colors"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: currencyPolicy.showChips ? 'rgba(52,211,153,0.48)' : 'var(--border-subtle)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold">
                    {locale === 'ar' ? 'شارة بجانب كل سعر' : locale === 'fr' ? 'Badge sur chaque prix' : 'Inline price chips'}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {currencyPolicy.showChips
                      ? locale === 'ar' ? 'مفعّلة في كل البرنامج' : locale === 'fr' ? 'Actif partout' : 'Shown everywhere'
                      : locale === 'ar' ? 'نص عادي بدون كبسولة' : locale === 'fr' ? 'Texte simple' : 'Plain text mode'}
                  </div>
                </div>
                <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${currencyPolicy.showChips ? 'bg-emerald-600 justify-end' : 'bg-slate-600 justify-start'}`}>
                  <span className="h-4 w-4 rounded-full bg-white shadow" />
                </span>
              </button>

              {/* Toggle: Animated Gleam */}
              <button
                type="button"
                onClick={() =>
                  updateCurrencyPolicy(
                    { gleamEnabled: !currencyPolicy.gleamEnabled },
                    !currencyPolicy.gleamEnabled ? 'تفعيل اللمعان المتحرك لشارات العملات' : 'تحويل لمعان شارات العملات إلى ثابت'
                  )
                }
                className="rounded-xl border p-3 text-start flex items-center justify-between gap-2 cursor-pointer transition-colors"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: currencyPolicy.gleamEnabled ? 'rgba(251,191,36,0.52)' : 'var(--border-subtle)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold">
                    {locale === 'ar' ? 'اللمعان المعدني المتحرّك' : locale === 'fr' ? 'Reflet métallique animé' : 'Animated gleam'}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {currencyPolicy.gleamEnabled
                      ? locale === 'ar' ? 'انسياب ناعم بدون رعشة' : locale === 'fr' ? 'Fluide sans scintillement' : 'Smooth flicker-free'
                      : locale === 'ar' ? 'بريق زجاجي ثابت' : locale === 'fr' ? 'Brillance fixe' : 'Static metallic gloss'}
                  </div>
                </div>
                <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${currencyPolicy.gleamEnabled ? 'bg-amber-600 justify-end' : 'bg-slate-600 justify-start'}`}>
                  <span className="h-4 w-4 rounded-full bg-white shadow" />
                </span>
              </button>

              {/* Speed selector */}
              <div className="rounded-xl border p-3 space-y-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10.5px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                  {locale === 'ar' ? 'سرعة اللمعان' : locale === 'fr' ? 'Vitesse du reflet' : 'Gleam speed'}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'calm', ar: 'هادئ', en: 'Calm', fr: 'Lent' },
                    { id: 'balanced', ar: 'متوازن', en: 'Balanced', fr: 'Moyen' },
                    { id: 'lively', ar: 'نشيط', en: 'Lively', fr: 'Vif' },
                  ] as const).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => updateCurrencyPolicy({ gleamSpeed: sp.id }, `تغيير سرعة لمعان العملات إلى (${sp.ar})`)}
                      className={`rounded-lg py-1 text-[10px] font-extrabold border cursor-pointer ${currencyPolicy.gleamSpeed === sp.id ? 'bravo-btn-primary border-transparent' : ''}`}
                      style={currencyPolicy.gleamSpeed === sp.id ? undefined : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                    >
                      {locale === 'ar' ? sp.ar : locale === 'fr' ? sp.fr : sp.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Intensity selector */}
              <div className="rounded-xl border p-3 space-y-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10.5px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                  {locale === 'ar' ? 'شدة اللمعان' : locale === 'fr' ? 'Intensité du reflet' : 'Gleam brightness'}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'soft', ar: 'خفيف', en: 'Soft', fr: 'Doux' },
                    { id: 'rich', ar: 'فاخر', en: 'Rich', fr: 'Luxe' },
                    { id: 'brilliant', ar: 'قوي', en: 'Bright', fr: 'Fort' },
                  ] as const).map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => updateCurrencyPolicy({ gleamIntensity: it.id }, `تغيير شدة لمعان العملات إلى (${it.ar})`)}
                      className={`rounded-lg py-1 text-[10px] font-extrabold border cursor-pointer ${currencyPolicy.gleamIntensity === it.id ? 'bravo-btn-primary border-transparent' : ''}`}
                      style={currencyPolicy.gleamIntensity === it.id ? undefined : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                    >
                      {locale === 'ar' ? it.ar : locale === 'fr' ? it.fr : it.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Badge Language Lock (Auto / AR / EN / FR) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="text-[11px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                {locale === 'ar'
                  ? 'لغة عرض شارات ورموز العملات:'
                  : locale === 'fr'
                    ? 'Langue des badges de devises :'
                    : 'Currency badge language:'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'auto', ar: 'تلقائي (حسب لغة البرنامج)', en: 'Auto (Follow UI)', fr: 'Auto (selon la langue)' },
                  { id: 'ar', ar: 'عربي (ج.م · دولار)', en: 'Arabic', fr: 'Arabe' },
                  { id: 'en', ar: 'إنجليزي (EGP · USD)', en: 'English (EGP · USD)', fr: 'Anglais (ISO)' },
                  { id: 'fr', ar: 'فرنسي (LE · $ US · €)', en: 'French (LE · $ US · €)', fr: 'Français (LE · $ US · €)' },
                ] as const).map((lg) => (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => updateCurrencyPolicy({ badgeLanguage: lg.id }, `تغيير لغة شارات العملات إلى (${lg.ar})`)}
                    className={`rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold border cursor-pointer ${currencyPolicy.badgeLanguage === lg.id ? 'bravo-btn-primary border-transparent' : ''}`}
                    style={currencyPolicy.badgeLanguage === lg.id ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    {locale === 'ar' ? lg.ar : locale === 'fr' ? lg.fr : lg.en}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Multi-Currency Converter via USD */}
          <div className="bravo-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-xs">
                <Icon3D name="exchange" size="sm" glow={false} />
                <span>
                  {locale === 'ar'
                    ? 'محوّل العملات الفوري (الحساب عبر الدولار الأمريكي)'
                    : locale === 'fr'
                      ? 'Convertisseur de devises instantané (via le dollar américain)'
                      : 'Instant Currency Converter (via US Dollar)'}
                </span>
              </div>
              <span className="font-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                1 {getCurrencyShortLabel(convFrom, locale)} = {convertViaUsd(1, convFrom, convTo, usdRates).toFixed(4)} {getCurrencyShortLabel(convTo, locale)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <input
                type="number"
                step="0.01"
                value={convAmt}
                onChange={(e) => setConvAmt(e.target.value)}
                className="bravo-input font-num font-bold sm:col-span-3 px-3 py-2 text-sm"
                placeholder={locale === 'ar' ? 'المبلغ' : locale === 'fr' ? 'Montant' : 'Amount'}
              />
              <div className="sm:col-span-3">
                <BravoSelect value={convFrom} onChange={(e) => setConvFrom(e.target.value)} className="bravo-input w-full px-3 py-2 font-bold">
                  {WORLD_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {locale === 'ar'
                        ? `${c.nameAr} (${getCurrencyShortLabel(c.code, 'ar')})`
                        : locale === 'fr'
                          ? `${c.nameFr} (${getCurrencyShortLabel(c.code, 'fr')})`
                          : `${c.code} — ${c.nameEn}`}
                    </option>
                  ))}
                </BravoSelect>
              </div>
              <div className="sm:col-span-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setConvFrom(convTo);
                    setConvTo(convFrom);
                  }}
                  className="bravo-btn bravo-btn-ghost rounded-xl h-9 px-3 inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold whitespace-nowrap"
                  title={locale === 'ar' ? 'عكس العملتين' : locale === 'fr' ? 'Inverser les devises' : 'Swap currencies'}
                >
                  <Icon3D name="exchange" size="xs" glow={false} />
                  <span>{locale === 'ar' ? 'عكس' : locale === 'fr' ? 'Inverser' : 'Swap'}</span>
                </button>
              </div>
              <div className="sm:col-span-2">
                <BravoSelect value={convTo} onChange={(e) => setConvTo(e.target.value)} className="bravo-input w-full px-3 py-2 font-bold">
                  {WORLD_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {locale === 'ar'
                        ? `${c.nameAr} (${getCurrencyShortLabel(c.code, 'ar')})`
                        : locale === 'fr'
                          ? `${c.nameFr} (${getCurrencyShortLabel(c.code, 'fr')})`
                          : `${c.code} — ${c.nameEn}`}
                    </option>
                  ))}
                </BravoSelect>
              </div>
              <div
                className="sm:col-span-3 rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--accent)' }}
              >
                <span className="font-num text-sm font-black" style={{ color: 'var(--accent-bright)' }}>
                  {fmtNum(convertViaUsd(convAmt || 0, convFrom, convTo, usdRates), getCurrencyDef(convTo).decimals)}
                </span>
                <CurrencyBadge code={convTo} size="xs" gleam showCoin={false} locale={currencyDisplayLocale} />
              </div>
            </div>
          </div>

          {/* 14 Gleaming Currency Showcase Cards (Editable vs 1 USD) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <h4 className="text-sm font-extrabold">
                العملات المعتمدة ({WORLD_CURRENCIES.length} عملة · كل عملة مربوطة بـ 1 USD)
              </h4>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                عدّل سعر أي عملة مقابل الدولار لتتحدّث كل الأسعار المتقاطعة تلقائيًا في قاعدة البيانات وسجل النظام المركزي
              </span>
            </div>
            <SectionFilterBar
              query={fxQuery}
              onQueryChange={setFxQuery}
              placeholder="ابحث بالعملة (EGP، SAR، USD، جنيه، ريال، يورو، درهم)..."
              totalCount={WORLD_CURRENCIES.length}
              filteredCount={
                WORLD_CURRENCIES.filter((c) => {
                  const reg = getCurrencyRegion(c.code, 'ar');
                  if (fxRegion !== 'all' && reg !== fxRegion) return false;
                  return matchesAnyField(
                    [c.code, c.symbol, c.nameAr, c.nameEn, reg, getCurrencyName(c.code, 'ar'), getCurrencyName(c.code, 'en')],
                    fxQuery
                  );
                }).length
              }
              countLabel="عملة"
              filters={[
                {
                  id: 'fx-region',
                  label: 'المنطقة',
                  value: fxRegion,
                  onChange: setFxRegion,
                  options: [
                    { value: 'all', label: 'كل المناطق' },
                    ...Array.from(new Set(WORLD_CURRENCIES.map((c) => getCurrencyRegion(c.code, 'ar')))).map((reg) => ({
                      value: reg,
                      label: reg,
                    })),
                  ],
                },
              ]}
            />
            <div className="bravo-fx-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {WORLD_CURRENCIES.filter((c) => {
                const reg = getCurrencyRegion(c.code, 'ar');
                if (fxRegion !== 'all' && reg !== fxRegion) return false;
                return matchesAnyField(
                  [c.code, c.symbol, c.nameAr, c.nameEn, reg, getCurrencyName(c.code, 'ar'), getCurrencyName(c.code, 'en')],
                  fxQuery
                );
              }).map((c) => {
                const isCur = c.code === activeCurrency;
                const isBase = c.code === (user?.baseCurrency || 'EGP');
                const vis = getCurrencyVisual(c.code);
                const perUsd = c.code === 'USD' ? 1 : usdRates[c.code] || Number(c.defaultRateToUsd) || 1;
                const draftVal = usdEdits[c.code] ?? String(perUsd >= 10 ? Number(perUsd.toFixed(4)) : Number(perUsd.toFixed(6)));
                return (
                  <div
                    key={c.code}
                    className="bravo-tile-interactive rounded-2xl border p-4 space-y-3"
                    style={{
                      background: isCur
                        ? `linear-gradient(145deg, color-mix(in srgb, ${vis.gradient[0]} 22%, var(--bg-elevated)), var(--bg-surface))`
                        : 'var(--bg-surface)',
                      borderColor: isCur ? vis.border : 'var(--border-medium)',
                      boxShadow: isCur ? `0 12px 28px -14px ${vis.glow}` : undefined,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <CurrencyBadge code={c.code} size="md" gleam live={isCur && fxMeta.isLive} locale={currencyDisplayLocale} />
                        <div className="text-[11px] font-bold truncate pt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {locale === 'en'
                            ? `${getCurrencyName(c.code, locale)} · ${getCurrencyRegion(c.code, locale)}`
                            : getCurrencyRegion(c.code, locale)}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isCur ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 px-2 py-0.5 text-[10px] font-black text-white shadow-xs"
                            style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                          >
                            <Icon3D name="check" size="xs" glow={false} /> {locale === 'ar' ? 'نشطة' : locale === 'fr' ? 'Active' : 'Active'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveCurrency(c.code)}
                            className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold"
                          >
                            {locale === 'ar' ? 'تفعيل للبرنامج' : locale === 'fr' ? 'Activer' : 'Activate'}
                          </button>
                        )}
                        {isBase && (
                          <span className="text-[9.5px] font-bold text-amber-300">
                            {locale === 'ar' ? 'أساسية الشركة' : locale === 'fr' ? 'Devise de base' : 'Company base'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 1 USD = X <CODE> inline editor (single clear price, single language) */}
                    <div
                      className="rounded-xl border p-2.5 space-y-1.5"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        <span>
                          {locale === 'ar'
                            ? 'السعر مقابل 1 دولار أمريكي'
                            : locale === 'fr'
                              ? 'Taux pour 1 $ US'
                              : 'Rate per 1 USD'}
                        </span>
                      </div>
                      {c.code === 'USD' ? (
                        <div className="flex items-center justify-between px-1 py-1">
                          <span className="font-num text-sm font-black text-emerald-300">
                            {locale === 'ar' ? '1.00 دولار' : locale === 'fr' ? '1.00 $ US' : '1.00 USD'}
                          </span>
                          <span
                            className="rounded-md border border-emerald-400/50 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-xs"
                            style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                          >
                            {locale === 'ar'
                              ? 'العملة المرجعية الثابتة'
                              : locale === 'fr'
                                ? 'Devise de référence fixe'
                                : 'Fixed Anchor'}
                          </span>
                        </div>
                      ) : (
                        <form
                          className="flex items-center gap-1.5"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const n = Number(draftVal);
                            if (!Number.isFinite(n) || n <= 0) {
                              toast(
                                locale === 'ar'
                                  ? 'أدخل سعرًا صحيحًا أكبر من صفر'
                                  : locale === 'fr'
                                    ? 'Saisissez un taux valide supérieur à zéro'
                                    : 'Enter a valid rate > 0',
                                'error'
                              );
                              return;
                            }
                            await updateSingleUsdRate(c.code, n);
                            setUsdEdits((prev) => {
                              const cp = { ...prev };
                              delete cp[c.code];
                              return cp;
                            });
                            await loadSettings();
                          }}
                        >
                          <input
                            type="number"
                            step="0.0001"
                            min="0.0001"
                            dir="ltr"
                            value={draftVal}
                            onChange={(e) => setUsdEdits((prev) => ({ ...prev, [c.code]: e.target.value }))}
                            className="bravo-input font-num font-bold flex-1 px-2.5 py-1.5 text-xs"
                          />
                          <span className="text-[11px] font-extrabold px-1 shrink-0" style={{ color: 'var(--text-secondary)' }}>
                            {getCurrencyShortLabel(c.code, locale)}
                          </span>
                          <button
                            type="submit"
                            className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1.5 text-[10.5px] font-extrabold shrink-0"
                          >
                            {locale === 'ar' ? 'حفظ' : locale === 'fr' ? 'Enregistrer' : 'Save'}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Row: Countries + FX Rate History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bravo-card p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="font-extrabold">الدول العربية والعالمية ({WORLD_COUNTRIES.length}) · الوحدات ({globalUnits.length})</h4>
                <button
                  type="button"
                  onClick={() => setSection('units')}
                  className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold"
                >
                  + إدارة الوحدات والعبوات والكراتين ←
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto space-y-1.5 pe-0.5">
                {WORLD_COUNTRIES.map((c) => (
                  <div key={c.code} className="flex justify-between items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--bg-elevated)' }}>
                    <span className="truncate">
                      <strong>{locale === 'ar' ? c.nameAr : locale === 'fr' ? c.nameFr : c.nameEn}</strong>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="font-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        {c.dialCode} · VAT {c.defaultVatPct}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveCurrency(c.defaultCurrency)}
                        className="bravo-btn bravo-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                        title={`تفعيل ${c.defaultCurrency}`}
                      >
                        <CurrencyBadge code={c.defaultCurrency} size="xs" gleam showFlag={false} showCoin={false} locale={currencyDisplayLocale} />
                        <span>{locale === 'ar' ? 'تفعيل' : 'Use'}</span>
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bravo-card p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-extrabold">سجل تحديثات أسعار الصرف ({fxHistory.length})</h4>
              </div>
              {fxHistory.length === 0 ? (
                <div className="py-10 text-center text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  اضغط «تحديث تلقائي للأسعار الآن» أو عدّل أي عملة مقابل الدولار لتوثيق السجل التاريخي هنا وفي النظام المركزي.
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto space-y-1.5 pe-0.5">
                  {fxHistory.slice(0, 25).map((h, idx) => (
                    <div key={`${h.currency_code}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--bg-elevated)' }}>
                      <div className="flex items-center gap-2 min-w-0">
                        <CurrencyBadge code={h.currency_code} size="xs" gleam showCoin={false} locale={currencyDisplayLocale} />
                        <span className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {h.source} · {h.recorded_by}
                        </span>
                      </div>
                      <div className="text-end shrink-0">
                        <div className="font-num font-extrabold text-[11.5px]">{Number(h.rate_to_base).toFixed(4)}</div>
                        <div className="font-num text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                          {String(h.recorded_at || '').slice(0, 16).replace('T', ' ')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Units, Containers, Bottles, Jerrycans, Drums & Cartons Studio */}
      {section === 'units' && (
        <UnitsPackagingStudio onUnitsChanged={() => void loadSettings()} />
      )}

      {/* Immutable Audit Logs */}
      {section === 'audit' && (
        <DataTable
          rows={auditLogs}
          columns={[
            { key: 'dt', header: 'الوقت', render: (r) => <span className="font-num text-[11px]">{String(r.created_at).slice(0, 19).replace('T', ' ')}</span> },
            { key: 'ac', header: 'المستخدم / الوحدة', render: (r) => <div><div className="font-bold">{r.user_email}</div><div className="text-[10px] opacity-60">{r.module}</div></div> },
            { key: 'at', header: 'العملية', render: (r) => <span className="font-num font-bold text-amber-300">{r.action}</span> },
            { key: 'en', header: 'الكيان', render: (r) => <span className="font-num text-[11px]">{r.entity_type} · {String(r.entity_id || '').slice(0, 14)}</span> },
          ]}
        />
      )}

      <Modal open={userOpen} onClose={() => setUserOpen(false)} title="إنشاء مستخدم مستقل جديد" subtitle="تعيين حساب دخول وصلاحية RBAC وتخصيص مقعد بالترخيص" icon={<Icon3D name="settings" className="h-5 w-5" glow={false} />} accent="#7c3aed" maxWidth="max-w-md">
        <form onSubmit={createUser} className="space-y-3.5 text-xs">
          <div>
            <label className="bravo-field-label"><span>الاسم الكامل</span></label>
            <input required placeholder="الاسم الثلاثي" value={uForm.fullName} onChange={(e) => setUForm({ ...uForm, fullName: e.target.value })} className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="bravo-field-label"><span>البريد الإلكتروني</span></label>
            <input type="email" dir="ltr" required placeholder="user@company.com" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="bravo-field-label"><span>كلمة المرور</span></label>
            <input type="password" dir="ltr" required minLength={8} placeholder="8+ أحرف وأرقام" value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="bravo-field-label"><span>الدور والصلاحية (RBAC)</span></label>
            <BravoSelect value={uForm.roleCode} onChange={(e) => setUForm({ ...uForm, roleCode: e.target.value })} className="bravo-input w-full px-3 py-2">
              {usersData?.roles.map((r) => (
                <option key={r.code} value={r.code}>{r.name_ar} ({r.code})</option>
              ))}
            </BravoSelect>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setUserOpen(false)} className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">إنشاء وتخصيص مقعد</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title={`تعديل المستخدم: ${editUser?.full_name || ''}`}
        initialValues={{
          fullName: editUser?.full_name || '',
          email: editUser?.email || '',
          roleCode: editUser?.role_code || 'employee',
          password: '',
          isActive: editUser?.is_active ?? true,
        }}
        fields={[
          { key: 'fullName', label: 'الاسم الكامل', required: true },
          { key: 'email', label: 'البريد الإلكتروني', required: true },
          {
            key: 'roleCode', label: 'الدور والصلاحية (RBAC)', type: 'select',
            options: (usersData?.roles || []).map((r) => ({ value: r.code, label: `${r.name_ar} (${r.code})` })),
          },
          { key: 'password', label: 'كلمة مرور جديدة (اختياري)', type: 'password', placeholder: 'اتركها فارغة دون تغيير' },
          { key: 'isActive', label: 'الحساب نشط', type: 'checkbox', fullWidth: true },
        ]}
        onSave={async (v) => {
          if (!editUser) return;
          try {
            await apiFetch('/api/v1/users', { method: 'PATCH', body: JSON.stringify({ entity: 'user', id: editUser.id, ...v }) });
            toast('تم تحديث بيانات المستخدم بنجاح', 'success');
            await loadOthers();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delSettingTarget)}
        onClose={() => setDelSettingTarget(null)}
        itemName={delSettingTarget?.name}
        onConfirm={async () => {
          if (!delSettingTarget) return;
          try {
            if (delSettingTarget.kind === 'user') {
              await apiFetch(`/api/v1/users?entity=user&id=${encodeURIComponent(delSettingTarget.id)}`, { method: 'DELETE' });
              toast('تم حذف المستخدم بنجاح', 'success');
            } else {
              await apiFetch(`/api/v1/backups?id=${encodeURIComponent(delSettingTarget.id)}`, { method: 'DELETE' });
              toast('تم حذف النسخة الاحتياطية بنجاح', 'success');
            }
            setDelSettingTarget(null);
            await loadOthers();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />
    </div>
  );
}
