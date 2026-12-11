'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildPartnerStatementBundle, deptLabel } from '@/lib/document-templates';
import { downloadXlsxFile } from '@/lib/print-engine';
import {
  BravoSelect,
  ConfirmDeleteModal,
  DataTable,
  Modal,
  QuickEditModal,
  RowActionButtons,
  SectionHeader,
  SegmentedTabs,
  ServerPaginationBar,
  StatusBadge,
  type ServerPaginationMeta,
} from '../ui';

interface PartnerRow {
  id: string; code: string; partner_type: 'customer' | 'supplier' | 'both'; name: string;
  country_code: string; phone: string; email: string; tax_id: string;
  credit_limit: string; balance: string; rating: string;
}

export function PartnersView() {
  const { apiFetch, downloadExport, openPrintPreview, user, activeWorld, activeCurrency, locale, fmtMoney, fmtMoneyText, fmtNum, toast, tenantSwitchCounter } = useApp();
  const [kind, setKind] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState<ServerPaginationMeta | null>(null);
  const [counts, setCounts] = useState<{ all: number; customer: number; supplier: number; both: number } | null>(null);
  const [rows, setRows] = useState<PartnerRow[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [editPartner, setEditPartner] = useState<PartnerRow | null>(null);
  const [delPartner, setDelPartner] = useState<PartnerRow | null>(null);
  const [form, setForm] = useState({ code: '', partnerType: 'customer' as 'customer' | 'supplier' | 'both', name: '', phone: '', email: '', countryCode: 'EG', creditLimit: '100000' });
  const [stmt, setStmt] = useState<{
    partner: PartnerRow;
    invoices: { invoice_no: string; invoice_type: string; total: string; paid_amount: string; status: string; issued_at: string }[];
    payments: { payment_no: string; direction: string; amount: string; method: string; paid_at: string }[];
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (kind !== 'all') sp.set('type', kind);
      sp.set('page', String(page));
      sp.set('limit', String(limit));
      if (debouncedSearch) sp.set('q', debouncedSearch);
      const res = await apiFetch<{
        partners: PartnerRow[];
        pagination?: ServerPaginationMeta;
        counts?: { all: number; customer: number; supplier: number; both: number };
      }>(`/api/v1/partners?${sp.toString()}`);
      setRows(res.partners || []);
      setPagination(res.pagination ?? null);
      if (res.counts) setCounts(res.counts);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, page, limit, debouncedSearch, tenantSwitchCounter]);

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
        title="العملاء والموردون"
        subtitle="الأرصدة والحدود الائتمانية وكشوف الحساب"
        icon={<Icon3D name="partners" className="h-7 w-7" />}
        actions={
          <>
            <button type="button" onClick={() => void downloadExport('customers', 'xlsx')} className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs">
              <Icon3D name="download" className="h-4 w-4" glow={false} /> Excel (.xlsx)
            </button>
            <button type="button" onClick={() => setAddOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="plus" size="sm" glow={false} /> عميل / مورد جديد
            </button>
          </>
        }
      />

      <div className="space-y-2.5">
        <div className="bravo-filter-bar flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-sm">
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="بحث فوري بالاسم أو الكود أو الهاتف أو البريد..."
              className="bravo-input w-full px-3 py-2 text-xs"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="bravo-btn bravo-btn-ghost rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                مسح
              </button>
            )}
          </div>
        </div>
        <SegmentedTabs
          layoutId="partners-kind-tabs"
          ariaLabel={locale === 'ar' ? 'نوع الشريك' : locale === 'fr' ? 'Type de partenaire' : 'Partner type'}
          value={kind}
          onChange={(v) => { setKind(v); setPage(1); }}
          options={[
            { id: 'all', label: counts ? `الكل (${fmtNum(counts.all, 0)})` : 'الكل' },
            { id: 'customer', label: counts ? `العملاء (${fmtNum(counts.customer, 0)})` : 'العملاء' },
            { id: 'supplier', label: counts ? `الموردون (${fmtNum(counts.supplier, 0)})` : 'الموردون' },
          ]}
        />
      </div>

      <DataTable
        rows={rows}
        searchable={false}
        enablePrint
        enableExcel={false}
        columns={[
          { key: 'code', header: 'الكود', render: (r) => <span className="font-num font-bold">{r.code}</span> },
          { key: 'name', header: 'الاسم', sortValue: (r) => r.name, render: (r) => <div><div className="font-bold">{r.name}</div><div className="text-[10px] opacity-60">{r.phone} · {r.email}</div></div> },
          { key: 'kind', header: 'النوع', render: (r) => <StatusBadge status={r.partner_type === 'customer' ? 'approved' : 'posted'} label={r.partner_type === 'customer' ? 'عميل' : r.partner_type === 'supplier' ? 'مورد' : 'مزدوج'} /> },
          { key: 'lim', header: 'الحد الائتماني', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.credit_limit)}</span> },
          { key: 'bal', header: 'الرصيد الحالي', align: 'end', sortValue: (r) => Number(r.balance), render: (r) => <span className="font-num font-extrabold text-amber-400">{fmtMoney(r.balance)}</span> },
          { key: 'rat', header: 'التقييم', align: 'center', render: (r) => <span className="inline-flex items-center gap-1 font-num text-xs text-amber-400"><Icon3D name="star" className="h-3.5 w-3.5" glow={false} /> {Number(r.rating || 5).toFixed(1)}</span> },
          {
            key: 'act', header: 'إجراءات', align: 'center',
            render: (r) => (
              <div className="inline-flex items-center justify-center gap-1.5">
                <button type="button" onClick={() => void openStatement(r.id)} className="bravo-btn rounded-lg border px-2 py-1 text-[11px] font-bold inline-flex items-center gap-1" style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}>
                  <Icon3D name="file_text" className="h-3.5 w-3.5" glow={false} /> كشف
                </button>
                <RowActionButtons
                  size="xs"
                  onEdit={() => setEditPartner(r)}
                  onDelete={() => setDelPartner(r)}
                />
              </div>
            ),
          },
        ]}
      />

      <ServerPaginationBar
        meta={pagination}
        loading={loading}
        labelAr="عميل / مورد"
        labelEn="partners"
        onPageChange={setPage}
        onLimitChange={(nextLim) => { setLimit(nextLim); setPage(1); }}
      />

      <Modal
        open={Boolean(stmt)}
        onClose={() => setStmt(null)}
        title={stmt ? `كشف حساب: ${stmt.partner.name}` : ''}
        subtitle={stmt ? `كود الحساب ${stmt.partner.code} — ملخص الفواتير والمدفوعات الموثق` : undefined}
        icon={<Icon3D name="partners" className="h-5 w-5" glow={false} />}
        maxWidth="max-w-3xl"
      >
        {stmt && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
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

            <div className="flex flex-wrap justify-end gap-2 pt-1 no-print">
              <button type="button" onClick={() => setStmt(null)} className="bravo-btn bravo-btn-ghost rounded-xl px-4 py-2 font-bold">إغلاق</button>
              <button
                type="button"
                onClick={() => {
                  const b = buildPartnerStatementBundle(stmt, {
                    companyName: user?.companyName || 'BRAVO ERP 2027',
                    tenantSlug: user?.tenantSlug,
                    printedBy: user?.fullName,
                    departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
                    currencyCode: activeCurrency,
                    locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
                    fmtMoneyText,
                    fmtNum,
                  });
                  if (b.xlsxSheets) {
                    downloadXlsxFile(b.doc.fileName, b.xlsxSheets, { title: b.doc.title, company: user?.companyName });
                    toast(`تم تصدير كشف الحساب بصيغة Excel (3 أوراق عمل)`, 'success');
                  }
                }}
                className="bravo-btn rounded-xl border px-3.5 py-2 font-bold inline-flex items-center gap-1.5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Icon3D name="download" className="h-4 w-4" glow={false} /> Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => {
                  const b = buildPartnerStatementBundle(stmt, {
                    companyName: user?.companyName || 'BRAVO ERP 2027',
                    tenantSlug: user?.tenantSlug,
                    printedBy: user?.fullName,
                    departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
                    currencyCode: activeCurrency,
                    locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
                    fmtMoneyText,
                    fmtNum,
                  });
                  setStmt(null);
                  openPrintPreview(b);
                }}
                className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 inline-flex items-center gap-1.5"
              >
                <Icon3D name="printer" className="h-4 w-4" /> طباعة / PDF (كشف تراكمي)
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة عميل أو مورد" subtitle="تعريف بطاقة شريك تجاري والحد الائتماني المعتمد" icon={<Icon3D name="partners" className="h-5 w-5" glow={false} />} maxWidth="max-w-md">
        <form onSubmit={submit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="font-bold block mb-1">الكود</label><input required dir="ltr" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="CUS-010" className="bravo-input w-full px-3 py-2" /></div>
            <div>
              <label className="font-bold block mb-1">النوع</label>
              <BravoSelect value={form.partnerType} onChange={(e) => setForm({ ...form, partnerType: e.target.value as 'customer' | 'supplier' | 'both' })} className="bravo-input w-full px-3 py-2">
                <option value="customer">عميل</option><option value="supplier">مورد</option><option value="both">عميل ومورد</option>
              </BravoSelect>
            </div>
          </div>
          <div><label className="font-bold block mb-1">الاسم التجاري</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="font-bold block mb-1">الهاتف</label><input dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">البريد</label><input type="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          </div>
          <div><label className="font-bold block mb-1">الحد الائتماني</label><input type="number" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setAddOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">حفظ</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editPartner)}
        onClose={() => setEditPartner(null)}
        title={`تعديل بيانات: ${editPartner?.name || ''}`}
        initialValues={{
          code: editPartner?.code || '',
          partnerType: editPartner?.partner_type || 'customer',
          name: editPartner?.name || '',
          phone: editPartner?.phone || '',
          email: editPartner?.email || '',
          taxId: editPartner?.tax_id || '',
          countryCode: editPartner?.country_code || 'EG',
          creditLimit: editPartner?.credit_limit ? Number(editPartner.credit_limit) : 0,
          rating: editPartner?.rating ? Number(editPartner.rating) : 5,
        }}
        fields={[
          { key: 'code', label: 'الكود', required: true },
          {
            key: 'partnerType', label: 'النوع', type: 'select',
            options: [
              { value: 'customer', label: 'عميل' },
              { value: 'supplier', label: 'مورد' },
              { value: 'both', label: 'عميل ومورد' },
            ],
          },
          { key: 'name', label: 'الاسم التجاري', required: true, fullWidth: true },
          { key: 'phone', label: 'الهاتف' },
          { key: 'email', label: 'البريد الإلكتروني' },
          { key: 'taxId', label: 'الرقم الضريبي' },
          { key: 'countryCode', label: 'كود الدولة' },
          { key: 'creditLimit', label: 'الحد الائتماني', type: 'number' },
          { key: 'rating', label: 'التقييم (1–5)', type: 'number', step: '0.1' },
        ]}
        onSave={async (v) => {
          if (!editPartner) return;
          try {
            await apiFetch('/api/v1/partners', { method: 'PATCH', body: JSON.stringify({ id: editPartner.id, ...v }) });
            toast('تم تحديث بيانات العميل / المورد بنجاح', 'success');
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delPartner)}
        onClose={() => setDelPartner(null)}
        itemName={delPartner ? `${delPartner.code} — ${delPartner.name}` : ''}
        onConfirm={async () => {
          if (!delPartner) return;
          try {
            await apiFetch(`/api/v1/partners?id=${encodeURIComponent(delPartner.id)}`, { method: 'DELETE' });
            toast('تم حذف الشريك بنجاح', 'success');
            setDelPartner(null);
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />
    </div>
  );
}
