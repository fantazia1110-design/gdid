'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import { useApp } from './AppContext';
import { assetUrl, bravoFetch } from '@/lib/static-preview';
import { BravoLogo, SpotlightCard } from './ui';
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
      {/* Start: Full-Bleed Luminous Editorial Atelier Panel */}
      <div className="relative lg:w-[56%] min-h-[290px] lg:min-h-screen overflow-hidden flex flex-col justify-between p-6 sm:p-10 lg:p-14 border-b lg:border-b-0 lg:border-e border-white/10">
        {/* Crisp Static Studio Lab Photography (zero sub-pixel shake/jitter) */}
        <img
          src={assetUrl('/images/hero-lab.png')}
          alt="BRAVO Industrial Chemistry & Perfumery Laboratory"
          className="absolute inset-0 h-full w-full object-cover object-center select-none pointer-events-none"
        />
        {/* Clean Editorial Vignette — keeps the reactors, flasks, and brass highlights vivid! */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,8,13,0.72) 0%, rgba(6,8,13,0.22) 44%, rgba(6,8,13,0.92) 100%)',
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
          className="relative z-10 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/40 bg-black/50 backdrop-blur-xl shadow-2xl">
              <BravoLogo className="h-7 w-7" />
            </div>
            <div>
              <div dir="ltr" className="text-lg font-extrabold tracking-tight text-white inline-flex items-center gap-1.5">
                <span>BRAVO</span>
                <span className="text-amber-300">ERP</span>
                <span className="rounded-md bg-amber-400/20 border border-amber-300/35 px-1.5 py-0.5 text-[10px] font-num font-extrabold text-amber-200">
                  2027
                </span>
              </div>
              <div className="text-[10.5px] text-slate-300/90 font-semibold tracking-[0.18em] uppercase">
                Industrial Atelier Platform
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 rounded-2xl border border-white/15 bg-black/50 p-1 backdrop-blur-xl">
            <Icon3D name="globe" className="h-4 w-4 mx-1" />
            {(['ar', 'en', 'fr'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLocale(l)}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold uppercase transition-all cursor-pointer ${
                  locale === l
                    ? 'bg-gradient-to-br from-amber-200 to-amber-500 text-black shadow-md'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </motion.div>

        {/* Bottom Editorial Showcase Copy + 3 Crisp Division Cards */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 mt-10 lg:mt-0 space-y-6 max-w-2xl"
        >
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-black/45 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-bold text-amber-200">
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

          {/* Luminous 3-Division Mini Gallery */}
          <div className="hidden sm:grid grid-cols-3 gap-3">
            {[
              { img: assetUrl('/images/dept-detergents.png'), title: locale === 'ar' ? 'المنظفات' : 'Detergents', sub: 'LABSA · SLES · RO', color: '#38bdf8' },
              { img: assetUrl('/images/dept-cosmetics.png'), title: locale === 'ar' ? 'التجميل' : 'Cosmetics', sub: 'Serums · Creams', color: '#c084fc' },
              { img: assetUrl('/images/dept-perfumes.png'), title: locale === 'ar' ? 'العطور' : 'Perfumes', sub: 'EDP · Oud · Oils', color: '#f5c451' },
            ].map((d, i) => (
              <motion.div
                key={d.title}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22 + i * 0.08, duration: 0.4 }}
                className="group relative h-28 rounded-2xl overflow-hidden border border-white/20 shadow-xl"
              >
                <img src={d.img} alt={d.title} className="h-full w-full object-cover bravo-img-zoom" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-transparent flex flex-col justify-end p-3">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: d.color, boxShadow: `0 0 8px ${d.color}` }} />
                    {d.title}
                  </span>
                  <span className="text-[10px] font-num text-white/65 truncate">{d.sub}</span>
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
                background: 'color-mix(in srgb, var(--accent) 10%, transparent)',
                borderColor: 'color-mix(in srgb, var(--accent) 30%, transparent)',
                color: 'var(--accent)',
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
                  className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-xs font-bold text-rose-300 leading-relaxed"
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
                    className="bravo-input w-full px-4 pe-11 py-3 text-sm font-medium"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute inset-y-0 end-0 px-3.5 flex items-center opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
                    className="group bravo-btn text-start rounded-2xl border p-3 flex items-center gap-3 disabled:opacity-60"
                    style={{
                      background: selected
                        ? `color-mix(in srgb, ${acc.color} 11%, var(--bg-elevated))`
                        : 'color-mix(in srgb, var(--bg-elevated) 70%, transparent)',
                      borderColor: selected
                        ? `color-mix(in srgb, ${acc.color} 50%, transparent)`
                        : 'var(--border-subtle)',
                    }}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105"
                      style={{
                        background: `color-mix(in srgb, ${acc.color} 16%, transparent)`,
                        color: acc.color,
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
