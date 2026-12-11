'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildPurchaseOrderBundle, deptLabel } from '@/lib/document-templates';
import { ConfirmDeleteModal, DataTable, Modal, QuickEditModal, RowActionButtons, SectionFilterBar, SectionHeader, SegmentedTabs, StatusBadge, BravoSelect, matchesAnyField } from '../ui';

export function PurchasingView() {
  const { apiFetch, downloadExport, openPrintPreview, user, activeWorld, activeCurrency, locale, fmtMoney, fmtMoneyText, fmtNum, fmtUnit, activeUnits, toast, tenantSwitchCounter } = useApp();
  const [tab, setTab] = useState<'pos' | 'prs' | 'quotes' | 'history'>('pos');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [data, setData] = useState<{
    requests: { id: string; request_no: string; source_mo_no: string | null; status: string; notes: string; requested_by: string; items: { itemName?: string; item_name_ar?: string; qty: number | string }[] }[];
    quotes: { id: string; quote_no: string; supplier_name: string; supplier_rating: string; total_amount: string; currency_code: string; lead_time_days: number; status: string; request_no: string | null }[];
    orders: { id: string; po_no: string; supplier_name: string; warehouse_name_ar: string; status: string; subtotal?: string; tax_pct?: string; tax_amount?: string; total: string; currency_code: string; created_at: string; notes?: string | null; items?: { item_code?: string; item_name_ar?: string; itemName?: string; qty: string | number; uom_code?: string; unit_price: string | number; line_total?: string | number }[] }[];
    priceHistory: { id: string; supplier_name: string; item_code: string; item_name_ar: string; unit_price: string; currency_code: string; recorded_at: string }[];
  } | null>(null);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name_ar: string }[]>([]);
  const [items, setItems] = useState<{ id: string; code: string; name_ar: string; purchase_price: string; uom_code: string }[]>([]);

  const [poOpen, setPoOpen] = useState(false);
  const [poForm, setPoForm] = useState({ supplierId: '', warehouseId: '', itemId: '', uomCode: 'kg', qty: '50', unitPrice: '80', taxPct: '14', notes: '' });
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [qForm, setQForm] = useState({ supplierId: '', itemId: '', qty: '100', unitPrice: '78', leadTimeDays: '4' });
  const [editTarget, setEditTarget] = useState<{ entity: 'po' | 'request' | 'quote'; row: Record<string, unknown> } | null>(null);
  const [delTarget, setDelTarget] = useState<{ entity: 'po' | 'request' | 'quote'; id: string; name: string } | null>(null);

  const load = async () => {
    try {
      const [pRes, sRes, iRes] = await Promise.all([
        apiFetch<typeof data>('/api/v1/purchasing'),
        apiFetch<{ partners: { id: string; name: string }[] }>('/api/v1/partners?type=supplier'),
        apiFetch<{ warehouses: { id: string; name_ar: string }[]; items: { id: string; code: string; name_ar: string; purchase_price: string; uom_code: string }[] }>('/api/v1/inventory'),
      ]);
      setData(pRes);
      setSuppliers(sRes.partners || []);
      setWarehouses(iRes.warehouses || []);
      setItems(iRes.items || []);
      if (sRes.partners?.[0] && iRes.items?.[0] && !poForm.supplierId) {
        setPoForm((p) => ({
          ...p,
          supplierId: sRes.partners[0].id,
          warehouseId: iRes.warehouses?.[0]?.id || '',
          itemId: iRes.items[0].id,
          unitPrice: String(Number(iRes.items[0].purchase_price) || 50),
        }));
        setQForm((p) => ({
          ...p,
          supplierId: sRes.partners[0].id,
          itemId: iRes.items[0].id,
          unitPrice: String(Number(iRes.items[0].purchase_price) || 50),
        }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  const allOrders = data?.orders || [];
  const filteredOrders = allOrders.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    return matchesAnyField([r.po_no, r.supplier_name, r.warehouse_name_ar, r.status, r.currency_code, r.total], searchQuery);
  });

  const createPo = async (e: React.FormEvent) => {
    e.preventDefault();
    const it = items.find((x) => x.id === poForm.itemId);
    try {
      await apiFetch('/api/v1/purchasing', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: poForm.supplierId,
          warehouseId: poForm.warehouseId,
          taxPct: Number(poForm.taxPct),
          notes: poForm.notes,
          items: [{ itemId: poForm.itemId, itemCode: it?.code, itemName: it?.name_ar, uomCode: poForm.uomCode || it?.uom_code || 'kg', qty: Number(poForm.qty), unitPrice: Number(poForm.unitPrice) }],
        }),
      });
      toast('تم إصدار أمر الشراء بنجاح!', 'success');
      setPoOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const receivePo = async (poId: string) => {
    try {
      await apiFetch('/api/v1/purchasing', { method: 'POST', body: JSON.stringify({ action: 'receive_po', poId, createInvoice: true }) });
      toast('تم استلام البضاعة، إنشاء التشغيلة، فتح فحص QC وارد، وترحيل الفاتورة بالقيد المحاسبي!', 'success');
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const addQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const it = items.find((x) => x.id === qForm.itemId);
    try {
      await apiFetch('/api/v1/purchasing', {
        method: 'POST',
        body: JSON.stringify({
          action: 'create_quote',
          supplierId: qForm.supplierId,
          leadTimeDays: Number(qForm.leadTimeDays),
          items: [{ itemId: qForm.itemId, itemName: it?.name_ar || 'خامة', qty: Number(qForm.qty), unitPrice: Number(qForm.unitPrice) }],
        }),
      });
      toast('تمت إضافة عرض سعر المورد للمقارنة', 'success');
      setQuoteOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="المشتريات والموردون"
        subtitle="طلبات وعروض وأوامر الشراء والاستلام"
        icon={<Icon3D name="purchasing" className="h-7 w-7" />}
        actions={
          <>
            <button type="button" onClick={() => void downloadExport('purchasing', 'xlsx')} className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs">
              <Icon3D name="download" className="h-4 w-4" glow={false} /> Excel (.xlsx)
            </button>
            <button type="button" onClick={() => setQuoteOpen(true)} className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold" style={{ borderColor: 'var(--border-subtle)' }}>+ عرض سعر مورد</button>
            <button type="button" onClick={() => setPoOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="plus" size="sm" glow={false} /> أمر شراء جديد
            </button>
          </>
        }
      />

      {tab === 'pos' && data && (
        <SectionFilterBar
          query={searchQuery}
          onQueryChange={setSearchQuery}
          placeholder="ابحث برقم أمر الشراء (PO)، اسم المورد، المستودع أو الحالة..."
          totalCount={allOrders.length}
          filteredCount={filteredOrders.length}
          countLabel="أمر شراء"
          filters={[
            {
              id: 'po-status',
              label: 'الحالة',
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: 'all', label: 'كل الحالات' },
                { value: 'draft', label: 'مسودة' },
                { value: 'ordered', label: 'تم الطلب' },
                { value: 'approved', label: 'معتمد' },
                { value: 'partial', label: 'استلام جزئي' },
                { value: 'received', label: 'مستلم' },
                { value: 'cancelled', label: 'ملغي' },
              ],
            },
          ]}
        />
      )}

      <SegmentedTabs
        layoutId="purchasing-main-tabs"
        ariaLabel="تبويبات المشتريات"
        value={tab}
        onChange={(v) => {
          setTab(v as typeof tab);
          setStatusFilter('all');
        }}
        options={[
          { id: 'pos', label: 'أوامر الشراء', badge: data?.orders?.length ?? 0 },
          { id: 'prs', label: 'طلبات الشراء', badge: data?.requests?.length ?? 0 },
          { id: 'quotes', label: 'مقارنة العروض', badge: data?.quotes?.length ?? 0 },
          { id: 'history', label: 'تاريخ أسعار الخامات', badge: data?.priceHistory?.length ?? 0 },
        ]}
      />

      {tab === 'pos' && data && (
        <div className="space-y-3">
        <DataTable
          rows={filteredOrders}
          searchable={false}
          enableExcel={false}
          columns={[
            { key: 'no', header: 'رقم PO', render: (r) => <span className="font-num font-bold">{r.po_no}</span> },
            { key: 'sup', header: 'المورد / المستودع', render: (r) => <div><div className="font-bold">{r.supplier_name}</div><div className="text-[10px] opacity-60">{r.warehouse_name_ar}</div></div> },
            { key: 'tot', header: 'الإجمالي', align: 'end', render: (r) => <span className="font-num font-bold">{fmtMoney(r.total, r.currency_code)}</span> },
            { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', header: 'إجراء', align: 'center',
              render: (r) => (
                <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      openPrintPreview(
                        buildPurchaseOrderBundle(r, {
                          companyName: user?.companyName || 'BRAVO ERP 2027',
                          tenantSlug: user?.tenantSlug,
                          printedBy: user?.fullName,
                          departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
                          currencyCode: r.currency_code || activeCurrency,
                          locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
                          fmtMoneyText,
                          fmtNum,
                          fmtUnit,
                        })
                      )
                    }
                    title="معاينة وطباعة أمر الشراء (PDF / Excel)"
                    className="bravo-btn bravo-btn-ghost inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[10.5px] font-extrabold whitespace-nowrap"
                  >
                    <Icon3D name="printer" size="xs" glow={false} /> طباعة
                  </button>
                  {r.status !== 'received' ? (
                    <button type="button" onClick={() => void receivePo(r.id)} className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1">
                      <Icon3D name="package_check" className="h-3.5 w-3.5" glow={false} /> استلام
                    </button>
                  ) : <span className="text-[10.5px] text-emerald-400 font-bold">مستلم ✓</span>}
                  <RowActionButtons
                    size="xs"
                    onEdit={() => setEditTarget({ entity: 'po', row: r as unknown as Record<string, unknown> })}
                    onDelete={() => setDelTarget({ entity: 'po', id: r.id, name: `${r.po_no} — ${r.supplier_name}` })}
                  />
                </div>
              ),
            },
          ]}
        />
        </div>
      )}

      {tab === 'prs' && data && (
        <DataTable
          rows={data.requests || []}
          enableExcel={false}
          columns={[
            { key: 'no', header: 'رقم الطلب', render: (r) => <span className="font-num font-bold">{r.request_no}</span> },
            { key: 'lines', header: 'الأصناف المطلوبة', render: (r) => <div className="space-y-0.5 text-[11px]">{(r.items || []).map((l, i) => <div key={i}>{l.itemName || l.item_name_ar}: <strong className="font-num">{fmtNum(l.qty, 2)}</strong></div>)}</div> },
            { key: 'notes', header: 'المصدر / ملاحظات', render: (r) => r.source_mo_no ? `من MO: ${r.source_mo_no}` : (r.notes || '—') },
            { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', header: 'إجراء', align: 'center',
              render: (r) => (
                <RowActionButtons
                  size="xs"
                  onEdit={() => setEditTarget({ entity: 'request', row: r as unknown as Record<string, unknown> })}
                  onDelete={() => setDelTarget({ entity: 'request', id: r.id, name: r.request_no })}
                />
              ),
            },
          ]}
        />
      )}

      {tab === 'quotes' && data && (
        <DataTable
          rows={data.quotes || []}
          enableExcel={false}
          columns={[
            { key: 'no', header: 'رقم العرض', render: (r) => <span className="font-num font-bold">{r.quote_no}</span> },
            { key: 'sup', header: 'المورد', render: (r) => <span className="font-bold">{r.supplier_name}</span> },
            { key: 'rat', header: 'التقييم', align: 'center', render: (r) => <span className="inline-flex items-center gap-1 font-num text-amber-400"><Icon3D name="star" className="h-3.5 w-3.5" glow={false} /> {Number(r.supplier_rating || 5).toFixed(1)}</span> },
            { key: 'pr', header: 'الإجمالي', align: 'end', sortValue: (r) => Number(r.total_amount), render: (r) => <span className="font-num font-bold text-amber-400">{fmtMoney(r.total_amount, r.currency_code)}</span> },
            { key: 'lt', header: 'التوريد (يوم)', align: 'center', render: (r) => <span className="font-num">{r.lead_time_days} يوم</span> },
            { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', header: 'إجراء', align: 'center',
              render: (r) => (
                <RowActionButtons
                  size="xs"
                  onEdit={() => setEditTarget({ entity: 'quote', row: r as unknown as Record<string, unknown> })}
                  onDelete={() => setDelTarget({ entity: 'quote', id: r.id, name: `${r.quote_no} — ${r.supplier_name}` })}
                />
              ),
            },
          ]}
        />
      )}

      {tab === 'history' && data && (
        <DataTable
          rows={data.priceHistory || []}
          enableExcel={false}
          columns={[
            { key: 'it', header: 'الصنف', render: (r) => <div><div className="font-bold">{r.item_name_ar}</div><div className="font-num text-[10px] opacity-60">{r.item_code}</div></div> },
            { key: 'sup', header: 'المورد', render: (r) => r.supplier_name },
            { key: 'p', header: 'سعر الوحدة', align: 'end', sortValue: (r) => Number(r.unit_price), render: (r) => <span className="font-num font-bold text-amber-400">{fmtMoney(r.unit_price, r.currency_code)}</span> },
            { key: 'dt', header: 'التاريخ', render: (r) => <span className="font-num text-[11px]">{String(r.recorded_at).slice(0, 10)}</span> },
          ]}
        />
      )}

      <Modal open={poOpen} onClose={() => setPoOpen(false)} title="إنشاء أمر شراء جديد" subtitle="إصدار PO موثق مرتبط بالمورد والمستودع المستلم" icon={<Icon3D name="purchasing" className="h-5 w-5" glow={false} />} maxWidth="max-w-lg">
        <form onSubmit={createPo} className="space-y-3 text-xs">
          <div><label className="font-bold block mb-1">المورد</label><BravoSelect value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} className="bravo-input w-full px-3 py-2">{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">المستودع المستلم</label><BravoSelect value={poForm.warehouseId} onChange={(e) => setPoForm({ ...poForm, warehouseId: e.target.value })} className="bravo-input w-full px-3 py-2">{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name_ar}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">الصنف</label><BravoSelect value={poForm.itemId} onChange={(e) => { const it = items.find((x) => x.id === e.target.value); setPoForm({ ...poForm, itemId: e.target.value, uomCode: it?.uom_code || poForm.uomCode, unitPrice: it ? String(Number(it.purchase_price)) : poForm.unitPrice }); }} className="bravo-input w-full px-3 py-2">{items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name_ar} ({fmtUnit(i.uom_code)})</option>)}</BravoSelect></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">الوحدة / العبوة</label>
              <BravoSelect value={poForm.uomCode} onChange={(e) => setPoForm({ ...poForm, uomCode: e.target.value })} className="bravo-input w-full px-3 py-2" searchable>
                {activeUnits.map((u) => <option key={u.code} value={u.code}>{fmtUnit(u.code)}</option>)}
              </BravoSelect>
            </div>
            <div><label className="font-bold block mb-1">الكمية</label><input type="number" step="0.1" required value={poForm.qty} onChange={(e) => setPoForm({ ...poForm, qty: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">السعر</label><input type="number" step="0.01" required value={poForm.unitPrice} onChange={(e) => setPoForm({ ...poForm, unitPrice: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">ضريبة %</label><input type="number" step="0.5" value={poForm.taxPct} onChange={(e) => setPoForm({ ...poForm, taxPct: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setPoOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">إصدار PO</button>
          </div>
        </form>
      </Modal>

      <Modal open={quoteOpen} onClose={() => setQuoteOpen(false)} title="إضافة عرض سعر مورد" subtitle="حفظ السعر ومدة التوريد للمقارنة قبل إصدار أمر الشراء" icon={<Icon3D name="purchasing" className="h-5 w-5" glow={false} />} maxWidth="max-w-lg">
        <form onSubmit={addQuote} className="space-y-3 text-xs">
          <div><label className="font-bold block mb-1">المورد</label><BravoSelect value={qForm.supplierId} onChange={(e) => setQForm({ ...qForm, supplierId: e.target.value })} className="bravo-input w-full px-3 py-2">{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">الصنف</label><BravoSelect value={qForm.itemId} onChange={(e) => setQForm({ ...qForm, itemId: e.target.value })} className="bravo-input w-full px-3 py-2">{items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name_ar}</option>)}</BravoSelect></div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><label className="font-bold block mb-1">الكمية</label><input type="number" required value={qForm.qty} onChange={(e) => setQForm({ ...qForm, qty: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">السعر</label><input type="number" step="0.01" required value={qForm.unitPrice} onChange={(e) => setQForm({ ...qForm, unitPrice: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">التوريد (يوم)</label><input type="number" required value={qForm.leadTimeDays} onChange={(e) => setQForm({ ...qForm, leadTimeDays: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setQuoteOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">حفظ العرض</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={
          editTarget?.entity === 'po'
            ? `تعديل أمر الشراء: ${String(editTarget.row.po_no || '')}`
            : editTarget?.entity === 'quote'
              ? `تعديل عرض السعر: ${String(editTarget.row.quote_no || '')}`
              : `تعديل طلب الشراء: ${String(editTarget?.row.request_no || '')}`
        }
        initialValues={
          editTarget?.entity === 'po'
            ? {
                status: String(editTarget.row.status || 'ordered'),
                total: Number(editTarget.row.total || 0),
                notes: String(editTarget.row.notes || ''),
              }
            : editTarget?.entity === 'quote'
              ? {
                  totalAmount: Number(editTarget.row.total_amount || 0),
                  leadTimeDays: Number(editTarget.row.lead_time_days || 1),
                  status: String(editTarget.row.status || 'received'),
                  notes: String(editTarget.row.notes || ''),
                }
              : {
                  status: String(editTarget?.row.status || 'pending'),
                  notes: String(editTarget?.row.notes || ''),
                }
        }
        fields={
          editTarget?.entity === 'po'
            ? [
                {
                  key: 'status', label: 'الحالة', type: 'select',
                  options: [
                    { value: 'draft', label: 'مسودة' },
                    { value: 'ordered', label: 'صادر' },
                    { value: 'approved', label: 'معتمد' },
                    { value: 'received', label: 'مستلم' },
                    { value: 'cancelled', label: 'ملغي' },
                  ],
                },
                { key: 'total', label: 'الإجمالي', type: 'number' },
                { key: 'notes', label: 'ملاحظات', type: 'textarea', fullWidth: true },
              ]
            : editTarget?.entity === 'quote'
              ? [
                  { key: 'totalAmount', label: 'إجمالي العرض', type: 'number', required: true },
                  { key: 'leadTimeDays', label: 'مدة التوريد (يوم)', type: 'number', required: true },
                  {
                    key: 'status', label: 'الحالة', type: 'select', fullWidth: true,
                    options: [
                      { value: 'received', label: 'مستلم' },
                      { value: 'approved', label: 'مقبول' },
                      { value: 'rejected', label: 'مرفوض' },
                    ],
                  },
                  { key: 'notes', label: 'ملاحظات', type: 'textarea', fullWidth: true },
                ]
              : [
                  {
                    key: 'status', label: 'الحالة', type: 'select', fullWidth: true,
                    options: [
                      { value: 'pending', label: 'قيد المراجعة' },
                      { value: 'approved', label: 'معتمد' },
                      { value: 'ordered', label: 'تم الطلب' },
                      { value: 'cancelled', label: 'ملغي' },
                    ],
                  },
                  { key: 'notes', label: 'ملاحظات', type: 'textarea', fullWidth: true },
                ]
        }
        onSave={async (v) => {
          if (!editTarget) return;
          try {
            await apiFetch('/api/v1/purchasing', {
              method: 'PATCH',
              body: JSON.stringify({ entity: editTarget.entity, id: editTarget.row.id, ...v }),
            });
            toast('تم حفظ التعديلات بنجاح', 'success');
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delTarget)}
        onClose={() => setDelTarget(null)}
        itemName={delTarget?.name}
        onConfirm={async () => {
          if (!delTarget) return;
          try {
            await apiFetch(`/api/v1/purchasing?entity=${delTarget.entity}&id=${encodeURIComponent(delTarget.id)}`, { method: 'DELETE' });
            toast('تم الحذف بنجاح', 'success');
            setDelTarget(null);
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />
    </div>
  );
}
