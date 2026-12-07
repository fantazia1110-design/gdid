'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { WORLD_CURRENCIES } from '@bravo/core/client';
import { getCurrencyName, getCurrencyShortLabel } from '@/lib/currency-meta';
import { matchesDigitAgnostic } from '@/lib/numeral-engine';
import { FONT_SCALE_PRESETS } from '@/lib/typography';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import {
  BravoSelect,
  CurrencyBadge,
  DataTable,
  DeptBadge,
  KpiCard,
  Modal,
  SectionHeader,
  SegmentedTabs,
  SpotlightCard,
  StatusBadge,
} from '../ui';

interface TenantItem {
  id: string;
  slug: string;
  company_name: string;
  db_name: string;
  db_version: number;
  status: string;
  country_code: string;
  base_currency: string;
  contact_email?: string;
  phone?: string;
  tax_id?: string;
  notes?: string;
  is_beta_canary: boolean;
  plan_name_ar: string;
  sale_type: string;
  seat_limit: number;
  used_seats: number;
  price_amount: string;
  sub_currency: string;
  ends_at: string | null;
  license_key: string;
  sub_status: string;
  device_count: number;
}

interface CentralAuditItem {
  id: string;
  actor: string;
  action: string;
  target_type: string;
  target_id: string;
  created_at: string;
  source: 'central' | 'tenant' | 'platform_update' | 'ui_policy';
  module: string;
  tenantSlug: string | null;
  department: string | null;
  titleAr: string | null;
  summary: string | null;
  version: string | null;
  commitRef: string | null;
  details: Record<string, unknown>;
}

interface ReleaseSummary {
  id: string;
  version: string;
  channel: string;
  platforms: string[];
  updateTypes: string[];
  changelog_ar: string;
  changelog_en?: string;
  artifact_sha256: string;
  db_migration_version: number;
  status: string;
  created_by: string;
  created_at: string;
}

interface SupportTicketItem {
  id: string;
  tenant_id: string;
  tenant_slug: string;
  company_name: string;
  subject: string;
  priority: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  notes: string;
  created_at: string;
  updated_at?: string;
}

interface ControlPlaneData {
  kpis: {
    totalTenants: number;
    activeTenants: number;
    totalLicensedSeats: number;
    usedSeats: number;
    totalDevices: number;
    totalRevenueUsd: string;
    expiringSoon: number;
    totalChanges?: number;
    openTickets?: number;
  };
  tenants: TenantItem[];
  expiryAlerts: {
    tenantId: string;
    slug: string;
    companyName: string;
    saleType: string;
    endsAt: string;
    daysLeft: number;
  }[];
  plans: {
    code: string;
    name_ar: string;
    billing_cycle: string;
    included_seats: number;
    base_price: string;
    currency: string;
  }[];
  payments: {
    id: string;
    tenant_slug: string;
    company_name: string;
    amount: string;
    currency: string;
    method: string;
    reference_no: string;
    paid_at: string;
  }[];
  devices: {
    id: string;
    tenant_slug: string;
    device_name: string;
    platform: string;
    app_version: string;
    is_blocked: boolean;
  }[];
  tickets?: SupportTicketItem[];
  auditLogs?: CentralAuditItem[];
  releases?: ReleaseSummary[];
  changeStats?: {
    totalChanges: number;
    last24hChanges: number;
    centralChanges: number;
    tenantChanges: number;
    systemUpdates: number;
    uiChanges: number;
    activeActors: number;
    latestVersion: string;
    byModule: Record<string, number>;
  };
}

const ACTION_LABELS_AR: Record<string, string> = {
  TENANT_PROVISIONED: 'إنشاء شركة وقاعدة بيانات معزولة',
  TENANT_UPDATED: 'تعديل بيانات شركة',
  TENANT_CANARY_TOGGLED: 'تبديل قناة Canary التجريبية',
  SUB_ADD_SEATS: 'تعديل عدد المقاعد المرخّصة',
  SUB_RENEW: 'تجديد اشتراك وإعادة توقيع الترخيص',
  SUB_SUSPEND: 'تعليق اشتراك شركة',
  SUB_ACTIVATE: 'إعادة تفعيل اشتراك شركة',
  SUB_CHANGE_PLAN: 'تغيير باقة الاشتراك',
  SUB_REISSUE_LICENSE: 'إعادة إصدار ترخيص Ed25519',
  DEVICE_BLOCKED: 'حظر جهاز مرخّص',
  DEVICE_UNBLOCKED: 'فك حظر جهاز مرخّص',
  SUPPORT_TICKET_CREATED: 'فتح تذكرة دعم فني',
  SUPPORT_TICKET_UPDATED: 'تحديث حالة تذكرة دعم',
  RELEASE_CREATED_SIGNED: 'إنشاء إصدار جديد موقّع رقميًا',
  RELEASE_ROLLOUT_STARTED: 'بدء طرح تدريجي لإصدار',
  RELEASE_MIGRATION_EXECUTED: 'تنفيذ ترقية آمنة مع نسخة احتياطية',
  RELEASE_PAUSED: 'إيقاف طرح إصدار مؤقتًا',
  RELEASE_COMPLETED: 'اكتمال طرح إصدار',
  RELEASE_ROLLED_BACK: 'تراجع عن إصدار (Rollback)',
  SYSTEM_UPDATE_DEPLOYED: 'نشر تطوير رسمي في المنصة',
  SYSTEM_CHANGE_LOGGED: 'توثيق تعديل في النظام',
  MANUAL_CHANGE_RECORDED: 'توثيق تعديل إداري يدوي',
  UI_POLICY_UPDATED: 'تحديث سياسة المظهر والحركة',
  UI_PREFERENCE_UPDATED: 'تعديل إعدادات الواجهة والألوان/الحركة',
  SETTING_UPDATED: 'تعديل إعدادات النظام',
  SETTINGS_RESET_DEFAULTS: 'إعادة ضبط الإعدادات الافتراضية',
  CURRENCY_RATE_UPDATED: 'تحديث سعر صرف عملة',
  FX_USD_RATES_SYNCED: 'مزامنة أسعار الصرف المربوطة بالدولار',
  CURRENCY_POLICY_UPDATED: 'تحديث سياسة العملات والشارات المركزية',
  NUMERAL_POLICY_UPDATED: 'تحديث سياسة وشكل الأرقام المركزية',
  CUSTOM_UNIT_CREATED: 'إضافة وحدة / عبوة / كرتونة مخصصة',
  CUSTOM_UNIT_UPDATED: 'تعديل وحدة / عبوة / كرتونة',
  CUSTOM_UNIT_DELETED: 'حذف وحدة / عبوة / كرتونة مخصصة',
  MEDIA_UPLOADED: 'رفع ملف وسائط/صورة',
  FORMULATION_CREATED: 'إنشاء تركيبة كيميائية جديدة',
  FORMULATION_VERSION_CREATED: 'إضافة إصدار جديد لتركيبة',
  FORMULATION_VERSION_ADDED: 'إضافة إصدار جديد لتركيبة',
  COSTING_SCENARIO_SAVED: 'حفظ سيناريو تسعير وتكاليف',
  WAREHOUSE_CREATED: 'إنشاء مستودع جديد',
  ITEM_CREATED: 'إضافة صنف جديد للمخزون',
  STOCK_ADJUSTED_IN: 'تسوية مخزون (إضافة)',
  STOCK_ADJUSTED_OUT: 'تسوية مخزون (صرف)',
  MO_CREATED_DRAFT: 'إنشاء أمر تصنيع (مسودة)',
  MO_APPROVED_AND_RESERVED: 'اعتماد أمر تصنيع وحجز الخامات',
  MO_MATERIALS_ISSUED: 'صرف خامات وبدء التصنيع',
  MO_COMPLETED: 'إتمام أمر تصنيع واستلام المنتج',
  MO_CANCELLED: 'إلغاء أمر تصنيع',
  SHORTAGES_CONVERTED_TO_PR: 'تحويل نواقص التصنيع لطلب شراء',
  PO_CREATED: 'إنشاء أمر شراء جديد',
  PO_RECEIVED_AND_INVOICED: 'استلام أمر شراء وترحيل الفاتورة',
  QC_INSPECTION_CREATED: 'إنشاء فحص جودة جديد',
  QC_DECISION_RECORDED: 'تسجيل قرار فحص الجودة',
  INVOICE_CREATED: 'إصدار فاتورة مبيعات/مشتريات',
  POS_SHIFT_CLOSED: 'إغلاق وردية نقطة البيع POS',
  PARTNER_CREATED: 'إضافة عميل / مورد جديد',
  JOURNAL_POSTED: 'ترحيل قيد محاسبي',
  JOURNAL_REVERSED: 'عكس قيد محاسبي موثق',
  ACCOUNT_CREATED: 'إضافة حساب بدليل الحسابات',
  FISCAL_PERIOD_CLOSED: 'إقفال فترة مالية',
  FISCAL_PERIOD_REOPENED: 'إعادة فتح فترة مالية',
  COURSE_CREATED: 'إضافة دورة / كتاب أكاديمي',
  BACKUP_CREATED_ENCRYPTED: 'إنشاء نسخة احتياطية مشفّرة AES-256',
  BACKUP_TARGETED_RESTORE: 'استعادة انتقائية من نسخة احتياطية',
  SYNC_CONFLICT_RESOLVED: 'حل تعارض مزامنة Offline',
  USER_CREATED: 'إضافة مستخدم جديد وتخصيص مقعد',
  USER_UPDATED: 'تعديل صلاحيات/بيانات مستخدم',
  LOGIN_SUCCESS: 'تسجيل دخول موثق',
};

const SOURCE_META: Record<
  CentralAuditItem['source'],
  { label: string; color: string; bg: string }
> = {
  central: {
    label: 'النظام المركزي',
    color: '#c026d3',
    bg: 'linear-gradient(135deg, #c026d3 0%, #86198f 100%)',
  },
  tenant: {
    label: 'تعديل شركة',
    color: '#0284c7',
    bg: 'linear-gradient(135deg, #0284c7 0%, #075985 100%)',
  },
  platform_update: {
    label: 'تطوير منصة',
    color: '#059669',
    bg: 'linear-gradient(135deg, #059669 0%, #065f46 100%)',
  },
  ui_policy: {
    label: 'المظهر والحركة',
    color: '#d97706',
    bg: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)',
  },
};

