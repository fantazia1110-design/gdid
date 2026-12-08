'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getQualityTierLabel } from '@bravo/core/client';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildManufacturingOrderBundle, deptLabel } from '@/lib/document-templates';
import {
  buildAllMeasurementUnits,
  formatCleanQtyInput,
  kgToUnit,
  toBravoUnitOptions,
  unitToKg,
} from '@/lib/unit-options';
import { ConfirmDeleteModal, DataTable, DeptBadge, Modal, QualityTierBadge, QuickEditModal, RowActionButtons, SectionFilterBar, SectionHeader, StatusBadge, ViewToggle, BravoSelect, matchesAnyField } from '../ui';

interface MoRow {
  id: string; order_no: string; department: string; formula_code: string; formula_name_ar: string;
  formula_quality_tier?: string;
  version_no: number; planned_weight_kg: string; planned_units: number; completed_units: number;
  scrap_units: number; status: string; planned_raw_cost: string; planned_pkg_cost: string;
  planned_overhead: string; actual_raw_cost: string; actual_pkg_cost: string; actual_overhead: string;
  output_lot_number: string; parent_mo_id: string | null; warehouse_name_ar: string;
}

const sumStr = (...vals: (string | number | null | undefined)[]) =>
  vals.reduce<number>((a, v) => a + (Number(v) || 0), 0);

