'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildQcCertificateBundle, deptLabel } from '@/lib/document-templates';
import { ConfirmDeleteModal, DataTable, Modal, QuickEditModal, RowActionButtons, SectionFilterBar, SectionHeader, StatusBadge, BravoSelect, matchesAnyField } from '../ui';

interface QcRow {
  id: string; inspection_no: string; inspection_type: string; item_code: string | null; item_name_ar: string | null;
  lot_number: string | null; batch_status: string | null; status: string; inspector_name: string;
  notes: string; quarantined_batch: boolean; mo_no: string | null;
  parameters: { name: string; target: string; actual?: string; measured?: string; passed: boolean }[];
}

export function QcView() {
  const { apiFetch, downloadExport, openPrintPreview, user, activeWorld, activeCurrency, locale, fmtMoneyText, fmtNum, toast, tenantSwitchCounter } = useApp();
  const [rows, setRows] = useState<QcRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [batches, setBatches] = useState<{ id: string; lot_number: string; item_id: string; item_name_ar: string; status: string }[]>([]);
  const [newOpen, setNewOpen] = useState(false);
  const [editRow, setEditRow] = useState<QcRow | null>(null);
  const [delRow, setDelRow] = useState<QcRow | null>(null);
  const [form, setForm] = useState({
    inspectionType: 'incoming' as 'incoming' | 'in_process' | 'final',
    batchId: '', notes: '', phMeasured: '6.8', viscosityMeasured: '2600 cP', odorOk: true,
  });

  const load = async () => {
    try {
      const [qRes, iRes] = await Promise.all([
        apiFetch<{ inspections: QcRow[] }>('/api/v1/qc'),
        apiFetch<{ batches: { id: string; lot_number: string; item_id: string; item_name_ar: string; status: string }[] }>('/api/v1/inventory'),
      ]);
      setRows(qRes.inspections || []);
      setBatches(iRes.batches || []);
      if (iRes.batches?.[0] && !form.batchId) {
        setForm((p) => ({ ...p, batchId: iRes.batches[0].id }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      await apiFetch('/api/v1/qc', {
        method: 'POST',
        body: JSON.stringify({
          action: 'decide',
          id,
          decision,
          notes: decision === 'rejected' ? 'رفض معملي — تم عزل التشغيلة تلقائيًا (Quarantine)' : 'مطابق للمواصفات القياسية — تم الإفراج',
        }),
      });
      toast(
        decision === 'rejected' ? 'تم الرفض وعزل التشغيلة تلقائيًا في المخزون!' : 'تم اعتماد الفحص والإفراج عن التشغيلة!',
        decision === 'rejected' ? 'warning' : 'success'
      );
      void load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const createInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = batches.find((x) => x.id === form.batchId);
    if (!b) return;
    try {
      await apiFetch('/api/v1/qc', {
        method: 'POST',
        body: JSON.stringify({
          inspectionType: form.inspectionType,
          itemId: b.item_id,
          batchId: b.id,
          lotNumber: b.lot_number,
          notes: form.notes,
          parameters: [
            { name: 'الأس الهيدروجيني (pH)', target: '6.0 - 7.5', actual: form.phMeasured, passed: true },
            { name: 'اللزوجة والكثافة', target: 'ضمن النطاق القياسي', actual: form.viscosityMeasured, passed: true },
            { name: 'الرائحة والمظهر', target: 'متجانس نقي', actual: form.odorOk ? 'مطابق' : 'غير مطابق', passed: form.odorOk },
          ],
        }),
      });
      toast('تم إنشاء طلب فحص الجودة بنجاح', 'success');
      setNewOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (typeFilter !== 'all' && r.inspection_type !== typeFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return matchesAnyField(
        [
          r.inspection_no,
          r.item_name_ar,
          r.mo_no,
          r.lot_number,
          r.batch_status,
          r.notes,
          r.status,
          ...(r.parameters || []).map((p) => `${p.name} ${p.actual ?? p.measured ?? ''}`),
        ],
        searchQuery
      );
    });
  }, [rows, searchQuery, typeFilter, statusFilter]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="مراقبة الجودة (QC)"
        subtitle="فحص واعتماد أو عزل التشغيلات"
        icon={<Icon3D name="qc" className="h-7 w-7" />}
        actions={
          <>
            <button type="button" onClick={() => void downloadExport('qc', 'xlsx')} className="bravo-btn bravo-btn-success rounded-xl px-3.5 py-2 text-xs">
              <Icon3D name="download" className="h-4 w-4" glow={false} /> Excel (.xlsx)
            </button>
            <button type="button" onClick={() => setNewOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="plus" size="sm" glow={false} /> فحص جودة جديد
            </button>
          </>
        }
      />

      <SectionFilterBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        placeholder="ابحث برقم الفحص، الصنف، رقم التشغيلة، أمر التصنيع أو معايير المختبر..."
        totalCount={rows.length}
        filteredCount={filteredRows.length}
        countLabel="فحص"
        filters={[
          {
            id: 'qc-type',
            label: 'المرحلة',
            value: typeFilter,
            onChange: setTypeFilter,
            options: [
              { value: 'all', label: 'كل المراحل' },
              { value: 'incoming', label: 'وارد خامات' },
              { value: 'in_process', label: 'أثناء التشغيل' },
              { value: 'final', label: 'منتج نهائي' },
            ],
          },
          {
            id: 'qc-status',
            label: 'القرار',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: 'all', label: 'كل الحالات' },
              { value: 'pending', label: 'قيد الفحص' },
              { value: 'passed', label: 'معتمد / مطابق' },
              { value: 'approved', label: 'معتمد' },
              { value: 'failed', label: 'مرفوض' },
              { value: 'quarantined', label: 'معزول (حجر)' },
            ],
          },
        ]}
      />

      <DataTable
        rows={filteredRows}
        searchable={false}
        enablePrint
        columns={[
          { key: 'no', header: 'رقم الفحص', render: (r) => <span className="font-num font-bold">{r.inspection_no}</span> },
          { key: 'tp', header: 'المرحلة', render: (r) => <span className="text-xs font-bold">{r.inspection_type === 'incoming' ? 'وارد خامات' : r.inspection_type === 'in_process' ? 'أثناء التشغيل' : 'منتج نهائي'}</span> },
          { key: 'it', header: 'الصنف / التشغيلة', render: (r) => <div><div className="font-bold">{r.item_name_ar || r.mo_no || '—'}</div><div className="font-num text-[10px] opacity-60">{r.lot_number || '—'} {r.batch_status ? `(${r.batch_status})` : ''}</div></div> },
          {
            key: 'cr', header: 'المعايير القياسية',
            render: (r) => (
              <div className="space-y-0.5 text-[11px]">
                {(r.parameters || []).map((c, i) => (
                  <div key={i}>{c.name}: <strong className="font-num">{c.actual ?? c.measured ?? '—'}</strong></div>
                ))}
              </div>
            ),
          },
          { key: 'res', header: 'القرار', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'act', header: 'اعتماد / عزل', align: 'center',
            render: (r) => (
              <div className="inline-flex flex-wrap justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    openPrintPreview(
                      buildQcCertificateBundle(r, {
                        companyName: user?.companyName || 'BRAVO ERP 2027',
                        tenantSlug: user?.tenantSlug,
                        printedBy: user?.fullName,
                        departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
                        currencyCode: activeCurrency,
                        locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
                        fmtMoneyText,
                        fmtNum,
                      })
                    )
                  }
                  title="طباعة شهادة التحليل (COA / PDF)"
                  className="bravo-btn bravo-btn-ghost rounded-lg px-2 py-1 text-[10.5px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Icon3D name="printer" size="xs" glow={false} /> شهادة COA
                </button>
                <button
                  type="button"
                  onClick={() => void decide(r.id, 'approved')}
                  className="bravo-btn rounded-lg border border-white/20 text-white px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 shadow-xs"
                  style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                >
                  <Icon3D name="toast_success" className="h-3.5 w-3.5" glow={false} /> اعتماد
                </button>
                <button
                  type="button"
                  onClick={() => void decide(r.id, 'rejected')}
                  className="bravo-btn rounded-lg border border-white/20 text-white px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 shadow-xs"
                  style={{ background: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' }}
                >
                  <Icon3D name="toast_error" className="h-3.5 w-3.5" glow={false} /> رفض وعزل
                </button>
                <RowActionButtons
                  size="xs"
                  onEdit={() => setEditRow(r)}
                  onDelete={() => setDelRow(r)}
                />
              </div>
            ),
          },
        ]}
      />

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="إنشاء فحص جودة مخبري جديد" subtitle="تسجيل قراءات pH واللزوجة وتوثيق حالة التشغيلة" icon={<Icon3D name="qc" className="h-5 w-5" glow={false} />} maxWidth="max-w-md">
        <form onSubmit={createInspection} className="space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">نوع الفحص</label>
            <BravoSelect value={form.inspectionType} onChange={(e) => setForm({ ...form, inspectionType: e.target.value as 'incoming' | 'in_process' | 'final' })} className="bravo-input w-full px-3 py-2">
              <option value="incoming">فحص وارد خامات</option>
              <option value="in_process">فحص أثناء التشغيل</option>
              <option value="final">فحص منتج نهائي</option>
            </BravoSelect>
          </div>
          <div>
            <label className="font-bold block mb-1">التشغيلة / اللوت</label>
            <BravoSelect value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} className="bravo-input w-full px-3 py-2">
              {batches.map((b) => <option key={b.id} value={b.id}>{b.lot_number} — {b.item_name_ar} ({b.status})</option>)}
            </BravoSelect>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="font-bold block mb-1">قراءة pH</label><input value={form.phMeasured} onChange={(e) => setForm({ ...form, phMeasured: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">اللزوجة</label><input value={form.viscosityMeasured} onChange={(e) => setForm({ ...form, viscosityMeasured: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          </div>
          <textarea placeholder="ملاحظات المختبر..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className="bravo-input w-full px-3 py-2" />
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setNewOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">إنشاء الفحص</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editRow)}
        onClose={() => setEditRow(null)}
        title={`تعديل فحص الجودة: ${editRow?.inspection_no || ''}`}
        initialValues={{
          inspectionType: editRow?.inspection_type || 'incoming',
          lotNumber: editRow?.lot_number || '',
          status: editRow?.status || 'pending',
          inspectorName: editRow?.inspector_name || '',
          notes: editRow?.notes || '',
        }}
        fields={[
          {
            key: 'inspectionType', label: 'نوع الفحص', type: 'select',
            options: [
              { value: 'incoming', label: 'وارد خامات' },
              { value: 'in_process', label: 'أثناء التشغيل' },
              { value: 'final', label: 'منتج نهائي' },
            ],
          },
          { key: 'lotNumber', label: 'رقم التشغيلة / اللوت' },
          {
            key: 'status', label: 'الحالة / القرار', type: 'select',
            options: [
              { value: 'pending', label: 'قيد الفحص' },
              { value: 'approved', label: 'معتمد' },
              { value: 'rejected', label: 'مرفوض ومعزول' },
            ],
          },
          { key: 'inspectorName', label: 'اسم المفتش' },
          { key: 'notes', label: 'ملاحظات المختبر', type: 'textarea', fullWidth: true },
        ]}
        onSave={async (v) => {
          if (!editRow) return;
          try {
            await apiFetch('/api/v1/qc', { method: 'PATCH', body: JSON.stringify({ id: editRow.id, ...v }) });
            toast('تم تعديل فحص الجودة بنجاح', 'success');
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delRow)}
        onClose={() => setDelRow(null)}
        itemName={delRow ? `${delRow.inspection_no} — ${delRow.item_name_ar || delRow.lot_number || ''}` : ''}
        onConfirm={async () => {
          if (!delRow) return;
          try {
            await apiFetch(`/api/v1/qc?id=${encodeURIComponent(delRow.id)}`, { method: 'DELETE' });
            toast('تم حذف فحص الجودة بنجاح', 'success');
            setDelRow(null);
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />
    </div>
  );
}
