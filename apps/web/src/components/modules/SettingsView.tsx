'use client';

import React, { useEffect, useState } from 'react';
import { RotateCcw, Plus, Check, Type } from 'lucide-react';
import { Icon3D } from '../Icons3D';
import {
  LUXURY_THEMES,
  SETTINGS_ENGINES,
  WORLD_COUNTRIES,
  type SettingItemSpec,
  type SettingsEngineId,
} from '@bravo/core/client';
import { useApp, type NavSectionId } from '../AppContext';
import { DataTable, Modal, SectionHeader, SegmentedTabs, StatusBadge, BravoSelect } from '../ui';
import { NUM_FONT_PRESETS, UI_FONT_PRESETS } from '@/lib/typography';
import { SECTION_THEMES } from '@/lib/section-themes';

export function SettingsView() {
  const {
    apiFetch,
    locale,
    visual,
    setTheme,
    setLocale,
    numeralStyle,
    setNumeralStyle,
    uiFont,
    setUiFont,
    numFont,
    setNumFont,
    sectionTheming,
    setSectionTheming,
    activeSection,
    setActiveSection,
    tr,
    applyServerSettingsMap,
    toast,
    tenantSwitchCounter,
  } = useApp();
  const [section, setSection] = useState<'engines' | 'users' | 'backups' | 'fx' | 'audit'>('engines');
  const [activeEngine, setActiveEngine] = useState<SettingsEngineId>('theme');

  const [specs, setSpecs] = useState<SettingItemSpec[]>([]);
  const [values, setValues] = useState<Record<string, { value: unknown; defaultValue: unknown; enabled: boolean; updatedBy: string; updatedAt: string }>>({});
  const [changelog, setChangelog] = useState<{ engine: string; setting_key: string; old_value_json: string; new_value_json: string; changed_by: string; changed_at: string }[]>([]);
  const [currencies, setCurrencies] = useState<{ code: string; name_ar: string; symbol: string; rate_to_base: string; is_base: boolean }[]>([]);
  const [units, setUnits] = useState<{ code: string; name_ar: string; dimension: string; factor_to_canonical: string; is_custom: boolean }[]>([]);

  const [usersData, setUsersData] = useState<{
    users: { id: string; email: string; full_name: string; role_code: string; is_active: boolean; last_login_at: string | null }[];
    roles: { code: string; name_ar: string }[];
    seatLimit: number;
    usedSeats: number;
  } | null>(null);
  const [backups, setBackups] = useState<{ id: string; label: string; trigger_type: string; file_path: string; size_bytes: number; sha256: string; status: string; created_by: string; created_at: string }[]>([]);
  const [auditLogs, setAuditLogs] = useState<{ id: string; user_email: string; module: string; action: string; entity_type: string; entity_id: string; created_at: string }[]>([]);

  const [userOpen, setUserOpen] = useState(false);
  const [uForm, setUForm] = useState({ fullName: '', email: '', password: '', roleCode: 'accountant' });
  const [fxForm, setFxForm] = useState({ code: 'USD', rateToBase: '49.85' });

  const loadSettings = async () => {
    try {
      const res = await apiFetch<{
        specs: SettingItemSpec[];
        values: typeof values;
        changelog: typeof changelog;
        currencies: typeof currencies;
        units: typeof units;
      }>('/api/v1/settings');
      setSpecs(res.specs || []);
      setValues(res.values || {});
      setChangelog(res.changelog || []);
      setCurrencies(res.currencies || []);
      setUnits(res.units || []);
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

    if (fullKey === 'localization.default_language') setLocale(String(value) as 'ar' | 'en' | 'fr');
    if (fullKey === 'localization.numeral_style') setNumeralStyle(String(value) as 'western' | 'arabic_indic');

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
          ? `✓ النسخة سليمة 100%! فك التشفير AES-GCM + SHA-256 مطابق (${res.tableCount} جدول)`
          : '⚠️ تحذير: فشل التحقق من سلامة النسخة الاحتياطية!',
        res.verified ? 'success' : 'error'
      );
      void loadOthers();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Verify failed', 'error');
    }
  };

  const updateFx = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/settings', {
        method: 'POST',
        body: JSON.stringify({ action: 'update_fx', code: fxForm.code, rateToBase: fxForm.rateToBase }),
      });
      toast('تم تحديث سعر الصرف وحفظ السجل التاريخي', 'success');
      void loadSettings();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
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
        title="محرك الإعدادات المركزي (10 محركات) والأمان والمستخدمين"
        subtitle="التخطيط · الثيمات الـ 6 · الحركات · المؤثرات البصرية · الجداول · الوسائط · اللغات · العملات · الصلاحيات RBAC · النسخ الاحتياطي المشفر AES-256-GCM"
        icon={<Icon3D name="settings" className="h-7 w-7" />}
      />

      <SegmentedTabs
        layoutId="settings-main-tabs"
        value={section}
        onChange={(v) => setSection(v as typeof section)}
        options={[
          { id: 'engines', label: 'محركات الإعدادات (10)', icon: <Icon3D name="settings" className="h-4 w-4" glow={false} /> },
          { id: 'users', label: 'المستخدمون والمقاعد وRBAC', icon: <Icon3D name="partners" className="h-4 w-4" glow={false} /> },
          { id: 'backups', label: 'النسخ الاحتياطي المشفر', icon: <Icon3D name="backup" className="h-4 w-4" glow={false} /> },
          { id: 'fx', label: 'العملات والدول والوحدات', icon: <Icon3D name="globe" className="h-4 w-4" glow={false} /> },
          { id: 'audit', label: 'سجل التدقيق (Audit Log)', icon: <Icon3D name="history" className="h-4 w-4" glow={false} /> },
        ]}
      />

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
              <RotateCcw className="h-3.5 w-3.5" /> استعادة كل الإعدادات الافتراضية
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
                      const st = SECTION_THEMES[sid];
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
                      <Type className="h-4 w-4" />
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
                  <div
                    className="inline-flex items-center rounded-xl border p-1 text-xs font-extrabold"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setNumeralStyle('western')}
                      className="rounded-lg px-3 py-1 cursor-pointer transition-colors"
                      style={{
                        background: numeralStyle === 'western' ? 'var(--accent)' : 'transparent',
                        color: numeralStyle === 'western' ? 'var(--accent-contrast)' : 'var(--text-muted)',
                      }}
                    >
                      123 إنجليزي
                    </button>
                    <button
                      type="button"
                      onClick={() => setNumeralStyle('arabic_indic')}
                      className="rounded-lg px-3 py-1 cursor-pointer transition-colors"
                      style={{
                        background: numeralStyle === 'arabic_indic' ? 'var(--accent)' : 'transparent',
                        color: numeralStyle === 'arabic_indic' ? 'var(--accent-contrast)' : 'var(--text-muted)',
                      }}
                    >
                      ١٢٣ عربي
                    </button>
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
                        معاينة مباشرة للخط والأرقام المختارة
                      </div>
                      <div className="text-[15px] font-extrabold">
                        ماء منزوع الأيونات (RO) · <span className="bravo-code-chip" dir="ltr">RM-WTR-01</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm font-extrabold">
                      <span>
                        <span className="font-num">{numeralStyle === 'arabic_indic' ? '٧٢.٥٠%' : '72.50%'}</span>
                      </span>
                      <span>
                        <span className="font-num">{numeralStyle === 'arabic_indic' ? '٧٢,٥٠٠.٠' : '72,500.0'}</span>
                        <span className="bravo-unit-tag">جم</span>
                      </span>
                      <span style={{ color: 'var(--accent-bright)' }}>
                        <span className="font-num">{numeralStyle === 'arabic_indic' ? '٢,٥٣٤.١٥' : '2,534.15'}</span>
                        <span className="bravo-unit-tag">ج.م</span>
                      </span>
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
                            className="text-start rounded-xl border p-3.5 space-y-1.5 transition-colors cursor-pointer"
                            style={{
                              fontFamily: fp.cssFamily,
                              background: active
                                ? 'color-mix(in srgb, var(--accent) 18%, var(--bg-elevated))'
                                : 'var(--bg-surface)',
                              borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                                {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-bright)' }} />}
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
                            className="text-start rounded-xl border p-3.5 space-y-1.5 transition-colors cursor-pointer"
                            style={{
                              background: active
                                ? 'color-mix(in srgb, var(--accent) 18%, var(--bg-elevated))'
                                : 'var(--bg-surface)',
                              borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                                {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-bright)' }} />}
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
                              {numeralStyle === 'arabic_indic'
                                ? '٠١٢٣٤٥ · ٧٢,٥٠٠.٠'
                                : '012345 · 72,500.0'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="bravo-card p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="text-sm font-extrabold">
                  {SETTINGS_ENGINES.find((c) => c.id === activeEngine)?.nameAr}
                </h3>
                <button type="button" onClick={() => void resetEngine(activeEngine)} className="text-[11px] font-bold text-amber-400 hover:underline">
                  إعادة ضبط المحرك
                </button>
              </div>
              {specs
                .filter((s) => s.engine === activeEngine)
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
                        >
                          {s.options.map((o) => (
                            <option key={o.value} value={o.value}>
                              {locale === 'ar' ? o.labelAr : o.labelEn}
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
              <Plus className="h-4 w-4" /> مستخدم جديد
            </button>
          </div>
          <DataTable
            rows={usersData.users}
            columns={[
              { key: 'n', header: 'الاسم', render: (r) => <span className="font-bold">{r.full_name}</span> },
              { key: 'e', header: 'البريد', render: (r) => <span className="font-num text-xs">{r.email}</span> },
              { key: 'r', header: 'الدور (RBAC)', render: (r) => <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-bold">{r.role_code}</span> },
              { key: 's', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'suspended'} label={r.is_active ? 'نشط (يستهلك مقعد)' : 'معطّل (محرّر)'} /> },
              {
                key: 'a', header: 'إجراء', align: 'center',
                render: (r) => (
                  <button type="button" onClick={() => void toggleUser(r.id, !r.is_active)} className="bravo-btn rounded-lg border px-2.5 py-1 text-[11px] font-bold" style={{ borderColor: 'var(--border-subtle)' }}>
                    {r.is_active ? 'تعطيل وتحرير مقعد' : 'إعادة تفعيل'}
                  </button>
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
                key: 'a', header: 'فحص الاستعادة', align: 'center',
                render: (r) => (
                  <button type="button" onClick={() => void verifyBackup(r.id)} className="bravo-btn rounded-lg border border-emerald-500/40 text-emerald-300 px-2.5 py-1 text-[11px] font-bold">
                    تحقق وفك التشفير
                  </button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* FX, Units & Countries */}
      {section === 'fx' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bravo-card p-4 space-y-3">
            <h4 className="font-extrabold">العملات وأسعار الصرف التاريخية ({currencies.length})</h4>
            <form onSubmit={updateFx} className="flex gap-2">
              <BravoSelect value={fxForm.code} onChange={(e) => setFxForm({ ...fxForm, code: e.target.value })} className="bravo-input px-2.5 py-1.5">
                {currencies.filter((c) => !c.is_base).map((c) => (
                  <option key={c.code} value={c.code}>{c.code}</option>
                ))}
              </BravoSelect>
              <input type="number" step="0.0001" required value={fxForm.rateToBase} onChange={(e) => setFxForm({ ...fxForm, rateToBase: e.target.value })} className="bravo-input font-num flex-1 px-2.5 py-1.5" />
              <button type="submit" className="bravo-btn bravo-btn-primary rounded-lg px-3">حفظ السعر</button>
            </form>
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {currencies.map((r) => (
                <div key={r.code} className="flex justify-between rounded-lg px-3 py-2" style={{ background: 'var(--bg-elevated)' }}>
                  <span><strong>{r.code}</strong> ({r.symbol}) — {r.name_ar} {r.is_base && <em className="text-amber-400">[أساسية]</em>}</span>
                  <span className="font-num font-bold">{Number(r.rate_to_base).toFixed(4)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bravo-card p-4 space-y-2">
            <h4 className="font-extrabold">الدول العربية والعالمية ({WORLD_COUNTRIES.length}) · الوحدات ({units.length})</h4>
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {WORLD_COUNTRIES.map((c) => (
                <div key={c.code} className="flex justify-between items-center rounded-lg px-3 py-2" style={{ background: 'var(--bg-elevated)' }}>
                  <span>{c.flag} <strong>{c.nameAr}</strong> ({c.nameEn})</span>
                  <span className="font-num text-[11px] opacity-75">{c.dialCode} · {c.defaultCurrency} · VAT {c.defaultVatPct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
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
    </div>
  );
}
