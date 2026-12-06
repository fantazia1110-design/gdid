'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { DataTable, Modal, SectionHeader, StatusBadge, BravoSelect } from '../ui';

interface PartnerRow {
  id: string; code: string; partner_type: 'customer' | 'supplier' | 'both'; name: string;
  country_code: string; phone: string; email: string; tax_id: string;
  credit_limit: string; balance: string; rating: string;
}

export function PartnersView() {
  const { apiFetch, downloadExport, fmtMoney, toast, tenantSwitchCounter } = useApp();
  const [kind, setKind] = useState('all');
  const [rows, setRows] = useState<PartnerRow[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ code: '', partnerType: 'customer' as 'customer' | 'supplier' | 'both', name: '', phone: '', email: '', countryCode: 'EG', creditLimit: '100000' });
  const [stmt, setStmt] = useState<{
    partner: PartnerRow;
    invoices: { invoice_no: string; invoice_type: string; total: string; paid_amount: string; status: string; issued_at: string }[];
    payments: { payment_no: string; direction: string; amount: string; method: string; paid_at: string }[];
  } | null>(null);

  const load = async () => {
    try {
      const qs = kind === 'all' ? '' : `?type=${kind}`;
      const res = await apiFetch<{ partners: PartnerRow[] }>(`/api/v1/partners${qs}`);
      setRows(res.partners || []);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, tenantSwitchCounter]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/partners', {
        method: 'POST',
        body: JSON.stringify({ ...form, creditLimit: Number(form.creditLimit) }),
      });
      toast('تم إضافة الشريك بنجاح', 'success');
      setAddOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const openStatement = async (id: string) => {
    try {
      const res = await apiFetch<typeof stmt>(`/api/v1/partners?statementFor=${id}`);
      setStmt(res);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="العملاء والموردون وكشوف الحساب"
        subtitle="إدارة الحدود الائتمانية · الأرصدة الحية · تقييم الموردين · كشوف حساب تفصيلية قابلة للطباعة"
        icon={<Icon3D name="partners" className="h-7 w-7" />}
        actions={
          <>
            <button type="button" onClick={() => void downloadExport('customers', 'xls')} className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <Icon3D name="download" className="h-4 w-4" glow={false} /> Excel
            </button>
            <button type="button" onClick={() => setAddOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> عميل / مورد جديد
            </button>
          </>
        }
      />

      <div className="flex gap-1.5">
        {[['all', 'الكل'], ['customer', 'العملاء'], ['supplier', 'الموردون']].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`bravo-btn rounded-xl px-3.5 py-2 text-xs font-bold border ${kind === k ? 'bravo-btn-primary border-transparent' : ''}`} style={kind === k ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
            {l}
          </button>
        ))}
      </div>

      <DataTable
        rows={rows}
        enablePrint
        columns={[
          { key: 'code', header: 'الكود', render: (r) => <span className="font-num font-bold">{r.code}</span> },
          { key: 'name', header: 'الاسم', sortValue: (r) => r.name, render: (r) => <div><div className="font-bold">{r.name}</div><div className="text-[10px] opacity-60">{r.phone} · {r.email}</div></div> },
          { key: 'kind', header: 'النوع', render: (r) => <StatusBadge status={r.partner_type === 'customer' ? 'approved' : 'posted'} label={r.partner_type === 'customer' ? 'عميل' : r.partner_type === 'supplier' ? 'مورد' : 'مزدوج'} /> },
          { key: 'lim', header: 'الحد الائتماني', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.credit_limit)}</span> },
          { key: 'bal', header: 'الرصيد الحالي', align: 'end', sortValue: (r) => Number(r.balance), render: (r) => <span className="font-num font-extrabold text-amber-400">{fmtMoney(r.balance)}</span> },
          { key: 'rat', header: 'التقييم', align: 'center', render: (r) => <span className="inline-flex items-center gap-1 font-num text-xs text-amber-400"><Icon3D name="star" className="h-3.5 w-3.5" glow={false} /> {Number(r.rating || 5).toFixed(1)}</span> },
          {
            key: 'act', header: 'كشف حساب', align: 'center',
            render: (r) => (
              <button type="button" onClick={() => void openStatement(r.id)} className="bravo-btn rounded-lg border px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1" style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}>
                <Icon3D name="file_text" className="h-4 w-4" glow={false} /> كشف
              </button>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(stmt)}
        onClose={() => setStmt(null)}
        title={stmt ? `كشف حساب: ${stmt.partner.name}` : ''}
        subtitle={stmt ? `كود الحساب ${stmt.partner.code} — ملخص الفواتير والمدفوعات الموثق` : undefined}
        icon={<Icon3D name="partners" className="h-5 w-5" glow={false} />}
        accent="#0284c7"
        maxWidth="max-w-3xl"
      >
        {stmt && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div
                className="rounded-xl border border-white/20 p-3.5 text-white shadow-md"
                style={{ background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)' }}
              >
                <div className="text-[10.5px] font-bold text-white/85">كود الشريك</div>
                <div className="font-num text-base font-extrabold mt-0.5" dir="ltr">{stmt.partner.code}</div>
              </div>
              <div
                className="rounded-xl border border-white/20 p-3.5 text-white shadow-md"
                style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
              >
                <div className="text-[10.5px] font-bold text-white/85">الحد الائتماني</div>
                <div className="font-num text-base font-extrabold mt-0.5">{fmtMoney(stmt.partner.credit_limit)}</div>
              </div>
              <div
                className="rounded-xl border border-white/20 p-3.5 text-white shadow-md"
                style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' }}
              >
                <div className="text-[10.5px] font-bold text-white/85">الرصيد الحالي</div>
                <div className="font-num text-base font-extrabold mt-0.5">{fmtMoney(stmt.partner.balance)}</div>
              </div>
            </div>

            <div className="bravo-table-shell">
              <div className="bravo-table-bar flex items-center justify-between gap-2">
                <h4 className="font-extrabold text-xs">الفواتير</h4>
                <span
                  className="font-num rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-white border border-white/20"
                  style={{ background: 'linear-gradient(135deg, #0284c7, #1d4ed8)' }}
                >
                  {stmt.invoices?.length ?? 0}
                </span>
              </div>
              <div className="bravo-table-scroll">
                <table className="bravo-table bravo-table-compact">
                  <thead>
                    <tr>
                      <th className="w-9 text-center">#</th>
                      <th className="text-start">رقم الفاتورة</th>
                      <th className="text-center">التاريخ</th>
                      <th className="text-end">الإجمالي</th>
                      <th className="text-end bravo-col-emphasis">المدفوع</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stmt.invoices || []).length === 0 ? (
                      <tr><td colSpan={5} className="text-center py-4 opacity-60">لا توجد فواتير مسجلة</td></tr>
                    ) : (
                      (stmt.invoices || []).map((i, idx) => (
                        <tr key={idx}>
                          <td className="text-center font-num text-[11px] opacity-65">{idx + 1}</td>
                          <td><span className="bravo-code-chip" dir="ltr">{i.invoice_no}</span></td>
                          <td className="text-center font-num text-[11px]">{String(i.issued_at).slice(0, 10)}</td>
                          <td className="text-end font-num font-bold">{fmtMoney(i.total)}</td>
                          <td className="text-end font-num font-extrabold text-emerald-400 bravo-col-emphasis">{fmtMoney(i.paid_amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bravo-table-shell">
              <div className="bravo-table-bar flex items-center justify-between gap-2">
                <h4 className="font-extrabold text-xs">السندات والمدفوعات</h4>
                <span
                  className="font-num rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-white border border-white/20"
                  style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
                >
                  {stmt.payments?.length ?? 0}
                </span>
              </div>
              <div className="bravo-table-scroll">
                <table className="bravo-table bravo-table-compact">
                  <thead>
                    <tr>
                      <th className="w-9 text-center">#</th>
                      <th className="text-start">رقم السند</th>
                      <th className="text-center">طريقة الدفع</th>
                      <th className="text-end bravo-col-emphasis">المبلغ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stmt.payments || []).length === 0 ? (
                      <tr><td colSpan={4} className="text-center py-4 opacity-60">لا توجد مدفوعات مسجلة</td></tr>
                    ) : (
                      (stmt.payments || []).map((p, idx) => (
                        <tr key={idx}>
                          <td className="text-center font-num text-[11px] opacity-65">{idx + 1}</td>
                          <td><span className="bravo-code-chip" dir="ltr">{p.payment_no}</span></td>
                          <td className="text-center">
                            <span
                              className="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white border border-white/20"
                              style={{ background: 'linear-gradient(135deg, #475569, #334155)' }}
                            >
                              {p.method}
                            </span>
                          </td>
                          <td className="text-end font-num font-extrabold text-emerald-400 bravo-col-emphasis">{fmtMoney(p.amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1 no-print">
              <button type="button" onClick={() => setStmt(null)} className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-2 font-bold">إغلاق</button>
              <button type="button" onClick={() => window.print()} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 inline-flex items-center gap-1.5">
                <Icon3D name="printer" className="h-4 w-4" /> طباعة كشف الحساب
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة عميل أو مورد" subtitle="تعريف بطاقة شريك تجاري والحد الائتماني المعتمد" icon={<Icon3D name="partners" className="h-5 w-5" glow={false} />} accent="#2563eb" maxWidth="max-w-md">
        <form onSubmit={submit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="font-bold block mb-1">الكود</label><input required dir="ltr" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="CUS-010" className="bravo-input w-full px-3 py-2" /></div>
            <div>
              <label className="font-bold block mb-1">النوع</label>
              <BravoSelect value={form.partnerType} onChange={(e) => setForm({ ...form, partnerType: e.target.value as 'customer' | 'supplier' | 'both' })} className="bravo-input w-full px-3 py-2">
                <option value="customer">عميل</option><option value="supplier">مورد</option><option value="both">عميل ومورد</option>
              </BravoSelect>
            </div>
          </div>
          <div><label className="font-bold block mb-1">الاسم التجاري</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="font-bold block mb-1">الهاتف</label><input dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">البريد</label><input type="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          </div>
          <div><label className="font-bold block mb-1">الحد الائتماني</label><input type="number" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          <div className="flex justify-end"><button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">حفظ</button></div>
        </form>
      </Modal>
    </div>
  );
}
