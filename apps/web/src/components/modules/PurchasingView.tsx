'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { DataTable, Modal, SectionHeader, SegmentedTabs, StatusBadge, BravoSelect } from '../ui';

export function PurchasingView() {
  const { apiFetch, fmtMoney, fmtNum, fmtUnit, activeUnits, toast, tenantSwitchCounter } = useApp();
  const [tab, setTab] = useState<'pos' | 'prs' | 'quotes' | 'history'>('pos');
  const [data, setData] = useState<{
    requests: { id: string; request_no: string; source_mo_no: string | null; status: string; notes: string; requested_by: string; items: { itemName?: string; item_name_ar?: string; qty: number | string }[] }[];
    quotes: { id: string; quote_no: string; supplier_name: string; supplier_rating: string; total_amount: string; currency_code: string; lead_time_days: number; status: string; request_no: string | null }[];
    orders: { id: string; po_no: string; supplier_name: string; warehouse_name_ar: string; status: string; total: string; currency_code: string; created_at: string }[];
    priceHistory: { id: string; supplier_name: string; item_code: string; item_name_ar: string; unit_price: string; currency_code: string; recorded_at: string }[];
  } | null>(null);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name_ar: string }[]>([]);
  const [items, setItems] = useState<{ id: string; code: string; name_ar: string; purchase_price: string; uom_code: string }[]>([]);

  const [poOpen, setPoOpen] = useState(false);
  const [poForm, setPoForm] = useState({ supplierId: '', warehouseId: '', itemId: '', uomCode: 'kg', qty: '50', unitPrice: '80', taxPct: '14', notes: '' });
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [qForm, setQForm] = useState({ supplierId: '', itemId: '', qty: '100', unitPrice: '78', leadTimeDays: '4' });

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
        title="المشتريات والموردون وسلسلة الإمداد"
        subtitle="طلبات شراء (من التصنيع أو يدوية) · مقارنة عروض أسعار · أوامر شراء · استلام مخزني آلي مع QC وسجل تاريخ الأسعار"
        icon={<Icon3D name="purchasing" className="h-7 w-7" />}
        actions={
          <>
            <button type="button" onClick={() => setQuoteOpen(true)} className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold" style={{ borderColor: 'var(--border-subtle)' }}>+ عرض سعر مورد</button>
            <button type="button" onClick={() => setPoOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="plus" size="sm" glow={false} /> أمر شراء جديد
            </button>
          </>
        }
      />

      <SegmentedTabs
        layoutId="purchasing-main-tabs"
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { id: 'pos', label: 'أوامر الشراء', badge: data?.orders?.length ?? 0 },
          { id: 'prs', label: 'طلبات الشراء', badge: data?.requests?.length ?? 0 },
          { id: 'quotes', label: 'مقارنة العروض', badge: data?.quotes?.length ?? 0 },
          { id: 'history', label: 'تاريخ أسعار الخامات', badge: data?.priceHistory?.length ?? 0 },
        ]}
      />

      {tab === 'pos' && data && (
        <DataTable
          rows={data.orders || []}
          columns={[
            { key: 'no', header: 'رقم PO', render: (r) => <span className="font-num font-bold">{r.po_no}</span> },
            { key: 'sup', header: 'المورد / المستودع', render: (r) => <div><div className="font-bold">{r.supplier_name}</div><div className="text-[10px] opacity-60">{r.warehouse_name_ar}</div></div> },
            { key: 'tot', header: 'الإجمالي', align: 'end', render: (r) => <span className="font-num font-bold">{fmtMoney(r.total, r.currency_code)}</span> },
            { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', header: 'إجراء', align: 'center',
              render: (r) => r.status !== 'received' ? (
                <button type="button" onClick={() => void receivePo(r.id)} className="bravo-btn rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1">
                  <Icon3D name="package_check" className="h-4 w-4" glow={false} /> استلام + فاتورة + QC
                </button>
              ) : <span className="text-[11px] text-emerald-400 font-bold">تم الاستلام ✓</span>,
            },
          ]}
        />
      )}

      {tab === 'prs' && data && (
        <DataTable
          rows={data.requests || []}
          columns={[
            { key: 'no', header: 'رقم الطلب', render: (r) => <span className="font-num font-bold">{r.request_no}</span> },
            { key: 'lines', header: 'الأصناف المطلوبة', render: (r) => <div className="space-y-0.5 text-[11px]">{(r.items || []).map((l, i) => <div key={i}>{l.itemName || l.item_name_ar}: <strong className="font-num">{fmtNum(l.qty, 2)}</strong></div>)}</div> },
            { key: 'notes', header: 'المصدر / ملاحظات', render: (r) => r.source_mo_no ? `من MO: ${r.source_mo_no}` : (r.notes || '—') },
            { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      )}

      {tab === 'quotes' && data && (
        <DataTable
          rows={data.quotes || []}
          columns={[
            { key: 'no', header: 'رقم العرض', render: (r) => <span className="font-num font-bold">{r.quote_no}</span> },
            { key: 'sup', header: 'المورد', render: (r) => <span className="font-bold">{r.supplier_name}</span> },
            { key: 'rat', header: 'التقييم', align: 'center', render: (r) => <span className="inline-flex items-center gap-1 font-num text-amber-400"><Icon3D name="star" className="h-3.5 w-3.5" glow={false} /> {Number(r.supplier_rating || 5).toFixed(1)}</span> },
            { key: 'pr', header: 'الإجمالي', align: 'end', sortValue: (r) => Number(r.total_amount), render: (r) => <span className="font-num font-bold text-amber-400">{fmtMoney(r.total_amount, r.currency_code)}</span> },
            { key: 'lt', header: 'التوريد (يوم)', align: 'center', render: (r) => <span className="font-num">{r.lead_time_days} يوم</span> },
            { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      )}

      {tab === 'history' && data && (
        <DataTable
          rows={data.priceHistory || []}
          columns={[
            { key: 'it', header: 'الصنف', render: (r) => <div><div className="font-bold">{r.item_name_ar}</div><div className="font-num text-[10px] opacity-60">{r.item_code}</div></div> },
            { key: 'sup', header: 'المورد', render: (r) => r.supplier_name },
            { key: 'p', header: 'سعر الوحدة', align: 'end', sortValue: (r) => Number(r.unit_price), render: (r) => <span className="font-num font-bold text-amber-400">{fmtMoney(r.unit_price, r.currency_code)}</span> },
            { key: 'dt', header: 'التاريخ', render: (r) => <span className="font-num text-[11px]">{String(r.recorded_at).slice(0, 10)}</span> },
          ]}
        />
      )}

      <Modal open={poOpen} onClose={() => setPoOpen(false)} title="إنشاء أمر شراء جديد" subtitle="إصدار PO موثق مرتبط بالمورد والمستودع المستلم" icon={<Icon3D name="purchasing" className="h-5 w-5" glow={false} />} accent="#0284c7" maxWidth="max-w-md">
        <form onSubmit={createPo} className="space-y-3 text-xs">
          <div><label className="font-bold block mb-1">المورد</label><BravoSelect value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} className="bravo-input w-full px-3 py-2">{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">المستودع المستلم</label><BravoSelect value={poForm.warehouseId} onChange={(e) => setPoForm({ ...poForm, warehouseId: e.target.value })} className="bravo-input w-full px-3 py-2">{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name_ar}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">الصنف</label><BravoSelect value={poForm.itemId} onChange={(e) => { const it = items.find((x) => x.id === e.target.value); setPoForm({ ...poForm, itemId: e.target.value, uomCode: it?.uom_code || poForm.uomCode, unitPrice: it ? String(Number(it.purchase_price)) : poForm.unitPrice }); }} className="bravo-input w-full px-3 py-2">{items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name_ar} ({fmtUnit(i.uom_code)})</option>)}</BravoSelect></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="font-bold block mb-1">الوحدة / العبوة</label>
              <BravoSelect value={poForm.uomCode} onChange={(e) => setPoForm({ ...poForm, uomCode: e.target.value })} className="bravo-input w-full px-2 py-2 text-[11px]" searchable>
                {activeUnits.map((u) => <option key={u.code} value={u.code}>{u.name_ar} ({u.code})</option>)}
              </BravoSelect>
            </div>
            <div><label className="font-bold block mb-1">الكمية</label><input type="number" step="0.1" required value={poForm.qty} onChange={(e) => setPoForm({ ...poForm, qty: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
            <div><label className="font-bold block mb-1">السعر</label><input type="number" step="0.01" required value={poForm.unitPrice} onChange={(e) => setPoForm({ ...poForm, unitPrice: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
            <div><label className="font-bold block mb-1">ضريبة %</label><input type="number" step="0.5" value={poForm.taxPct} onChange={(e) => setPoForm({ ...poForm, taxPct: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
          </div>
          <div className="flex justify-end"><button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">إصدار PO</button></div>
        </form>
      </Modal>

      <Modal open={quoteOpen} onClose={() => setQuoteOpen(false)} title="إضافة عرض سعر مورد" subtitle="حفظ السعر ومدة التوريد للمقارنة قبل إصدار أمر الشراء" icon={<Icon3D name="purchasing" className="h-5 w-5" glow={false} />} accent="#d97706" maxWidth="max-w-md">
        <form onSubmit={addQuote} className="space-y-3 text-xs">
          <div><label className="font-bold block mb-1">المورد</label><BravoSelect value={qForm.supplierId} onChange={(e) => setQForm({ ...qForm, supplierId: e.target.value })} className="bravo-input w-full px-3 py-2">{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">الصنف</label><BravoSelect value={qForm.itemId} onChange={(e) => setQForm({ ...qForm, itemId: e.target.value })} className="bravo-input w-full px-3 py-2">{items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name_ar}</option>)}</BravoSelect></div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="font-bold block mb-1">الكمية</label><input type="number" required value={qForm.qty} onChange={(e) => setQForm({ ...qForm, qty: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
            <div><label className="font-bold block mb-1">السعر</label><input type="number" step="0.01" required value={qForm.unitPrice} onChange={(e) => setQForm({ ...qForm, unitPrice: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
            <div><label className="font-bold block mb-1">التوريد (يوم)</label><input type="number" required value={qForm.leadTimeDays} onChange={(e) => setQForm({ ...qForm, leadTimeDays: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
          </div>
          <div className="flex justify-end"><button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">حفظ العرض</button></div>
        </form>
      </Modal>
    </div>
  );
}
