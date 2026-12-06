'use client';

import React, { useEffect, useState } from 'react';
import { Plus, PauseCircle, PlayCircle, RefreshCw, ArrowRightLeft } from 'lucide-react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { DataTable, KpiCard, Modal, SectionHeader, StatusBadge, BravoSelect } from '../ui';

interface TenantItem {
  id: string; slug: string; company_name: string; db_name: string; db_version: number; status: string;
  country_code: string; base_currency: string; is_beta_canary: boolean; plan_name_ar: string;
  sale_type: string; seat_limit: number; used_seats: number; price_amount: string; sub_currency: string;
  ends_at: string | null; license_key: string; sub_status: string; device_count: number;
}

export function ControlPlaneView() {
  const { apiFetch, fmtMoney, toast, switchTenant, refreshAuth } = useApp();
  const [data, setData] = useState<{
    kpis: { totalTenants: number; activeTenants: number; totalLicensedSeats: number; usedSeats: number; totalDevices: number; totalRevenueUsd: string; expiringSoon: number };
    tenants: TenantItem[];
    expiryAlerts: { tenantId: string; slug: string; companyName: string; saleType: string; endsAt: string; daysLeft: number }[];
    plans: { code: string; name_ar: string; billing_cycle: string; included_seats: number; base_price: string; currency: string }[];
    payments: { id: string; tenant_slug: string; company_name: string; amount: string; currency: string; method: string; reference_no: string; paid_at: string }[];
    devices: { id: string; tenant_slug: string; device_name: string; platform: string; app_version: string; is_blocked: boolean }[];
  } | null>(null);

  const [provOpen, setProvOpen] = useState(false);
  const [prov, setProv] = useState({
    slug: '', companyName: '', countryCode: 'EG', baseCurrency: 'EGP',
    planCode: 'enterprise_annual', saleType: 'annual' as 'monthly' | 'annual' | 'lifetime',
    seatLimit: '10', priceAmount: '1490', adminName: '', adminEmail: '', adminPassword: '',
  });

  const load = async () => {
    try {
      const res = await apiFetch<typeof data>('/api/v1/control-plane');
      setData(res);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Super Admin access required', 'error');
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
      void load();
      void refreshAuth();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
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
      void load();
      void refreshAuth();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Provision failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="لوحة مالك المنصة — التحكم المركزي (SaaS Control Plane)"
        subtitle="إدارة الشركات · إنشاء قواعد PostgreSQL مستقلة لكل عميل (schema: public) · الباقات الشهرية والسنوية ومدى الحياة · المقاعد · التراخيص الموقّعة Ed25519"
        accentVar="var(--accent)"
        icon={<Icon3D name="control_plane" className="h-7 w-7" />}
        actions={
          <button type="button" onClick={() => setProvOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" /> إنشاء شركة + قاعدة معزولة
          </button>
        }
      />

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label="إجمالي الشركات (قواعد DB)" value={String(data.kpis.totalTenants)} sub={`${data.kpis.activeTenants} نشط · ${data.kpis.totalDevices} جهاز`} icon={<Icon3D name="database" className="h-6 w-6" />} accent="var(--accent)" />
            <KpiCard label="المقاعد المباعة / المستخدمة" value={`${data.kpis.usedSeats} / ${data.kpis.totalLicensedSeats}`} sub="حماية hard cap نشطة" icon={<Icon3D name="partners" className="h-6 w-6" />} accent="#38BDF8" />
            <KpiCard label="تنبيهات قرب الانتهاء" value={String(data.kpis.expiringSoon)} sub="خلال 30 يومًا" icon={<Icon3D name="alert" className="h-6 w-6" />} accent="#F59E0B" />
            <KpiCard label="إجمالي التحصيلات (SaaS)" value={fmtMoney(data.kpis.totalRevenueUsd, 'USD')} accent="#10B981" />
          </div>

          {(data.expiryAlerts || []).length > 0 && (
            <div
              className="rounded-xl border border-amber-400/50 p-4 text-xs space-y-1.5 text-white shadow-sm"
              style={{ background: 'linear-gradient(135deg, #b45309 0%, #92400e 55%, #78350f 100%)' }}
            >
              <div className="font-extrabold text-white flex items-center gap-1.5">
                <Icon3D name="alert" className="h-5 w-5" glow={false} /> اشتراكات تقترب من الانتهاء (لا يتم حذف البيانات مطلقًا عند الانتهاء!)
              </div>
              {data.expiryAlerts.map((t) => (
                <div key={t.tenantId} className="flex items-center justify-between pt-1.5 border-t border-white/20 text-white/95">
                  <span><strong>{t.companyName}</strong> ({t.slug}) — متبقي <span className="font-num font-bold text-white">{t.daysLeft} يوم</span> ({String(t.endsAt).slice(0, 10)})</span>
                  <button type="button" onClick={() => void act({ action: 'renew', tenantId: t.tenantId, durationMonths: 1 }, `تم تجديد اشتراك ${t.slug} شهرًا وإعادة توقيع الترخيص!`)} className="bravo-btn rounded-lg bg-white text-amber-950 px-2.5 py-1 text-[11px] font-extrabold shadow-xs">
                    تجديد +1 شهر
                  </button>
                </div>
              ))}
            </div>
          )}

          <DataTable
            rows={data.tenants || []}
            columns={[
              { key: 'co', header: 'الشركة / قاعدة البيانات', render: (r) => <div><div className="font-extrabold">{r.company_name} {r.is_beta_canary && <span className="text-[10px] text-purple-300">[Canary]</span>}</div><div className="font-num text-[10px] opacity-65">{r.db_name} (schema: public · v{r.db_version})</div></div> },
              { key: 'pl', header: 'الباقة / النوع', render: (r) => <div><div className="font-bold">{r.plan_name_ar}</div><div className="text-[10px] opacity-65">{r.sale_type} · {r.license_key}</div></div> },
              { key: 'st', header: 'المقاعد', align: 'center', render: (r) => <span className="font-num font-bold">{r.used_seats} / {r.seat_limit}</span> },
              { key: 'ex', header: 'الانتهاء', render: (r) => <span className="font-num text-[11px]">{r.sale_type === 'lifetime' ? 'دائم (Perpetual)' : r.ends_at ? String(r.ends_at).slice(0, 10) : '—'}</span> },
              { key: 'status', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'act', header: 'إدارة الترخيص والقاعدة', align: 'center',
                render: (r) => (
                  <div className="inline-flex flex-wrap justify-center gap-1">
                    <button type="button" onClick={() => void switchTenant(r.slug)} className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold inline-flex items-center gap-1" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
                      <ArrowRightLeft className="h-3 w-3" /> دخول DB
                    </button>
                    <button type="button" onClick={() => void act({ action: 'add_seats', tenantId: r.id, deltaSeats: 2 }, `تمت إضافة +2 مقعد لشركة ${r.slug}`)} className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold" style={{ borderColor: 'var(--border-subtle)' }}>
                      +2 مقعد
                    </button>
                    {r.sale_type !== 'lifetime' && (
                      <button type="button" onClick={() => void act({ action: 'renew', tenantId: r.id, durationMonths: 12 }, `تم تجديد ${r.slug} سنة كاملة وتحديث التوقيع!`)} className="bravo-btn rounded-lg border border-emerald-500/40 text-emerald-300 px-2 py-1 text-[10px] font-bold inline-flex items-center gap-0.5">
                        <RefreshCw className="h-3 w-3" /> تجديد
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void act({ action: r.status === 'suspended' ? 'activate' : 'suspend', tenantId: r.id }, r.status === 'suspended' ? 'تم إعادة التفعيل' : 'تم التعليق مع الحفاظ التام على البيانات')}
                      className={`bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold inline-flex items-center gap-0.5 ${r.status === 'suspended' ? 'border-emerald-500/40 text-emerald-300' : 'border-rose-500/40 text-rose-300'}`}
                    >
                      {r.status === 'suspended' ? <><PlayCircle className="h-3 w-3" /> تفعيل</> : <><PauseCircle className="h-3 w-3" /> تعليق</>}
                    </button>
                  </div>
                ),
              },
            ]}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="bravo-card p-4 space-y-2">
              <h4 className="font-extrabold">سجل المدفوعات والتحصيلات ({data.payments?.length ?? 0})</h4>
              {(data.payments || []).slice(0, 8).map((p) => (
                <div key={p.id} className="flex justify-between rounded-lg px-3 py-2" style={{ background: 'var(--bg-elevated)' }}>
                  <span><strong>{p.company_name}</strong> ({p.method})</span>
                  <span className="font-num font-bold text-emerald-400">{fmtMoney(p.amount, p.currency)}</span>
                </div>
              ))}
            </div>
            <div className="bravo-card p-4 space-y-2">
              <h4 className="font-extrabold">الأجهزة المرخّصة ({data.devices?.length ?? 0})</h4>
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {(data.devices || []).slice(0, 12).map((d) => (
                  <div key={d.id} className="flex justify-between items-center rounded-lg px-3 py-2" style={{ background: 'var(--bg-elevated)' }}>
                    <span><strong>{d.tenant_slug}</strong> · {d.device_name} ({d.platform} v{d.app_version})</span>
                    <button type="button" onClick={() => void act({ action: 'toggle_device', deviceId: d.id, block: !d.is_blocked }, d.is_blocked ? 'تم فك حظر الجهاز' : 'تم حظر الجهاز')} className={`text-[10px] font-bold px-2 py-0.5 rounded border ${d.is_blocked ? 'border-rose-500/40 text-rose-300' : 'border-emerald-500/40 text-emerald-300'}`}>
                      {d.is_blocked ? 'محظور' : 'نشط'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      <Modal open={provOpen} onClose={() => setProvOpen(false)} title="إنشاء شركة جديدة + قاعدة PostgreSQL مستقلة" subtitle="تخصيص بيئة معزولة (public) مع ترخيص موقّع رقميًا Ed25519" icon={<Icon3D name="control_plane" className="h-5 w-5" glow={false} />} accent="#7c3aed" maxWidth="max-w-lg">
        <form onSubmit={provisionTenant} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="font-bold block mb-1">الكود (Slug)</label><input required dir="ltr" placeholder="royal-scents" value={prov.slug} onChange={(e) => setProv({ ...prov, slug: e.target.value.toLowerCase() })} className="bravo-input w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">العملة</label><BravoSelect value={prov.baseCurrency} onChange={(e) => setProv({ ...prov, baseCurrency: e.target.value })} className="bravo-input w-full px-3 py-2">{['EGP', 'SAR', 'AED', 'KWD', 'QAR', 'USD', 'EUR'].map((c) => <option key={c} value={c}>{c}</option>)}</BravoSelect></div>
          </div>
          <div><label className="font-bold block mb-1">اسم الشركة</label><input required value={prov.companyName} onChange={(e) => setProv({ ...prov, companyName: e.target.value })} placeholder="مصنع رويال للعطور والتجميل" className="bravo-input w-full px-3 py-2" /></div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-bold block mb-1">نوع البيع</label>
              <BravoSelect value={prov.saleType} onChange={(e) => setProv({ ...prov, saleType: e.target.value as 'monthly' | 'annual' | 'lifetime' })} className="bravo-input w-full px-2.5 py-2">
                <option value="monthly">شهري</option><option value="annual">سنوي</option><option value="lifetime">مدى الحياة</option>
              </BravoSelect>
            </div>
            <div><label className="font-bold block mb-1">المقاعد</label><input type="number" min={1} required value={prov.seatLimit} onChange={(e) => setProv({ ...prov, seatLimit: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
            <div><label className="font-bold block mb-1">السعر (USD)</label><input type="number" min={0} required value={prov.priceAmount} onChange={(e) => setProv({ ...prov, priceAmount: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="font-bold block mb-1">اسم مدير الشركة</label><input required value={prov.adminName} onChange={(e) => setProv({ ...prov, adminName: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">بريد المدير</label><input type="email" dir="ltr" required value={prov.adminEmail} onChange={(e) => setProv({ ...prov, adminEmail: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          </div>
          <div><label className="font-bold block mb-1">كلمة مرور أولية (8+ أحرف)</label><input type="password" dir="ltr" required minLength={8} value={prov.adminPassword} onChange={(e) => setProv({ ...prov, adminPassword: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          <div className="flex justify-end"><button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2.5">إنشاء القاعدة والترخيص Ed25519</button></div>
        </form>
      </Modal>
    </div>
  );
}
