'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Sun,
  Moon,
  ArrowUpLeft,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from './AppContext';
import { BravoLogo, CodeTag } from './ui';

const SANDBOX_ACCOUNTS = [
  {
    code: '01',
    labelAr: 'مالك المنصة',
    roleAr: 'Super Admin · كل القواعد',
    labelEn: 'Platform Owner',
    roleEn: 'Super Admin · All DBs',
    email: 'owner@bravo-erp.com',
    slug: '',
  },
  {
    code: '02',
    labelAr: 'مدير برافو إيليت',
    roleAr: 'سنوي · 15 مقعدًا',
    labelEn: 'Bravo Elite Admin',
    roleEn: 'Annual · 15 Seats',
    email: 'admin@bravo-elite.com',
    slug: 'bravo-elite',
  },
  {
    code: '03',
    labelAr: 'مدير التصنيع والإنتاج',
    roleAr: 'RBAC · تركيبات وأوامر',
    labelEn: 'Production Manager',
    roleEn: 'RBAC · Manufacturing',
    email: 'production@bravo-elite.com',
    slug: 'bravo-elite',
  },
  {
    code: '04',
    labelAr: 'دار الأناقة للعطور',
    roleAr: 'دائم · قاعدة معزولة',
    labelEn: 'Elegance Maison',
    roleEn: 'Lifetime · Isolated DB',
    email: 'director@elegance-maison.sa',
    slug: 'elegance-maison',
  },
];

function localizeAuthError(code: string | undefined, fallback: string, isAr: boolean): string {
  if (!isAr) return fallback;
  switch (code) {
    case 'INVALID_CREDENTIALS':
      return 'البريد الإلكتروني أو كلمة المرور أو كود الشركة غير صحيح. كلمة المرور للتجربة: Bravo@2027!';
    case 'TENANT_NOT_FOUND':
      return 'كود الشركة غير موجود. اتركه فارغًا للاكتشاف التلقائي.';
    case 'TENANT_SUSPENDED':
      return 'اشتراك هذه الشركة معلّق مؤقتًا (جميع البيانات محفوظة).';
    case 'SEAT_INACTIVE':
    case 'ACCOUNT_DISABLED':
      return 'الحساب معطّل أو لا يملك مقعدًا مرخّصًا نشطًا.';
    case 'RATE_LIMITED':
      return 'محاولات دخول كثيرة جدًا. انتظر دقيقة ثم أعد المحاولة.';
    default:
      return fallback;
  }
}

