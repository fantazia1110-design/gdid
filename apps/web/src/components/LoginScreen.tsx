'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  Database,
  WifiOff,
  FlaskConical,
  Lock,
  Mail,
  Building2,
  ArrowLeft,
  ArrowRight,
  Globe,
  Sparkles,
} from 'lucide-react';
import { useApp } from './AppContext';

const SANDBOX_ACCOUNTS = [
  { labelAr: 'مالك المنصة (Super Admin)', labelEn: 'Platform Super Admin', email: 'owner@bravo-erp.com', slug: '', badge: 'SaaS + All DBs' },
  { labelAr: 'مدير مصنع برافو إيليت', labelEn: 'Bravo Elite Admin', email: 'admin@bravo-elite.com', slug: 'bravo-elite', badge: 'Annual · 15 Seats' },
  { labelAr: 'مدير التصنيع والتركيبات', labelEn: 'Production Manager', email: 'production@bravo-elite.com', slug: 'bravo-elite', badge: 'RBAC' },
  { labelAr: 'دار الأناقة (قاعدة معزولة)', labelEn: 'Elegance Maison (Isolated)', email: 'director@elegance-maison.sa', slug: 'elegance-maison', badge: 'Lifetime · 8 Seats' },
];

export function LoginScreen() {
  const { locale, setLocale, rtl, refreshAuth, toast } = useApp();
  const [email, setEmail] = useState('owner@bravo-erp.com');
  const [password, setPassword] = useState('Bravo@2027!');
  const [tenantSlug, setTenantSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          tenantSlug: tenantSlug.trim() || undefined,
          deviceName: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
          platform: 'web',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || 'Login failed');
      toast(
        locale === 'ar'
          ? `مرحبًا ${data.user.fullName} — قاعدة البيانات: ${data.user.tenantSlug}`
          : `Welcome ${data.user.fullName} (${data.user.tenantSlug})`,
        'success'
      );
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bravo-ambient flex flex-col lg:flex-row">
      {/* Left / Start Editorial Hero Panel */}
      <div className="relative lg:w-[54%] min-h-[260px] lg:min-h-screen overflow-hidden flex flex-col justify-between p-6 sm:p-10 lg:p-14 border-b lg:border-b-0 lg:border-e" style={{ borderColor: 'var(--border-subtle)' }}>
        <img
          src="/images/hero-lab.png"
          alt="BRAVO Industrial Chemistry & Perfumery Laboratory"
          className="absolute inset-0 h-full w-full object-cover opacity-50 scale-[1.02]"
        />
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(160deg, rgba(8,10,16,0.88) 0%, rgba(8,10,16,0.58) 45%, rgba(8,10,16,0.95) 100%)',
          }}
        />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-300 shadow-lg shadow-amber-500/10">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-wide text-white">BRAVO ERP 2027</div>
              <div className="text-[11px] text-amber-300/90 font-semibold tracking-wider uppercase">
                Industrial Manufacturing &amp; SaaS
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-black/40 p-1 backdrop-blur-md">
            <Globe className="h-3.5 w-3.5 text-slate-300 mx-1" />
            {(['ar', 'en', 'fr'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLocale(l)}
                className={`rounded-lg px-2 py-1 text-[11px] font-bold uppercase transition ${
                  locale === l ? 'bg-amber-400 text-black' : 'text-slate-300 hover:text-white'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* Center Hero Typography */}
        <div className="relative z-10 my-8 lg:my-0 max-w-xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/10 px-3.5 py-1 text-xs font-bold text-amber-300">
            <span>{locale === 'ar' ? 'الإصدار المؤسسي 2027.1.0' : 'Enterprise Release 2027.1.0'}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.2] text-white">
            {locale === 'ar'
              ? 'منظومة التصنيع الذكي للمنظفات ومستحضرات التجميل والعطور'
              : locale === 'fr'
                ? 'Plateforme ERP industrielle pour détergents, cosmétiques et parfums'
                : 'Precision Industrial ERP for Detergents, Cosmetics & Fine Perfumery'}
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed hidden sm:block">
            {locale === 'ar'
              ? 'قاعدة بيانات PostgreSQL مستقلة لكل شركة، عمل كامل Online وOffline بمزامنة آمنة غير قابلة للتكرار، تراخيص Ed25519 بمهلة 15 يومًا، محرك تركيبات وتكاليف وتصنيع من 19 مرحلة، ومحاسبة بالقيد المزدوج.'
              : 'Dedicated isolated PostgreSQL database per tenant, offline-first operation-log sync, 15-day Ed25519 signed licenses, density-aware formulations, 19-step manufacturing, QC quarantine, and immutable double-entry accounting.'}
          </p>

          {/* 3 Industrial Division Pills */}
          <div className="hidden sm:grid grid-cols-3 gap-2.5 pt-2">
            {[
              { img: '/images/dept-detergents.png', title: locale === 'ar' ? 'المنظفات' : 'Detergents', color: '#38BDF8' },
              { img: '/images/dept-cosmetics.png', title: locale === 'ar' ? 'التجميل' : 'Cosmetics', color: '#C084FC' },
              { img: '/images/dept-perfumes.png', title: locale === 'ar' ? 'العطور' : 'Perfumes', color: '#F5C451' },
            ].map((d) => (
              <div key={d.title} className="group relative h-20 rounded-xl overflow-hidden border border-white/15">
                <img src={d.img} alt={d.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex items-end p-2.5">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
                    {d.title}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Architectural Trust Bar */}
        <div className="relative z-10 hidden lg:grid grid-cols-3 gap-4 border-t border-white/10 pt-5 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-amber-400 shrink-0" />
            <span>{locale === 'ar' ? 'عزل PostgreSQL لكل عميل' : 'Isolated PostgreSQL / Tenant'}</span>
          </div>
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 text-sky-400 shrink-0" />
            <span>{locale === 'ar' ? 'Offline 15 يوم + مزامنة آمنة' : '15-Day Offline + Idempotent Sync'}</span>
          </div>
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-purple-400 shrink-0" />
            <span>{locale === 'ar' ? 'دقة Decimal.js وNUMERIC' : 'Decimal.js + NUMERIC Precision'}</span>
          </div>
        </div>
      </div>

      {/* Right / End Authentication Form */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-10 lg:p-14">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent)' }}>
              <ShieldCheck className="h-4 w-4" />
              <span>{locale === 'ar' ? 'بوابة الدخول الآمن (scrypt + HMAC)' : 'Secure Access Portal (scrypt + HMAC)'}</span>
            </div>
            <h2 className="text-2xl font-extrabold">
              {locale === 'ar' ? 'تسجيل الدخول إلى المنصة' : locale === 'fr' ? 'Connexion à la plateforme' : 'Sign in to BRAVO ERP'}
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {locale === 'ar'
                ? 'أدخل بيانات حسابك المرخّص أو اختر أحد حسابات بيئة التجربة المُهيّأة أدناه.'
                : 'Enter your licensed credentials or select a seeded sandbox account below.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="bravo-card p-6 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-300">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                <Mail className="h-3.5 w-3.5" />
                {locale === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                dir="ltr"
                className="bravo-input w-full px-3.5 py-2.5 text-sm"
                placeholder="owner@bravo-erp.com"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                <Lock className="h-3.5 w-3.5" />
                {locale === 'ar' ? 'كلمة المرور' : 'Password'}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                dir="ltr"
                className="bravo-input w-full px-3.5 py-2.5 text-sm"
                placeholder="••••••••"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                <Building2 className="h-3.5 w-3.5" />
                {locale === 'ar' ? 'كود الشركة (اختياري — يُكتشف تلقائيًا)' : 'Company Slug (optional — auto-detected)'}
              </label>
              <input
                type="text"
                value={tenantSlug}
                onChange={(e) => setTenantSlug(e.target.value)}
                dir="ltr"
                className="bravo-input w-full px-3.5 py-2.5 text-sm"
                placeholder="bravo-elite | elegance-maison | nile-detergents"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="bravo-btn bravo-btn-primary w-full rounded-xl py-3 text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <span>
                {loading
                  ? locale === 'ar'
                    ? 'جاري التحقق وفتح قاعدة البيانات...'
                    : 'Verifying & connecting database...'
                  : locale === 'ar'
                    ? 'دخول آمن'
                    : 'Sign In Securely'}
              </span>
              {rtl ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {/* Clearly labeled seeded sandbox credentials */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {locale === 'ar' ? 'حسابات مرجعية مهيّأة للعرض (كلمة المرور: Bravo@2027!)' : 'Seeded Reference Sandbox Accounts (Password: Bravo@2027!)'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SANDBOX_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setTenantSlug(acc.slug);
                    setPassword('Bravo@2027!');
                  }}
                  className="bravo-btn text-start rounded-xl border p-2.5 hover:border-amber-400/50 transition"
                  style={{
                    background: email === acc.email ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-elevated))' : 'var(--bg-elevated)',
                    borderColor: email === acc.email ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="text-xs font-bold truncate">{locale === 'ar' ? acc.labelAr : acc.labelEn}</div>
                  <div className="text-[10px] font-num truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {acc.badge}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