const MODULE_LABELS_AR: Record<string, string> = {
  control_plane: 'التحكم المركزي',
  updates: 'التحديثات والإصدارات',
  settings: 'الإعدادات والمظهر',
  currency: 'العملات وأسعار الصرف',
  formulations: 'التركيبات',
  costing: 'التكاليف والتسعير',
  inventory: 'المخزون',
  manufacturing: 'التصنيع',
  qc: 'مراقبة الجودة',
  purchasing: 'المشتريات',
  sales: 'المبيعات',
  pos: 'نقطة البيع POS',
  partners: 'العملاء والموردون',
  accounting: 'المحاسبة',
  courses: 'الأكاديمية',
  backups: 'النسخ الاحتياطي',
  sync: 'المزامنة',
  auth: 'الأمان والجلسات',
  users: 'المستخدمون',
  media: 'الوسائط',
};

function formatDateTimeAr(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return String(iso || '').slice(0, 16);
  const diffMin = Math.round((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'الآن';
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} ساعة`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `منذ ${diffDay} يوم`;
  return new Date(ts).toISOString().replace('T', ' ').slice(0, 16);
}

function summarizeDetails(log: CentralAuditItem): string {
  if (log.summary) return log.summary;
  const d = log.details || {};
  const parts: string[] = [];
  if (d.companyName) parts.push(String(d.companyName));
  if (d.version) parts.push(`v${String(d.version)}`);
  if (d.newSeatLimit !== undefined) parts.push(`المقاعد: ${String(d.newSeatLimit)}`);
  if (d.newSaleType) parts.push(`الباقة: ${String(d.newSaleType)}`);
  if (d.newStatus) parts.push(`الحالة: ${String(d.newStatus)}`);
  const after = d.after && typeof d.after === 'object' ? (d.after as Record<string, unknown>) : null;
  if (after) {
    if (after.code) parts.push(`الكود: ${String(after.code)}`);
    if (after.nameAr) parts.push(String(after.nameAr));
    if (after.invoiceNo) parts.push(String(after.invoiceNo));
    if (after.orderNo) parts.push(String(after.orderNo));
    if (after.poNo) parts.push(String(after.poNo));
    if (after.reqNo) parts.push(String(after.reqNo));
    if (after.inspectionNo) parts.push(String(after.inspectionNo));
    if (after.total !== undefined) parts.push(`الإجمالي: ${String(after.total)}`);
    if (after.value !== undefined && typeof after.value !== 'object') parts.push(`القيمة: ${String(after.value)}`);
  }
  return parts.length > 0 ? parts.join(' · ') : `${log.target_type}: ${log.target_id.slice(0, 24)}`;
}

export function ControlPlaneView() {
  const {
    apiFetch,
    fmtMoney,
    fmtNum,
    toast,
    switchTenant,
    refreshAuth,
    setActiveSection,
    openSettingsTab,
    locale,
    setLocale,
    numeralStyle,
    effectiveNumeralStyle,
    setNumeralStyle,
    numeralPolicy,
    updateNumeralPolicy,
    units,
    containerUnits,
    cartonUnits,
    unitLabelDisplay,
    setUnitLabelDisplay,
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
    visual,
    updateVisualPolicy,
    sectionTheming,
    setSectionTheming,
  } = useApp();

  const [data, setData] = useState<ControlPlaneData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'overview' | 'changes' | 'releases' | 'tickets'>('overview');

  // Change Log filters
  const [logSearch, setLogSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | CentralAuditItem['source']>('all');
  const [tenantFilter, setTenantFilter] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Provision Tenant modal
  const [provOpen, setProvOpen] = useState(false);
  const [prov, setProv] = useState({
    slug: '',
    companyName: '',
    countryCode: 'EG',
    baseCurrency: 'EGP',
    planCode: 'enterprise_annual',
    saleType: 'annual' as 'monthly' | 'annual' | 'lifetime',
    seatLimit: '10',
    priceAmount: '1490',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });

  // Edit Tenant modal
  const [editTenant, setEditTenant] = useState<TenantItem | null>(null);
  const [editForm, setEditForm] = useState({
    companyName: '',
    countryCode: 'EG',
    baseCurrency: 'EGP',
    contactEmail: '',
    phone: '',
    taxId: '',
    notes: '',
    isBetaCanary: false,
  });

  // Log Manual Platform Change modal
  const [logOpen, setLogOpen] = useState(false);
  const [logForm, setLogForm] = useState({
    titleAr: '',
    summary: '',
    source: 'platform_update' as CentralAuditItem['source'],
    module: 'control_plane',
    tenantSlug: '',
    department: '',
    version: '2027.4.0',
  });

  // New Support Ticket modal
  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    tenantId: '',
    subject: '',
    priority: 'normal',
    notes: '',
  });

  const load = async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await apiFetch<ControlPlaneData>('/api/v1/control-plane');
      setData(res);
      if (res?.tenants?.[0] && !ticketForm.tenantId) {
        setTicketForm((prev) => ({ ...prev, tenantId: res.tenants[0].id }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Super Admin access required', 'error');
    } finally {
      if (!silent) setRefreshing(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (body: Record<string, unknown>, msg: string) => {
    try {
      await apiFetch('/api/v1/control-plane', { method: 'POST', body: JSON.stringify(body) });
      toast(msg, 'success');
      void load(true);
      void refreshAuth();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const openEditTenant = (t: TenantItem) => {
    setEditTenant(t);
    setEditForm({
      companyName: t.company_name,
      countryCode: t.country_code || 'EG',
      baseCurrency: t.base_currency || 'EGP',
      contactEmail: t.contact_email || '',
      phone: t.phone || '',
      taxId: t.tax_id || '',
      notes: t.notes || '',
      isBetaCanary: Boolean(t.is_beta_canary),
    });
  };

  const submitEditTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTenant) return;
    await act(
      {
        action: 'update_tenant',
        tenantId: editTenant.id,
        ...editForm,
      },
      `تم تحديث بيانات شركة ${editForm.companyName} وتوثيق التعديل في السجل المركزي!`
    );
    setEditTenant(null);
  };

  const provisionTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ dbName: string; licenseKey: string }>('/api/v1/control-plane', {
        method: 'POST',
        body: JSON.stringify({
          action: 'provision_tenant',
          slug: prov.slug,
          companyName: prov.companyName,
          countryCode: prov.countryCode,
          baseCurrency: prov.baseCurrency,
          contactEmail: prov.adminEmail,
          planCode: prov.planCode,
          saleType: prov.saleType,
          seatLimit: Number(prov.seatLimit),
          priceAmount: Number(prov.priceAmount),
          currency: 'USD',
          adminName: prov.adminName,
          adminEmail: prov.adminEmail,
          adminPassword: prov.adminPassword,
        }),
      });
      toast(`تم إنشاء قاعدة PostgreSQL معزولة: ${res.dbName} (public فقط) والترخيص: ${res.licenseKey}!`, 'success');
      setProvOpen(false);
      void load(true);
      void refreshAuth();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Provision failed', 'error');
    }
  };

  const submitManualLog = async (e: React.FormEvent) => {
    e.preventDefault();
    await act(
      {
        action: 'log_change',
        titleAr: logForm.titleAr,
        summary: logForm.summary,
        source: logForm.source,
        module: logForm.module,
        tenantSlug: logForm.tenantSlug || null,
        department: logForm.department || null,
        version: logForm.version || null,
      },
      'تم توثيق التعديل بنجاح في سجل النظام المركزي!'
    );
    setLogOpen(false);
    setLogForm({
      titleAr: '',
      summary: '',
      source: 'platform_update',
      module: 'control_plane',
      tenantSlug: '',
      department: '',
      version: data?.changeStats?.latestVersion || '2027.4.0',
    });
  };

  const submitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    await act(
      {
        action: 'create_ticket',
        ...ticketForm,
      },
      'تم فتح تذكرة الدعم وتوثيقها في السجل المركزي!'
    );
    setTicketOpen(false);
    setTicketForm((p) => ({ ...p, subject: '', notes: '' }));
  };

  const toggleMotionPolicy = (
    key: 'hoverEffects' | 'glowEffects' | 'pageTransitions' | 'pressRipple' | 'zoomPreview' | 'glassmorphism' | 'elevationShadows',
    labelAr: string
  ) => {
    const nextVal = !visual[key];
    updateVisualPolicy(
      { [key]: nextVal },
      `${nextVal ? 'تفعيل' : 'إيقاف'} ${labelAr} في جميع الصفحات`,
      `سياسة الحركة المركزية · ${key} = ${nextVal ? 'ON' : 'OFF'}`
    );
    toast(`تم ${nextVal ? 'تفعيل' : 'إيقاف'} ${labelAr} وتوثيق التعديل في النظام المركزي`, 'success');
    window.setTimeout(() => void load(true), 220);
  };

  const auditLogs = useMemo(() => data?.auditLogs || [], [data?.auditLogs]);
  const releases = useMemo(() => data?.releases || [], [data?.releases]);
  const tickets = useMemo(() => data?.tickets || [], [data?.tickets]);

  const availableModules = useMemo(() => {
    const set = new Set<string>();
    for (const l of auditLogs) if (l.module) set.add(l.module);
    return Array.from(set).sort();
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim();
    return auditLogs.filter((l) => {
      if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
      if (tenantFilter !== 'all' && (l.tenantSlug || '') !== tenantFilter) return false;
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
      if (!q) return true;
      const label = l.titleAr || ACTION_LABELS_AR[l.action] || l.action;
      const sum = summarizeDetails(l);
      return (
        matchesDigitAgnostic(label, q) ||
        matchesDigitAgnostic(sum, q) ||
        matchesDigitAgnostic(l.action, q) ||
        matchesDigitAgnostic(l.actor, q) ||
        matchesDigitAgnostic(l.tenantSlug, q) ||
        matchesDigitAgnostic(l.version, q)
      );
    });
  }, [auditLogs, sourceFilter, tenantFilter, moduleFilter, logSearch]);

  const stats = data?.changeStats || {
    totalChanges: auditLogs.length,
    last24hChanges: 0,
    centralChanges: auditLogs.filter((l) => l.source === 'central').length,
    tenantChanges: auditLogs.filter((l) => l.source === 'tenant').length,
    systemUpdates: auditLogs.filter((l) => l.source === 'platform_update').length,
    uiChanges: auditLogs.filter((l) => l.source === 'ui_policy').length,
    activeActors: new Set(auditLogs.map((l) => l.actor)).size,
    latestVersion: releases[0]?.version || '2027.4.0',
    byModule: {},
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        kicker={`SaaS Control Plane · v${stats.latestVersion}`}
        title="لوحة مالك المنصة — النظام المركزي"
        subtitle="إدارة الشركات وقواعد PostgreSQL المستقلة · الباقات والتراخيص Ed25519 · سجل التعديلات المركزي الحي لجميع الوحدات · الإصدارات وسياسة المظهر والحركة"
        accentVar="var(--accent)"
        icon={<Icon3D name="control_plane" className="h-7 w-7" />}
        actions={
          <>
            <button
              type="button"
              onClick={() => void load()}
              className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
              title="تحديث البيانات والسجل الحي"
            >
              <Icon3D name="refresh" size="sm" glow={false} className={`.5 .5 ${refreshing ? 'animate-spin' : ''}`} /> تحديث
            </button>
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="bravo-btn bravo-btn-ghost rounded-xl px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Icon3D name="history" size="sm" glow={false} /> توثيق تعديل
            </button>
            <button
              type="button"
              onClick={() => setProvOpen(true)}
              className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Icon3D name="plus" size="sm" glow={false} /> إنشاء شركة + قاعدة معزولة
            </button>
          </>
        }
      />

      {data && (
        <>
          {/* Staggered Luminous KPI Row matching DashboardView */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              index={0}
              label="إجمالي الشركات (قواعد DB)"
              value={fmtNum(data.kpis.totalTenants, 0)}
              sub={`${data.kpis.activeTenants} نشط · ${data.kpis.totalDevices} جهاز مرخّص`}
              badge="Ed25519"
              icon={<Icon3D name="database" className="h-6 w-6" />}
              accent="var(--accent)"
              sparkline={[1, 2, 2, 3, Math.max(3, data.kpis.totalTenants)]}
              onClick={() => setTab('overview')}
            />
            <KpiCard
              index={1}
              label="المقاعد المباعة / المستخدمة"
              value={`${data.kpis.usedSeats} / ${data.kpis.totalLicensedSeats}`}
              sub="حماية hard cap مفعّلة لحظيًا"
              badge={`${data.kpis.totalLicensedSeats > 0 ? Math.round((data.kpis.usedSeats / data.kpis.totalLicensedSeats) * 100) : 0}%`}
              icon={<Icon3D name="partners" className="h-6 w-6" />}
              accent="#38BDF8"
              sparkline={[4, 6, 8, 9, Math.max(1, data.kpis.usedSeats)]}
              onClick={() => setTab('overview')}
            />
            <KpiCard
              index={2}
              label="التعديلات الموثّقة مركزيًا"
              value={fmtNum(stats.totalChanges, 0)}
              sub={`${stats.last24hChanges} آخر 24 ساعة · ${stats.activeActors} مستخدم`}
              badge={`v${stats.latestVersion}`}
              icon={<Icon3D name="shield" className="h-6 w-6" />}
              accent="#c084fc"
              sparkline={[3, 6, 9, 11, Math.max(12, stats.totalChanges)]}
              onClick={() => setTab('changes')}
            />
            <KpiCard
              index={3}
              label="إجمالي التحصيلات (SaaS)"
              value={fmtMoney(data.kpis.totalRevenueUsd, 'USD')}
              sub={data.kpis.expiringSoon > 0 ? `${data.kpis.expiringSoon} اشتراك يقترب من الانتهاء` : 'جميع الاشتراكات مستقرة'}
              badge={data.kpis.expiringSoon > 0 ? `${data.kpis.expiringSoon} تنبيه` : 'مستقر'}
              icon={<Icon3D name="revenue" className="h-6 w-6" />}
              accent="#10B981"
              sparkline={[1200, 2100, 3400, 4800, Math.max(5000, Number(data.kpis.totalRevenueUsd) || 0)]}
            />
          </div>

          {/* Animated Spring Segmented Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
              layoutId="control-plane-main-tabs"
              value={tab}
              onChange={setTab}
              options={[
                {
                  id: 'overview',
                  label: 'الشركات والتراخيص',
                  icon: <Icon3D name="building" size="sm" glow={false} />,
                  badge: data.tenants?.length ?? 0,
                },
                {
                  id: 'changes',
                  label: 'سجل التعديلات المركزي',
                  icon: <Icon3D name="history" size="sm" glow={false} />,
                  badge: stats.totalChanges,
                },
                {
                  id: 'releases',
                  label: 'إصدارات وتطويرات النظام',
                  icon: <Icon3D name="rocket" size="sm" glow={false} />,
                  badge: releases.length,
                },
                {
                  id: 'tickets',
                  label: 'التذاكر والسياسات المركزية',
                  icon: <Icon3D name="sliders" size="sm" glow={false} />,
                  badge: tickets.length,
                },
              ]}
            />
            <span
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 bravo-pulse-dot" />
              <span>التسجيل التلقائي لجميع التعديلات مفعّل</span>
            </span>
          </div>

          <AnimatePresence mode="wait">
            {tab === 'overview' && (
              <motion.div
                key="cp-overview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-5"
              >
                {(data.expiryAlerts || []).length > 0 && (
                  <div
                    className="bravo-tile-interactive rounded-2xl border border-amber-400/50 p-4 text-xs space-y-2 text-white shadow-sm"
                    style={{
                      background: 'linear-gradient(135deg, #b45309 0%, #92400e 55%, #78350f 100%)',
                      '--tile-accent': '#fde047',
                    } as React.CSSProperties}
                  >
                    <div className="font-extrabold text-white flex items-center gap-1.5">
                      <Icon3D name="alert" className="h-5 w-5" glow={false} /> اشتراكات تقترب من الانتهاء (لا يتم حذف البيانات مطلقًا عند الانتهاء!)
                    </div>
                    {data.expiryAlerts.map((t) => (
                      <div key={t.tenantId} className="flex items-center justify-between pt-2 border-t border-white/20 text-white/95">
                        <span>
                          <strong>{t.companyName}</strong> ({t.slug}) — متبقي{' '}
                          <span className="font-num font-bold text-white">{t.daysLeft} يوم</span> ({String(t.endsAt).slice(0, 10)})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void act(
                              { action: 'renew', tenantId: t.tenantId, durationMonths: 1 },
                              `تم تجديد اشتراك ${t.slug} شهرًا وإعادة توقيع الترخيص وتوثيق التعديل!`
                            )
                          }
                          className="bravo-btn rounded-lg bg-white text-amber-950 px-2.5 py-1 text-[11px] font-extrabold shadow-xs"
                        >
                          تجديد +1 شهر
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <DataTable
                  rows={data.tenants || []}
                  enablePrint
                  columns={[
                    {
                      key: 'co',
                      header: 'الشركة / قاعدة البيانات',
                      sortValue: (r) => r.company_name,
                      render: (r) => (
                        <div>
                          <div className="font-extrabold flex items-center justify-center gap-1.5">
                            <span>{r.company_name}</span>
                            {r.is_beta_canary && (
                              <span className="rounded-md bg-purple-500/20 border border-purple-400/35 px-1.5 py-0.5 text-[9.5px] font-bold text-purple-300">
                                Canary
                              </span>
                            )}
                          </div>
                          <div className="font-num text-[10px] opacity-65">
                            {r.db_name} (schema: public · v{r.db_version})
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: 'pl',
                      header: 'الباقة / النوع',
                      render: (r) => (
                        <div>
                          <div className="font-bold">{r.plan_name_ar}</div>
                          <div className="text-[10px] opacity-65 font-num">
                            {r.sale_type} · {r.license_key}
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: 'st',
                      header: 'المقاعد',
                      align: 'center',
                      sortValue: (r) => Number(r.used_seats),
                      render: (r) => (
                        <span className="font-num font-bold">
                          {r.used_seats} / {r.seat_limit}
                        </span>
                      ),
                    },
                    {
                      key: 'ex',
                      header: 'الانتهاء',
                      render: (r) => (
                        <span className="font-num text-[11px]">
                          {r.sale_type === 'lifetime' ? 'دائم (Perpetual)' : r.ends_at ? String(r.ends_at).slice(0, 10) : '—'}
                        </span>
                      ),
                    },
                    {
                      key: 'status',
                      header: 'الحالة',
                      align: 'center',
                      render: (r) => <StatusBadge status={r.status} />,
                    },
                    {
                      key: 'act',
                      header: 'إدارة الترخيص والقاعدة',
                      align: 'center',
                      render: (r) => (
                        <div className="inline-flex flex-wrap justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => void switchTenant(r.slug)}
                            className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold inline-flex items-center gap-1"
                            style={{ borderColor: 'var(--accent)', color: 'var(--accent-bright)' }}
                          >
                            <Icon3D name="exchange" size="xs" glow={false} /> دخول DB
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditTenant(r)}
                            className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold inline-flex items-center gap-1"
                            style={{ borderColor: 'var(--border-medium)' }}
                            title="تعديل بيانات الشركة"
                          >
                            <Icon3D name="edit" size="xs" glow={false} /> تعديل
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void act(
                                { action: 'add_seats', tenantId: r.id, deltaSeats: 2 },
                                `تمت إضافة +2 مقعد لشركة ${r.slug} وتوثيق التعديل!`
                              )
                            }
                            className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            +2 مقعد
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void act(
                                { action: 'toggle_canary', tenantId: r.id },
                                r.is_beta_canary ? `تم إيقاف Canary لـ ${r.slug}` : `تم تفعيل Canary لـ ${r.slug}`
                              )
                            }
                            className={`bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold ${
                              r.is_beta_canary ? 'border-purple-400/50 text-purple-300' : 'border-white/15 opacity-75'
                            }`}
                          >
                            Canary
                          </button>
                          {r.sale_type !== 'lifetime' && (
                            <button
                              type="button"
                              onClick={() =>
                                void act(
                                  { action: 'renew', tenantId: r.id, durationMonths: 12 },
                                  `تم تجديد ${r.slug} سنة كاملة وتحديث التوقيع وتوثيق التعديل!`
                                )
                              }
                              className="bravo-btn rounded-lg border border-emerald-500/40 text-emerald-300 px-2 py-1 text-[10px] font-bold inline-flex items-center gap-0.5"
                            >
                              <Icon3D name="refresh" size="xs" glow={false} /> تجديد
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void act(
                                { action: r.status === 'suspended' ? 'activate' : 'suspend', tenantId: r.id },
                                r.status === 'suspended' ? 'تم إعادة التفعيل وتوثيق التعديل' : 'تم التعليق مع الحفاظ التام على البيانات'
                              )
                            }
                            className={`bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold inline-flex items-center gap-0.5 ${
                              r.status === 'suspended'
                                ? 'border-emerald-500/40 text-emerald-300'
                                : 'border-rose-500/40 text-rose-300'
                            }`}
                          >
                            {r.status === 'suspended' ? (
                              <>
                                <Icon3D name="play" size="xs" glow={false} /> تفعيل
                              </>
                            ) : (
                              <>
                                <Icon3D name="pause" size="xs" glow={false} /> تعليق
                              </>
                            )}
                          </button>
                        </div>
                      ),
                    },
                  ]}
                />

                {/* Live Recent Central Changes Strip + Payments + Devices (3 Executive Spotlight Cards) */}
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 text-xs">
                  <SpotlightCard spotColor="#c084fc" className="p-5 flex flex-col gap-3">
                    <div className="relative z-10 flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white border border-white/20 shadow-xs"
                          style={{ background: 'linear-gradient(135deg, #c026d3 0%, #701a75 100%)' }}
                        >
                          <Icon3D name="history" size="sm" glow={false} />
                        </span>
                        <div className="min-w-0">
                          <h4 className="font-extrabold truncate">آخر التعديلات الموثّقة</h4>
                          <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            {stats.totalChanges} سجل حي عبر النظام
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('changes')}
                        className="bravo-btn inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 text-[10px] font-extrabold text-white shrink-0"
                        style={{ background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)' }}
                      >
                        <span>السجل الكامل</span>
                        <Icon3D name="arrow_go" size="xs" glow={false} />
                      </button>
                    </div>
                    <div className="relative z-10 space-y-2 max-h-64 overflow-y-auto pe-0.5">
                      {auditLogs.slice(0, 6).map((log) => {
                        const sm = SOURCE_META[log.source] || SOURCE_META.central;
                        return (
                          <button
                            key={log.id}
                            type="button"
                            onClick={() => {
                              setExpandedLogId(log.id);
                              setTab('changes');
                            }}
                            className="bravo-tile-interactive w-full text-start rounded-xl border px-3 py-2.5 ps-3.5 cursor-pointer space-y-1"
                            style={{
                              background: 'var(--bg-elevated)',
                              borderColor: 'var(--border-subtle)',
                              '--tile-accent': sm.color,
                            } as React.CSSProperties}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-[11.5px] truncate">
                                {log.titleAr || ACTION_LABELS_AR[log.action] || log.action}
                              </span>
                              <span className="font-num text-[9.5px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                                {formatDateTimeAr(log.created_at)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                              <span
                                className="h-1.5 w-1.5 rounded-full shrink-0"
                                style={{ background: sm.color }}
                              />
                              <span className="truncate">{summarizeDetails(log)}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </SpotlightCard>

                  <SpotlightCard spotColor="#10b981" className="p-5 flex flex-col gap-3">
                    <div className="relative z-10 flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white border border-white/20 shadow-xs"
                          style={{ background: 'linear-gradient(135deg, #059669 0%, #065f46 100%)' }}
                        >
                          <Icon3D name="revenue" className="h-5 w-5" glow={false} />
                        </span>
                        <div>
                          <h4 className="font-extrabold">سجل المدفوعات والتحصيلات</h4>
                          <p className="text-[10.5px] font-num" style={{ color: 'var(--text-muted)' }}>
                            {data.payments?.length ?? 0} عملية محصّلة
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="relative z-10 space-y-2 max-h-64 overflow-y-auto pe-0.5">
                      {(data.payments || []).slice(0, 8).map((p) => (
                        <div
                          key={p.id}
                          className="bravo-tile-interactive flex justify-between items-center rounded-xl border px-3 py-2.5 ps-3.5"
                          style={{
                            background: 'var(--bg-elevated)',
                            borderColor: 'var(--border-subtle)',
                            '--tile-accent': '#10b981',
                          } as React.CSSProperties}
                        >
                          <div className="min-w-0">
                            <div className="font-extrabold truncate">{p.company_name}</div>
                            <div className="text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                              {p.method} · {String(p.paid_at || '').slice(0, 10)}
                            </div>
                          </div>
                          <span className="font-num font-black text-emerald-400 shrink-0">
                            {fmtMoney(p.amount, p.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </SpotlightCard>

                  <SpotlightCard spotColor="#38bdf8" className="p-5 flex flex-col gap-3">
                    <div className="relative z-10 flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white border border-white/20 shadow-xs"
                          style={{ background: 'linear-gradient(135deg, #0284c7 0%, #075985 100%)' }}
                        >
                          <Icon3D name="sync_center" className="h-5 w-5" glow={false} />
                        </span>
                        <div>
                          <h4 className="font-extrabold">الأجهزة المرخّصة</h4>
                          <p className="text-[10.5px] font-num" style={{ color: 'var(--text-muted)' }}>
                            {data.devices?.length ?? 0} جهاز مسجّل
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="relative z-10 max-h-64 overflow-y-auto space-y-2 pe-0.5">
                      {(data.devices || []).slice(0, 12).map((d) => (
                        <div
                          key={d.id}
                          className="bravo-tile-interactive flex justify-between items-center gap-2 rounded-xl border px-3 py-2.5 ps-3.5"
                          style={{
                            background: 'var(--bg-elevated)',
                            borderColor: 'var(--border-subtle)',
                            '--tile-accent': d.is_blocked ? '#f43f5e' : '#38bdf8',
                          } as React.CSSProperties}
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate">
                              <strong>{d.tenant_slug}</strong> · {d.device_name}
                            </div>
                            <div className="text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                              {d.platform} · v{d.app_version}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void act(
                                { action: 'toggle_device', deviceId: d.id, block: !d.is_blocked },
                                d.is_blocked ? 'تم فك حظر الجهاز وتوثيق التعديل' : 'تم حظر الجهاز وتوثيق التعديل'
                              )
                            }
                            className={`bravo-btn text-[10px] font-extrabold px-2.5 py-1 rounded-lg border shrink-0 ${
                              d.is_blocked
                                ? 'border-rose-500/45 text-rose-300 bg-rose-500/10'
                                : 'border-emerald-500/45 text-emerald-300 bg-emerald-500/10'
                            }`}
                          >
                            {d.is_blocked ? 'محظور' : 'نشط'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </SpotlightCard>
                </div>
              </motion.div>
            )}

            {tab === 'changes' && (
              <motion.div
                key="cp-changes"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                {/* Summary Strip */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  {[
                    { id: 'central' as const, label: 'تعديلات النظام المركزي', val: stats.centralChanges, color: '#c026d3' },
                    { id: 'tenant' as const, label: 'تعديلات الشركات والوحدات', val: stats.tenantChanges, color: '#0284c7' },
                    { id: 'platform_update' as const, label: 'تطويرات وإصدارات المنصة', val: stats.systemUpdates, color: '#059669' },
                    { id: 'ui_policy' as const, label: 'تعديلات المظهر والحركة', val: stats.uiChanges, color: '#d97706' },
                  ].map((s) => {
                    const active = sourceFilter === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSourceFilter(active ? 'all' : s.id)}
                        className="bravo-tile-interactive rounded-2xl border p-3.5 ps-4 text-start cursor-pointer"
                        style={{
                          background: active
                            ? `color-mix(in srgb, ${s.color} 18%, var(--bg-elevated))`
                            : 'var(--bg-glass)',
                          borderColor: active ? s.color : 'var(--border-medium)',
                          '--tile-accent': s.color,
                        } as React.CSSProperties}
                      >
                        <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          {s.label}
                        </div>
                        <div className="font-num text-xl font-black mt-1" style={{ color: s.color }}>
                          {fmtNum(s.val, 0)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Filter Bar */}
                <SpotlightCard className="p-4 space-y-3">
                  <div className="relative z-10 flex flex-col lg:flex-row lg:items-center gap-2.5">
                    <div className="relative flex-1 min-w-[200px]">
                      <Icon3D name="search" size="sm" glow={false} className="absolute top-1/2 -translate-y-1/2 start-3 opacity-55 pointer-events-none" />
                      <input
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="ابحث في التعديلات بالاسم أو الكود أو البريد أو الشركة أو الإصدار..."
                        className="bravo-input w-full ps-9 pe-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <BravoSelect
                        value={sourceFilter}
                        onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
                        className="bravo-input px-3 py-2 text-xs min-w-[150px]"
                      >
                        <option value="all">كل المصادر</option>
                        <option value="central">النظام المركزي</option>
                        <option value="tenant">تعديلات الشركات</option>
                        <option value="platform_update">تطويرات المنصة</option>
                        <option value="ui_policy">المظهر والحركة</option>
                      </BravoSelect>
                      <BravoSelect
                        value={tenantFilter}
                        onChange={(e) => setTenantFilter(e.target.value)}
                        className="bravo-input px-3 py-2 text-xs min-w-[150px]"
                      >
                        <option value="all">كل الشركات</option>
                        {(data.tenants || []).map((t) => (
                          <option key={t.id} value={t.slug}>
                            {t.company_name} ({t.slug})
                          </option>
                        ))}
                      </BravoSelect>
                      <BravoSelect
                        value={moduleFilter}
                        onChange={(e) => setModuleFilter(e.target.value)}
                        className="bravo-input px-3 py-2 text-xs min-w-[150px]"
                      >
                        <option value="all">كل الوحدات</option>
                        {availableModules.map((m) => (
                          <option key={m} value={m}>
                            {MODULE_LABELS_AR[m] || m}
                          </option>
                        ))}
                      </BravoSelect>
                      <button
                        type="button"
                        onClick={() => setLogOpen(true)}
                        className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                      >
                        <Icon3D name="plus" size="sm" glow={false} /> توثيق تعديل جديد
                      </button>
                    </div>
                  </div>
                  <div className="relative z-10 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      يُعرض <strong className="font-num text-[var(--text-primary)]">{filteredLogs.length}</strong> من{' '}
                      <strong className="font-num">{auditLogs.length}</strong> تعديل موثّق تلقائيًا
                    </span>
                    {(logSearch || sourceFilter !== 'all' || tenantFilter !== 'all' || moduleFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogSearch('');
                          setSourceFilter('all');
                          setTenantFilter('all');
                          setModuleFilter('all');
                        }}
                        className="font-bold hover:underline cursor-pointer"
                        style={{ color: 'var(--accent-bright)' }}
                      >
                        إعادة ضبط الفلاتر
                      </button>
                    )}
                  </div>
                </SpotlightCard>

                {/* Live Interactive Change Timeline */}
                <div className="space-y-2.5">
                  {filteredLogs.length === 0 ? (
                    <div className="bravo-card py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      لا توجد تعديلات مطابقة لمعايير البحث الحالية.
                    </div>
                  ) : (
                    filteredLogs.map((log, idx) => {
                      const sm = SOURCE_META[log.source] || SOURCE_META.central;
                      const expanded = expandedLogId === log.id;
                      const title = log.titleAr || ACTION_LABELS_AR[log.action] || log.action;
                      const summary = summarizeDetails(log);
                      const hasDiff = Boolean(log.details?.before !== undefined || log.details?.after !== undefined);
                      return (
                        <motion.div
                          key={log.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.22, delay: Math.min(idx, 10) * 0.025, ease: [0.22, 1, 0.36, 1] }}
                          className="bravo-tile-interactive rounded-2xl border p-4 ps-5 text-xs"
                          style={{
                            background: 'var(--bg-glass)',
                            borderColor: expanded ? sm.color : 'var(--border-medium)',
                            '--tile-accent': sm.color,
                          } as React.CSSProperties}
                        >
                          <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className="bravo-badge-hover inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white border border-white/20 shadow-xs"
                                  style={{ background: sm.bg }}
                                >
                                  {sm.label}
                                </span>
                                <span className="bravo-code-chip">
                                  {MODULE_LABELS_AR[log.module] || log.module}
                                </span>
                                {log.tenantSlug && (
                                  <span
                                    className="rounded-md border px-2 py-0.5 text-[10px] font-bold font-num"
                                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                                  >
                                    {log.tenantSlug}
                                  </span>
                                )}
                                {log.department && <DeptBadge department={log.department} />}
                                {log.version && (
                                  <span className="rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 px-1.5 py-0.5 font-num text-[10px] font-extrabold">
                                    v{log.version}
                                  </span>
                                )}
                                {log.commitRef && (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-white/5 border border-white/10 px-1.5 py-0.5 font-num text-[10px] opacity-80">
                                    <Icon3D name="git_commit" size="xs" glow={false} /> {log.commitRef}
                                  </span>
                                )}
                              </div>
                              <div className="text-[13px] font-extrabold leading-snug">{title}</div>
                              <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                {summary}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                                <span>بواسطة: <strong className="text-[var(--text-secondary)]">{log.actor}</strong></span>
                                <span>·</span>
                                <span>الرمز: {log.action}</span>
                              </div>
                            </div>
                            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                              <div className="text-end">
                                <div className="text-[11px] font-extrabold" style={{ color: sm.color }}>
                                  {formatDateTimeAr(log.created_at)}
                                </div>
                                <div className="font-num text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                                  {String(log.created_at || '').replace('T', ' ').slice(0, 19)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setExpandedLogId(expanded ? null : log.id)}
                                className="bravo-btn bravo-btn-ghost rounded-lg px-2.5 py-1 text-[10.5px] font-bold inline-flex items-center gap-1"
                              >
                                <span>{expanded ? 'إخفاء التفاصيل' : hasDiff ? 'عرض الفروقات' : 'التفاصيل'}</span>
                                {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              </button>
                            </div>
                          </div>

                          <AnimatePresence>
                            {expanded && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div
                                  className="mt-3 pt-3 border-t grid grid-cols-1 md:grid-cols-2 gap-2.5"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  {log.details?.before !== undefined && (
                                    <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3">
                                      <div className="text-[10px] font-extrabold text-rose-300 mb-1">قبل التعديل (Before)</div>
                                      <pre dir="ltr" className="font-num text-[10.5px] whitespace-pre-wrap break-all opacity-90 max-h-44 overflow-y-auto bravo-menu-scroll">
                                        {JSON.stringify(log.details.before, null, 2)}
                                      </pre>
                                    </div>
                                  )}
                                  {log.details?.after !== undefined && (
                                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                                      <div className="text-[10px] font-extrabold text-emerald-300 mb-1">بعد التعديل (After)</div>
                                      <pre dir="ltr" className="font-num text-[10.5px] whitespace-pre-wrap break-all opacity-90 max-h-44 overflow-y-auto bravo-menu-scroll">
                                        {JSON.stringify(log.details.after, null, 2)}
                                      </pre>
                                    </div>
                                  )}
                                  {!hasDiff && (
                                    <div
                                      className="md:col-span-2 rounded-xl border p-3"
                                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                                    >
                                      <div className="text-[10px] font-extrabold mb-1" style={{ color: 'var(--text-muted)' }}>
                                        بيانات السجل الكاملة (Target: {log.target_type} / {log.target_id})
                                      </div>
                                      <pre dir="ltr" className="font-num text-[10.5px] whitespace-pre-wrap break-all opacity-90 max-h-44 overflow-y-auto bravo-menu-scroll">
                                        {JSON.stringify(log.details, null, 2)}
                                      </pre>
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}

            {tab === 'releases' && (
              <motion.div
                key="cp-releases"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold">سجل الإصدارات والتطويرات الموقّعة (Ed25519 + SHA-256)</h3>
                    <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                      جميع التعديلات والتحديثات الرئيسية المطبّقة على منصة BRAVO ERP 2027 ومرتبطة بمركز التحديثات
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection('update_center')}
                    className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5"
                  >
                    <Icon3D name="rocket" size="sm" glow={false} /> فتح مركز التحديثات والطرح
                  </button>
                </div>

                <div className="space-y-3">
                  {releases.map((r, i) => (
                    <motion.div
                      key={r.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, delay: i * 0.04 }}
                    >
                      <SpotlightCard
                        spotColor={r.status === 'completed' ? '#10b981' : '#f59e0b'}
                        className="p-5 space-y-3 text-xs"
                      >
                        <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-num text-base font-black" style={{ color: 'var(--accent-bright)' }}>
                                v{r.version}
                              </span>
                              <StatusBadge status={r.status} />
                              <StatusBadge status={r.channel} />
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 px-2.5 py-0.5 text-[10px] font-extrabold">
                                <Icon3D name="shield" className="h-3.5 w-3.5" glow={false} /> Ed25519 Signed
                              </span>
                              <span className="rounded-md bg-sky-500/15 border border-sky-400/30 text-sky-300 px-2 py-0.5 text-[10px] font-bold font-num">
                                Schema v{r.db_migration_version}
                              </span>
                            </div>
                            <p className="text-[12.5px] font-semibold leading-relaxed">{r.changelog_ar}</p>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {(r.updateTypes || []).map((t) => (
                                <span key={t} className="bravo-code-chip uppercase">
                                  {t}
                                </span>
                              ))}
                              <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                SHA-256: {String(r.artifact_sha256 || '').slice(0, 24)}…
                              </span>
                            </div>
                          </div>
                          <div className="text-end shrink-0 space-y-1">
                            <div className="font-num text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                              {formatDateTimeAr(r.created_at)}
                            </div>
                            <div className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {r.created_by}
                            </div>
                          </div>
                        </div>
                      </SpotlightCard>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}

            {tab === 'tickets' && (
              <motion.div
                key="cp-tickets"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="grid grid-cols-1 xl:grid-cols-12 gap-5 text-xs"
              >
                {/* Global Currency, Gleam, Language & Typography Central Policy Panel */}
                <SpotlightCard spotColor="#f59e0b" className="p-5 sm:p-6 xl:col-span-12 space-y-5">
                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white border border-white/25 shadow-sm"
                        style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #b45309 60%, #78350f 100%)' }}
                      >
                        <Icon3D name="coins" size="md" glow={false} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold">السياسة المركزية للعملات والشارات واللغة والخطوط</h3>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          تحكم موحّد في عملة البرنامج (14 عملة مربوطة بالدولار)، شارات الأسعار، سرعة وشدة اللمعان، لغة الشارة (AR/EN/FR)، وضوح النصوص، وحجم الخط — كل تعديل يُوثَّق فوريًا في سجل النظام المركزي
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        className="rounded-xl border px-3 py-1.5 inline-flex items-center gap-2 text-sm font-black"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)' }}
                      >
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>معاينة:</span>
                        {fmtMoney(196756)}
                      </div>
                      <button
                        type="button"
                        onClick={() => openSettingsTab('fx')}
                        className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5"
                      >
                        <span>استوديو الصرف الكامل</span>
                        <Icon3D name="arrow_go" size="sm" glow={false} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resetCurrencyPolicy();
                          toast('تمت استعادة السياسة الافتراضية لشارات العملات وتوثيقها مركزيًا', 'info');
                          window.setTimeout(() => void load(true), 240);
                        }}
                        className="bravo-btn bravo-btn-ghost rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1"
                      >
                        <Icon3D name="reset" size="sm" glow={false} />
                        <span>افتراضي</span>
                      </button>
                    </div>
                  </div>

                  {/* Row 1: Active Global Currency + USD Live Sync */}
                  <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                    <div className="lg:col-span-5 flex flex-wrap items-center gap-2.5">
                      <span className="text-[11px] font-extrabold shrink-0" style={{ color: 'var(--text-secondary)' }}>
                        العملة النشطة:
                      </span>
                      <div className="flex-1 min-w-[190px]">
                        <BravoSelect
                          value={activeCurrency}
                          onChange={(e) => {
                            setActiveCurrency(e.target.value);
                            window.setTimeout(() => void load(true), 240);
                          }}
                          className="bravo-input w-full px-3 py-2 text-xs font-extrabold"
                        >
                          {WORLD_CURRENCIES.map((c) => (
                            <option key={c.code} value={c.code}>
                              {currencyDisplayLocale === 'en'
                                ? `${c.code} — ${c.nameEn}`
                                : `${getCurrencyName(c.code, currencyDisplayLocale)} (${getCurrencyShortLabel(c.code, currencyDisplayLocale)})`}
                            </option>
                          ))}
                        </BravoSelect>
                      </div>
                      <CurrencyBadge
                        code={activeCurrency}
                        size="sm"
                        gleam
                        live={fxMeta.isLive}
                        usdRate={activeCurrency === 'USD' ? 1 : usdRates[activeCurrency] || 1}
                        locale={currencyDisplayLocale}
                      />
                    </div>

                    <div className="lg:col-span-7 flex flex-wrap items-center lg:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAutoSyncFx(!fxMeta.autoSync);
                          toast(!fxMeta.autoSync ? 'تم تفعيل التحديث التلقائي للأسعار' : 'تم إيقاف التحديث التلقائي للأسعار', 'success');
                          window.setTimeout(() => void load(true), 240);
                        }}
                        className="rounded-xl border px-3 py-2 text-[11px] font-extrabold inline-flex items-center gap-2 cursor-pointer"
                        style={
                          fxMeta.autoSync
                            ? { background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(52,211,153,0.48)', color: '#6ee7b7' }
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                        }
                      >
                        <span className={fxMeta.autoSync ? 'bravo-currency-live-dot' : 'h-2 w-2 rounded-full bg-slate-400'} />
                        <span>التحديث التلقائي من الدولار: {fxMeta.autoSync ? 'مفعّل' : 'موقوف'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={fxSyncing}
                        onClick={async () => {
                          await refreshFxRates();
                          window.setTimeout(() => void load(true), 280);
                        }}
                        className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-[11px] font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <Icon3D name="refresh" size="sm" glow={false} className={`.5 .5 ${fxSyncing ? 'animate-spin' : ''}`} />
                        <span>{fxSyncing ? 'جارٍ المزامنة...' : 'مزامنة أسعار الصرف الآن'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Currency Chip / Gleam / Speed / Intensity Controls */}
                  <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !currencyPolicy.showChips;
                        updateCurrencyPolicy({ showChips: next }, next ? 'تفعيل شارة العملة في كل البرنامج' : 'إيقاف شارة العملة (عرض نصي)');
                        toast(next ? 'تم تفعيل شارة العملة بجانب كل سعر' : 'تم التحويل للعرض النصي النظيف', 'success');
                        window.setTimeout(() => void load(true), 240);
                      }}
                      className="bravo-tile-interactive rounded-2xl border p-3.5 ps-4 text-start cursor-pointer flex items-start justify-between gap-2.5"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: currencyPolicy.showChips ? 'rgba(52,211,153,0.48)' : 'var(--border-subtle)',
                        '--tile-accent': currencyPolicy.showChips ? '#10b981' : '#64748b',
                      } as React.CSSProperties}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-extrabold text-[11.5px]">إظهار شارة العملة في كل مكان</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {currencyPolicy.showChips ? 'مفعّلة بجانب 155+ سعر وحقل إدخال' : 'عرض نصي عادي بدون كبسولة'}
                        </div>
                      </div>
                      <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${currencyPolicy.showChips ? 'bg-emerald-500 justify-end' : 'bg-slate-600/70 justify-start'}`}>
                        <span className="h-4 w-4 rounded-full bg-white shadow" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !currencyPolicy.gleamEnabled;
                        updateCurrencyPolicy({ gleamEnabled: next }, next ? 'تفعيل لمعان شارات العملات المتحرك' : 'تثبيت لمعان شارات العملات (بدون حركة)');
                        toast(next ? 'تم تفعيل اللمعان المعدني المتحرّك' : 'تم تثبيت اللمعان الزجاجي بدون حركة', 'success');
                        window.setTimeout(() => void load(true), 240);
                      }}
                      className="bravo-tile-interactive rounded-2xl border p-3.5 ps-4 text-start cursor-pointer flex items-start justify-between gap-2.5"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: currencyPolicy.gleamEnabled ? 'rgba(251,191,36,0.52)' : 'var(--border-subtle)',
                        '--tile-accent': currencyPolicy.gleamEnabled ? '#f59e0b' : '#64748b',
                      } as React.CSSProperties}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-extrabold text-[11.5px]">اللمعان المعدني المتحرّك</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {currencyPolicy.gleamEnabled ? 'شعاع مائل ناعم خالي من الرعشة' : 'بريق معدني ثابت فقط'}
                        </div>
                      </div>
                      <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${currencyPolicy.gleamEnabled ? 'bg-amber-500 justify-end' : 'bg-slate-600/70 justify-start'}`}>
                        <span className="h-4 w-4 rounded-full bg-white shadow" />
                      </span>
                    </button>

                    <div className="rounded-2xl border p-3.5 space-y-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <div className="flex items-center justify-between text-[11px] font-extrabold">
                        <span>سرعة اللمعان</span>
                        <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {currencyPolicy.gleamSpeed === 'calm' ? '9.5s' : currencyPolicy.gleamSpeed === 'lively' ? '3.6s' : '5.6s'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { id: 'calm', label: 'هادئ' },
                          { id: 'balanced', label: 'متوازن' },
                          { id: 'lively', label: 'نشيط' },
                        ] as const).map((sp) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => {
                              updateCurrencyPolicy({ gleamSpeed: sp.id }, `تغيير سرعة لمعان العملات إلى (${sp.label})`);
                              window.setTimeout(() => void load(true), 240);
                            }}
                            className={`bravo-btn rounded-lg py-1.5 text-[10.5px] font-extrabold border ${currencyPolicy.gleamSpeed === sp.id ? 'bravo-btn-primary border-transparent' : ''}`}
                            style={currencyPolicy.gleamSpeed === sp.id ? undefined : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                          >
                            {sp.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl border p-3.5 space-y-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <div className="text-[11px] font-extrabold">شدة وسطوع اللمعان</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { id: 'soft', label: 'خفيف' },
                          { id: 'rich', label: 'فاخر' },
                          { id: 'brilliant', label: 'قوي' },
                        ] as const).map((it) => (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => {
                              updateCurrencyPolicy({ gleamIntensity: it.id }, `تغيير شدة لمعان العملات إلى (${it.label})`);
                              window.setTimeout(() => void load(true), 240);
                            }}
                            className={`bravo-btn rounded-lg py-1.5 text-[10.5px] font-extrabold border ${currencyPolicy.gleamIntensity === it.id ? 'bravo-btn-primary border-transparent' : ''}`}
                            style={currencyPolicy.gleamIntensity === it.id ? undefined : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                          >
                            {it.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Badge Language + UI Language + High-Clarity Text + Global Font Scale */}
                  <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="xl:col-span-5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-extrabold me-1" style={{ color: 'var(--text-secondary)' }}>
                        لغة شارة العملة:
                      </span>
                      {([
                        { id: 'auto', label: 'تلقائي (AR/EN/FR)' },
                        { id: 'ar', label: 'عربي فقط' },
                        { id: 'en', label: 'English' },
                        { id: 'fr', label: 'Français' },
                      ] as const).map((lg) => (
                        <button
                          key={lg.id}
                          type="button"
                          onClick={() => {
                            updateCurrencyPolicy({ badgeLanguage: lg.id }, `تحديد لغة شارات العملات: ${lg.label}`);
                            window.setTimeout(() => void load(true), 240);
                          }}
                          className={`bravo-btn rounded-lg px-2.5 py-1.5 text-[10.5px] font-extrabold border ${currencyPolicy.badgeLanguage === lg.id ? 'bravo-btn-primary border-transparent' : ''}`}
                          style={currencyPolicy.badgeLanguage === lg.id ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        >
                          {lg.label}
                        </button>
                      ))}
                    </div>

                    <div className="xl:col-span-7 flex flex-wrap items-center xl:justify-end gap-2">
                      <div className="inline-flex items-center gap-1 rounded-xl border p-1" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                        {([
                          { id: 'ar', label: 'العربية' },
                          { id: 'en', label: 'EN' },
                          { id: 'fr', label: 'FR' },
                        ] as const).map((loc) => (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => {
                              setLocale(loc.id);
                              window.setTimeout(() => void load(true), 240);
                            }}
                            className={`rounded-lg px-2 py-1 text-[10.5px] font-extrabold cursor-pointer ${locale === loc.id ? 'bravo-btn-primary' : ''}`}
                          >
                            {loc.label}
                          </button>
                        ))}
                      </div>

                      <div
                        className="inline-flex items-center gap-1 rounded-xl border p-1"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        data-numeral-raw="true"
                        title="محرك الأرقام التلقائي: يوحّد جميع الأرقام الحالية والجديدة في البرنامج كله ويحوّل الإدخال العربي تلقائيًا"
                      >
                        <span className="text-[10px] font-bold px-1.5" style={{ color: 'var(--text-muted)' }}>
                          الأرقام:
                        </span>
                        {([
                          { id: 'auto', label: `تلقائي (${effectiveNumeralStyle === 'arabic_indic' ? '١٢٣' : '123'})` },
                          { id: 'arabic_indic', label: '١٢٣ عربي' },
                          { id: 'western', label: '123 إنجليزي' },
                        ] as const).map((ns) => (
                          <button
                            key={ns.id}
                            type="button"
                            onClick={() => {
                              setNumeralStyle(ns.id);
                              toast(
                                ns.id === 'auto'
                                  ? 'تم تفعيل نظام الأرقام التلقائي حسب لغة البرنامج'
                                  : ns.id === 'arabic_indic'
                                    ? 'تم تثبيت الأرقام العربية المشرقية في كل البرنامج'
                                    : 'تم تثبيت الأرقام الإنجليزية القياسية في كل البرنامج',
                                'success'
                              );
                              window.setTimeout(() => void load(true), 240);
                            }}
                            className={`rounded-lg px-2 py-1 text-[10.5px] font-extrabold cursor-pointer ${numeralStyle === ns.id ? 'bravo-btn-primary' : ''}`}
                          >
                            {ns.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const next = textClarity === 'high' ? 'standard' : 'high';
                          setTextClarity(next);
                          toast(next === 'high' ? 'تم تفعيل وضع توضيح النصوص الفائق' : 'تم التحويل للوضوح القياسي', 'success');
                          window.setTimeout(() => void load(true), 240);
                        }}
                        className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 text-[10.5px] font-extrabold inline-flex items-center gap-1.5"
                      >
                        <Icon3D name="type_font" size="sm" glow={false} />
                        <span>وضوح النصوص: {textClarity === 'high' ? 'فائق ✓' : 'قياسي'}</span>
                      </button>

                      <div className="inline-flex items-center gap-1">
                        <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>الخط:</span>
                        {FONT_SCALE_PRESETS.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => setFontScale(p.value)}
                            className={`rounded-lg px-2 py-1 font-num text-[10px] font-extrabold border cursor-pointer ${fontScale === p.value ? 'bravo-btn-primary border-transparent' : ''}`}
                            style={fontScale === p.value ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                          >
                            {p.value}%
                          </button>
                        ))}
                      </div>

                      {/* Quick Arabic Numeral Shape + Units/Packaging Central Controls */}
                      <div
                        className="w-full grid grid-cols-1 lg:grid-cols-2 gap-3 pt-3 mt-1 border-t"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div
                          className="rounded-xl border p-3 space-y-2"
                          style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                          data-numeral-raw="1"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[11px] font-black">شكل الأرقام العربية والفواصل والدقة</span>
                            <button
                              type="button"
                              onClick={() => openSettingsTab('engines')}
                              className="text-[10px] font-extrabold text-amber-400 hover:underline cursor-pointer"
                            >
                              استوديو الأرقام الكامل ←
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span style={{ color: 'var(--text-muted)' }}>عشري عربي:</span>
                            {(
                              [
                                { id: 'momayyez', label: '٫ (٢٤٩٫٧٥)' },
                                { id: 'dot', label: '. (٢٤٩.٧٥)' },
                                { id: 'comma', label: ', (٢٤٩,٧٥)' },
                              ] as const
                            ).map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => {
                                  updateNumeralPolicy({ arabicDecimalSep: d.id });
                                  window.setTimeout(() => void load(true), 240);
                                }}
                                className={`rounded-lg px-2 py-0.5 font-num font-extrabold border cursor-pointer ${
                                  numeralPolicy.arabicDecimalSep === d.id ? 'bravo-btn-primary border-transparent' : ''
                                }`}
                                style={numeralPolicy.arabicDecimalSep === d.id ? undefined : { borderColor: 'var(--border-subtle)' }}
                              >
                                {d.label}
                              </button>
                            ))}
                            <span className="ms-1" style={{ color: 'var(--text-muted)' }}>%:</span>
                            {(
                              [
                                { id: 'standard', label: '%' },
                                { id: 'arabic', label: '٪' },
                              ] as const
                            ).map((pc) => (
                              <button
                                key={pc.id}
                                type="button"
                                onClick={() => {
                                  updateNumeralPolicy({ arabicPercentSign: pc.id });
                                  window.setTimeout(() => void load(true), 240);
                                }}
                                className={`rounded-lg px-2 py-0.5 font-num font-extrabold border cursor-pointer ${
                                  numeralPolicy.arabicPercentSign === pc.id ? 'bravo-btn-primary border-transparent' : ''
                                }`}
                                style={numeralPolicy.arabicPercentSign === pc.id ? undefined : { borderColor: 'var(--border-subtle)' }}
                              >
                                {pc.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span style={{ color: 'var(--text-muted)' }}>فاصل الآلاف:</span>
                            {(
                              [
                                { id: 'auto', label: 'تلقائي' },
                                { id: 'arabic_comma', label: '٬' },
                                { id: 'comma', label: ',' },
                                { id: 'space', label: 'مسافة' },
                                { id: 'none', label: 'بدون' },
                              ] as const
                            ).map((th) => (
                              <button
                                key={th.id}
                                type="button"
                                onClick={() => {
                                  updateNumeralPolicy({ thousandsSep: th.id });
                                  window.setTimeout(() => void load(true), 240);
                                }}
                                className={`rounded-lg px-2 py-0.5 font-extrabold border cursor-pointer ${
                                  numeralPolicy.thousandsSep === th.id ? 'bravo-btn-primary border-transparent' : ''
                                }`}
                                style={numeralPolicy.thousandsSep === th.id ? undefined : { borderColor: 'var(--border-subtle)' }}
                              >
                                {th.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div
                          className="rounded-xl border p-3 space-y-2"
                          style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[11px] font-black">
                              وحدات القياس والعبوات والكراتين ({units.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => openSettingsTab('units')}
                              className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1 text-[10px] font-extrabold cursor-pointer"
                            >
                              + إضافة / إدارة الوحدات والعبوات ←
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                            <span>عبوات وجراكن وبراميل: <strong className="font-num text-violet-300">{containerUnits.length}</strong></span>
                            <span>·</span>
                            <span>كراتين وباليتات: <strong className="font-num text-emerald-300">{cartonUnits.length}</strong></span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            <span style={{ color: 'var(--text-muted)' }}>عرض الوحدة:</span>
                            {(
                              [
                                { id: 'auto', label: 'تلقائي' },
                                { id: 'name_ar', label: 'عربي' },
                                { id: 'code', label: 'كود' },
                                { id: 'both', label: 'الاثنان' },
                              ] as const
                            ).map((ud) => (
                              <button
                                key={ud.id}
                                type="button"
                                onClick={() => {
                                  setUnitLabelDisplay(ud.id);
                                  window.setTimeout(() => void load(true), 240);
                                }}
                                className={`rounded-lg px-2 py-0.5 font-extrabold border cursor-pointer ${
                                  unitLabelDisplay === ud.id ? 'bravo-btn-primary border-transparent' : ''
                                }`}
                                style={unitLabelDisplay === ud.id ? undefined : { borderColor: 'var(--border-subtle)' }}
                              >
                                {ud.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </SpotlightCard>

                {/* Global Motion, Hover & Spotlight Policy Panel */}
                <SpotlightCard spotColor="var(--accent)" className="p-5 sm:p-6 xl:col-span-6 space-y-4">
                  <div className="relative z-10 flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-white border border-white/20 shadow-sm"
                        style={{ background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-deep) 100%)' }}
                      >
                        <Icon3D name="sparkles" size="md" glow={false} />
                      </span>
                      <div>
                        <h3 className="text-sm font-extrabold">سياسة تأثيرات المرور والأنيميشن المركزية</h3>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          تُطبَّق فوريًا على الـ 17 صفحة وتُسجَّل تلقائيًا في سجل التعديلات المركزي
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        { key: 'hoverEffects', label: 'تأثيرات المرور ورفع البطاقات', desc: 'رفع سلس + شريط تمييز صفوف الجداول + لمعان الأزرار' },
                        { key: 'glowEffects', label: 'إضاءة Spotlight والتوهج 60fps', desc: 'بقعة ضوء تتبع المؤشر على كل البطاقات والـ KPIs' },
                        { key: 'pageTransitions', label: 'الانتقالات والظهور المتتابع', desc: 'حركة دخول متدرجة للأقسام وصفوف الجداول' },
                        { key: 'pressRipple', label: 'تأثير الضغط اللمسي للأزرار', desc: 'ارتداد ناعم عند النقر على الأزرار والبطاقات' },
                        { key: 'zoomPreview', label: 'تكبير الصور عند المرور', desc: 'Zoom ناعم داخل بطاقات التركيبات والأقسام' },
                        { key: 'glassmorphism', label: 'الزجاجية المصقولة (Glass)', desc: 'ضبابية خلفية فاخرة على الحاويات والجداول' },
                      ] as const
                    ).map((item) => {
                      const on = visual[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleMotionPolicy(item.key, item.label)}
                          className="bravo-tile-interactive rounded-2xl border p-3.5 ps-4 text-start cursor-pointer flex items-start justify-between gap-2.5"
                          style={{
                            background: 'var(--bg-elevated)',
                            borderColor: on ? 'color-mix(in srgb, var(--accent-bright) 52%, transparent)' : 'var(--border-subtle)',
                            '--tile-accent': on ? '#10b981' : '#64748b',
                          } as React.CSSProperties}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-extrabold text-[11.5px]">{item.label}</div>
                            <div className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                              {item.desc}
                            </div>
                          </div>
                          <span
                            className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                              on ? 'bg-emerald-500 justify-end' : 'bg-slate-600/70 justify-start'
                            }`}
                          >
                            <span className="h-4 w-4 rounded-full bg-white shadow" />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* 17-Section Theming + Animation Speed */}
                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setSectionTheming(!sectionTheming);
                        toast(
                          !sectionTheming ? 'تم تفعيل ألوان الـ 17 قسمًا وتوثيق التعديل' : 'تم إيقاف ألوان الأقسام المخصصة وتوثيق التعديل',
                          'success'
                        );
                        window.setTimeout(() => void load(true), 220);
                      }}
                      className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-2 text-[11px] font-extrabold inline-flex items-center gap-2"
                    >
                      <span className={`h-2 w-2 rounded-full ${sectionTheming ? 'bg-emerald-400' : 'bg-slate-400'}`} />
                      <span>ألوان وخلفيات الـ 17 قسمًا: {sectionTheming ? 'مفعّلة' : 'موقوفة'}</span>
                    </button>

                    <div className="inline-flex items-center gap-1.5">
                      <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        سرعة الحركة:
                      </span>
                      {[
                        { ms: 160, label: 'سريع' },
                        { ms: 260, label: 'متوازن' },
                        { ms: 380, label: 'سينمائي' },
                      ].map((spd) => {
                        const active = visual.durationMs === spd.ms;
                        return (
                          <button
                            key={spd.ms}
                            type="button"
                            onClick={() => {
                              updateVisualPolicy(
                                { durationMs: spd.ms },
                                `تغيير سرعة الأنيميشن إلى (${spd.label} · ${spd.ms}ms)`,
                                `durationMs = ${spd.ms}ms`
                              );
                              toast(`تم ضبط سرعة الحركة على ${spd.label} (${spd.ms}ms)`, 'success');
                              window.setTimeout(() => void load(true), 220);
                            }}
                            className={`bravo-btn rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold border ${
                              active ? 'bravo-btn-primary border-transparent' : ''
                            }`}
                            style={active ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                          >
                            {spd.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </SpotlightCard>

                {/* Support Tickets Panel */}
                <SpotlightCard spotColor="#38bdf8" className="p-5 sm:p-6 xl:col-span-6 space-y-4">
                  <div className="relative z-10 flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-white border border-white/20 shadow-sm"
                        style={{ background: 'linear-gradient(135deg, #0284c7 0%, #075985 100%)' }}
                      >
                        <Icon3D name="lifebuoy" size="md" glow={false} />
                      </span>
                      <div>
                        <h3 className="text-sm font-extrabold">تذاكر الدعم الفني للشركات ({tickets.length})</h3>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          كل تذكرة أو تحديث حالة يُضاف مباشرة لسجل التعديلات المركزي
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTicketOpen(true)}
                      className="bravo-btn bravo-btn-primary rounded-xl px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                    >
                      <Icon3D name="plus" size="sm" glow={false} /> تذكرة جديدة
                    </button>
                  </div>

                  <div className="relative z-10 space-y-2.5 max-h-[420px] overflow-y-auto pe-0.5">
                    {tickets.length === 0 ? (
                      <div className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                        لا توجد تذاكر دعم مفتوحة حاليًا.
                      </div>
                    ) : (
                      tickets.map((tk) => (
                        <div
                          key={tk.id}
                          className="bravo-tile-interactive rounded-2xl border p-3.5 ps-4 space-y-2"
                          style={{
                            background: 'var(--bg-elevated)',
                            borderColor: 'var(--border-subtle)',
                            '--tile-accent': tk.status === 'resolved' || tk.status === 'closed' ? '#10b981' : tk.priority === 'high' || tk.priority === 'critical' ? '#f43f5e' : '#38bdf8',
                          } as React.CSSProperties}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-extrabold text-[12px]">{tk.subject}</div>
                              <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                <strong>{tk.company_name}</strong> ({tk.tenant_slug}) · أولوية: {tk.priority}
                              </div>
                            </div>
                            <StatusBadge
                              status={tk.status === 'resolved' ? 'completed' : tk.status}
                              label={
                                tk.status === 'open'
                                  ? 'مفتوحة'
                                  : tk.status === 'in_progress'
                                    ? 'قيد المعالجة'
                                    : tk.status === 'resolved'
                                      ? 'تم الحل'
                                      : 'مغلقة'
                              }
                            />
                          </div>
                          {tk.notes && (
                            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                              {tk.notes}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                            <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {formatDateTimeAr(tk.created_at)}
                            </span>
                            <div className="inline-flex gap-1">
                              {tk.status !== 'in_progress' && tk.status !== 'resolved' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void act(
                                      { action: 'update_ticket', ticketId: tk.id, status: 'in_progress' },
                                      'تم تحويل التذكرة إلى قيد المعالجة وتوثيق التعديل'
                                    )
                                  }
                                  className="bravo-btn rounded-lg border border-amber-400/40 text-amber-300 px-2 py-0.5 text-[10px] font-bold"
                                >
                                  بدء المعالجة
                                </button>
                              )}
                              {tk.status !== 'resolved' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void act(
                                      { action: 'update_ticket', ticketId: tk.id, status: 'resolved' },
                                      'تم إغلاق التذكرة كمحلولة وتوثيق التعديل'
                                    )
                                  }
                                  className="bravo-btn rounded-lg border border-emerald-400/40 text-emerald-300 px-2 py-0.5 text-[10px] font-bold"
                                >
                                  تم الحل ✓
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </SpotlightCard>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      {/* Modal 1: Provision Tenant */}
      <Modal
        open={provOpen}
        onClose={() => setProvOpen(false)}
        title="إنشاء شركة جديدة + قاعدة PostgreSQL مستقلة"
        subtitle="تخصيص بيئة معزولة (public) مع ترخيص موقّع رقميًا Ed25519"
        icon={<Icon3D name="control_plane" className="h-5 w-5" glow={false} />}
        accent="#7c3aed"
        maxWidth="max-w-lg"
      >
        <form onSubmit={provisionTenant} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">الكود (Slug)</label>
              <input
                required
                dir="ltr"
                placeholder="royal-scents"
                value={prov.slug}
                onChange={(e) => setProv({ ...prov, slug: e.target.value.toLowerCase() })}
                className="bravo-input w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">العملة</label>
              <BravoSelect
                value={prov.baseCurrency}
                onChange={(e) => setProv({ ...prov, baseCurrency: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              >
                {['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'USD', 'EUR'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </BravoSelect>
            </div>
          </div>
          <div>
            <label className="font-bold block mb-1">اسم الشركة</label>
            <input
              required
              value={prov.companyName}
              onChange={(e) => setProv({ ...prov, companyName: e.target.value })}
              placeholder="مصنع رويال للعطور والتجميل"
              className="bravo-input w-full px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-bold block mb-1">نوع البيع</label>
              <BravoSelect
                value={prov.saleType}
                onChange={(e) => setProv({ ...prov, saleType: e.target.value as 'monthly' | 'annual' | 'lifetime' })}
                className="bravo-input w-full px-2.5 py-2"
              >
                <option value="monthly">شهري</option>
                <option value="annual">سنوي</option>
                <option value="lifetime">مدى الحياة</option>
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">المقاعد</label>
              <input
                type="number"
                min={1}
                required
                value={prov.seatLimit}
                onChange={(e) => setProv({ ...prov, seatLimit: e.target.value })}
                className="bravo-input font-num w-full px-2.5 py-2"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">السعر (USD)</label>
              <input
                type="number"
                min={0}
                required
                value={prov.priceAmount}
                onChange={(e) => setProv({ ...prov, priceAmount: e.target.value })}
                className="bravo-input font-num w-full px-2.5 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">اسم مدير الشركة</label>
              <input
                required
                value={prov.adminName}
                onChange={(e) => setProv({ ...prov, adminName: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">بريد المدير</label>
              <input
                type="email"
                dir="ltr"
                required
                value={prov.adminEmail}
                onChange={(e) => setProv({ ...prov, adminEmail: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="font-bold block mb-1">كلمة مرور أولية (8+ أحرف)</label>
            <input
              type="password"
              dir="ltr"
              required
              minLength={8}
              value={prov.adminPassword}
              onChange={(e) => setProv({ ...prov, adminPassword: e.target.value })}
              className="bravo-input w-full px-3 py-2"
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2.5">
              إنشاء القاعدة والترخيص Ed25519
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Edit Tenant Details (Auto-logged with before/after diff) */}
      <Modal
        open={Boolean(editTenant)}
        onClose={() => setEditTenant(null)}
        title={editTenant ? `تعديل بيانات الشركة: ${editTenant.company_name}` : ''}
        subtitle={editTenant ? `${editTenant.db_name} · يتم توثيق كل تعديل تلقائيًا في السجل المركزي` : undefined}
        icon={<Icon3D name="edit" size="sm" glow={false} />}
        accent="#c026d3"
        maxWidth="max-w-lg"
      >
        <form onSubmit={submitEditTenant} className="space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">اسم الشركة</label>
            <input
              required
              value={editForm.companyName}
              onChange={(e) => setEditForm({ ...editForm, companyName: e.target.value })}
              className="bravo-input w-full px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">كود الدولة</label>
              <input
                dir="ltr"
                maxLength={4}
                value={editForm.countryCode}
                onChange={(e) => setEditForm({ ...editForm, countryCode: e.target.value.toUpperCase() })}
                className="bravo-input font-num w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">العملة الأساسية</label>
              <BravoSelect
                value={editForm.baseCurrency}
                onChange={(e) => setEditForm({ ...editForm, baseCurrency: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              >
                {['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'USD', 'EUR'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </BravoSelect>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                dir="ltr"
                value={editForm.contactEmail}
                onChange={(e) => setEditForm({ ...editForm, contactEmail: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">الهاتف</label>
              <input
                dir="ltr"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="bravo-input font-num w-full px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="font-bold block mb-1">الرقم الضريبي</label>
            <input
              dir="ltr"
              value={editForm.taxId}
              onChange={(e) => setEditForm({ ...editForm, taxId: e.target.value })}
              className="bravo-input font-num w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="font-bold block mb-1">ملاحظات إدارية</label>
            <textarea
              rows={2}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              className="bravo-input w-full px-3 py-2"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={editForm.isBetaCanary}
              onChange={(e) => setEditForm({ ...editForm, isBetaCanary: e.target.checked })}
            />
            <span className="font-bold">إدراج الشركة ضمن قناة التحديثات التجريبية (Beta Canary)</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditTenant(null)} className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-2">
              إلغاء
            </button>
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">
              حفظ وتوثيق التعديل
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Log Manual Change to Central Audit */}
      <Modal
        open={logOpen}
        onClose={() => setLogOpen(false)}
        title="توثيق تعديل جديد في النظام المركزي"
        subtitle="إضافة سجل رسمي موثّق بالوقت والمستخدم داخل public.central_audit_logs"
        icon={<Icon3D name="history" size="sm" glow={false} />}
        accent="#059669"
        maxWidth="max-w-lg"
      >
        <form onSubmit={submitManualLog} className="space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">عنوان التعديل</label>
            <input
              required
              placeholder="مثال: تحديث سياسة التسعير أو إضافة ميزة جديدة"
              value={logForm.titleAr}
              onChange={(e) => setLogForm({ ...logForm, titleAr: e.target.value })}
              className="bravo-input w-full px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">تصنيف التعديل</label>
              <BravoSelect
                value={logForm.source}
                onChange={(e) => setLogForm({ ...logForm, source: e.target.value as CentralAuditItem['source'] })}
                className="bravo-input w-full px-3 py-2"
              >
                <option value="platform_update">تطوير / تحديث منصة</option>
                <option value="central">إجراء نظام مركزي</option>
                <option value="tenant">تعديل تشغيلي لشركة</option>
                <option value="ui_policy">تعديل مظهر وحركة</option>
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">الوحدة المرتبطة</label>
              <BravoSelect
                value={logForm.module}
                onChange={(e) => setLogForm({ ...logForm, module: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              >
                {Object.entries(MODULE_LABELS_AR).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </BravoSelect>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-bold block mb-1">الشركة (اختياري)</label>
              <BravoSelect
                value={logForm.tenantSlug}
                onChange={(e) => setLogForm({ ...logForm, tenantSlug: e.target.value })}
                className="bravo-input w-full px-2.5 py-2"
              >
                <option value="">عام للمنصة</option>
                {(data?.tenants || []).map((t) => (
                  <option key={t.id} value={t.slug}>
                    {t.slug}
                  </option>
                ))}
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">القسم (اختياري)</label>
              <BravoSelect
                value={logForm.department}
                onChange={(e) => setLogForm({ ...logForm, department: e.target.value })}
                className="bravo-input w-full px-2.5 py-2"
              >
                <option value="">الكل</option>
                <option value="detergents">المنظفات</option>
                <option value="cosmetics">مستحضرات التجميل</option>
                <option value="perfumes">العطور</option>
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">الإصدار</label>
              <input
                dir="ltr"
                value={logForm.version}
                onChange={(e) => setLogForm({ ...logForm, version: e.target.value })}
                className="bravo-input font-num w-full px-2.5 py-2"
              />
            </div>
          </div>
          <div>
            <label className="font-bold block mb-1">تفاصيل التعديل</label>
            <textarea
              rows={3}
              required
              placeholder="اكتب وصفًا مختصرًا للتعديل وتأثيره..."
              value={logForm.summary}
              onChange={(e) => setLogForm({ ...logForm, summary: e.target.value })}
              className="bravo-input w-full px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setLogOpen(false)} className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-2">
              إلغاء
            </button>
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">
              تسجيل في النظام المركزي
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 4: Create Support Ticket */}
      <Modal
        open={ticketOpen}
        onClose={() => setTicketOpen(false)}
        title="فتح تذكرة دعم فني جديدة"
        subtitle="تُسجّل التذكرة مباشرة في قاعدة التحكم المركزي وسجل التعديلات"
        icon={<Icon3D name="lifebuoy" size="sm" glow={false} />}
        accent="#0284c7"
        maxWidth="max-w-md"
      >
        <form onSubmit={submitTicket} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">الشركة</label>
              <BravoSelect
                value={ticketForm.tenantId}
                onChange={(e) => setTicketForm({ ...ticketForm, tenantId: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              >
                {(data?.tenants || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.company_name}
                  </option>
                ))}
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">الأولوية</label>
              <BravoSelect
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
                className="bravo-input w-full px-3 py-2"
              >
                <option value="low">منخفضة</option>
                <option value="normal">عادية</option>
                <option value="high">عالية</option>
                <option value="critical">حرجة</option>
              </BravoSelect>
            </div>
          </div>
          <div>
            <label className="font-bold block mb-1">موضوع التذكرة</label>
            <input
              required
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              placeholder="مثال: طلب تفعيل طابعة فواتير إضافية"
              className="bravo-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="font-bold block mb-1">ملاحظات</label>
            <textarea
              rows={3}
              value={ticketForm.notes}
              onChange={(e) => setTicketForm({ ...ticketForm, notes: e.target.value })}
              className="bravo-input w-full px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTicketOpen(false)} className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-2">
              إلغاء
            </button>
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">
              إنشاء التذكرة
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