export function LoginScreen() {
  const { locale, setLocale, rtl, visual, setTheme, completeLogin, toast } = useApp();
  const [email, setEmail] = useState('owner@bravo-erp.com');
  const [password, setPassword] = useState('Bravo@2027!');
  const [showPassword, setShowPassword] = useState(false);
  const [tenantSlug, setTenantSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeQuick, setActiveQuick] = useState<string | null>(null);
  const [error, setError] = useState('');

  const isAr = locale === 'ar';
  const isLight = visual.theme === 'light_professional' || visual.theme === 'professional_blue';

  const doLogin = async (creds: { email: string; password: string; tenantSlug: string }) => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: creds.email.trim(),
          password: creds.password,
          tenantSlug: creds.tenantSlug.trim() || undefined,
          deviceName: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
          platform: 'web',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(localizeAuthError(data?.error?.code, data?.error?.message || `HTTP ${res.status}`, isAr));
      }
      await completeLogin(data);
      toast(
        isAr
          ? `مرحبًا ${data.user.fullName} — قاعدة البيانات: ${data.user.tenantSlug}`
          : `Welcome ${data.user.fullName} (${data.user.tenantSlug})`,
        'success'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'تعذّر الاتصال بالخادم' : 'Login error');
    } finally {
      setLoading(false);
      setActiveQuick(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await doLogin({ email, password, tenantSlug });
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-base)' }}>
      {/* Minimal Swiss Editorial Header Bar */}
      <header
        className="w-full border-b px-5 sm:px-10 h-16 flex items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
      >
        <div className="flex items-center gap-3">
          <BravoLogo className="h-7 w-7" />
          <div className="flex items-baseline gap-2">
            <span className="font-display text-[17px] font-extrabold tracking-[-0.03em]">BRAVO</span>
            <span className="text-[11px] font-medium hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
              {isAr ? 'نظام التصنيع الصناعي' : 'Industrial ERP'}
            </span>
          </div>
          <CodeTag className="hidden md:inline-flex">v2027.1</CodeTag>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center rounded-[8px] border p-[2px]"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                ['ar', 'العربية'],
                ['en', 'EN'],
                ['fr', 'FR'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setLocale(code)}
                className="rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                style={
                  locale === code
                    ? { background: 'var(--bg-surface)', color: 'var(--text-primary)', boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setTheme(isLight ? 'dark_luxury' : 'light_professional')}
            className="bravo-btn bravo-btn-ghost rounded-[8px] p-2"
            title={isLight ? 'Dark' : 'Light'}
          >
            {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Centered Asymmetric 12-Column Swiss Grid */}
      <main className="flex-1 w-full max-w-[1220px] mx-auto px-5 sm:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Start (5 cols): Pure Porcelain Sign-In Sheet */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5 space-y-5"
        >
          <div className="bravo-sheet rounded-[14px] p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{isAr ? 'دخول آمن · قواعد بيانات معزولة' : 'Secure Portal · Isolated Databases'}</span>
              </div>
              <h1 className="font-display text-[26px] font-extrabold tracking-[-0.03em] leading-tight">
                {isAr ? 'تسجيل الدخول' : locale === 'fr' ? 'Connexion' : 'Sign in'}
              </h1>
              <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {isAr
                  ? 'أدخل بيانات حساب شركتك أو اختر حسابًا تجريبيًا للدخول الفوري.'
                  : 'Enter your company account or choose a sandbox role below.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  className="rounded-[8px] border border-s-[3px] px-3.5 py-2.5 text-[12px] font-medium leading-relaxed"
                  style={{
                    background: 'rgba(190, 18, 60, 0.06)',
                    borderColor: 'rgba(190, 18, 60, 0.22)',
                    borderInlineStartColor: '#be123c',
                    color: 'var(--text-primary)',
                  }}
                >
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold block" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'البريد الإلكتروني' : 'Email'}
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bravo-input w-full px-3.5 py-2.5 text-[13.5px]"
                  placeholder="owner@bravo-erp.com"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold block" style={{ color: 'var(--text-secondary)' }}>
                  {isAr ? 'كلمة المرور' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="bravo-input w-full px-3.5 pe-10 py-2.5 text-[13.5px]"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute inset-y-0 end-0 px-3 flex items-center opacity-50 hover:opacity-100 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {isAr ? 'كود الشركة' : 'Company slug'}
                  </label>
                  <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'اختياري · اكتشاف تلقائي' : 'Optional · auto-detect'}
                  </span>
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={tenantSlug}
                  onChange={(e) => setTenantSlug(e.target.value)}
                  className="bravo-input font-code w-full px-3.5 py-2 text-[12.5px]"
                  placeholder="bravo-elite"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="bravo-btn bravo-btn-primary w-full rounded-[9px] py-3 text-[13.5px] flex items-center justify-center gap-2 disabled:opacity-55 mt-2"
              >
                {loading && !activeQuick && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {loading
                    ? isAr
                      ? 'جاري فتح قاعدة البيانات...'
                      : 'Opening isolated database...'
                    : isAr
                      ? 'متابعة إلى لوحة التحكم'
                      : 'Continue to workspace'}
                </span>
                {!loading && (rtl ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />)}
              </button>
            </form>
          </div>

          {/* Clean Hairline-Divided Sandbox Role Switcher */}
          <div className="bravo-card overflow-hidden">
            <div
              className="px-4 py-2.5 border-b flex items-center justify-between text-[11px]"
              style={{ background: 'var(--table-head)', borderColor: 'var(--border-subtle)' }}
            >
              <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {isAr ? 'دخول تجريبي فوري (بنقرة واحدة)' : 'Quick sandbox access'}
              </span>
              <CodeTag>Bravo@2027!</CodeTag>
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {SANDBOX_ACCOUNTS.map((acc) => {
                const selected = email === acc.email;
                const spinning = loading && activeQuick === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setEmail(acc.email);
                      setTenantSlug(acc.slug);
                      setPassword('Bravo@2027!');
                      setActiveQuick(acc.email);
                      void doLogin({ email: acc.email, password: 'Bravo@2027!', tenantSlug: acc.slug });
                    }}
                    className="group w-full px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-[var(--surface-hover)] transition-colors cursor-pointer disabled:opacity-55"
                    style={selected ? { background: 'var(--bg-elevated)' } : undefined}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-code text-[11px] font-medium shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {acc.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold truncate">
                          {isAr ? acc.labelAr : acc.labelEn}
                        </div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? acc.roleAr : acc.roleEn}
                        </div>
                      </div>
                    </div>
                    {spinning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
                    ) : (
                      <ArrowUpLeft
                        className="h-3.5 w-3.5 shrink-0 opacity-30 group-hover:opacity-90 transition-opacity"
                        style={{ color: 'var(--text-primary)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.section>

        {/* End (7 cols): Swiss Editorial Architectural Showcase (Clean sharp photos!) */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7 space-y-5"
        >
          <div className="space-y-2.5 px-1">
            <h2 className="font-display text-2xl sm:text-[34px] font-extrabold tracking-[-0.03em] leading-[1.2]">
              {isAr
                ? 'إدارة دقيقة لمصانع العطور ومستحضرات التجميل والمنظفات.'
                : locale === 'fr'
                  ? 'Précision industrielle pour parfums, cosmétiques et détergents.'
                  : 'Precision ERP for perfumery, cosmetics & detergent ateliers.'}
            </h2>
            <p className="text-[13.5px] leading-relaxed max-w-xl" style={{ color: 'var(--text-muted)' }}>
              {isAr
                ? 'منصة واحدة تجمع محرّك التركيبات وتكبير الدفعات، حساب التكاليف بدقة Decimal.js، تتبّع التشغيلات FEFO/FIFO، نقطة البيع، والمحاسبة بالقيد المزدوج.'
                : 'Unified formulation scaling, exact Decimal.js costing, FEFO/FIFO lot traceability, retail POS, and double-entry accounting.'}
            </p>
          </div>

          {/* Clean Unobstructed Main Studio Frame */}
          <div className="bravo-card overflow-hidden p-2">
            <div className="relative h-56 sm:h-72 rounded-[8px] overflow-hidden bg-black">
              <img
                src="/images/hero-lab.png"
                alt="Industrial Chemistry & Perfumery Laboratory"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="px-2 pt-2.5 pb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span className="font-medium">
                {isAr ? 'مختبر التصنيع والتركيبات · دقة التحويل الوزني والحجمي بالكثافة' : 'Formulation & Reactor Studio · Density-aware scaling'}
              </span>
              <span className="font-code">FIG. 00 / LAB</span>
            </div>
          </div>

          {/* 3 Clean Numbered Material Division Swatches */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { no: '01', img: '/images/dept-detergents.png', ar: 'المنظفات', en: 'Detergents', color: 'var(--dept-detergents)' },
              { no: '02', img: '/images/dept-cosmetics.png', ar: 'التجميل', en: 'Cosmetics', color: 'var(--dept-cosmetics)' },
              { no: '03', img: '/images/dept-perfumes.png', ar: 'العطور', en: 'Perfumery', color: 'var(--dept-perfumes)' },
            ].map((item) => (
              <div key={item.no} className="group bravo-card overflow-hidden p-1.5 space-y-2">
                <div className="h-24 sm:h-28 rounded-[7px] overflow-hidden bg-black">
                  <img src={item.img} alt={isAr ? item.ar : item.en} className="h-full w-full object-cover bravo-img-zoom" />
                </div>
                <div className="px-1.5 pb-1 flex items-center justify-between gap-1">
                  <span className="text-[11.5px] font-semibold truncate flex items-center gap-1.5">
                    <span className="h-2 w-[3px] rounded-full shrink-0" style={{ background: item.color }} />
                    {isAr ? item.ar : item.en}
                  </span>
                  <span className="font-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {item.no}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Crisp 3-Column Technical Specification Strip */}
          <div className="bravo-ledger-strip grid grid-cols-3 divide-x rtl:divide-x-reverse" style={{ borderColor: 'var(--border-subtle)' }}>
            {[
              { k: 'PostgreSQL 17', v: isAr ? 'قاعدة معزولة لكل شركة' : 'Isolated DB per tenant' },
              { k: '15 Days Offline', v: isAr ? 'مزامنة وترخيص Ed25519' : 'Local-first + Ed25519' },
              { k: 'Decimal.js', v: isAr ? 'دقة محاسبية بدون تقريب' : 'Exact NUMERIC math' },
            ].map((spec) => (
              <div key={spec.k} className="px-3.5 py-3 space-y-0.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="font-num text-[12px] font-bold truncate">{spec.k}</div>
                <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {spec.v}
                </div>
              </div>
            ))}
          </div>
        </motion.section>
      </main>
    </div>
  );
}
