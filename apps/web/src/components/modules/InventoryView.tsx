'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import {
  BravoSelect,
  ConfirmDeleteModal,
  DataTable,
  DeptBadge,
  FullFrameImage,
  KpiCard,
  Modal,
  QuickEditModal,
  RowActionButtons,
  SectionFilterBar,
  SectionHeader,
  SegmentedTabs,
  ServerPaginationBar,
  matchesAnyField,
  StatusBadge,
  ViewToggle,
  ZoomableThumb,
  type ServerPaginationMeta,
} from '../ui';

interface InvItem {
  id: string; code: string; barcode: string; name_ar: string; name_en: string;
  item_type: string; department: string; uom_code: string; density_g_ml: string | null;
  allocation_policy: string; purchase_price: string; avg_cost: string; sale_price: string;
  min_stock: string; max_stock: string; rack_location: string; image_url: string;
  qty_on_hand: string; qty_reserved: string; qty_available: string; qty_quarantined: string;
  valuation: string; is_low_stock: boolean; nearest_expiry: string | null; version: number;
}

export function InventoryView() {
  const { apiFetch, downloadExport, locale, fmtMoney, fmtNum, fmtUnit, activeUnits, openSettingsTab, toast, viewModes, tenantSwitchCounter, globalSearch, activeWorld } = useApp();
  const [tab, setTab] = useState<'items' | 'batches' | 'movements' | 'converter'>('items');
  const [deptFilter, setDeptFilter] = useState(activeWorld || 'all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [policyFilter, setPolicyFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [itemPage, setItemPage] = useState(1);
  const [itemLimit, setItemLimit] = useState(50);
  const [batchPage, setBatchPage] = useState(1);
  const [movPage, setMovPage] = useState(1);
  const [movLimit, setMovLimit] = useState(50);
  const [data, setData] = useState<{
    warehouses: { id: string; code: string; name_ar: string; name_en?: string; location: string; manager_name: string }[];
    items: InvItem[];
    batches: { id: string; lot_number: string; item_code: string; item_name_ar: string; warehouse_name_ar: string; qty_on_hand: string; qty_reserved: string; unit_cost: string; expiry_date: string | null; status: string; allocation_policy: string }[];
    movements: { id: string; movement_type: string; item_code: string; item_name_ar: string; warehouse_name_ar: string; lot_number: string | null; qty: string; unit_cost: string; total_cost: string; doc_type: string; doc_id: string; notes: string; created_by: string; created_at: string }[];
    summary: { totalItems: number; lowStockCount: number; expiryAlertCount: number; quarantinedBatches: number; totalValuation: string };
    pagination?: { items: ServerPaginationMeta; batches: ServerPaginationMeta; movements: ServerPaginationMeta };
  } | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [whOpen, setWhOpen] = useState(false);
  const [trfOpen, setTrfOpen] = useState(false);
  const [adjOpen, setAdjOpen] = useState(false);
  const [editItemRow, setEditItemRow] = useState<InvItem | null>(null);
  const [editBatchRow, setEditBatchRow] = useState<{ id: string; lot_number: string; qty_on_hand: string; unit_cost: string; expiry_date: string | null; status: string } | null>(null);
  const [editWhId, setEditWhId] = useState<string | null>(null);
  const [delTarget, setDelTarget] = useState<{ entity: 'item' | 'warehouse' | 'batch'; id: string; name: string } | null>(null);

  const [itemForm, setItemForm] = useState({
    code: '', nameAr: '', nameEn: '', itemType: 'raw_material', department: (activeWorld || 'detergents') as string,
    uomCode: 'kg', densityGPerMl: '1.00', allocationPolicy: 'FEFO',
    purchasePrice: '50', salePrice: '0', minStock: '25', maxStock: '500', rackLocation: 'A-10',
    initialQty: '100', initialLot: '', initialExpiry: '',
  });
  const [whForm, setWhForm] = useState({ code: '', nameAr: '', nameEn: '', location: '', managerName: '' });
  const [trfForm, setTrfForm] = useState({ itemId: '', fromWarehouseId: '', toWarehouseId: '', qty: '10', notes: '' });
  const [adjForm, setAdjForm] = useState({ itemId: '', warehouseId: '', deltaQty: '10', reason: 'تسوية جرد فعلي' });

  // Density-aware Unit Converter state
  const [conv, setConv] = useState({ value: '1000', fromUnit: 'g', toUnit: 'ml', densityGPerMl: '' });
  const [convResult, setConvResult] = useState<{ ok: boolean; text: string } | null>(null);

  const viewMode = viewModes.inventory || 'table';

  const load = async () => {
    try {
      const sp = new URLSearchParams({
        department: deptFilter,
        itemType: typeFilter,
        search: globalSearch,
        page: String(itemPage),
        limit: String(itemLimit),
        batchPage: String(batchPage),
        batchLimit: '100',
        movPage: String(movPage),
        movLimit: String(movLimit),
      });
      const res = await apiFetch<typeof data>(`/api/v1/inventory?${sp.toString()}`);
      setData(res);
      if (res?.items[0] && !trfForm.itemId) {
        setTrfForm((p) => ({
          ...p,
          itemId: res.items[0].id,
          fromWarehouseId: res.warehouses[0]?.id || '',
          toWarehouseId: res.warehouses[1]?.id || res.warehouses[0]?.id || '',
        }));
        setAdjForm((p) => ({ ...p, itemId: res.items[0].id, warehouseId: res.warehouses[0]?.id || '' }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    setItemPage(1);
    setBatchPage(1);
    setMovPage(1);
  }, [deptFilter, typeFilter, globalSearch, tenantSwitchCounter]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deptFilter, typeFilter, tenantSwitchCounter, globalSearch, itemPage, itemLimit, batchPage, movPage, movLimit]);

  const submitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/inventory', {
        method: 'POST',
        body: JSON.stringify({
          ...itemForm,
          department: activeWorld || itemForm.department,
          densityGPerMl: itemForm.densityGPerMl ? Number(itemForm.densityGPerMl) : null,
          initialExpiry: itemForm.initialExpiry || null,
        }),
      });
      toast('تم إضافة الصنف ورصيده الأولي بنجاح', 'success');
      setAddOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const submitWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editWhId) {
        await apiFetch('/api/v1/inventory', { method: 'PATCH', body: JSON.stringify({ entity: 'warehouse', id: editWhId, ...whForm }) });
        toast('تم تحديث بيانات المستودع بنجاح', 'success');
        setEditWhId(null);
      } else {
        await apiFetch('/api/v1/inventory', { method: 'POST', body: JSON.stringify({ action: 'create_warehouse', ...whForm, ...(activeWorld ? { department: activeWorld } : {}) }) });
        toast('تم إنشاء المستودع الجديد', 'success');
      }
      setWhForm({ code: '', nameAr: '', nameEn: '', location: '', managerName: '' });
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const submitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/inventory', { method: 'POST', body: JSON.stringify({ action: 'transfer', ...trfForm }) });
      toast('تم تنفيذ التحويل المخزني بنجاح', 'success');
      setTrfOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/inventory', { method: 'POST', body: JSON.stringify({ action: 'adjust', ...adjForm }) });
      toast('تم تسجيل تسوية الجرد في دفتر الحركات', 'success');
      setAdjOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const runConvert = async () => {
    try {
      const res = await apiFetch<{ formatted: string; usedDensity: string | null }>('/api/v1/inventory', {
        method: 'POST',
        body: JSON.stringify({ action: 'convert_unit', ...conv, densityGPerMl: conv.densityGPerMl || null }),
      });
      setConvResult({
        ok: true,
        text: `${conv.value} ${conv.fromUnit} = ${res.formatted} ${conv.toUnit}${res.usedDensity ? ` (كثافة ${res.usedDensity} g/ml)` : ''}`,
      });
    } catch (err) {
      setConvResult({ ok: false, text: err instanceof Error ? err.message : 'Error' });
    }
  };

  const handleImageUpload = (itemId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiFetch('/api/v1/media', {
          method: 'POST',
          body: JSON.stringify({
            entityType: 'item',
            entityId: itemId,
            fileName: file.name,
            mimeType: file.type,
            dataUrl: String(reader.result),
            isPrimary: true,
          }),
        });
        toast('تم رفع وحفظ صورة الصنف بنجاح', 'success');
        void load();
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Upload failed', 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={locale === 'ar' ? 'المخزون والخامات' : 'Inventory & Materials'}
        subtitle={locale === 'ar' ? 'الأصناف والتشغيلات وحركات المستودع' : 'Items, lots & warehouse movements'}
        accentVar="var(--dept-inventory)"
        icon={<Icon3D name="inventory" className="h-7 w-7" />}
        actions={
          <>
            <ViewToggle sectionCode="inventory" />
            <button type="button" onClick={() => void downloadExport('inventory', 'xlsx')} className="bravo-btn bravo-btn-success rounded-xl h-9 px-3 text-xs whitespace-nowrap">
              <Icon3D name="download" className="h-4 w-4" glow={false} /> Excel (.xlsx)
            </button>
            <button type="button" onClick={() => setWhOpen(true)} className="bravo-btn bravo-btn-secondary rounded-xl h-9 px-3 text-xs whitespace-nowrap">
              <Icon3D name="warehouse" className="h-4 w-4" glow={false} /> مستودع
            </button>
            <button type="button" onClick={() => setTrfOpen(true)} className="bravo-btn bravo-btn-secondary rounded-xl h-9 px-3 text-xs whitespace-nowrap">
              <Icon3D name="exchange" size="sm" glow={false} /> تحويل
            </button>
            <button type="button" onClick={() => setAdjOpen(true)} className="bravo-btn bravo-btn-secondary rounded-xl h-9 px-3 text-xs whitespace-nowrap">
              <Icon3D name="sliders" size="sm" glow={false} /> جرد/تسوية
            </button>
            <button type="button" onClick={() => setAddOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl h-9 px-3.5 text-xs whitespace-nowrap">
              <Icon3D name="plus" size="sm" glow={false} /> صنف جديد
            </button>
          </>
        }
      />

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
          <KpiCard index={0} label="إجمالي تقييم المخزون" value={fmtMoney(data.summary.totalValuation)} accent="var(--dept-inventory)" />
          <KpiCard index={1} label="عدد الأصناف النشطة" value={fmtNum(data.summary.totalItems, 0)} sub={`${data.warehouses.length} مستودعات`} accent="#38BDF8" />
          <KpiCard index={2} label="تنبيهات النواقص" value={fmtNum(data.summary.lowStockCount, 0)} accent="#F59E0B" />
          <KpiCard index={3} label="قرب انتهاء الصلاحية" value={fmtNum(data.summary.expiryAlertCount, 0)} accent="#FB7185" />
          <KpiCard index={4} label="تشغيلات معزولة (QC)" value={fmtNum(data.summary.quarantinedBatches, 0)} accent="#E11D48" />
        </div>
      )}

      {/* Tabs */}
      <div className="space-y-3">
        <SegmentedTabs
          layoutId="inventory-tabs"
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
          options={[
            { id: 'items', label: 'الأصناف', count: data?.items.length ?? 0 },
            { id: 'batches', label: 'التشغيلات واللوتات', count: data?.batches.length ?? 0 },
            { id: 'movements', label: 'سجل الحركات', count: data?.movements.length ?? 0 },
            { id: 'converter', label: 'محرك تحويل الوحدات والكثافة' },
          ]}
        />

        {tab === 'items' && data && (
          <SectionFilterBar
            query={searchQuery}
            onQueryChange={setSearchQuery}
            placeholder="ابحث بالكود أو اسم الصنف (عربي / إنجليزي) أو الباركود أو الوحدة..."
            totalCount={data.items.length}
            filteredCount={
              data.items.filter((it) => {
                if (stockFilter === 'low' && !it.is_low_stock) return false;
                if (stockFilter === 'ok' && it.is_low_stock) return false;
                if (policyFilter !== 'all' && it.allocation_policy !== policyFilter) return false;
                return matchesAnyField([it.code, it.name_ar, it.name_en, it.item_type, it.department, it.uom_code, it.allocation_policy], searchQuery);
              }).length
            }
            countLabel="صنف"
            filters={[
              ...(!activeWorld
                ? [
                    {
                      id: 'inv-dept',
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
                id: 'inv-type',
                label: 'النوع',
                value: typeFilter,
                onChange: setTypeFilter,
                options: [
                  { value: 'all', label: 'كل الأنواع' },
                  { value: 'raw_material', label: 'مواد خام' },
                  { value: 'chemical', label: 'كيماويات' },
                  { value: 'oil', label: 'زيوت' },
                  { value: 'fragrance', label: 'عطور مركزة' },
                  { value: 'bottle', label: 'عبوات وزجاجات' },
                  { value: 'label', label: 'استيكرات' },
                  { value: 'carton', label: 'كراتين' },
                  { value: 'finished_good', label: 'منتجات نهائية' },
                ],
              },
              {
                id: 'inv-stock',
                label: 'حالة المخزون',
                value: stockFilter,
                onChange: setStockFilter,
                options: [
                  { value: 'all', label: 'كل الأرصدة' },
                  { value: 'low', label: 'نقص مخزون فقط' },
                  { value: 'ok', label: 'متوفر (آمن)' },
                ],
              },
              {
                id: 'inv-policy',
                label: 'السياسة',
                value: policyFilter,
                onChange: setPolicyFilter,
                options: [
                  { value: 'all', label: 'كل السياسات' },
                  { value: 'FEFO', label: 'FEFO (الأقرب صلاحية)' },
                  { value: 'FIFO', label: 'FIFO (الأول دخولاً)' },
                ],
              },
            ]}
          />
        )}
      </div>

      {/* Tab Content */}
      {tab === 'items' && data && (() => {
        const filteredItems = data.items.filter((it) => {
          if (stockFilter === 'low' && !it.is_low_stock) return false;
          if (stockFilter === 'ok' && it.is_low_stock) return false;
          if (policyFilter !== 'all' && it.allocation_policy !== policyFilter) return false;
          return matchesAnyField([it.code, it.name_ar, it.name_en, it.item_type, it.department, it.uom_code, it.allocation_policy], searchQuery);
        });
        return viewMode === 'grid' ? (
          filteredItems.length === 0 ? (
            <div className="bravo-card py-12 px-6 text-center text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              لا توجد أصناف مطابقة لفلتر البحث الحالي
            </div>
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredItems.map((it) => (
              <div key={it.id} className="group bravo-card bravo-card-interactive overflow-hidden flex flex-col">
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/10">
                  <FullFrameImage
                    src={it.image_url || `/images/dept-${it.department || 'detergents'}.jpg?v=4`}
                    alt={it.name_ar}
                    zoomable
                    className="absolute inset-0 h-full w-full"
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-11 z-10 bg-gradient-to-b from-black/50 to-transparent" />
                  <div className="pointer-events-none absolute top-2 start-2 end-2 z-20 flex items-center justify-between gap-1.5">
                    {!activeWorld ? <DeptBadge department={it.department} /> : <span />}
                    <div className="flex items-center gap-1">
                      {it.is_low_stock && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-slate-950 shadow-xs">
                          <Icon3D name="alert" className="h-3 w-3" glow={false} /> نقص
                        </span>
                      )}
                      <span className="font-num rounded-lg bg-[#06080d] border border-white/25 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        {it.allocation_policy}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="min-w-0">
                    <span className="font-num text-[11px] font-bold" style={{ color: 'var(--accent)' }}>{it.code}</span>
                    <div className="text-xs font-extrabold leading-snug break-words mt-0.5">{locale === 'ar' ? it.name_ar : it.name_en}</div>
                  </div>
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-1.5 text-center rounded-xl p-2 text-[11px]" style={{ background: 'var(--bg-elevated)' }}>
                      <div><div className="text-[9px] opacity-60">فعلي</div><div className="font-num font-bold">{fmtNum(it.qty_on_hand, 1)}</div></div>
                      <div><div className="text-[9px] opacity-60">محجوز</div><div className="font-num font-bold text-amber-400">{fmtNum(it.qty_reserved, 1)}</div></div>
                      <div><div className="text-[9px] opacity-60">متاح</div><div className="font-num font-bold text-emerald-400">{fmtNum(it.qty_available, 1)}</div></div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span style={{ color: 'var(--text-muted)' }}>متوسط: <strong className="font-num" style={{ color: 'var(--text-primary)' }}>{fmtMoney(it.avg_cost)}</strong></span>
                      <div className="flex items-center gap-1.5">
                        <label className="cursor-pointer inline-flex items-center gap-1 text-sky-400 hover:underline font-bold">
                          <Icon3D name="upload" className="h-3.5 w-3.5" glow={false} /> صورة
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleImageUpload(it.id, e.target.files[0])} />
                        </label>
                        <RowActionButtons
                          size="xs"
                          onEdit={() => setEditItemRow(it)}
                          onDelete={() => setDelTarget({ entity: 'item', id: it.id, name: `${it.code} — ${it.name_ar}` })}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          )
        ) : (
          <DataTable
            rows={filteredItems}
            searchable={false}
            enablePrint
            columns={[
              { key: 'img', header: 'صورة', render: (r) => <ZoomableThumb src={r.image_url || `/images/dept-${r.department || 'detergents'}.jpg?v=4`} alt={r.name_ar} /> },
              { key: 'code', header: 'الكود / باركود', sortValue: (r) => r.code, render: (r) => <div><div className="font-num font-bold">{r.code}</div><div className="font-num text-[10px] opacity-60">{r.barcode}</div></div> },
              { key: 'name', header: 'الصنف', sortValue: (r) => r.name_ar, render: (r) => <div><div className="font-bold">{locale === 'ar' ? r.name_ar : r.name_en}</div><div className="text-[10px] opacity-60">{r.item_type} · رف: {r.rack_location || '—'}</div></div> },
              ...(!activeWorld
                ? [{ key: 'dept', header: 'القسم', render: (r: (typeof data.items)[number]) => <DeptBadge department={r.department} /> }]
                : []),
              {
                key: 'pol',
                header: 'السياسة',
                align: 'center',
                render: (r) => (
                  <span
                    className="font-num text-[11px] font-bold rounded-md border px-2 py-0.5"
                    style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    {r.allocation_policy}
                  </span>
                ),
              },
              { key: 'onhand', header: 'الفعلي', align: 'end', sortValue: (r) => Number(r.qty_on_hand), render: (r) => <span className="font-num font-bold">{fmtNum(r.qty_on_hand, 2)} {fmtUnit(r.uom_code)}</span> },
              { key: 'res', header: 'محجوز MO', align: 'end', render: (r) => <span className="font-num text-amber-400">{fmtNum(r.qty_reserved, 2)}</span> },
              { key: 'avail', header: 'المتاح', align: 'end', sortValue: (r) => Number(r.qty_available), render: (r) => <span className={`font-num font-extrabold ${r.is_low_stock ? 'text-rose-400' : 'text-emerald-400'}`}>{fmtNum(r.qty_available, 2)}</span> },
              { key: 'cost', header: 'متوسط التكلفة', align: 'end', sortValue: (r) => Number(r.avg_cost), render: (r) => <span className="font-num">{fmtMoney(r.avg_cost)}</span> },
              { key: 'val', header: 'القيمة', align: 'end', sortValue: (r) => Number(r.valuation), render: (r) => <span className="font-num font-bold">{fmtMoney(r.valuation)}</span> },
              { key: 'dens', header: 'الكثافة', align: 'center', defaultVisible: false, render: (r) => <span className="font-num">{r.density_g_ml ? Number(r.density_g_ml).toFixed(3) : '—'}</span> },
              {
                key: 'act', header: 'إجراءات', align: 'center',
                render: (r) => (
                  <RowActionButtons
                    size="xs"
                    onEdit={() => setEditItemRow(r)}
                    onDelete={() => setDelTarget({ entity: 'item', id: r.id, name: `${r.code} — ${r.name_ar}` })}
                  />
                ),
              },
            ]}
          />
        );
      })()}

      {tab === 'items' && data?.pagination?.items && (
        <ServerPaginationBar
          meta={data.pagination.items}
          labelAr="صنف"
          labelEn="items"
          onPageChange={setItemPage}
          onLimitChange={(n) => { setItemLimit(n); setItemPage(1); }}
        />
      )}

      {tab === 'batches' && data && (
        <>
          <DataTable
            rows={data.batches}
            columns={[
              { key: 'lot', header: 'رقم التشغيلة', sortValue: (r) => r.lot_number, render: (r) => <span className="font-num font-bold">{r.lot_number}</span> },
              { key: 'item', header: 'الصنف', render: (r) => <div><div className="font-bold">{r.item_name_ar}</div><div className="font-num text-[10px] opacity-60">{r.item_code}</div></div> },
              { key: 'wh', header: 'المستودع', render: (r) => r.warehouse_name_ar },
              { key: 'qty', header: 'الرصيد', align: 'end', sortValue: (r) => Number(r.qty_on_hand), render: (r) => <span className="font-num font-bold">{fmtNum(r.qty_on_hand, 2)}</span> },
              { key: 'res', header: 'المحجوز', align: 'end', render: (r) => <span className="font-num text-amber-400">{fmtNum(r.qty_reserved, 2)}</span> },
              { key: 'cost', header: 'تكلفة الوحدة', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.unit_cost)}</span> },
              { key: 'exp', header: 'الصلاحية', render: (r) => <span className="font-num">{r.expiry_date ? String(r.expiry_date).slice(0, 10) : 'غير محدد'}</span> },
              { key: 'st', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'act', header: 'إجراءات', align: 'center',
                render: (r) => (
                  <RowActionButtons
                    size="xs"
                    onEdit={() => setEditBatchRow(r)}
                    onDelete={() => setDelTarget({ entity: 'batch', id: r.id, name: `${r.lot_number} — ${r.item_name_ar}` })}
                  />
                ),
              },
            ]}
          />
          {data.pagination?.batches && (
            <ServerPaginationBar
              meta={data.pagination.batches}
              labelAr="تشغيلة"
              labelEn="batches"
              onPageChange={setBatchPage}
            />
          )}
        </>
      )}

      {tab === 'movements' && data && (
        <>
          <DataTable
            rows={data.movements}
            columns={[
              { key: 'dt', header: 'التاريخ', render: (r) => <span className="font-num text-[11px]">{String(r.created_at).slice(0, 16).replace('T', ' ')}</span> },
              { key: 'type', header: 'النوع', render: (r) => <StatusBadge status={r.movement_type === 'in' || r.movement_type === 'mo_receipt' ? 'approved' : r.movement_type === 'reserve' ? 'pending' : 'posted'} label={r.movement_type} /> },
              { key: 'item', header: 'الصنف', render: (r) => <span className="font-bold">{r.item_name_ar}</span> },
              { key: 'wh', header: 'المستودع / اللوت', render: (r) => <span className="text-[11px]">{r.warehouse_name_ar} · {r.lot_number || '—'}</span> },
              { key: 'qty', header: 'الكمية', align: 'end', render: (r) => <span className={`font-num font-bold ${Number(r.qty) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{Number(r.qty) >= 0 ? '+' : ''}{fmtNum(r.qty, 2)}</span> },
              { key: 'tot', header: 'إجمالي التكلفة', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.total_cost)}</span> },
              { key: 'doc', header: 'المستند', render: (r) => <span className="font-num text-[11px]">{r.doc_type}: {r.doc_id}</span> },
              { key: 'usr', header: 'المستخدم', render: (r) => r.created_by },
            ]}
          />
          {data.pagination?.movements && (
            <ServerPaginationBar
              meta={data.pagination.movements}
              labelAr="حركة مخزنية"
              labelEn="movements"
              onPageChange={setMovPage}
              onLimitChange={(n) => { setMovLimit(n); setMovPage(1); }}
            />
          )}
        </>
      )}

      {tab === 'converter' && (
        <div className="bravo-table-shell max-w-3xl">
          <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 font-extrabold text-sm">
              <Icon3D name="scale" className="h-6 w-6" />
              <div>
                <div>محرك وحدات القياس الدقيق</div>
                <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  يرفض التحويل بين الكتلة والحجم دون إدخال الكثافة المعتمدة (g/ml)
                </p>
              </div>
            </div>
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-white border border-white/20"
              style={{ background: 'linear-gradient(135deg, #0284c7, #1d4ed8)' }}
            >
              Decimal.js
            </span>
          </div>
          <div className="p-5 sm:p-6 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="bravo-field-label"><span>القيمة</span></label>
                <div className="bravo-input-group">
                  <input type="number" step="0.01" value={conv.value} onChange={(e) => setConv({ ...conv, value: e.target.value })} className="bravo-input-bare font-num text-end" />
                  <span className="bravo-input-unit">{fmtUnit(conv.fromUnit)}</span>
                </div>
              </div>
              <div>
                <label className="bravo-field-label"><span>من وحدة / عبوة / كرتونة</span></label>
                <BravoSelect value={conv.fromUnit} onChange={(e) => setConv({ ...conv, fromUnit: e.target.value })} className="bravo-input w-full px-3 py-2" searchable>
                  {activeUnits.map((u) => (
                    <option key={u.code} value={u.code}>
                      {locale === 'ar' ? `${u.name_ar} (${u.code})` : `${u.name_en} (${u.code})`}
                    </option>
                  ))}
                </BravoSelect>
              </div>
              <div>
                <label className="bravo-field-label"><span>إلى وحدة / عبوة / كرتونة</span></label>
                <BravoSelect value={conv.toUnit} onChange={(e) => setConv({ ...conv, toUnit: e.target.value })} className="bravo-input w-full px-3 py-2" searchable>
                  {activeUnits.map((u) => (
                    <option key={u.code} value={u.code}>
                      {locale === 'ar' ? `${u.name_ar} (${u.code})` : `${u.name_en} (${u.code})`}
                    </option>
                  ))}
                </BravoSelect>
              </div>
              <div>
                <label className="bravo-field-label"><span>الكثافة النوعية</span></label>
                <div className="bravo-input-group">
                  <input type="number" step="0.001" placeholder="0.805" value={conv.densityGPerMl} onChange={(e) => setConv({ ...conv, densityGPerMl: e.target.value })} className="bravo-input-bare font-num text-end" />
                  <span className="bravo-input-unit font-num">g/ml</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => void runConvert()} className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2.5">
                تحويل دقيق
              </button>
              {convResult && (
                <div
                  className="flex-1 min-w-[220px] rounded-xl border border-white/20 px-4 py-2.5 font-extrabold text-white shadow-md"
                  style={{
                    background: convResult.ok
                      ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                      : 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)',
                  }}
                >
                  {convResult.text}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة صنف جديد للمخزون" subtitle="تعريف خامة أو عبوة أو منتج نهائي بسياسة صرف FEFO / FIFO" icon={<Icon3D name="inventory" className="h-5 w-5" glow={false} />} maxWidth="max-w-2xl">
        <form onSubmit={submitItem} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><label className="font-bold block mb-1">الكود</label><input required dir="ltr" value={itemForm.code} onChange={(e) => setItemForm({ ...itemForm, code: e.target.value })} className="bravo-input w-full px-3 py-2" placeholder="RM-NEW-01" /></div>
            <div>
              <label className="font-bold block mb-1">النوع</label>
              <BravoSelect value={itemForm.itemType} onChange={(e) => setItemForm({ ...itemForm, itemType: e.target.value })} className="bravo-input w-full px-3 py-2">
                <option value="raw_material">مادة خام</option><option value="chemical">مادة كيميائية</option><option value="oil">زيت</option><option value="fragrance">عطر مركز</option>
                <option value="bottle">زجاجة/عبوة</option><option value="jar">برطمان</option><option value="jerrycan">جركن</option><option value="cap">غطاء</option>
                <option value="label">استيكر</option><option value="carton">كرتونة</option><option value="finished_good">منتج نهائي</option>
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">القسم</label>
              {activeWorld ? (
                <div
                  className="w-full px-3 py-2 rounded-xl text-[11px] font-extrabold text-white border border-white/20"
                  style={{
                    background:
                      activeWorld === 'detergents'
                        ? 'linear-gradient(135deg, #0284c7, #0369a1)'
                        : activeWorld === 'cosmetics'
                          ? 'linear-gradient(135deg, #db2777, #9d174d)'
                          : 'linear-gradient(135deg, #d97706, #92400e)',
                  }}
                >
                  {activeWorld === 'detergents' ? 'المنظفات' : activeWorld === 'cosmetics' ? 'مستحضرات التجميل' : 'العطور'}
                </div>
              ) : (
                <BravoSelect value={itemForm.department} onChange={(e) => setItemForm({ ...itemForm, department: e.target.value })} className="bravo-input w-full px-3 py-2">
                  <option value="detergents">المنظفات</option><option value="cosmetics">التجميل</option><option value="perfumes">العطور</option>
                </BravoSelect>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="font-bold block mb-1">الاسم بالعربية</label><input required value={itemForm.nameAr} onChange={(e) => setItemForm({ ...itemForm, nameAr: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">الاسم بالإنجليزية</label><input required dir="ltr" value={itemForm.nameEn} onChange={(e) => setItemForm({ ...itemForm, nameEn: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                <label className="font-bold">الوحدة / العبوة</label>
                <button
                  type="button"
                  onClick={() => { setAddOpen(false); openSettingsTab('units'); }}
                  className="bravo-btn bravo-btn-secondary rounded-md px-2 py-0.5 text-[10px] font-extrabold cursor-pointer whitespace-nowrap"
                >
                  + إدارة الوحدات
                </button>
              </div>
              <BravoSelect value={itemForm.uomCode} onChange={(e) => setItemForm({ ...itemForm, uomCode: e.target.value })} className="bravo-input w-full px-3 py-2" searchable>
                {activeUnits.map((u) => (
                  <option key={u.code} value={u.code}>
                    {u.category === 'carton' ? '[كرتونة] ' : u.category === 'container' ? '[عبوة] ' : ''}
                    {locale === 'ar' ? `${u.name_ar} (${u.code})` : `${u.name_en} (${u.code})`}
                  </option>
                ))}
              </BravoSelect>
            </div>
            <div>
              <label className="font-bold block mb-1">السياسة</label>
              <BravoSelect value={itemForm.allocationPolicy} onChange={(e) => setItemForm({ ...itemForm, allocationPolicy: e.target.value })} className="bravo-input w-full px-3 py-2">
                <option value="FEFO">FEFO (الأقرب انتهاءً)</option><option value="FIFO">FIFO (الوارد أولاً)</option>
              </BravoSelect>
            </div>
            <div><label className="font-bold block mb-1">الكثافة g/ml</label><input type="number" step="0.001" value={itemForm.densityGPerMl} onChange={(e) => setItemForm({ ...itemForm, densityGPerMl: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">موقع الرف</label><input value={itemForm.rackLocation} onChange={(e) => setItemForm({ ...itemForm, rackLocation: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><label className="font-bold block mb-1">سعر الشراء</label><input type="number" step="0.01" value={itemForm.purchasePrice} onChange={(e) => setItemForm({ ...itemForm, purchasePrice: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">سعر البيع</label><input type="number" step="0.01" value={itemForm.salePrice} onChange={(e) => setItemForm({ ...itemForm, salePrice: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">الحد الأدنى</label><input type="number" step="1" value={itemForm.minStock} onChange={(e) => setItemForm({ ...itemForm, minStock: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">رصيد أولي</label><input type="number" step="0.1" value={itemForm.initialQty} onChange={(e) => setItemForm({ ...itemForm, initialQty: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setAddOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">حفظ الصنف</button>
          </div>
        </form>
      </Modal>

      <Modal open={whOpen} onClose={() => { setWhOpen(false); setEditWhId(null); }} title={editWhId ? 'تعديل المستودع' : 'إدارة المستودعات'} subtitle="إضافة أو تعديل أو حذف المواقع التخزينية" icon={<Icon3D name="building" className="h-5 w-5" glow={false} />} maxWidth="max-w-lg">
        <div className="space-y-4 text-xs">
          <form onSubmit={submitWarehouse} className="space-y-3 rounded-xl border p-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="bravo-field-label"><span>كود المستودع</span></label>
                <input required dir="ltr" placeholder="WH-COLD" value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value })} className="bravo-input font-num w-full px-3 py-2" />
              </div>
              <div>
                <label className="bravo-field-label"><span>أمين المستودع</span></label>
                <input placeholder="اسم المسؤول" value={whForm.managerName} onChange={(e) => setWhForm({ ...whForm, managerName: e.target.value })} className="bravo-input w-full px-3 py-2" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="bravo-field-label"><span>الاسم بالعربية</span></label>
                <input required placeholder="مثلاً: مخزن التبريد" value={whForm.nameAr} onChange={(e) => setWhForm({ ...whForm, nameAr: e.target.value })} className="bravo-input w-full px-3 py-2" />
              </div>
              <div>
                <label className="bravo-field-label"><span>الاسم بالإنجليزية</span></label>
                <input dir="ltr" placeholder="Cold Warehouse" value={whForm.nameEn} onChange={(e) => setWhForm({ ...whForm, nameEn: e.target.value })} className="bravo-input w-full px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="bravo-field-label"><span>الموقع / العنوان</span></label>
              <input placeholder="المنطقة الصناعية / الدور" value={whForm.location} onChange={(e) => setWhForm({ ...whForm, location: e.target.value })} className="bravo-input w-full px-3 py-2" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              {editWhId && (
                <button type="button" onClick={() => { setEditWhId(null); setWhForm({ code: '', nameAr: '', nameEn: '', location: '', managerName: '' }); }} className="bravo-btn bravo-btn-ghost rounded-xl px-3 py-1.5 font-bold">إلغاء التعديل</button>
              )}
              <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-4 py-1.5">{editWhId ? 'حفظ التعديل' : 'إنشاء المستودع'}</button>
            </div>
          </form>

          {(data?.warehouses || []).length > 0 && (
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              <div className="text-[11px] font-extrabold" style={{ color: 'var(--text-muted)' }}>المستودعات الحالية:</div>
              {data!.warehouses.map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2" style={{ background: 'var(--bg-surface)', borderColor: editWhId === w.id ? 'var(--accent)' : 'var(--border-subtle)' }}>
                  <div className="min-w-0">
                    <div className="font-bold truncate">{w.name_ar} <span className="font-num text-[10px] opacity-60">({w.code})</span></div>
                    <div className="text-[10px] opacity-65 truncate">{w.location || '—'} · {w.manager_name || '—'}</div>
                  </div>
                  <RowActionButtons
                    size="xs"
                    onEdit={() => {
                      setEditWhId(w.id);
                      setWhForm({ code: w.code, nameAr: w.name_ar, nameEn: w.name_en || '', location: w.location || '', managerName: w.manager_name || '' });
                    }}
                    onDelete={() => setDelTarget({ entity: 'warehouse', id: w.id, name: `${w.code} — ${w.name_ar}` })}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal open={trfOpen} onClose={() => setTrfOpen(false)} title="تحويل مخزني بين المستودعات" subtitle="حركة قيد مزدوج بين المستودع المرسل والمستلم" icon={<Icon3D name="inventory" className="h-5 w-5" glow={false} />} maxWidth="max-w-md">
        <form onSubmit={submitTransfer} className="space-y-3 text-xs">
          <div><label className="font-bold block mb-1">الصنف</label><BravoSelect value={trfForm.itemId} onChange={(e) => setTrfForm({ ...trfForm, itemId: e.target.value })} className="bravo-input w-full px-3 py-2">{data?.items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name_ar} ({fmtNum(i.qty_available, 1)})</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">من مستودع</label><BravoSelect value={trfForm.fromWarehouseId} onChange={(e) => setTrfForm({ ...trfForm, fromWarehouseId: e.target.value })} className="bravo-input w-full px-3 py-2">{data?.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name_ar}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">إلى مستودع</label><BravoSelect value={trfForm.toWarehouseId} onChange={(e) => setTrfForm({ ...trfForm, toWarehouseId: e.target.value })} className="bravo-input w-full px-3 py-2">{data?.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name_ar}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">الكمية</label><input type="number" step="0.01" required value={trfForm.qty} onChange={(e) => setTrfForm({ ...trfForm, qty: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setTrfOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">تنفيذ التحويل</button>
          </div>
        </form>
      </Modal>

      <Modal open={adjOpen} onClose={() => setAdjOpen(false)} title="تسوية جرد مخزني (+ وارد / - منصرف)" subtitle="تُوثّق الحركة تلقائيًا في دفتر الأستاذ المخزني وسجل التدقيق" icon={<Icon3D name="scale" className="h-5 w-5" glow={false} />} maxWidth="max-w-md">
        <form onSubmit={submitAdjust} className="space-y-3 text-xs">
          <div><label className="font-bold block mb-1">الصنف</label><BravoSelect value={adjForm.itemId} onChange={(e) => setAdjForm({ ...adjForm, itemId: e.target.value })} className="bravo-input w-full px-3 py-2">{data?.items.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name_ar}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">المستودع</label><BravoSelect value={adjForm.warehouseId} onChange={(e) => setAdjForm({ ...adjForm, warehouseId: e.target.value })} className="bravo-input w-full px-3 py-2">{data?.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name_ar}</option>)}</BravoSelect></div>
          <div><label className="font-bold block mb-1">فارق الكمية (+ أو -)</label><input type="number" step="0.01" required value={adjForm.deltaQty} onChange={(e) => setAdjForm({ ...adjForm, deltaQty: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          <div><label className="font-bold block mb-1">السبب الموثق</label><input required value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setAdjOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">اعتماد التسوية</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editItemRow)}
        onClose={() => setEditItemRow(null)}
        title={`تعديل الصنف: ${editItemRow?.name_ar || ''}`}
        initialValues={{
          code: editItemRow?.code || '',
          barcode: editItemRow?.barcode || '',
          nameAr: editItemRow?.name_ar || '',
          nameEn: editItemRow?.name_en || '',
          itemType: editItemRow?.item_type || 'raw_material',
          uomCode: editItemRow?.uom_code || 'kg',
          allocationPolicy: editItemRow?.allocation_policy || 'FEFO',
          densityGPerMl: editItemRow?.density_g_ml ? Number(editItemRow.density_g_ml) : '',
          purchasePrice: editItemRow ? Number(editItemRow.purchase_price || 0) : 0,
          avgCost: editItemRow ? Number(editItemRow.avg_cost || 0) : 0,
          salePrice: editItemRow ? Number(editItemRow.sale_price || 0) : 0,
          minStock: editItemRow ? Number(editItemRow.min_stock || 0) : 0,
          maxStock: editItemRow ? Number(editItemRow.max_stock || 0) : 0,
          rackLocation: editItemRow?.rack_location || '',
          imageUrl: editItemRow?.image_url || '',
        }}
        fields={[
          { key: 'code', label: 'الكود', required: true },
          { key: 'barcode', label: 'الباركود' },
          { key: 'nameAr', label: 'الاسم بالعربية', required: true },
          { key: 'nameEn', label: 'الاسم بالإنجليزية' },
          {
            key: 'itemType', label: 'النوع', type: 'select',
            options: [
              { value: 'raw_material', label: 'مادة خام' },
              { value: 'chemical', label: 'مادة كيميائية' },
              { value: 'oil', label: 'زيت' },
              { value: 'fragrance', label: 'عطر مركز' },
              { value: 'bottle', label: 'زجاجة / عبوة' },
              { value: 'jar', label: 'برطمان' },
              { value: 'jerrycan', label: 'جركن' },
              { value: 'cap', label: 'غطاء' },
              { value: 'label', label: 'استيكر' },
              { value: 'carton', label: 'كرتونة' },
              { value: 'finished_good', label: 'منتج نهائي' },
            ],
          },
          {
            key: 'uomCode', label: 'الوحدة', type: 'select',
            options: activeUnits.map((u) => ({ value: u.code, label: `${u.name_ar} (${u.code})` })),
          },
          {
            key: 'allocationPolicy', label: 'سياسة الصرف', type: 'select',
            options: [{ value: 'FEFO', label: 'FEFO' }, { value: 'FIFO', label: 'FIFO' }],
          },
          { key: 'densityGPerMl', label: 'الكثافة (g/ml)', type: 'number', step: '0.001' },
          { key: 'purchasePrice', label: 'سعر الشراء', type: 'number' },
          { key: 'avgCost', label: 'متوسط التكلفة', type: 'number' },
          { key: 'salePrice', label: 'سعر البيع', type: 'number' },
          { key: 'rackLocation', label: 'موقع الرف' },
          { key: 'minStock', label: 'الحد الأدنى', type: 'number' },
          { key: 'maxStock', label: 'الحد الأقصى', type: 'number' },
          { key: 'imageUrl', label: 'رابط الصورة', fullWidth: true },
        ]}
        onSave={async (v) => {
          if (!editItemRow) return;
          try {
            await apiFetch('/api/v1/inventory', { method: 'PATCH', body: JSON.stringify({ entity: 'item', id: editItemRow.id, ...v }) });
            toast('تم تحديث بيانات الصنف بنجاح', 'success');
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <QuickEditModal
        open={Boolean(editBatchRow)}
        onClose={() => setEditBatchRow(null)}
        title={`تعديل التشغيلة: ${editBatchRow?.lot_number || ''}`}
        initialValues={{
          lotNumber: editBatchRow?.lot_number || '',
          qtyOnHand: editBatchRow ? Number(editBatchRow.qty_on_hand || 0) : 0,
          unitCost: editBatchRow ? Number(editBatchRow.unit_cost || 0) : 0,
          expiryDate: editBatchRow?.expiry_date ? String(editBatchRow.expiry_date).slice(0, 10) : '',
          status: editBatchRow?.status || 'available',
        }}
        fields={[
          { key: 'lotNumber', label: 'رقم التشغيلة / اللوت', required: true },
          {
            key: 'status', label: 'الحالة', type: 'select',
            options: [
              { value: 'available', label: 'متاح' },
              { value: 'quarantined', label: 'معزول (QC)' },
              { value: 'expired', label: 'منتهي الصلاحية' },
              { value: 'depleted', label: 'مستنفد' },
            ],
          },
          { key: 'qtyOnHand', label: 'الكمية الفعلية', type: 'number', required: true },
          { key: 'unitCost', label: 'تكلفة الوحدة', type: 'number', required: true },
          { key: 'expiryDate', label: 'تاريخ الانتهاء', type: 'date', fullWidth: true },
        ]}
        onSave={async (v) => {
          if (!editBatchRow) return;
          try {
            await apiFetch('/api/v1/inventory', { method: 'PATCH', body: JSON.stringify({ entity: 'batch', id: editBatchRow.id, ...v }) });
            toast('تم تعديل التشغيلة بنجاح', 'success');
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
            await apiFetch(`/api/v1/inventory?entity=${delTarget.entity}&id=${encodeURIComponent(delTarget.id)}`, { method: 'DELETE' });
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
