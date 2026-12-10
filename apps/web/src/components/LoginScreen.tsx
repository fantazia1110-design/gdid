'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { useApp } from './AppContext';
import { assetUrl, bravoFetch } from '@/lib/static-preview';
import { BravoLogo, FullFrameImage, SpotlightCard } from './ui';
import { Icon3D } from './Icons3D';

const SANDBOX_ACCOUNTS = [
  {
    labelAr: 'مالك المنصة',
    subAr: 'تحكم كامل · كل القواعد',
    labelEn: 'Super Admin',
    subEn: 'SaaS + All DBs',
    email: 'owner@bravo-erp.com',
    slug: '',
    color: '#e5b94c',
    icon: <Icon3D name="control_plane" className="h-5 w-5" />,
  },
  {
    labelAr: 'مدير برافو إيليت',
    subAr: 'سنوي · 15 مقعدًا',
    labelEn: 'Bravo Elite Admin',
    subEn: 'Annual · 15 Seats',
    email: 'admin@bravo-elite.com',
    slug: 'bravo-elite',
    color: '#38bdf8',
    icon: <Icon3D name="building" className="h-5 w-5" />,
  },
  {
    labelAr: 'مدير التصنيع',
    subAr: 'صلاحيات إنتاج وتركيبات',
    labelEn: 'Production Mgr',
    subEn: 'RBAC · Manufacturing',
    email: 'production@bravo-elite.com',
    slug: 'bravo-elite',
    color: '#fb7185',
    icon: <Icon3D name="manufacturing" className="h-5 w-5" />,
  },
  {
    labelAr: 'دار الأناقة للعطور',
    subAr: 'دائم · قاعدة معزولة',
    labelEn: 'Elegance Maison',
    subEn: 'Lifetime · Isolated DB',
    email: 'director@elegance-maison.sa',
    slug: 'elegance-maison',
    color: '#c084fc',
    icon: <Icon3D name="perfumes" className="h-5 w-5" />,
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
  const { locale, setLocale, rtl, completeLogin, toast } = useApp();
  const [email, setEmail] = useState('owner@bravo-erp.com');
  const [password, setPassword] = useState('Bravo@2027!');
  const [showPassword, setShowPassword] = useState(false);
  const [tenantSlug, setTenantSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeQuick, setActiveQuick] = useState<string | null>(null);
  const [error, setError] = useState('');

  const doLogin = async (creds: { email: string; password: string; tenantSlug: string }) => {
    setError('');
    setLoading(true);
    try {
      const res = await bravoFetch('/api/v1/auth', {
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
        throw new Error(
          localizeAuthError(data?.error?.code, data?.error?.message || `HTTP ${res.status}`, locale === 'ar')
        );
      }
      await completeLogin(data);
      toast(
        locale === 'ar'
          ? `مرحبًا ${data.user.fullName} — قاعدة البيانات: ${data.user.tenantSlug}`
          : `Welcome ${data.user.fullName} (${data.user.tenantSlug})`,
        'success'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : locale === 'ar' ? 'تعذّر الاتصال بالخادم' : 'Login error');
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
    <div className="min-h-screen bravo-ambient flex flex-col lg:flex-row overflow-hidden">
      {/* Start: Full-Frame Luminous Editorial Atelier Panel */}
      <div className="bravo-dark-surface relative lg:w-[56%] lg:min-h-screen overflow-hidden flex flex-col justify-between gap-6 p-5 sm:p-8 lg:p-10 xl:p-12 border-b lg:border-b-0 lg:border-e border-white/10 bg-[#06080d]">
        {/* Soft Ambient Studio Atmosphere (no harsh edges on tall screens) */}
        <img
          src={assetUrl('/images/hero-lab.png')}
          alt=""
          aria-hidden="true"
          className="bravo-img-backdrop opacity-55"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,8,13,0.72) 0%, rgba(6,8,13,0.52) 48%, rgba(6,8,13,0.92) 100%)',
          }}
        />
        <div
          className="hidden lg:block absolute inset-0"
          style={{
            background: rtl
              ? 'linear-gradient(270deg, rgba(6,8,13,0.18) 0%, rgba(6,8,13,0.05) 60%, rgba(7,9,14,0.88) 100%)'
              : 'linear-gradient(90deg, rgba(6,8,13,0.18) 0%, rgba(6,8,13,0.05) 60%, rgba(7,9,14,0.88) 100%)',
          }}
        />

        {/* Top Bar: Bespoke Monogram + Language Pill */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4"
        >
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300/40 bg-[#0b0f18] shadow-2xl">
              <BravoLogo className="h-6 w-6 sm:h-7 sm:w-7" />
            </div>
            <div className="min-w-0">
              <div dir="ltr" className="text-base sm:text-lg font-extrabold tracking-tight text-white inline-flex items-center gap-1.5">
                <span>BRAVO</span>
                <span className="text-amber-300">ERP</span>
                <span className="rounded-md bg-[#b45309] border border-amber-300/50 px-1.5 py-0.5 text-[10px] font-num font-extrabold text-white shadow-xs">
                  2027
                </span>
              </div>
              <div className="text-[10.5px] text-slate-300/90 font-semibold tracking-[0.18em] uppercase">
                Industrial Atelier Platform
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 rounded-2xl border border-white/20 bg-[#0b0f18] p-1 shadow-xl">
            <Icon3D name="globe" size="xs" glow={false} className="mx-1 hidden min-[400px]:inline-block" />
            {(['ar', 'en', 'fr'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLocale(l)}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold uppercase transition-colors cursor-pointer ${
                  locale === l
                    ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-md'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </motion.div>

        {/* Full-Bleed Responsive Hero Lab Showcase (fills column width across every viewport) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.48, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 w-full rounded-2xl overflow-hidden border border-amber-200/25 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.88)] aspect-[16/9] lg:min-h-[240px] lg:max-h-[46vh]"
        >
          <FullFrameImage
            src="/images/hero-lab.png"
            alt="BRAVO Industrial Chemistry & Perfumery Laboratory"
            objectPosition="center 56%"
            loading="eager"
            zoomable
            className="absolute inset-0 h-full w-full"
          />
        </motion.div>

        {/* Bottom Editorial Showcase Copy + 3 Crisp Uncropped Division Cards */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 space-y-5 max-w-2xl"
        >
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/45 bg-[#0b0f18] px-3.5 py-1.5 text-[11px] font-bold text-amber-200 shadow-lg">
              <span className="h-2 w-2 rounded-full bg-emerald-400 bravo-pulse-dot" style={{ color: '#34d399' }} />
              <span>{locale === 'ar' ? 'الإصدار المؤسسي 2027 · جاهز للعمل المباشر' : 'Enterprise v2027 · Live Production Ready'}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.18] tracking-tight text-white drop-shadow-lg">
              {locale === 'ar' ? (
                <>
                  منظومة التصنيع الفاخرة{' '}
                  <span className="bg-gradient-to-l from-amber-200 via-amber-400 to-sky-300 bg-clip-text text-transparent">
                    للعطور والتجميل والمنظفات
                  </span>
                </>
              ) : locale === 'fr' ? (
                'ERP industriel d’exception pour parfums, cosmétiques et détergents'
              ) : (
                'Precision Atelier ERP for Fine Perfumery, Cosmetics & Detergents'
              )}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200/85 leading-relaxed max-w-xl hidden sm:block">
              {locale === 'ar'
                ? 'عزل كامل لقاعدة PostgreSQL لكل شركة، محرك تركيبات وتكاليف بدقة Decimal.js، تتبّع تشغيلات FEFO/FIFO، عمل Offline حتى 15 يومًا، ومحاسبة بالقيد المزدوج.'
                : 'Dedicated isolated PostgreSQL database per tenant, Decimal.js formulation & costing engine, FEFO/FIFO lot traceability, 15-day offline sync, and double-entry accounting.'}
            </p>
          </div>

          {/* Luminous 3-Division Mini Gallery (100% uncropped at every viewport size) */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { img: '/images/dept-detergents.jpg?v=4', title: locale === 'ar' ? 'المنظفات' : 'Detergents', sub: 'LABSA · SLES · RO', color: '#38bdf8' },
              { img: '/images/dept-cosmetics.jpg?v=4', title: locale === 'ar' ? 'التجميل' : 'Cosmetics', sub: 'Serums · Creams', color: '#c084fc' },
              { img: '/images/dept-perfumes.jpg?v=4', title: locale === 'ar' ? 'العطور' : 'Perfumes', sub: 'EDP · Oud · Oils', color: '#f5c451' },
            ].map((d, i) => (
              <motion.div
                key={d.title}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22 + i * 0.08, duration: 0.4 }}
                className="group rounded-2xl overflow-hidden border border-white/20 shadow-xl bg-[#090d16] flex flex-col"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden">
                  <FullFrameImage
                    src={d.img}
                    alt={d.title}
                    objectPosition={i === 1 ? 'center 24%' : i === 0 ? 'center 64%' : 'center 50%'}
                    loading="eager"
                    zoomable
                    className="absolute inset-0 h-full w-full"
                  />
                </div>
                <div className="px-2.5 py-2 border-t border-white/15 flex flex-col gap-0.5 bg-[#0b0f18]">
                  <span className="text-[11px] sm:text-xs font-extrabold text-white flex items-center gap-1.5 truncate">
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ background: d.color, boxShadow: `0 0 8px ${d.color}` }} />
                    <span className="truncate">{d.title}</span>
                  </span>
                  <span className="text-[9.5px] font-num text-white/65 truncate">{d.sub}</span>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Architectural Trust Footer */}
          <div className="hidden lg:flex flex-wrap items-center gap-6 pt-3 border-t border-white/15 text-[11px] font-semibold text-slate-200/80">
            <span className="inline-flex items-center gap-2">
              <Icon3D name="database" className="h-4 w-4" />
              {locale === 'ar' ? 'PostgreSQL معزول لكل عميل' : 'Isolated PostgreSQL / Tenant'}
            </span>
            <span className="inline-flex items-center gap-2">
              <Icon3D name="offline" className="h-4 w-4" />
              {locale === 'ar' ? 'Offline 15 يوم · Ed25519' : '15-Day Offline · Ed25519'}
            </span>
            <span className="inline-flex items-center gap-2">
              <Icon3D name="formulations" className="h-4 w-4" />
              {locale === 'ar' ? 'دقة محاسبية NUMERIC' : 'Exact NUMERIC Math'}
            </span>
          </div>
        </motion.div>
      </div>

      {/* End: Machined Frosted-Glass Authentication Column */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14 relative">
        {/* Soft background halo behind the card */}
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[420px] w-[420px] rounded-full opacity-20 blur-[110px]"
          style={{ background: 'radial-gradient(circle, var(--accent), var(--accent-secondary) 70%)' }}
        />

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 w-full max-w-[440px] space-y-6"
        >
          <div className="space-y-2">
            <div
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold"
              style={{
                background: 'color-mix(in srgb, var(--accent) 16%, var(--bg-elevated))',
                borderColor: 'color-mix(in srgb, var(--accent) 42%, var(--border-medium))',
                color: 'var(--accent-bright)',
              }}
            >
              <Icon3D name="shield" className="h-4 w-4" />
              <span>{locale === 'ar' ? 'بوابة الدخول المشفّرة · scrypt + HMAC' : 'Encrypted Portal · scrypt + HMAC'}</span>
            </div>
            <h2 className="text-2xl sm:text-[28px] font-extrabold tracking-tight">
              {locale === 'ar' ? 'مرحبًا بعودتك' : locale === 'fr' ? 'Bon retour' : 'Welcome back'}
            </h2>
            <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {locale === 'ar'
                ? 'سجّل الدخول بحساب شركتك أو اضغط مباشرة على أحد حسابات التجربة أدناه.'
                : 'Sign in with your company credentials or click any sandbox role below.'}
            </p>
          </div>

          <SpotlightCard className="p-6 sm:p-7 space-y-4">
            <form onSubmit={handleSubmit} className="relative z-10 space-y-4">
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-rose-400/50 px-4 py-3 text-xs font-extrabold text-white leading-relaxed shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' }}
                >
                  {error}
                </motion.div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <Icon3D name="mail" className="h-4 w-4" />
                  {locale === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  dir="ltr"
                  className="bravo-input w-full px-4 py-3 text-sm font-medium"
                  placeholder="owner@bravo-erp.com"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <Icon3D name="lock" className="h-4 w-4" />
                  {locale === 'ar' ? 'كلمة المرور' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    dir="ltr"
                    className="bravo-input w-full px-4 pe-20 py-3 text-sm font-medium"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="bravo-btn bravo-btn-ghost absolute top-1/2 -translate-y-1/2 end-1.5 px-2 py-1 rounded-lg inline-flex items-center gap-1 text-[10.5px] font-extrabold cursor-pointer"
                    aria-label={showPassword ? (locale === 'ar' ? 'إخفاء كلمة المرور' : 'Hide password') : (locale === 'ar' ? 'إظهار كلمة المرور' : 'Show password')}
                  >
                    {showPassword ? <Icon3D name="eye_off" size="xs" glow={false} /> : <Icon3D name="eye" size="xs" glow={false} />}
                    <span>{showPassword ? (locale === 'ar' ? 'إخفاء' : 'Hide') : (locale === 'ar' ? 'إظهار' : 'Show')}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <Icon3D name="building" className="h-4 w-4" />
                  {locale === 'ar' ? 'كود الشركة (اختياري — يُكتشف تلقائيًا)' : 'Company Slug (optional)'}
                </label>
                <input
                  type="text"
                  value={tenantSlug}
                  onChange={(e) => setTenantSlug(e.target.value)}
                  dir="ltr"
                  className="bravo-input w-full px-4 py-2.5 text-sm font-num"
                  placeholder="bravo-elite | elegance-maison"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="bravo-btn bravo-btn-primary w-full rounded-xl py-3.5 text-sm flex items-center justify-center gap-2 disabled:opacity-60 mt-1"
              >
                {loading && !activeQuick ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                <span>
                  {loading
                    ? locale === 'ar'
                      ? 'جاري فتح قاعدة البيانات المعزولة...'
                      : 'Connecting isolated database...'
                    : locale === 'ar'
                      ? 'دخول آمن إلى المنصة'
                      : 'Sign In Securely'}
                </span>
                {!loading && (rtl ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />)}
              </button>
            </form>
          </SpotlightCard>

          {/* One-Click Sandbox Access Tiles */}
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
              <span className="h-px flex-1" style={{ background: 'var(--border-subtle)' }} />
              <span>
                {locale === 'ar' ? 'دخول فوري بنقرة واحدة · Bravo@2027!' : '1-Click Sandbox · Bravo@2027!'}
              </span>
              <span className="h-px flex-1" style={{ background: 'var(--border-subtle)' }} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                    className="group bravo-btn bravo-btn-stateful text-start rounded-2xl border p-3 flex items-center gap-3 disabled:opacity-60"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: selected ? acc.color : 'var(--border-medium)',
                      boxShadow: selected ? `inset 0 0 0 1px ${acc.color}` : undefined,
                    }}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 text-white shadow-xs transition-transform duration-200 group-hover:scale-105"
                      style={{
                        background: `linear-gradient(135deg, ${acc.color} 0%, color-mix(in srgb, ${acc.color} 62%, #020617) 100%)`,
                      }}
                    >
                      {spinning ? <Loader2 className="h-4 w-4 animate-spin" /> : acc.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold truncate">
                        {locale === 'ar' ? acc.labelAr : acc.labelEn}
                      </div>
                      <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'ar' ? acc.subAr : acc.subEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
