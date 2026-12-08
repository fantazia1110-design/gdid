'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildInvoiceBundle, deptLabel } from '@/lib/document-templates';
import { downloadXlsxFile, executePrintDocument, loadPrintProfile } from '@/lib/print-engine';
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

interface InvLine {
  id: string; item_id: string | null; description: string; qty: string; uom_code: string; unit_price: string; line_total: string;
}

interface InvRow {
  id: string; invoice_no: string; invoice_type: string; partner_id: string | null; partner_name: string;
  warehouse_id: string | null; currency_code: string; subtotal: string; discount: string; tax_pct: string;
  tax_amount: string; total: string; paid_amount: string; payment_method: string; status: string;
  issued_at: string; items: InvLine[];
}

const INV_TYPE_LABELS: Record<string, string> = {
  all: 'كل المستندات',
  sales: 'فاتورة بيع',
  tax_invoice: 'فاتورة ضريبية',
  pos: 'إيصال POS',
  quotation: 'عرض سعر',
  sales_return: 'مرتجع بيع',
  purchase: 'فاتورة شراء',
  purchase_return: 'مرتجع شراء',
};

export function SalesView() {
  const { apiFetch, downloadExport, openPrintPreview, user, activeWorld, activeCurrency, locale, fmtMoney, fmtMoneyText, fmtNum, fmtUnit, activeUnits, toast, tenantSwitchCounter } = useApp();
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [invPagination, setInvPagination] = useState<ServerPaginationMeta | null>(null);
  const [rows, setRows] = useState<InvRow[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string; phone?: string; email?: string; tax_id?: string }[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name_ar: string }[]>([]);
  const [products, setProducts] = useState<{ id: string; code: string; name_ar: string; sale_price: string; qty_available: string; uom_code: string }[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    invoiceType: 'sales' as 'sales' | 'quotation' | 'tax_invoice',
    partnerId: '', warehouseId: '', itemId: '', uomCode: 'pcs', qty: '2', unitPrice: '95', discount: '0', taxPct: '14',
    paidAmount: '0', paymentMethod: 'credit' as 'cash' | 'card' | 'transfer' | 'credit', notes: '',
  });
  const [printInv, setPrintInv] = useState<InvRow | null>(null);
  const [editInv, setEditInv] = useState<InvRow | null>(null);
  const [delInv, setDelInv] = useState<InvRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = async () => {
    try {
      const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (typeFilter !== 'all') sp.set('invoiceType', typeFilter);
      if (debouncedSearch) sp.set('q', debouncedSearch);
      const [sRes, cRes, iRes] = await Promise.all([
        apiFetch<{ invoices: InvRow[]; pagination?: { invoices?: ServerPaginationMeta } }>(`/api/v1/sales?${sp.toString()}`),
        apiFetch<{ partners: { id: string; name: string; phone?: string; email?: string; tax_id?: string }[] }>('/api/v1/partners?type=customer&limit=200'),
        apiFetch<{ warehouses: { id: string; name_ar: string }[]; items: { id: string; code: string; name_ar: string; sale_price: string; item_type: string; qty_available: string; uom_code: string }[] }>('/api/v1/inventory?limit=200'),
      ]);
      setRows(sRes.invoices || []);
      setInvPagination(sRes.pagination?.invoices ?? null);
      setCustomers(cRes.partners || []);
      setWarehouses(iRes.warehouses || []);
      const sellable = (iRes.items || []).filter((i) => Number(i.sale_price) > 0 || i.item_type === 'finished_good');
      setProducts(sellable);
      if (cRes.partners?.[0] && sellable[0] && !form.partnerId) {
        setForm((p) => ({
          ...p,
          partnerId: cRes.partners[0].id,
          warehouseId: iRes.warehouses?.[0]?.id || '',
          itemId: sellable[0].id,
          unitPrice: String(Number(sellable[0].sale_price) || 100),
        }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeFilter, page, limit, debouncedSearch, tenantSwitchCounter]);

  const createInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((x) => x.id === form.itemId);
    const cust = customers.find((x) => x.id === form.partnerId);
    try {
      await apiFetch('/api/v1/sales', {
        method: 'POST',
        body: JSON.stringify({
          invoiceType: form.invoiceType,
          partnerId: form.partnerId || null,
          partnerName: cust?.name || 'عميل نقدي',
          warehouseId: form.warehouseId || null,
          discount: Number(form.discount),
          taxPct: Number(form.taxPct),
          paymentMethod: form.paymentMethod,
          paidAmount: Number(form.paidAmount),
          notes: form.notes,
          items: [{ itemId: form.itemId, description: prod?.name_ar || 'منتج', qty: Number(form.qty), uomCode: form.uomCode || prod?.uom_code || 'pcs', unitPrice: Number(form.unitPrice) }],
        }),
      });
      toast('تم إصدار المستند وترحيل المخزون والقيد المحاسبي تلقائيًا!', 'success');
      setCreateOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const collect = async (inv: InvRow) => {
    const rem = (Number(inv.total) - Number(inv.paid_amount)).toFixed(2);
    try {
      await apiFetch('/api/v1/sales', {
        method: 'POST',
        body: JSON.stringify({
          action: 'record_payment',
          direction: 'receipt',
          partnerId: inv.partner_id,
          invoiceId: inv.id,
          amount: Number(rem),
          method: 'cash',
          notes: `تحصيل فاتورة ${inv.invoice_no}`,
        }),
      });
      toast('تم تحصيل المتبقي وترحيل قيد القبض!', 'success');
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const returnInv = async (inv: InvRow) => {
    if (!inv.items?.length) return;
    try {
      await apiFetch('/api/v1/sales', {
        method: 'POST',
        body: JSON.stringify({
          invoiceType: 'sales_return',
          partnerId: inv.partner_id,
          partnerName: inv.partner_name,
          warehouseId: inv.warehouse_id || warehouses[0]?.id,
          taxPct: Number(inv.tax_pct || 0),
          paymentMethod: 'credit',
          paidAmount: 0,
          notes: `مرتجع للفاتورة ${inv.invoice_no}`,
          items: inv.items.map((l) => ({ itemId: l.item_id, description: l.description, qty: Number(l.qty), uomCode: l.uom_code, unitPrice: Number(l.unit_price) })),
        }),
      });
      toast('تم إصدار مرتجع المبيعات وإعادة البضاعة للمخزون مع القيد العكسي!', 'warning');
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const makeInvoiceBundle = (inv: InvRow) => {
    const partner = customers.find((c) => c.id === inv.partner_id);
    return buildInvoiceBundle(
      {
        ...inv,
        partner_phone: partner?.phone,
        partner_email: partner?.email,
        partner_tax_id: partner?.tax_id,
      },
      {
        companyName: user?.companyName || 'BRAVO ERP 2027',
        tenantSlug: user?.tenantSlug,
        printedBy: user?.fullName,
        departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
        currencyCode: inv.currency_code || activeCurrency,
        locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
        fmtMoneyText,
        fmtNum,
        fmtUnit,
      }
    );
  };

  const openInvoiceStudio = (inv: InvRow) => {
    openPrintPreview(makeInvoiceBundle(inv));
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="المبيعات والفواتير"
        subtitle="الفواتير وعروض الأسعار والمرتجعات"
        icon={<Icon3D name="sales" className="h-7 w-7" />}
        actions={
          <>
            <button type="button" onClick={() => void downloadExport('sales', 'xlsx')} className="bravo-btn bravo-btn-success rounded-xl px-3.5 py-2 text-xs">
              <Icon3D name="download" className="h-4 w-4" glow={false} /> Excel (.xlsx)
            </button>
            <button type="button" onClick={() => setCreateOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="plus" size="sm" glow={false} /> فاتورة / عرض سعر جديد
            </button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          layoutId="sales-type-tabs"
          size="sm"
          value={typeFilter}
          onChange={(v) => { setTypeFilter(v); setPage(1); }}
          options={Object.entries(INV_TYPE_LABELS).map(([k, label]) => ({ id: k, label }))}
        />
        <div className="flex items-center gap-2 min-w-[210px] max-w-xs flex-1">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="بحث برقم الفاتورة أو العميل..."
            className="bravo-input w-full px-3 py-1.5 text-xs"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="bravo-btn rounded-xl border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              مسح
            </button>
          )}
        </div>
      </div>

      <DataTable
        rows={rows}
        enablePrint
        exportTitle="المبيعات والفواتير"
        columns={[
          { key: 'no', header: 'الرقم', render: (r) => <span className="font-num font-bold">{r.invoice_no}</span> },
          {
            key: 'tp',
            header: 'النوع',
            render: (r) => (
              <span
                className="rounded-md border px-2 py-0.5 text-[11px] font-bold"
                style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {INV_TYPE_LABELS[r.invoice_type] || r.invoice_type}
              </span>
            ),
          },
          { key: 'pr', header: 'العميل / المورد', render: (r) => <span className="font-bold">{r.partner_name}</span> },
          { key: 'tot', header: 'الإجمالي', align: 'end', sortValue: (r) => Number(r.total), render: (r) => <span className="font-num font-extrabold">{fmtMoney(r.total, r.currency_code)}</span> },
          { key: 'pd', header: 'المدفوع', align: 'end', render: (r) => <span className="font-num text-emerald-400">{fmtMoney(r.paid_amount, r.currency_code)}</span> },
          { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'dt', header: 'التاريخ', render: (r) => <span className="font-num text-[11px]">{String(r.issued_at).slice(0, 10)}</span> },
          {
            key: 'act', header: 'إجراءات', align: 'center',
            render: (r) => {
              const rem = Number(r.total) - Number(r.paid_amount);
              return (
                <div className="inline-flex flex-wrap items-center justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => openInvoiceStudio(r)}
                    title="معاينة وطباعة الفاتورة (PDF / حراري / Excel)"
                    className="bravo-btn bravo-btn-ghost inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[10.5px] font-extrabold whitespace-nowrap"
                  >
                    <Icon3D name="printer" size="xs" glow={false} />
                    <span>طباعة / PDF</span>
                  </button>
                  {['sales', 'tax_invoice'].includes(r.invoice_type) && rem > 0.01 && r.partner_id && (
                    <button
                      type="button"
                      onClick={() => void collect(r)}
                      title="تحصيل"
                      className="bravo-btn inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[10.5px] font-extrabold text-white whitespace-nowrap hover:brightness-110"
                      style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', borderColor: '#065f46', color: '#ffffff' }}
                    >
                      <Icon3D name="cash" className="h-3.5 w-3.5" glow={false} />
                      <span>تحصيل</span>
                    </button>
                  )}
                  {['sales', 'tax_invoice', 'pos'].includes(r.invoice_type) && r.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => void returnInv(r)}
                      title="مرتجع"
                      className="bravo-btn inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[10.5px] font-extrabold text-white whitespace-nowrap hover:brightness-110"
                      style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)', borderColor: '#92400e', color: '#ffffff' }}
                    >
                      <Icon3D name="reset" size="xs" glow={false} />
                      <span>مرتجع</span>
                    </button>
                  )}
                  <RowActionButtons
                    size="xs"
                    onEdit={() => setEditInv(r)}
                    onDelete={() => setDelInv(r)}
                  />
                </div>
              );
            },
          },
        ]}
      />

      <ServerPaginationBar
        meta={invPagination}
        labelAr="فاتورة / مستند"
        labelEn="invoices"
        onPageChange={setPage}
        onLimitChange={(n) => { setLimit(n); setPage(1); }}
      />

      <Modal open={Boolean(printInv)} onClose={() => setPrintInv(null)} title={printInv ? `معاينة ${INV_TYPE_LABELS[printInv.invoice_type] || ''} — ${printInv.invoice_no}` : ''} subtitle="نسخة جاهزة للطباعة أو الحفظ بصيغة PDF" icon={<Icon3D name="sales" className="h-5 w-5" glow={false} />} maxWidth="max-w-2xl">
        {printInv && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap justify-between items-start gap-2.5 border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="min-w-0">
                <div className="text-lg font-extrabold" style={{ color: 'var(--accent)' }}>{user?.companyName}</div>
                <div className="text-[11px] opacity-70">BRAVO ERP 2027 · فاتورة إلكترونية موثّقة</div>
              </div>
              <div className="sm:text-end space-y-1">
                <div className="font-num text-sm font-extrabold" dir="ltr">{printInv.invoice_no}</div>
                <div className="font-num text-[11px] opacity-70">{String(printInv.issued_at).slice(0, 16).replace('T', ' ')}</div>
                <StatusBadge status={printInv.status} />
              </div>
            </div>
            <div className="flex flex-wrap justify-between gap-2 rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
              <span><strong>الطرف:</strong> {printInv.partner_name}</span>
              <span><strong>الدفع:</strong> {printInv.payment_method}</span>
            </div>
            <div className="bravo-table-shell">
              <div className="bravo-table-scroll">
                <table className="bravo-table bravo-table-compact">
                  <thead>
                    <tr>
                      <th className="w-11 text-center">#</th>
                      <th className="text-start">البيان</th>
                      <th className="text-end">الكمية</th>
                      <th className="text-end">السعر</th>
                      <th className="text-end bravo-col-emphasis">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(printInv.items || []).map((l, idx) => (
                      <tr key={l.id}>
                        <td className="text-center font-num text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          {idx + 1}
                        </td>
                        <td className="font-bold">{l.description}</td>
                        <td className="text-end whitespace-nowrap">
                          <span className="font-num font-semibold">{fmtNum(l.qty, 2)}</span>
                          <span className="bravo-unit-tag">{fmtUnit(l.uom_code)}</span>
                        </td>
                        <td className="text-end font-num whitespace-nowrap">{fmtMoney(l.unit_price, printInv.currency_code)}</td>
                        <td className="text-end font-num font-extrabold bravo-col-emphasis whitespace-nowrap">
                          {fmtMoney(l.line_total, printInv.currency_code)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4} className="text-start">المجموع الفرعي للبنود</td>
                      <td className="text-end font-num bravo-col-emphasis whitespace-nowrap">
                        {fmtMoney(printInv.subtotal, printInv.currency_code)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            <div className="flex justify-end">
              <div className="bravo-table-shell w-72 text-xs">
                <table className="bravo-table bravo-table-compact">
                  <tbody>
                    <tr>
                      <td className="font-bold" style={{ color: 'var(--text-secondary)' }}>المجموع الفرعي</td>
                      <td className="text-end font-num font-bold">{fmtMoney(printInv.subtotal, printInv.currency_code)}</td>
                    </tr>
                    <tr>
                      <td className="font-bold" style={{ color: 'var(--text-secondary)' }}>الخصم</td>
                      <td className="text-end font-num font-bold">{fmtMoney(printInv.discount, printInv.currency_code)}</td>
                    </tr>
                    <tr>
                      <td className="font-bold" style={{ color: 'var(--text-secondary)' }}>الضريبة ({fmtNum(printInv.tax_pct, 0)}%)</td>
                      <td className="text-end font-num font-bold">{fmtMoney(printInv.tax_amount, printInv.currency_code)}</td>
                    </tr>
                    <tr>
                      <td className="font-bold text-emerald-400">المدفوع</td>
                      <td className="text-end font-num font-extrabold text-emerald-400">{fmtMoney(printInv.paid_amount, printInv.currency_code)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="font-extrabold text-xs">الإجمالي النهائي</td>
                      <td className="text-end font-num font-extrabold text-sm bravo-col-emphasis">{fmtMoney(printInv.total, printInv.currency_code)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => {
                  const b = makeInvoiceBundle(printInv);
                  if (b.xlsxSheets) {
                    downloadXlsxFile(b.doc.fileName, b.xlsxSheets, { title: b.doc.title, company: user?.companyName });
                    toast(`تم تنزيل الفاتورة بصيغة Excel (${b.doc.fileName}.xlsx)`, 'success');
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
                  const b = makeInvoiceBundle(printInv);
                  setPrintInv(null);
                  openPrintPreview(b);
                }}
                className="bravo-btn rounded-xl border px-3.5 py-2 font-bold inline-flex items-center gap-1.5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Icon3D name="eye" className="h-4 w-4" glow={false} /> معاينة وتخصيص
              </button>
              <button
                type="button"
                onClick={() => {
                  const b = makeInvoiceBundle(printInv);
                  void executePrintDocument(b.doc, {
                    paper: b.doc.defaultPaper || 'a4-portrait',
                    profile: loadPrintProfile(user?.tenantSlug),
                    stamp: b.doc.defaultStamp,
                  });
                }}
                className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2 inline-flex items-center gap-1.5"
              >
                <Icon3D name="printer" className="h-4 w-4" /> طباعة / حفظ PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="إصدار فاتورة مبيعات / عرض سعر" subtitle="يُولّد القيد المحاسبي وحركة المخزون تلقائيًا للفواتير المعتمدة" icon={<Icon3D name="sales" className="h-5 w-5" glow={false} />} maxWidth="max-w-lg">
        <form onSubmit={createInvoice} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">نوع المستند</label>
              <BravoSelect value={form.invoiceType} onChange={(e) => setForm({ ...form, invoiceType: e.target.value as 'sales' | 'quotation' | 'tax_invoice' })} className="bravo-input w-full px-3 py-2">
                <option value="sales">فاتورة بيع</option><option value="tax_invoice">فاتورة ضريبية</option><option value="quotation">عرض سعر (دون خصم)</option>
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">الدفع</label>
              <BravoSelect value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as 'cash' | 'card' | 'transfer' | 'credit' })} className="bravo-input w-full px-3 py-2">
                <option value="credit">آجل</option><option value="cash">نقدي</option><option value="card">بطاقة</option><option value="transfer">تحويل بنكي</option>
              </BravoSelect>
            </div>
          </div>
          <div><label className="font-bold block mb-1">العميل</label><BravoSelect value={form.partnerId} onChange={(e) => setForm({ ...form, partnerId: e.target.value })} className="bravo-input w-full px-3 py-2">{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">المنتج</label><BravoSelect value={form.itemId} onChange={(e) => { const p = products.find((x) => x.id === e.target.value); setForm({ ...form, itemId: e.target.value, uomCode: p?.uom_code || form.uomCode, unitPrice: p ? String(Number(p.sale_price)) : form.unitPrice }); }} className="bravo-input w-full px-3 py-2">{products.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name_ar} (متاح: {fmtNum(p.qty_available, 0)} {fmtUnit(p.uom_code)})</option>)}</BravoSelect></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">الوحدة / الكرتونة</label>
              <BravoSelect value={form.uomCode} onChange={(e) => setForm({ ...form, uomCode: e.target.value })} className="bravo-input w-full px-3 py-2" searchable>
                {activeUnits.map((u) => <option key={u.code} value={u.code}>{u.name_ar} ({u.code})</option>)}
              </BravoSelect>
            </div>
            <div><label className="font-bold block mb-1">الكمية</label><input type="number" required value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">السعر</label><input type="number" step="0.01" required value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">ضريبة %</label><input type="number" step="0.5" value={form.taxPct} onChange={(e) => setForm({ ...form, taxPct: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          </div>
          <div><label className="font-bold block mb-1">المبلغ المدفوع فورًا</label><input type="number" step="0.01" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setCreateOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">إصدار المستند</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editInv)}
        onClose={() => setEditInv(null)}
        title={`تعديل المستند: ${editInv?.invoice_no || ''}`}
        initialValues={{
          partnerName: editInv?.partner_name || '',
          paymentMethod: editInv?.payment_method || 'cash',
          status: editInv?.status || 'issued',
          discount: editInv ? Number(editInv.discount || 0) : 0,
          taxPct: editInv ? Number(editInv.tax_pct || 0) : 0,
          paidAmount: editInv ? Number(editInv.paid_amount || 0) : 0,
          total: editInv ? Number(editInv.total || 0) : 0,
        }}
        fields={[
          { key: 'partnerName', label: 'اسم العميل / المورد', required: true, fullWidth: true },
          {
            key: 'paymentMethod', label: 'طريقة الدفع', type: 'select',
            options: [
              { value: 'cash', label: 'نقدي' },
              { value: 'card', label: 'بطاقة' },
              { value: 'transfer', label: 'تحويل بنكي' },
              { value: 'credit', label: 'آجل' },
            ],
          },
          {
            key: 'status', label: 'الحالة', type: 'select',
            options: [
              { value: 'draft', label: 'مسودة' },
              { value: 'issued', label: 'صادرة' },
              { value: 'partial', label: 'مدفوعة جزئياً' },
              { value: 'paid', label: 'مدفوعة بالكامل' },
              { value: 'cancelled', label: 'ملغاة' },
            ],
          },
          { key: 'discount', label: 'الخصم', type: 'number' },
          { key: 'taxPct', label: 'نسبة الضريبة %', type: 'number' },
          { key: 'total', label: 'الإجمالي النهائي', type: 'number' },
          { key: 'paidAmount', label: 'المبلغ المدفوع', type: 'number' },
        ]}
        onSave={async (v) => {
          if (!editInv) return;
          try {
            await apiFetch('/api/v1/sales', { method: 'PATCH', body: JSON.stringify({ entity: 'invoice', id: editInv.id, ...v }) });
            toast('تم تعديل الفاتورة بنجاح', 'success');
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delInv)}
        onClose={() => setDelInv(null)}
        itemName={delInv ? `${delInv.invoice_no} — ${delInv.partner_name}` : ''}
        onConfirm={async () => {
          if (!delInv) return;
          try {
            await apiFetch(`/api/v1/sales?entity=invoice&id=${encodeURIComponent(delInv.id)}`, { method: 'DELETE' });
            toast('تم حذف المستند بنجاح', 'success');
            setDelInv(null);
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />
    </div>
  );
}
