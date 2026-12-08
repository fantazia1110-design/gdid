'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { normalizeDigitsToWestern } from '@bravo/core/client';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildPosReceiptBundle, deptLabel } from '@/lib/document-templates';
import { executePrintDocument, loadPrintProfile, type PaperFormat } from '@/lib/print-engine';
import { BravoSelect, DeptBadge, FullFrameImage, Modal, SectionHeader, SegmentedTabs, SpotlightCard, StatusBadge, matchesAnyField } from '../ui';

interface PosProduct {
  id: string;
  code: string;
  barcode?: string | null;
  name_ar: string;
  name_en?: string | null;
  department: string;
  sale_price: string;
  qty_available: string;
  image_url: string;
  uom_code: string;
}

function normCode(value: string | null | undefined): string {
  return normalizeDigitsToWestern(String(value ?? '')).trim().toLowerCase();
}

function matchesProductQuery(p: PosProduct, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  const fields = [p.name_ar, p.name_en, p.code, p.barcode, p.department, p.uom_code];
  if (matchesAnyField(fields, q)) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.length > 1 && tokens.every((tok) => matchesAnyField(fields, tok));
}

interface CartLine {
  item: PosProduct;
  qty: number;
}

export function PosView() {
  const { apiFetch, openPrintPreview, activeCurrency, locale, fmtMoney, fmtMoneyText, fmtNum, fmtUnit, toast, tenantSwitchCounter, user, activeWorld } = useApp();
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [dept, setDept] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low' | 'out'>('all');
  const [warehouseId, setWarehouseId] = useState('');
  const [shifts, setShifts] = useState<
    {
      id: string;
      shift_no: string;
      cashier_name: string;
      opening_cash: string;
      expected_cash: string;
      counted_cash: string | null;
      variance: string | null;
      status: string;
    }[]
  >([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [payMethod, setPayMethod] = useState<'cash' | 'card' | 'transfer'>('cash');
  const [discountPct, setDiscountPct] = useState(0);
  const [taxPct] = useState(14);
  const [receipt, setReceipt] = useState<{
    invoiceNo: string;
    total: string;
    subtotal: number;
    discountPct: number;
    discountAmt: number;
    taxPct: number;
    taxAmt: number;
    issuedAt: string;
    shiftNo?: string;
    lines: CartLine[];
    method: string;
  } | null>(null);
  const [shiftModal, setShiftModal] = useState<'open' | 'close' | null>(null);
  const [cashVal, setCashVal] = useState('2000');
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const cartPanelRef = useRef<HTMLDivElement>(null);

  const activeShift = shifts.find((s) => s.status === 'open');

  const load = async () => {
    try {
      const [iRes, sRes] = await Promise.all([
        apiFetch<{ warehouses: { id: string }[]; items: (PosProduct & { item_type: string })[] }>('/api/v1/inventory'),
        apiFetch<{ shifts: typeof shifts }>('/api/v1/sales'),
      ]);
      setProducts((iRes.items || []).filter((i) => Number(i.sale_price) > 0 || i.item_type === 'finished_good'));
      setWarehouseId(iRes.warehouses?.[0]?.id || '');
      setShifts(sRes.shifts || []);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    setDept('all');
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter, activeWorld]);

  const filteredProducts = products.filter((p) => {
    if (dept !== 'all' && p.department !== dept) return false;
    const avail = Number(p.qty_available || 0);
    if (stockFilter === 'in_stock' && avail <= 0) return false;
    if (stockFilter === 'low' && !(avail > 0 && avail <= 10)) return false;
    if (stockFilter === 'out' && avail > 0) return false;
    return matchesProductQuery(p, barcodeInput);
  });

  const addToCart = (item: PosProduct) => {
    const existing = cart.find((l) => l.item.id === item.id);
    const nextQty = (existing?.qty ?? 0) + 1;
    setCart((prev) => {
      const ex = prev.find((l) => l.item.id === item.id);
      if (ex) return prev.map((l) => (l.item.id === item.id ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { item, qty: 1 }];
    });
    const avail = Number(item.qty_available || 0);
    if (avail <= 0) {
      toast(`تمت إضافة «${item.name_ar}» (${nextQty}×) — تنبيه: رصيد المخزون صفر`, 'warning');
    } else {
      toast(`تمت إضافة «${item.name_ar}» إلى السلة (${nextQty}×)`, 'success');
    }
  };

  const handleBarcode = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = barcodeInput.trim();
    const q = normCode(raw);

    if (!q) {
      if (filteredProducts.length === 1) {
        addToCart(filteredProducts[0]);
        barcodeInputRef.current?.focus();
      } else if (filteredProducts.length > 1) {
        barcodeInputRef.current?.focus();
        toast('امسح الباركود أو اكتب اسم/كود المنتج ثم اضغط إضافة، أو اضغط على أي بطاقة منتج', 'info');
      } else if (products.length > 0) {
        barcodeInputRef.current?.focus();
        toast('لا توجد منتجات مطابقة للفلتر الحالي — أعد ضبط الفلتر أولاً', 'warning');
      } else {
        toast('لا توجد منتجات جاهزة للبيع — أضف صنفاً بسعر بيع من قسم المخزون', 'warning');
      }
      return;
    }

    const found =
      filteredProducts.find((p) => normCode(p.barcode) === q) ||
      products.find((p) => normCode(p.barcode) === q) ||
      filteredProducts.find((p) => normCode(p.code) === q) ||
      products.find((p) => normCode(p.code) === q) ||
      filteredProducts[0] ||
      products.find((p) => matchesProductQuery(p, raw));

    if (found) {
      addToCart(found);
      setBarcodeInput('');
      barcodeInputRef.current?.focus();
    } else {
      toast(`لم يتم العثور على منتج مطابق لـ "${raw}"`, 'warning');
      barcodeInputRef.current?.focus();
      barcodeInputRef.current?.select();
    }
  };

  const cartCount = cart.reduce((a, l) => a + l.qty, 0);
  const subtotal = cart.reduce((a, l) => a + Number(l.item.sale_price) * l.qty, 0);
  const discountAmt = subtotal * (discountPct / 100);
  const tax = (subtotal - discountAmt) * (taxPct / 100);
  const total = subtotal - discountAmt + tax;

  const checkout = async () => {
    if (cart.length === 0) return;
    try {
      const apiMethod = payMethod === 'transfer' ? 'bank_transfer' : payMethod;
      const res = await apiFetch<{
        invoiceNo?: string;
        total?: string;
        invoice?: { invoiceNo?: string; total?: string };
      }>('/api/v1/sales', {
        method: 'POST',
        body: JSON.stringify({
          action: 'pos_checkout',
          warehouseId: warehouseId || undefined,
          shiftId: activeShift?.id || undefined,
          paymentMethod: apiMethod,
          discountAmount: Number(discountAmt.toFixed(2)),
          discount: Number(discountAmt.toFixed(2)),
          taxPct,
          items: cart.map((l) => ({
            itemId: l.item.id,
            description: l.item.name_ar,
            qty: l.qty,
            uomCode: l.item.uom_code || 'pcs',
            unitPrice: Number(l.item.sale_price),
          })),
        }),
      });
      const invoiceNo = res.invoice?.invoiceNo || res.invoiceNo || `POS-${Date.now().toString().slice(-6)}`;
      const invoiceTotal = res.invoice?.total || res.total || total.toFixed(2);
      setReceipt({
        invoiceNo,
        total: invoiceTotal,
        subtotal,
        discountPct,
        discountAmt,
        taxPct,
        taxAmt: tax,
        issuedAt: new Date().toISOString(),
        shiftNo: activeShift?.shift_no,
        lines: [...cart],
        method: payMethod,
      });
      setCart([]);
      toast(`تم إتمام البيع ${invoiceNo} وخصم المخزون وترحيل القيد!`, 'success');
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Checkout error', 'error');
    }
  };

  const handleShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (shiftModal === 'open') {
        await apiFetch('/api/v1/sales', { method: 'POST', body: JSON.stringify({ action: 'open_shift', openingCash: Number(cashVal) }) });
        toast('تم فتح وردية الكاشير بنجاح', 'success');
      } else if (shiftModal === 'close' && activeShift) {
        const res = await apiFetch<{ variance: string }>('/api/v1/sales', {
          method: 'POST',
          body: JSON.stringify({ action: 'close_shift', shiftId: activeShift.id, countedCash: Number(cashVal) }),
        });
        toast(`تم إغلاق الوردية — فرق درج النقدية: ${fmtMoneyText(res.variance)}`, 'info');
      }
      setShiftModal(null);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="نقطة البيع (POS)"
        subtitle="البيع السريع، السلة وإدارة الورديات"
        kicker="Point of Sale · Live GL"
        accentVar="#10b981"
        icon={<Icon3D name="pos" className="h-7 w-7" />}
        actions={
          activeShift ? (
            <button
              type="button"
              onClick={() => {
                setCashVal(String(Number(activeShift.expected_cash)));
                setShiftModal('close');
              }}
              className="bravo-btn bravo-btn-danger rounded-xl px-3.5 py-2 text-xs font-extrabold inline-flex flex-wrap items-center gap-1.5 max-w-full"
            >
              <Icon3D name="lock" className="h-4 w-4 shrink-0" glow={false} />
              <span>إغلاق وردية</span>
              <span className="font-num" dir="ltr">{activeShift.shift_no}</span>
              <span className="font-num">({fmtMoney(activeShift.expected_cash)})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCashVal('2000');
                setShiftModal('open');
              }}
              className="bravo-btn bravo-btn-success rounded-xl px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Icon3D name="unlock" className="h-4 w-4 shrink-0" glow={false} /> فتح وردية كاشير
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <div className="bravo-filter-bar flex flex-wrap gap-2.5 items-center justify-between">
            <form onSubmit={handleBarcode} className="flex gap-2 flex-1 min-w-[210px]">
              <div className="relative flex-1 min-w-0">
                <Icon3D name="search" className="h-4 w-4 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={barcodeInputRef}
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="امسح الباركود أو ابحث بالاسم / الكود واضغط Enter..."
                  className="bravo-input w-full h-9 min-h-[2.25rem] ps-9 pe-7 text-xs font-semibold"
                />
                {barcodeInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setBarcodeInput('');
                      barcodeInputRef.current?.focus();
                    }}
                    aria-label="مسح البحث"
                    className="absolute end-1.5 top-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-black text-white cursor-pointer"
                    style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)' }}
                  >
                    ×
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="bravo-btn bravo-btn-primary rounded-xl px-4 h-9 text-xs font-extrabold shrink-0 whitespace-nowrap cursor-pointer"
              >
                <Icon3D name="plus" size="xs" glow={false} />
                <span>إضافة</span>
              </button>
            </form>
            {cartCount > 0 && (
              <button
                type="button"
                onClick={() => cartPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="lg:hidden bravo-btn bravo-btn-secondary rounded-xl h-9 px-3 text-xs font-extrabold shrink-0 whitespace-nowrap cursor-pointer"
              >
                <Icon3D name="cart" className="h-3.5 w-3.5" glow={false} />
                <span className="font-num">{cartCount}×</span>
                <span className="opacity-50">·</span>
                <span className="font-num">{fmtMoney(total)}</span>
              </button>
            )}
            <BravoSelect
              value={stockFilter}
              onValueChange={(v) => setStockFilter(v as typeof stockFilter)}
              aria-label="حالة المخزون"
              menuMinWidth={175}
              className="bravo-input h-9 px-3 text-xs font-bold min-w-[130px]"
              options={[
                { value: 'all', label: 'كل المنتجات' },
                { value: 'in_stock', label: 'متوفر للبيع' },
                { value: 'low', label: 'كمية منخفضة (≤10)' },
                { value: 'out', label: 'نفذ المخزون' },
              ]}
            />
            {!activeWorld && (
              <SegmentedTabs
                layoutId="pos-dept"
                size="sm"
                value={dept}
                onChange={setDept}
                options={[
                  { id: 'all', label: 'الكل' },
                  { id: 'detergents', label: 'منظفات', color: 'var(--dept-detergents)' },
                  { id: 'cosmetics', label: 'تجميل', color: 'var(--dept-cosmetics)' },
                  { id: 'perfumes', label: 'عطور', color: 'var(--dept-perfumes)' },
                ]}
              />
            )}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bravo-card p-8 flex flex-col items-center justify-center gap-2.5 text-center text-xs">
              <Icon3D name="pos" size="xl" className="opacity-70" glow={false} />
              <div className="font-extrabold text-sm">
                {products.length === 0 ? 'لا توجد منتجات جاهزة للبيع في المخزون' : 'لا توجد منتجات مطابقة للبحث أو الفلتر'}
              </div>
              <p className="max-w-md" style={{ color: 'var(--text-muted)' }}>
                {products.length === 0
                  ? 'أضف منتجاً تام الصنع أو صنفاً بسعر بيع أكبر من صفر من قسم المخزون والخامات ليظهر هنا فوراً.'
                  : 'جرّب تعديل نص البحث أو إعادة ضبط الفلاتر لعرض جميع المنتجات المتاحة.'}
              </p>
              {(barcodeInput || stockFilter !== 'all' || dept !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setBarcodeInput('');
                    setStockFilter('all');
                    setDept('all');
                    barcodeInputRef.current?.focus();
                  }}
                  className="bravo-btn bravo-btn-secondary rounded-xl h-8 px-3.5 text-xs mt-1"
                >
                  إعادة ضبط البحث والفلاتر
                </button>
              )}
            </div>
          ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {filteredProducts.map((p) => {
              const inCart = cart.find((c) => c.item.id === p.id)?.qty || 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p)}
                  className="group bravo-card bravo-card-interactive overflow-hidden text-start flex flex-col relative cursor-pointer active:scale-[0.985]"
                  style={inCart > 0 ? { borderColor: 'var(--accent)' } : undefined}
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/10">
                    <FullFrameImage
                      src={p.image_url || `/images/dept-${p.department || 'perfumes'}.jpg`}
                      alt={p.name_ar}
                      className="absolute inset-0 h-full w-full"
                    />
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-12 z-10 bg-gradient-to-b from-black/45 to-transparent" />
                    {!activeWorld && (
                      <div className="absolute top-2.5 start-2.5 z-20">
                        <DeptBadge department={p.department} />
                      </div>
                    )}
                    {inCart > 0 && (
                      <motion.span
                        initial={{ scale: 0.5 }}
                        animate={{ scale: 1 }}
                        className="absolute top-2.5 end-2.5 z-20 h-6 min-w-6 px-1.5 rounded-full text-[11px] font-num font-extrabold flex items-center justify-center shadow-lg"
                        style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
                      >
                        {inCart}×
                      </motion.span>
                    )}
                    <div className="absolute bottom-2 end-2 z-20 rounded-full bg-[#06080d] border border-white/25 px-2 py-0.5 text-[10px] font-num font-bold text-emerald-300 shadow-xs">
                      {fmtNum(p.qty_available, 0)} {fmtUnit(p.uom_code)}
                    </div>
                  </div>
                  <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between w-full">
                    <div>
                      <div className="text-[10px] font-num" style={{ color: 'var(--text-muted)' }}>
                        {p.code}
                      </div>
                      <div className="text-xs font-extrabold line-clamp-2 leading-snug mt-0.5">{p.name_ar}</div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                      <span className="font-num text-sm font-extrabold whitespace-nowrap" style={{ color: 'var(--accent)' }}>
                        {fmtMoney(p.sale_price)}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold text-white shrink-0 whitespace-nowrap"
                        style={{ background: 'var(--accent)', borderColor: 'var(--accent-deep)' }}
                      >
                        <Icon3D name="plus" size="xs" glow={false} />
                        <span>أضف</span>
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          )}
        </div>

        {/* Tactile Frosted Cart Panel — plain sticky wrapper avoids unlayered .bravo-spotlight position:relative + top-20 overlap */}
        <div ref={cartPanelRef} className="lg:col-span-4 lg:sticky lg:top-20 self-start min-w-0">
          <SpotlightCard className="p-5 flex flex-col justify-between gap-4">
          <div className="relative z-10 space-y-3.5">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="text-sm font-extrabold inline-flex items-center gap-2">
                <Icon3D name="cart" className="h-5 w-5" />
                سلة المشتريات
                <span
                  className="font-num rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                  style={{ background: 'var(--surface-pill)', color: 'var(--accent)' }}
                >
                  {cart.reduce((a, l) => a + l.qty, 0)}
                </span>
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="bravo-btn rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold text-white cursor-pointer hover:brightness-110"
                  style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)', borderColor: '#9f1239', color: '#ffffff' }}
                >
                  تفريغ السلة
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-center" style={{ color: 'var(--text-muted)' }}>
                <Icon3D name="cart" size="2xl" className="opacity-75" />
                <p className="text-xs font-medium">اضغط على أي منتج أو امسح الباركود</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pe-1">
                <AnimatePresence initial={false}>
                  {cart.map((l) => (
                    <motion.div
                      key={l.item.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="rounded-xl border p-2.5 flex items-center justify-between gap-2 text-xs"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate">{l.item.name_ar}</div>
                        <div className="font-num text-[11px] font-bold mt-0.5" style={{ color: 'var(--accent)' }}>
                          {fmtMoney(Number(l.item.sale_price) * l.qty)}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((p) =>
                              p.map((x) => (x.item.id === l.item.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x))
                            )
                          }
                          className="bravo-btn bravo-btn-ghost inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-extrabold cursor-pointer"
                          title="إنقاص الكمية"
                        >
                          <Icon3D name="minus" size="xs" glow={false} />
                          <span>نقص</span>
                        </button>
                        <span className="font-num font-extrabold min-w-[1.5rem] text-center">{l.qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((p) => p.map((x) => (x.item.id === l.item.id ? { ...x, qty: x.qty + 1 } : x)))
                          }
                          className="bravo-btn bravo-btn-ghost inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-extrabold cursor-pointer"
                          title="زيادة الكمية"
                        >
                          <Icon3D name="plus" size="xs" glow={false} />
                          <span>زيادة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCart((p) => p.filter((x) => x.item.id !== l.item.id))}
                          className="bravo-btn inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-extrabold text-white cursor-pointer hover:brightness-110"
                          style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)', borderColor: '#9f1239', color: '#ffffff' }}
                          title="حذف من السلة"
                        >
                          <Icon3D name="trash" size="xs" glow={false} />
                          <span>حذف</span>
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          <div className="relative z-10 space-y-3.5 border-t pt-4 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold">خصم (%)</span>
              <input
                type="number"
                inputMode="decimal"
                dir="ltr"
                lang="en"
                min={0}
                max={50}
                value={discountPct}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setDiscountPct(Number.isFinite(n) ? Math.max(0, Math.min(50, n)) : 0);
                }}
                className="bravo-input font-num w-24 px-3 py-1.5 text-center text-sm font-extrabold tabular-nums"
              />
            </div>
            <div
              className="rounded-2xl border p-3.5 space-y-1.5"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-muted)' }}>الفرعي</span>
                <span className="font-num font-semibold">{fmtMoney(subtotal)}</span>
              </div>
              {discountAmt > 0 && (
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-muted)' }}>الخصم ({fmtNum(discountPct, 0)}%)</span>
                  <span className="font-num font-bold text-rose-400">-{fmtMoney(discountAmt)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-muted)' }}>الضريبة ({fmtNum(taxPct, 0)}%)</span>
                <span className="font-num font-semibold">{fmtMoney(tax)}</span>
              </div>
              <div
                className="flex justify-between text-base font-extrabold pt-2 mt-1 border-t"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
              >
                <span>الإجمالي</span>
                <span className="font-num">{fmtMoney(total)}</span>
              </div>
            </div>

            <SegmentedTabs
              layoutId="pos-pay"
              className="w-full grid grid-cols-3"
              value={payMethod}
              onChange={(v) => setPayMethod(v as typeof payMethod)}
              options={[
                  { id: 'cash', label: 'نقدي', icon: <Icon3D name="cash" className="h-4 w-4" glow={false} /> },
                  { id: 'card', label: 'بطاقة', icon: <Icon3D name="card" className="h-4 w-4" glow={false} /> },
                  { id: 'transfer', label: 'تحويل', icon: <Icon3D name="bank" className="h-4 w-4" glow={false} /> },
              ]}
            />

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => void checkout()}
              className="bravo-btn bravo-btn-primary w-full rounded-xl py-3.5 px-4 text-sm font-extrabold disabled:opacity-50"
            >
              تحصيل وإصدار الإيصال ({fmtMoney(total)})
            </button>
          </div>
          </SpotlightCard>
        </div>
      </div>

      {shifts.length > 0 && (() => {
        const visibleShifts = shifts.slice(0, 6);
        const gridCols =
          visibleShifts.length === 1
            ? 'grid-cols-1 max-w-lg'
            : visibleShifts.length === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3';
        return (
          <div className="bravo-card p-4 sm:p-5 space-y-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="font-black text-sm inline-flex items-center gap-2">
                <Icon3D name="clock" className="h-4 w-4 shrink-0" glow={false} />
                <span>سجل ورديات الكاشير</span>
              </h4>
              <span
                className="font-num inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold border"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'color-mix(in srgb, var(--accent) 35%, var(--border-subtle))',
                  color: 'var(--text-primary)',
                }}
              >
                {shifts.length} {shifts.length === 2 ? 'ورديتان' : shifts.length >= 3 && shifts.length <= 10 ? 'ورديات' : 'وردية'}
              </span>
            </div>
            <div className={`grid ${gridCols} gap-3`}>
              {visibleShifts.map((s) => {
                const isOpen = s.status === 'open';
                const varianceNum = s.variance != null && s.variance !== '' ? Number(s.variance) : null;
                return (
                  <div
                    key={s.id}
                    className="rounded-xl border p-3.5 sm:p-4 flex flex-col gap-2.5 min-w-0 transition-colors"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: isOpen
                        ? 'color-mix(in srgb, var(--accent) 55%, var(--border-subtle))'
                        : 'var(--border-subtle)',
                      boxShadow: isOpen
                        ? 'inset 0 2px 0 var(--accent)'
                        : undefined,
                    }}
                  >
                    {/* Header row: shift code on full single line + status badge */}
                    <div className="flex items-center justify-between gap-2.5 min-w-0">
                      <span
                        className="font-num text-[13px] font-black tracking-tight whitespace-nowrap truncate min-w-0"
                        dir="ltr"
                        title={s.shift_no}
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {s.shift_no}
                      </span>
                      <div className="shrink-0">
                        <StatusBadge status={s.status} />
                      </div>
                    </div>

                    {/* Cashier full name spanning complete card width */}
                    <div
                      className="text-[11.5px] font-semibold leading-snug break-words"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {s.cashier_name}
                    </div>

                    {/* Cash metrics footer */}
                    <div
                      className="mt-auto pt-2.5 border-t flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                          المتوقع:
                        </span>
                        <span
                          className="font-num text-xs font-black"
                          style={{ color: isOpen ? 'var(--accent)' : 'var(--text-primary)' }}
                        >
                          {fmtMoney(s.expected_cash)}
                        </span>
                      </div>
                      {s.opening_cash != null && s.opening_cash !== '' && (
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                            الافتتاحي:
                          </span>
                          <span className="font-num text-[11px] font-bold" style={{ color: 'var(--text-secondary, var(--text-muted))' }}>
                            {fmtMoney(s.opening_cash)}
                          </span>
                        </div>
                      )}
                      {!isOpen && varianceNum !== null && varianceNum !== 0 && (
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                            الفرق:
                          </span>
                          <span
                            className="font-num text-[11px] font-extrabold"
                            style={{ color: varianceNum > 0 ? '#059669' : '#e11d48' }}
                          >
                            {varianceNum > 0 ? '+' : ''}{fmtMoney(varianceNum)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      <Modal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title="إيصال نقطة البيع"
        subtitle={receipt ? `${receipt.invoiceNo} · دفع ${receipt.method}` : undefined}
        icon={<Icon3D name="pos" className="h-5 w-5" glow={false} />}
        accent="#10b981"
        maxWidth="max-w-sm"
      >
        {receipt && (
          <div className="space-y-4 text-xs text-center">
            <div
              className="rounded-2xl border border-white/20 p-3.5 text-white shadow-md"
              style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
            >
              <div className="font-extrabold text-sm">{user?.companyName}</div>
              <div className="font-num text-[11px] text-white/85 mt-0.5">
                {receipt.invoiceNo} · {receipt.method}
              </div>
            </div>
            <div className="bravo-table-shell text-start">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="text-start">الصنف</th>
                    <th className="w-12 text-center">الكمية</th>
                    <th className="text-end">الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  {receipt.lines.map((l) => (
                    <tr key={l.item.id}>
                      <td className="font-bold">{l.item.name_ar}</td>
                      <td className="text-center font-num font-bold">{l.qty}×</td>
                      <td className="text-end font-num font-extrabold">{fmtMoney(Number(l.item.sale_price) * l.qty)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2} className="font-extrabold">الإجمالي النهائي</td>
                    <td className="text-end font-num text-sm font-extrabold bravo-col-emphasis">
                      {fmtMoney(receipt.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="space-y-2 no-print">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const b = buildPosReceiptBundle(
                      {
                        invoiceNo: receipt.invoiceNo,
                        method: receipt.method,
                        issuedAt: receipt.issuedAt,
                        cashierName: user?.fullName,
                        shiftNo: receipt.shiftNo,
                        subtotal: receipt.subtotal,
                        discountPct: receipt.discountPct,
                        discountAmt: receipt.discountAmt,
                        taxPct: receipt.taxPct,
                        taxAmt: receipt.taxAmt,
                        total: receipt.total,
                        lines: receipt.lines.map((l) => ({
                          name: l.item.name_ar,
                          code: l.item.code,
                          qty: l.qty,
                          unitPrice: Number(l.item.sale_price),
                          uomCode: l.item.uom_code,
                        })),
                      },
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
                      'thermal-80'
                    );
                    void executePrintDocument(b.doc, {
                      paper: 'thermal-80',
                      profile: loadPrintProfile(user?.tenantSlug),
                      stamp: 'paid',
                    });
                  }}
                  className="bravo-btn bravo-btn-primary flex-1 rounded-xl py-2.5 inline-flex items-center justify-center gap-1.5"
                >
                  <Icon3D name="printer" className="h-4 w-4" /> طباعة حراري 80mm
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['thermal-58', 'a4-portrait'] as PaperFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      const b = buildPosReceiptBundle(
                        {
                          invoiceNo: receipt.invoiceNo,
                          method: receipt.method,
                          issuedAt: receipt.issuedAt,
                          cashierName: user?.fullName,
                          shiftNo: receipt.shiftNo,
                          subtotal: receipt.subtotal,
                          discountPct: receipt.discountPct,
                          discountAmt: receipt.discountAmt,
                          taxPct: receipt.taxPct,
                          taxAmt: receipt.taxAmt,
                          total: receipt.total,
                          lines: receipt.lines.map((l) => ({
                            name: l.item.name_ar,
                            code: l.item.code,
                            qty: l.qty,
                            unitPrice: Number(l.item.sale_price),
                            uomCode: l.item.uom_code,
                          })),
                        },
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
                        fmt
                      );
                      setReceipt(null);
                      openPrintPreview(b);
                    }}
                    className="bravo-btn bravo-btn-ghost rounded-xl py-2 text-[11px] font-bold"
                  >
                    {fmt === 'thermal-58' ? 'معاينة 58mm' : 'PDF / A4'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setReceipt(null)}
                  className="bravo-btn bravo-btn-ghost rounded-xl py-2 text-[11px] font-bold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(shiftModal)}
        onClose={() => setShiftModal(null)}
        title={shiftModal === 'open' ? 'فتح وردية كاشير' : 'إغلاق وردية ومطابقة الدرج'}
        subtitle={shiftModal === 'open' ? 'تحديد العهدة الافتتاحية لبدء عمليات البيع' : 'تسجيل الجرد الفعلي لحساب الفائض أو العجز'}
        icon={<Icon3D name="pos" className="h-5 w-5" glow={false} />}
        accent={shiftModal === 'open' ? '#059669' : '#d97706'}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleShift} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-bold block">
              {shiftModal === 'open' ? 'عهدة افتتاح الدرج' : 'الجرد الفعلي للنقدية بالدرج'}
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={cashVal}
              onChange={(e) => setCashVal(e.target.value)}
              className="bravo-input font-num w-full px-3.5 py-3 text-base"
            />
          </div>
          <button type="submit" className="bravo-btn bravo-btn-primary w-full rounded-xl py-3">
            تأكيد
          </button>
        </form>
      </Modal>
    </div>
  );
}