export function ManufacturingView() {
  const { apiFetch, openPrintPreview, user, activeCurrency, locale, fmtMoney, fmtMoneyText, fmtNum, fmtUnit, units, containerUnits, openSettingsTab, toast, viewModes, tenantSwitchCounter, activeWorld } = useApp();
  const [orders, setOrders] = useState<MoRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [formulas, setFormulas] = useState<{ id: string; code: string; name_ar: string; quality_tier?: string; density_g_ml?: string | null }[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name_ar: string }[]>([]);
  const [fgItems, setFgItems] = useState<{ id: string; code: string; name_ar: string }[]>([]);
  const [packItems, setPackItems] = useState<{ id: string; code: string; name_ar: string }[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [plannedUnit, setPlannedUnit] = useState<string>('kg');
  const [unitSizeUnit, setUnitSizeUnit] = useState<string>('g');
  const [newMo, setNewMo] = useState({
    formulationId: '', finishedItemId: '', warehouseId: '', plannedWeightKg: '100', unitWeightGrams: '1000',
    plannedOverheadCost: '1400', notes: '',
    packaging: [] as { itemId: string; qtyPerUnit: string }[],
  });

  const scalableUnits = useMemo(() => buildAllMeasurementUnits(units, { scalableOnly: true }), [units]);
  const scalableUnitOptions = useMemo(() => toBravoUnitOptions(scalableUnits, locale, fmtUnit), [scalableUnits, locale, fmtUnit]);
  const selectedMoDensity = useMemo(() => {
    const f = formulas.find((x) => x.id === newMo.formulationId);
    const d = Number(f?.density_g_ml);
    return Number.isFinite(d) && d > 0 ? d : 1;
  }, [formulas, newMo.formulationId]);
  const activePlannedUnitObj = useMemo(
    () => scalableUnits.find((u) => u.code === plannedUnit) || scalableUnits.find((u) => u.code === 'kg'),
    [scalableUnits, plannedUnit]
  );
  const activeUnitSizeUnitObj = useMemo(
    () => scalableUnits.find((u) => u.code === unitSizeUnit) || scalableUnits.find((u) => u.code === 'g'),
    [scalableUnits, unitSizeUnit]
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    order: Record<string, string | number | null>;
    materials: { id: string; item_code: string; item_name_ar: string; uom_code: string; material_role: string; required_qty: string; reserved_qty: string; issued_qty: string; waste_qty: string; free_stock: string; shortage_qty: string; planned_unit_cost: string; actual_unit_cost: string }[];
    stages: { id: string; stage_no: number; stage_name: string; status: string; notes: string | null }[];
    shortages: { item_id: string; item_code: string; item_name_ar: string; uom_code: string; required_qty: string; free_stock: string; shortage_qty: string }[];
    variance: { plannedTotal: string; actualTotal: string; varianceAmount: string; variancePct: string; status: string; plannedUnitCost: string; actualUnitCost: string };
  } | null>(null);

  const [completeOpen, setCompleteOpen] = useState(false);
  const [editMo, setEditMo] = useState<MoRow | null>(null);
  const [delMo, setDelMo] = useState<{ id: string; name: string } | null>(null);
  const [compForm, setCompForm] = useState({ completedUnits: '100', scrapUnits: '0', actualOverhead: '1400', isPartial: false, bypassQcGate: true });

  const viewMode = viewModes.manufacturing || 'table';

  const load = async () => {
    try {
      const [mRes, fRes, iRes] = await Promise.all([
        apiFetch<{ orders: MoRow[] }>('/api/v1/manufacturing'),
        apiFetch<{ formulations: { id: string; code: string; name_ar: string; quality_tier?: string; density_g_ml?: string | null }[] }>('/api/v1/formulations'),
        apiFetch<{ warehouses: { id: string; name_ar: string }[]; items: { id: string; code: string; name_ar: string; item_type: string }[] }>('/api/v1/inventory'),
      ]);
      setOrders(mRes.orders || []);
      setFormulas(fRes.formulations || []);
      setWarehouses(iRes.warehouses || []);
      const fgs = (iRes.items || []).filter((i) => i.item_type === 'finished_good');
      const pks = (iRes.items || []).filter((i) => ['bottle', 'jar', 'jerrycan', 'cap', 'label', 'carton'].includes(i.item_type));
      setFgItems(fgs);
      setPackItems(pks);
      if (fRes.formulations?.[0] && !newMo.formulationId) {
        setNewMo((p) => ({
          ...p,
          formulationId: fRes.formulations[0].id,
          finishedItemId: fgs[0]?.id || '',
          warehouseId: iRes.warehouses?.[0]?.id || '',
        }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Load failed', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  const openDetail = async (id: string) => {
    setSelectedId(id);
    try {
      const d = await apiFetch<typeof detail>(`/api/v1/manufacturing/${id}`);
      setDetail(d);
      if (d?.order) {
        setCompForm({
          completedUnits: String(Math.max(1, Number(d.order.planned_units) - Number(d.order.completed_units))),
          scrapUnits: '0',
          actualOverhead: String(Number(d.order.planned_overhead || 1400)),
          isPartial: false,
          bypassQcGate: true,
        });
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const runAction = async (action: string, extra: Record<string, unknown> = {}, successMsg?: string) => {
    if (!selectedId) return;
    try {
      const res = await apiFetch<{ order?: { id: string }; id?: string }>(`/api/v1/manufacturing/${selectedId}`, {
        method: 'POST',
        body: JSON.stringify({ action, ...extra }),
      });
      toast(successMsg || `تم تنفيذ: ${action}`, 'success');
      if (action === 'rework' && (res.order?.id || res.id)) {
        await openDetail(String(res.order?.id || res.id));
      } else {
        await openDetail(selectedId);
      }
      void load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Action failed', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const plannedKg = Number(unitToKg(Number(newMo.plannedWeightKg) || 0, activePlannedUnitObj, selectedMoDensity).toFixed(4));
      const unitGrams = Number((unitToKg(Number(newMo.unitWeightGrams) || 0, activeUnitSizeUnitObj, selectedMoDensity) * 1000).toFixed(3));
      const res = await apiFetch<{ order: { id: string; order_no: string }; shortages: unknown[] }>('/api/v1/manufacturing', {
        method: 'POST',
        body: JSON.stringify({
          formulationId: newMo.formulationId,
          finishedItemId: newMo.finishedItemId || undefined,
          warehouseId: newMo.warehouseId,
          plannedWeightKg: plannedKg,
          unitWeightGrams: unitGrams,
          plannedOverheadCost: Number(newMo.plannedOverheadCost),
          notes: newMo.notes,
          packaging: newMo.packaging.filter((p) => p.itemId).map((p) => ({ itemId: p.itemId, qtyPerUnit: Number(p.qtyPerUnit) })),
        }),
      });
      const hasShort = (res.shortages || []).length > 0;
      toast(
        hasShort
          ? `تم إنشاء المسودة ${res.order.order_no} — توجد نواقص قابلة للتحويل إلى طلب شراء (لم يُخصم المخزون!)`
          : `تم إنشاء أمر التصنيع ${res.order.order_no} (مسودة — بدون خصم مخزون حتى الاعتماد والصرف الفعلي)`,
        hasShort ? 'warning' : 'success'
      );
      setCreateOpen(false);
      await load();
      await openDetail(res.order.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const statusOrder = String(detail?.order?.status || '');
  const filteredOrders = useMemo(() => {
    return orders.filter((mo) => {
      if (statusFilter !== 'all' && mo.status !== statusFilter) return false;
      if (!activeWorld && deptFilter !== 'all' && mo.department !== deptFilter) return false;
      return matchesAnyField(
        [mo.order_no, mo.formula_name_ar, mo.formula_code, mo.output_lot_number, mo.department, mo.status],
        searchQuery
      );
    });
  }, [orders, searchQuery, statusFilter, deptFilter, activeWorld]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title={locale === 'ar' ? 'التصنيع وأوامر الإنتاج' : 'Manufacturing Orders'}
        subtitle={locale === 'ar' ? 'تخطيط، صرف خامات، تنفيذ واستلام التشغيلات' : 'Plan, issue materials, execute & receive batches'}
        accentVar="var(--dept-manufacturing)"
        icon={<Icon3D name="manufacturing" className="h-7 w-7" />}
        actions={
          <>
            <ViewToggle sectionCode="manufacturing" />
            <button type="button" onClick={() => setCreateOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="plus" size="sm" glow={false} /> أمر تصنيع جديد
            </button>
          </>
        }
      />

      <SectionFilterBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        placeholder={locale === 'ar' ? 'ابحث برقم أمر التصنيع، اسم التركيبة، الكود أو رقم التشغيلة...' : 'Search MO number, formula, code, or lot...'}
        totalCount={orders.length}
        filteredCount={filteredOrders.length}
        countLabel={locale === 'ar' ? 'أمر' : 'orders'}
        filters={[
          ...(!activeWorld
            ? [
                {
                  id: 'mo-dept',
                  label: 'القسم',
                  value: deptFilter,
                  onChange: setDeptFilter,
                  options: [
                    { value: 'all', label: 'كل الأقسام' },
                    { value: 'detergents', label: 'المنظفات' },
                    { value: 'cosmetics', label: 'التجميل' },
                    { value: 'perfumes', label: 'العطور' },
                  ],
                },
              ]
            : []),
          {
            id: 'mo-status',
            label: 'الحالة',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: 'all', label: 'كل الحالات' },
              { value: 'planned', label: 'مخطط' },
              { value: 'reserved', label: 'محجوز الخامات' },
              { value: 'in_progress', label: 'قيد التشغيل' },
              { value: 'completed', label: 'مكتمل' },
              { value: 'cancelled', label: 'ملغي' },
            ],
          },
        ]}
      />

      {viewMode === 'grid' ? (
        filteredOrders.length === 0 ? (
          <div className="bravo-card py-12 px-6 text-center text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
            لا توجد أوامر تصنيع مطابقة لفلتر البحث الحالي
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredOrders.map((mo) => {
            const plannedTot = sumStr(mo.planned_raw_cost, mo.planned_pkg_cost, mo.planned_overhead);
            return (
              <div key={mo.id} className="bravo-card bravo-card-interactive p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="font-num text-sm font-extrabold">{mo.order_no} {mo.parent_mo_id && <span className="text-[10px] text-amber-400">(إعادة تشغيل)</span>}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold">{mo.formula_name_ar}</span>
                      <QualityTierBadge tier={mo.formula_quality_tier} compact size="xs" />
                    </div>
                  </div>
                  <StatusBadge status={mo.status} />
                </div>
                <div className="flex items-center justify-between">
                  {!activeWorld ? <DeptBadge department={mo.department} /> : <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>التشغيلة</span>}
                  <span className="font-num text-[11px]" style={{ color: 'var(--text-muted)' }}>{mo.output_lot_number || '—'}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-xl p-2.5 text-center text-[11px]" style={{ background: 'var(--bg-elevated)' }}>
                  <div><div className="text-[9px] opacity-60">الوزن</div><div className="font-num font-bold">{fmtNum(mo.planned_weight_kg, 0)} kg</div></div>
                  <div><div className="text-[9px] opacity-60">الوحدات</div><div className="font-num font-bold">{mo.completed_units}/{mo.planned_units}</div></div>
                  <div><div className="text-[9px] opacity-60">المخطط</div><div className="font-num font-bold text-amber-400">{fmtMoney(plannedTot)}</div></div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => void openDetail(mo.id)} className="bravo-btn bravo-btn-primary flex-1 rounded-xl py-2 text-xs">
                    إدارة مراحل التصنيع
                  </button>
                  <RowActionButtons
                    size="sm"
                    onEdit={() => setEditMo(mo)}
                    onDelete={() => setDelMo({ id: mo.id, name: `${mo.order_no} — ${mo.formula_name_ar}` })}
                  />
                </div>
              </div>
            );
          })}
        </div>
        )
      ) : (
        <DataTable
          rows={filteredOrders}
          searchable={false}
          enablePrint
          columns={[
            { key: 'no', header: 'رقم الأمر', sortValue: (r) => r.order_no, render: (r) => <span className="font-num font-extrabold">{r.order_no}</span> },
            { key: 'fm', header: 'التركيبة', render: (r) => <div className="space-y-0.5"><div className="flex flex-wrap items-center justify-center gap-1.5"><span className="font-bold">{r.formula_name_ar}</span><QualityTierBadge tier={r.formula_quality_tier} compact size="xs" /></div><div className="text-[10px] font-num opacity-60">{r.formula_code} · v{r.version_no}</div></div> },
            ...(!activeWorld
              ? [{ key: 'dept', header: 'القسم', render: (r: (typeof orders)[number]) => <DeptBadge department={r.department} /> }]
              : []),
            { key: 'wt', header: 'الوزن', align: 'end', render: (r) => <span className="font-num font-bold">{fmtNum(r.planned_weight_kg, 1)} kg</span> },
            { key: 'un', header: 'المنجز / المخطط', align: 'center', render: (r) => <span className="font-num font-bold">{r.completed_units} / {r.planned_units}</span> },
            { key: 'pl', header: 'التكلفة المخططة', align: 'end', render: (r) => <span className="font-num">{fmtMoney(sumStr(r.planned_raw_cost, r.planned_pkg_cost, r.planned_overhead))}</span> },
            {
              key: 'ac', header: 'التكلفة الفعلية', align: 'end',
              render: (r) => {
                const actTot = sumStr(r.actual_raw_cost, r.actual_pkg_cost, r.actual_overhead);
                return <span className="font-num font-bold text-amber-400">{actTot > 0 ? fmtMoney(actTot) : '—'}</span>;
              },
            },
            { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', header: 'إجراءات', align: 'center',
              render: (r) => (
                <div className="inline-flex items-center justify-center gap-1.5">
                  <button type="button" onClick={() => void openDetail(r.id)} className="bravo-btn inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold" style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}>
                    <Icon3D name="eye" size="xs" glow={false} /> فتح
                  </button>
                  <RowActionButtons
                    size="xs"
                    onEdit={() => setEditMo(r)}
                    onDelete={() => setDelMo({ id: r.id, name: `${r.order_no} — ${r.formula_name_ar}` })}
                  />
                </div>
              ),
            },
          ]}
        />
      )}

      {/* Detailed 19-Step Lifecycle Modal */}
      <Modal
        open={Boolean(selectedId && detail)}
        onClose={() => { setSelectedId(null); setDetail(null); }}
        title={detail ? `أمر التصنيع ${detail.order.order_no} — ${detail.order.formula_name_ar}` : ''}
        subtitle={detail ? `تشغيلة: ${detail.order.output_lot_number || '—'} · الوزن: ${fmtNum(String(detail.order.planned_weight_kg), 1)} kg · الوحدات: ${detail.order.completed_units}/${detail.order.planned_units}` : ''}
        maxWidth="max-w-5xl"
      >
        {detail && (
          <div className="space-y-5 text-xs">
            <div className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2 no-print" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}>
              <div className="flex items-center gap-2">
                <StatusBadge status={statusOrder} />
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {statusOrder === 'draft' && 'قاعدة أمان: لم يُخصم أو يُحجز أي مخزون بعد.'}
                  {(statusOrder === 'reserved' || statusOrder === 'approved') && 'المواد محجوزة — جاهزة للصرف الفعلي.'}
                  {statusOrder === 'in_progress' && 'تم الصرف الفعلي (FEFO/FIFO) — قيد التشغيل.'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {statusOrder === 'draft' && (
                  <button type="button" onClick={() => void runAction('approve_reserve', {}, 'تم اعتماد الأمر وحجز المواد في المخزون (دون خصم الرصيد الفعلي)!')} className="bravo-btn bravo-btn-primary rounded-lg px-3 py-1.5 inline-flex items-center gap-1">
                    <Icon3D name="toast_success" className="h-4 w-4" glow={false} /> 1. اعتماد وحجز المواد
                  </button>
                )}
                {detail.shortages.length > 0 && statusOrder === 'draft' && (
                  <button
                    type="button"
                    onClick={() => void runAction('convert_shortages_pr', {}, 'تم تحويل النواقص إلى طلب شراء (PR) آليًا!')}
                    className="bravo-btn rounded-lg border border-white/20 text-white px-3 py-1.5 font-extrabold inline-flex items-center gap-1 shadow-xs"
                    style={{ background: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' }}
                  >
                    <Icon3D name="cart" className="h-4 w-4" glow={false} /> تحويل النواقص لطلب شراء
                  </button>
                )}
                {(statusOrder === 'reserved' || statusOrder === 'approved') && (
                  <button type="button" onClick={() => void runAction('issue_materials', {}, 'تم صرف المواد فعليًا من التشغيلات (FEFO/FIFO) وترحيل القيد المحاسبي!')} className="bravo-btn bravo-btn-primary rounded-lg px-3 py-1.5 inline-flex items-center gap-1">
                    <Icon3D name="play" size="sm" glow={false} /> 2. صرف المواد الفعلي (خصم)
                  </button>
                )}
                {['in_progress', 'partial', 'qc_pending'].includes(statusOrder) && (
                  <button type="button" onClick={() => setCompleteOpen(true)} className="bravo-btn rounded-lg bg-emerald-600 text-white px-3 py-1.5 font-extrabold inline-flex items-center gap-1">
                    <Icon3D name="package_check" className="h-4 w-4" glow={false} /> 3. إتمام واستلام المنتج النهائي
                  </button>
                )}
                {statusOrder === 'completed' && (
                  <button type="button" onClick={() => void runAction('rework', { reworkWeightKg: 10 }, 'تم فتح أمر إعادة تشغيل (Rework) مرتبط بالأمر الأصلي')} className="bravo-btn rounded-lg border px-3 py-1.5 font-bold inline-flex items-center gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
                    <Icon3D name="reset" size="sm" glow={false} /> أمر إعادة تشغيل
                  </button>
                )}
                {!['completed', 'cancelled'].includes(statusOrder) && (
                  <button type="button" onClick={() => void runAction('cancel', { reason: 'إلغاء إداري' }, 'تم إلغاء أمر التصنيع وتحرير جميع الحجوزات')} className="bravo-btn bravo-btn-danger rounded-lg px-3 py-1.5 text-xs">
                    <Icon3D name="toast_error" className="h-4 w-4" glow={false} /> إلغاء وتحرير الحجز
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    openPrintPreview(
                      buildManufacturingOrderBundle(detail, {
                        companyName: user?.companyName || 'BRAVO ERP 2027',
                        tenantSlug: user?.tenantSlug,
                        printedBy: user?.fullName,
                        departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
                        currencyCode: activeCurrency,
                        locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
                        fmtMoneyText,
                        fmtNum,
                        fmtUnit,
                      })
                    )
                  }
                  className="bravo-btn rounded-lg border px-2.5 py-1.5 font-bold inline-flex items-center gap-1"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <Icon3D name="printer" className="h-4 w-4" glow={false} /> طباعة PDF / Excel
                </button>
                <RowActionButtons
                  size="sm"
                  showLabels
                  onEdit={() => {
                    const matched = orders.find((o) => o.id === selectedId);
                    if (matched) setEditMo(matched);
                  }}
                  onDelete={() =>
                    selectedId && setDelMo({ id: selectedId, name: `${detail.order.order_no} — ${detail.order.formula_name_ar}` })
                  }
                />
              </div>
            </div>

            {detail.shortages.length > 0 && (
              <div
                className="rounded-xl border border-amber-400/50 p-4 space-y-2 text-white shadow-sm"
                style={{ background: 'linear-gradient(135deg, #b45309 0%, #92400e 55%, #78350f 100%)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-white flex items-center gap-1.5">
                    <Icon3D name="alert" className="h-5 w-5" glow={false} /> قائمة النواقص القابلة للطباعة ({detail.shortages.length} صنف)
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openPrintPreview(
                        buildManufacturingOrderBundle(
                          detail,
                          {
                            companyName: user?.companyName || 'BRAVO ERP 2027',
                            tenantSlug: user?.tenantSlug,
                            printedBy: user?.fullName,
                            departmentLabel: activeWorld ? deptLabel(activeWorld) : undefined,
                            currencyCode: activeCurrency,
                            locale: locale === 'en' || locale === 'fr' ? locale : 'ar',
                            fmtMoneyText,
                            fmtNum,
                            fmtUnit,
                          },
                          true
                        )
                      )
                    }
                    className="bravo-btn bg-white text-slate-900 rounded-lg px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 no-print"
                  >
                    <Icon3D name="printer" size="xs" glow={false} /> طباعة النواقص PDF
                  </button>
                </div>
                {detail.shortages.map((s) => (
                  <div key={s.item_id} className="flex justify-between border-t border-white/20 pt-1.5 text-white/95">
                    <span><strong>{s.item_code}</strong> — {s.item_name_ar}</span>
                    <span className="font-num text-white">
                      مطلوب: {fmtNum(s.required_qty, 2)} · متاح: {fmtNum(s.free_stock, 2)} · <strong>عجز: {fmtNum(s.shortage_qty, 2)} {fmtUnit(s.uom_code)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div
                className="rounded-xl border border-white/20 p-3.5 text-white shadow-md"
                style={{ background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)' }}
              >
                <div className="text-[10.5px] font-bold text-white/85">التكلفة المخططة</div>
                <div className="font-num text-base font-extrabold mt-0.5">{fmtMoney(detail.variance.plannedTotal)}</div>
              </div>
              <div
                className="rounded-xl border border-white/20 p-3.5 text-white shadow-md"
                style={{ background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' }}
              >
                <div className="text-[10.5px] font-bold text-white/85">التكلفة الفعلية</div>
                <div className="font-num text-base font-extrabold mt-0.5">{fmtMoney(detail.variance.actualTotal)}</div>
              </div>
              <div
                className="rounded-xl border border-white/20 p-3.5 text-white shadow-md"
                style={{
                  background:
                    Number(detail.variance.varianceAmount) > 0
                      ? 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)'
                      : 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                }}
              >
                <div className="text-[10.5px] font-bold text-white/85">الانحراف (Variance)</div>
                <div className="font-num text-base font-extrabold mt-0.5">
                  {fmtMoney(detail.variance.varianceAmount)} <span className="text-xs text-white/90">({detail.variance.variancePct}%)</span>
                </div>
              </div>
              <div
                className="rounded-xl border border-white/20 p-3.5 text-white shadow-md"
                style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)' }}
              >
                <div className="text-[10.5px] font-bold text-white/85">حالة التكلفة</div>
                <div className="font-bold mt-1">
                  <StatusBadge status={detail.variance.status === 'unfavorable' ? 'warning' : 'approved'} label={detail.variance.status} />
                </div>
              </div>
            </div>

            <div className="bravo-table-shell">
              <div className="bravo-table-bar flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">خامات ومواد أمر التصنيع</span>
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold"
                  style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <span className="font-num font-extrabold" style={{ color: 'var(--accent)' }}>{detail.materials.length}</span>
                  <span>صنف</span>
                </span>
              </div>
              <div className="bravo-table-scroll">
                <table className="bravo-table bravo-table-compact">
                  <thead>
                    <tr>
                      <th className="w-11 text-center">#</th>
                      <th className="text-start min-w-[200px]">الصنف</th>
                      <th className="text-center">الدور</th>
                      <th className="text-end">مطلوب</th>
                      <th className="text-end">محجوز</th>
                      <th className="text-end bravo-col-emphasis">مصروف فعلي</th>
                      <th className="text-end">نقص</th>
                      <th className="text-end">متوسط التكلفة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.materials.map((m, idx) => (
                      <tr key={m.id}>
                        <td className="text-center font-num text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          {idx + 1}
                        </td>
                        <td>
                          <div className="font-bold leading-snug">{m.item_name_ar}</div>
                          <span className="bravo-code-chip mt-1" dir="ltr">{m.item_code}</span>
                        </td>
                        <td className="text-center whitespace-nowrap">
                          <span
                            className="inline-flex items-center rounded-full border border-white/20 px-2.5 py-0.5 text-[10.5px] font-extrabold text-white shadow-sm"
                            style={{
                              background:
                                m.material_role === 'packaging'
                                  ? 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)'
                                  : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                            }}
                          >
                            {m.material_role === 'packaging' ? 'تعبئة' : 'خام'}
                          </span>
                        </td>
                        <td className="text-end whitespace-nowrap">
                          <span className="font-num font-semibold">{fmtNum(m.required_qty, 3)}</span>
                          <span className="bravo-unit-tag">{fmtUnit(m.uom_code)}</span>
                        </td>
                        <td className="text-end font-num text-amber-400 whitespace-nowrap">{fmtNum(m.reserved_qty, 3)}</td>
                        <td className="text-end font-num text-emerald-400 font-extrabold bravo-col-emphasis whitespace-nowrap">
                          {fmtNum(m.issued_qty, 3)}
                        </td>
                        <td
                          className={`text-end font-num whitespace-nowrap ${Number(m.shortage_qty) > 0 ? 'text-rose-400 font-extrabold' : ''}`}
                          style={Number(m.shortage_qty) > 0 ? undefined : { color: 'var(--text-muted)' }}
                        >
                          {Number(m.shortage_qty) > 0 ? fmtNum(m.shortage_qty, 2) : '—'}
                        </td>
                        <td className="text-end font-num font-bold whitespace-nowrap">
                          {fmtMoney(Number(m.actual_unit_cost) > 0 ? m.actual_unit_cost : m.planned_unit_cost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="font-extrabold mb-2">مراحل التنفيذ</h4>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {detail.stages.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-xl border p-3 flex items-center justify-between gap-2 shadow-xs"
                    style={{
                      background: st.status === 'done'
                        ? 'color-mix(in srgb, #10b981 14%, var(--bg-elevated))'
                        : 'var(--bg-elevated)',
                      borderColor: st.status === 'done'
                        ? 'color-mix(in srgb, #10b981 48%, var(--border-medium))'
                        : 'var(--border-medium)',
                    }}
                  >
                    <div>
                      <div className="font-bold">{st.stage_no}. {st.stage_name}</div>
                      <StatusBadge status={st.status === 'done' ? 'completed' : st.status === 'running' ? 'in_progress' : st.status} label={st.status} />
                    </div>
                    {st.status !== 'done' && statusOrder !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => void runAction('update_stage', { stageId: st.id, status: st.status === 'pending' ? 'running' : 'done' }, `تم تحديث مرحلة: ${st.stage_name}`)}
                        className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold"
                        style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                      >
                        {st.status === 'pending' ? 'بدء' : 'إنهاء'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={completeOpen} onClose={() => setCompleteOpen(false)} title="إتمام أمر التصنيع واستلام المنتج النهائي" subtitle="ترحيل المنتج النهائي وحساب الانحراف الفعلي للتكلفة" icon={<Icon3D name="manufacturing" className="h-5 w-5" glow={false} />} maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setCompleteOpen(false);
            void runAction('complete', {
              completedUnits: Number(compForm.completedUnits),
              scrapUnits: Number(compForm.scrapUnits),
              actualOverhead: Number(compForm.actualOverhead),
              isPartial: compForm.isPartial,
              bypassQcGate: compForm.bypassQcGate,
            }, 'تم استلام المنتج النهائي في المخزون وترحيل القيد المحاسبي!');
          }}
          className="space-y-3.5 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div><label className="font-bold block mb-1">الوحدات السليمة</label><input type="number" required value={compForm.completedUnits} onChange={(e) => setCompForm({ ...compForm, completedUnits: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">التالف (Scrap)</label><input type="number" value={compForm.scrapUnits} onChange={(e) => setCompForm({ ...compForm, scrapUnits: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">تشغيل فعلي</label><input type="number" value={compForm.actualOverhead} onChange={(e) => setCompForm({ ...compForm, actualOverhead: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          </div>
          <label className="flex items-center gap-2 font-bold cursor-pointer"><input type="checkbox" checked={compForm.isPartial} onChange={(e) => setCompForm({ ...compForm, isPartial: e.target.checked })} /> استلام جزئي</label>
          <label className="flex items-center gap-2 font-bold cursor-pointer"><input type="checkbox" checked={compForm.bypassQcGate} onChange={(e) => setCompForm({ ...compForm, bypassQcGate: e.target.checked })} /> استلام مباشر مع فتح شهادة جودة لاحقة</label>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setCompleteOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">اعتماد الاستلام والقيد</button>
          </div>
        </form>
      </Modal>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="فتح أمر تصنيع جديد" subtitle="يُنشأ كمسودة وفحص فوري للمخزون دون خصم خامات" icon={<Icon3D name="manufacturing" className="h-5 w-5" glow={false} />} maxWidth="max-w-xl">
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div>
            <label className="font-bold block mb-1">التركيبة المعتمدة</label>
            <BravoSelect value={newMo.formulationId} onChange={(e) => setNewMo({ ...newMo, formulationId: e.target.value })} className="bravo-input w-full px-3 py-2">
              {formulas.map((f) => <option key={f.id} value={f.id}>{f.code} — {f.name_ar} [{getQualityTierLabel(f.quality_tier, 'ar', true)}]</option>)}
            </BravoSelect>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">المستودع</label>
              <BravoSelect required value={newMo.warehouseId} onChange={(e) => setNewMo({ ...newMo, warehouseId: e.target.value })} className="bravo-input w-full px-3 py-2">
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name_ar}</option>)}
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">المنتج النهائي</label>
              <BravoSelect value={newMo.finishedItemId} onChange={(e) => setNewMo({ ...newMo, finishedItemId: e.target.value })} className="bravo-input w-full px-3 py-2">
                <option value="">— اختياري —</option>
                {fgItems.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name_ar}</option>)}
              </BravoSelect>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">كمية التشغيلة المخططة *</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  required
                  value={newMo.plannedWeightKg}
                  onChange={(e) => setNewMo({ ...newMo, plannedWeightKg: e.target.value })}
                  className="bravo-input font-num flex-1 min-w-0 px-3 py-2"
                />
                <BravoSelect
                  searchable
                  value={plannedUnit}
                  onValueChange={(nextCode) => {
                    const nextU = scalableUnits.find((u) => u.code === nextCode);
                    const curKg = unitToKg(Number(newMo.plannedWeightKg) || 0, activePlannedUnitObj, selectedMoDensity);
                    setPlannedUnit(nextCode);
                    if (curKg > 0) setNewMo((p) => ({ ...p, plannedWeightKg: formatCleanQtyInput(kgToUnit(curKg, nextU, selectedMoDensity)) }));
                  }}
                  searchPlaceholder="ابحث في الوحدات..."
                  menuMinWidth={240}
                  options={scalableUnitOptions}
                  className="bravo-input w-32 shrink-0 px-2 py-2 text-xs font-bold"
                />
              </div>
            </div>
            <div>
              <label className="font-bold block mb-1">وزن / حجم الوحدة *</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  required
                  value={newMo.unitWeightGrams}
                  onChange={(e) => setNewMo({ ...newMo, unitWeightGrams: e.target.value })}
                  className="bravo-input font-num flex-1 min-w-0 px-3 py-2"
                />
                <BravoSelect
                  searchable
                  value={unitSizeUnit}
                  onValueChange={(nextCode) => {
                    const nextU = scalableUnits.find((u) => u.code === nextCode);
                    const curKg = unitToKg(Number(newMo.unitWeightGrams) || 0, activeUnitSizeUnitObj, selectedMoDensity);
                    setUnitSizeUnit(nextCode);
                    if (curKg > 0) setNewMo((p) => ({ ...p, unitWeightGrams: formatCleanQtyInput(kgToUnit(curKg, nextU, selectedMoDensity)) }));
                  }}
                  searchPlaceholder="ابحث في الوحدات..."
                  menuMinWidth={240}
                  options={scalableUnitOptions}
                  className="bravo-input w-32 shrink-0 px-2 py-2 text-xs font-bold"
                />
              </div>
            </div>
            <div><label className="font-bold block mb-1">تكلفة تشغيل مخططة</label><input type="number" value={newMo.plannedOverheadCost} onChange={(e) => setNewMo({ ...newMo, plannedOverheadCost: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          </div>
          {containerUnits.filter((u) => Number(u.net_weight_g || u.net_volume_ml || 0) > 0).length > 0 && (
            <div
              className="rounded-xl border px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px]"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <span className="font-extrabold" style={{ color: 'var(--text-muted)' }}>مقاس عبوة جاهز:</span>
              {containerUnits
                .filter((u) => Number(u.net_weight_g || u.net_volume_ml || 0) > 0)
                .slice(0, 8)
                .map((u) => {
                  const isVol = !u.net_weight_g && Boolean(u.net_volume_ml);
                  const val = String(Number(u.net_weight_g || u.net_volume_ml));
                  const targetCode = isVol ? 'ml' : 'g';
                  const active = unitSizeUnit === targetCode && newMo.unitWeightGrams === val;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => { setUnitSizeUnit(targetCode); setNewMo({ ...newMo, unitWeightGrams: val }); }}
                      className={`bravo-btn rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer ${
                        active ? 'bravo-btn-primary' : 'bravo-btn-ghost'
                      }`}
                    >
                      {u.name_ar}
                    </button>
                  );
                })}
              <button
                type="button"
                onClick={() => { setCreateOpen(false); openSettingsTab('units'); }}
                className="bravo-btn bravo-btn-secondary rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer sm:ms-auto whitespace-nowrap"
              >
                + إدارة العبوات
              </button>
            </div>
          )}
          <div className="bravo-table-shell">
            <div className="bravo-table-bar flex flex-wrap justify-between items-center gap-2">
              <span className="font-extrabold text-xs">مواد التعبئة والتغليف (اختياري)</span>
              <button
                type="button"
                onClick={() => {
                  if (!packItems[0]) {
                    toast('لا توجد مواد تعبئة وتغليف مضافة في المخزون (عبوة / غطاء / استيكر / كرتونة)', 'warning');
                    return;
                  }
                  setNewMo({ ...newMo, packaging: [...newMo.packaging, { itemId: packItems[0].id, qtyPerUnit: '1' }] });
                }}
                className="bravo-btn bravo-btn-secondary rounded-lg px-3 py-1 text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
              >
                + عبوة / استيكر
              </button>
            </div>
            {newMo.packaging.length > 0 && (
              <div className="bravo-table-scroll">
                <table className="bravo-table bravo-table-compact">
                  <thead>
                    <tr>
                      <th className="w-9 text-center">#</th>
                      <th className="text-start min-w-[160px]">مادة التعبئة</th>
                      <th className="text-center w-32">الكمية / وحدة</th>
                      <th className="w-11 text-center">حذف</th>
                    </tr>
                  </thead>
                  <tbody>
                    {newMo.packaging.map((pk, idx) => (
                      <tr key={idx}>
                        <td className="text-center font-num text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          {idx + 1}
                        </td>
                        <td>
                          <BravoSelect value={pk.itemId} onChange={(e) => { const a = [...newMo.packaging]; a[idx].itemId = e.target.value; setNewMo({ ...newMo, packaging: a }); }} className="bravo-input bravo-input-cell w-full">
                            {packItems.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name_ar}</option>)}
                          </BravoSelect>
                        </td>
                        <td>
                          <div className="bravo-input-group bravo-input-group-sm">
                            <input type="number" step="0.01" value={pk.qtyPerUnit} onChange={(e) => { const a = [...newMo.packaging]; a[idx].qtyPerUnit = e.target.value; setNewMo({ ...newMo, packaging: a }); }} className="bravo-input-bare font-num text-end" />
                            <span className="bravo-input-unit">قطعة</span>
                          </div>
                        </td>
                        <td className="text-center">
                          <button
                            type="button"
                            onClick={() => setNewMo({ ...newMo, packaging: newMo.packaging.filter((_, i) => i !== idx) })}
                            className="bravo-btn bravo-btn-danger inline-flex h-7 px-2 gap-1 items-center justify-center rounded-lg text-[10.5px] font-extrabold whitespace-nowrap"
                          >
                            حذف
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setCreateOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">إنشاء مسودة وفحص المخزون</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editMo)}
        onClose={() => setEditMo(null)}
        title={`تعديل أمر التصنيع: ${editMo?.order_no || ''}`}
        initialValues={{
          plannedWeightKg: editMo ? Number(editMo.planned_weight_kg || 0) : 100,
          plannedOverhead: editMo ? Number(editMo.planned_overhead || 0) : 0,
          actualOverhead: editMo ? Number(editMo.actual_overhead || 0) : 0,
          completedUnits: editMo?.completed_units ?? 0,
          scrapUnits: editMo?.scrap_units ?? 0,
          outputLotNumber: editMo?.output_lot_number || '',
          status: editMo?.status || 'draft',
        }}
        fields={[
          { key: 'plannedWeightKg', label: 'الوزن المخطط (كجم)', type: 'number', required: true },
          {
            key: 'status', label: 'الحالة', type: 'select',
            options: [
              { value: 'draft', label: 'مسودة' },
              { value: 'reserved', label: 'محجوز' },
              { value: 'in_progress', label: 'قيد التشغيل' },
              { value: 'partial', label: 'مستلم جزئياً' },
              { value: 'completed', label: 'مكتمل' },
              { value: 'cancelled', label: 'ملغي' },
            ],
          },
          { key: 'plannedOverhead', label: 'تكلفة التشغيل المخططة', type: 'number' },
          { key: 'actualOverhead', label: 'تكلفة التشغيل الفعلية', type: 'number' },
          { key: 'completedUnits', label: 'الوحدات المنجزة', type: 'number' },
          { key: 'scrapUnits', label: 'الوحدات التالفة (Scrap)', type: 'number' },
          { key: 'outputLotNumber', label: 'رقم تشغيلة الإنتاج', fullWidth: true },
        ]}
        onSave={async (v) => {
          if (!editMo) return;
          try {
            await apiFetch(`/api/v1/manufacturing/${editMo.id}`, { method: 'PATCH', body: JSON.stringify(v) });
            toast('تم تحديث أمر التصنيع بنجاح', 'success');
            await load();
            if (selectedId === editMo.id) await openDetail(editMo.id);
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delMo)}
        onClose={() => setDelMo(null)}
        itemName={delMo?.name}
        warning="سيتم حذف أمر التصنيع نهائياً وتحرير أي حجوزات مخزنية نشطة مرتبطة به."
        onConfirm={async () => {
          if (!delMo) return;
          try {
            await apiFetch(`/api/v1/manufacturing/${delMo.id}`, { method: 'DELETE' });
            toast('تم حذف أمر التصنيع بنجاح', 'success');
            if (selectedId === delMo.id) {
              setSelectedId(null);
              setDetail(null);
            }
            setDelMo(null);
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />
    </div>
  );
}
