'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ScanBarcode,
  Trash2,
  Printer,
  CreditCard,
  Banknote,
  Landmark,
  Lock,
  Unlock,
  Plus,
  Minus,
  ShoppingCart,
  Search,
} from 'lucide-react';
import { useApp } from '../AppContext';
import { CodeTag, DeptBadge, Modal, MoneyDisplay, SectionHeader, SegmentedTabs, StatusBadge } from '../ui';

interface PosProduct {
  id: string;
  code: string;
  barcode: string;
  name_ar: string;
  department: string;
  sale_price: string;
  qty_available: string;
  image_url: string;
  uom_code: string;
}

interface CartLine {
  item: PosProduct;
  qty: number;
}

export function PosView() {
  const { apiFetch, fmtMoney, fmtNum, toast, tenantSwitchCounter, user } = useApp();
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [dept, setDept] = useState<string>('all');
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
  const [receipt, setReceipt] = useState<{ invoiceNo: string; total: string; lines: CartLine[]; method: string } | null>(null);
  const [shiftModal, setShiftModal] = useState<'open' | 'close' | null>(null);
  const [cashVal, setCashVal] = useState('2000');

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
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  const addToCart = (item: PosProduct) => {
    setCart((prev) => {
      const ex = prev.find((l) => l.item.id === item.id);
      if (ex) return prev.map((l) => (l.item.id === item.id ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { item, qty: 1 }];
    });
  };

  const handleBarcode = (e: React.FormEvent) => {
    e.preventDefault();
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return;
    const found = products.find(
      (p) => p.barcode.toLowerCase() === q || p.code.toLowerCase() === q || p.name_ar.toLowerCase().includes(q)
    );
    if (found) {
      addToCart(found);
      setBarcodeInput('');
    } else {
      toast('لم يتم العثور على منتج بهذا الباركود', 'warning');
    }
  };

  const filteredProducts = products.filter((p) => {
    if (dept !== 'all' && p.department !== dept) return false;
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return true;
    return p.name_ar.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q);
  });

  const subtotal = cart.reduce((a, l) => a + Number(l.item.sale_price) * l.qty, 0);
  const discountAmt = subtotal * (discountPct / 100);
  const tax = (subtotal - discountAmt) * (taxPct / 100);
  const total = subtotal - discountAmt + tax;

  const checkout = async () => {
    if (cart.length === 0) return;
    try {
      const res = await apiFetch<{ invoiceNo: string; total: string }>('/api/v1/sales', {
        method: 'POST',
        body: JSON.stringify({
          action: 'pos_checkout',
          warehouseId: warehouseId || undefined,
          shiftId: activeShift?.id || undefined,
          paymentMethod: payMethod,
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
      setReceipt({ invoiceNo: res.invoiceNo, total: res.total || total.toFixed(2), lines: [...cart], method: payMethod });
      setCart([]);
      toast(`تم إتمام البيع ${res.invoiceNo} وخصم المخزون وترحيل القيد!`, 'success');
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
        toast(`تم إغلاق الوردية — فرق درج النقدية: ${fmtMoney(res.variance)}`, 'info');
      }
      setShiftModal(null);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="نقطة البيع الفورية"
        subtitle="مسح الباركود · سلة لمسية سريعة · نقدي / بطاقة / تحويل · إيصال طباعة · مطابقة الورديات"
        kicker="POS / Terminal"
        accentVar="#0f766e"
        icon={<ScanBarcode className="h-4 w-4" />}
        actions={
          activeShift ? (
            <button
              type="button"
              onClick={() => {
                setCashVal(String(Number(activeShift.expected_cash)));
                setShiftModal('close');
              }}
              className="bravo-btn bravo-btn-ghost rounded-[8px] px-3 py-2 text-[12px] inline-flex items-center gap-1.5"
              style={{ borderColor: 'rgba(190,18,60,0.35)', color: '#be123c' }}
            >
              <Lock className="h-3.5 w-3.5" /> إغلاق {activeShift.shift_no} ({fmtMoney(activeShift.expected_cash)})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCashVal('2000');
                setShiftModal('open');
              }}
              className="bravo-btn bravo-btn-accent rounded-[8px] px-3.5 py-2 text-[12px] inline-flex items-center gap-1.5"
            >
              <Unlock className="h-3.5 w-3.5" /> فتح وردية كاشير
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <form onSubmit={handleBarcode} className="flex gap-2 flex-1">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 absolute start-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                <input
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="امسح الباركود أو ابحث بالاسم / الكود واضغط Enter..."
                  className="bravo-input w-full ps-9 pe-3 py-2 text-[12.5px]"
                />
              </div>
              <button type="submit" className="bravo-btn bravo-btn-primary rounded-[8px] px-4 text-[12px]">
                إضافة
              </button>
            </form>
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
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {filteredProducts.map((p) => {
              const inCart = cart.find((c) => c.item.id === p.id)?.qty || 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p)}
                  className="group bravo-card bravo-card-interactive overflow-hidden text-start flex flex-col cursor-pointer"
                  style={inCart > 0 ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent)' } : undefined}
                >
                  <div className="p-1.5 pb-0">
                    <div className="relative h-32 rounded-[7px] bg-black overflow-hidden">
                      <img
                        src={p.image_url || '/images/dept-perfumes.png'}
                        alt={p.name_ar}
                        className="h-full w-full object-cover bravo-img-zoom"
                      />
                      {inCart > 0 && (
                        <span
                          className="font-num absolute top-2 end-2 rounded-[5px] px-2 py-0.5 text-[11px] font-bold shadow"
                          style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)' }}
                        >
                          {inCart}×
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <DeptBadge department={p.department} />
                        <span className="font-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {fmtNum(p.qty_available, 0)} {p.uom_code}
                        </span>
                      </div>
                      <div className="text-[12.5px] font-semibold line-clamp-2 leading-snug pt-0.5">{p.name_ar}</div>
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <MoneyDisplay value={p.sale_price} size="sm" />
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-[5px]"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean Receipt-Style Checkout Rail */}
        <div className="lg:col-span-4 bravo-card overflow-hidden sticky top-18">
          <div
            className="px-4 py-3 border-b flex items-center justify-between"
            style={{ background: 'var(--table-head)', borderColor: 'var(--border-subtle)' }}
          >
            <span className="font-display text-[13.5px] font-bold inline-flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 opacity-70" />
              سلة المشتريات
              <CodeTag>{cart.reduce((a, l) => a + l.qty, 0)}</CodeTag>
            </span>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-[11px] font-semibold cursor-pointer hover:underline"
                style={{ color: '#be123c' }}
              >
                تفريغ
              </button>
            )}
          </div>

          <div className="p-4 space-y-4">
            {cart.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-center" style={{ color: 'var(--text-muted)' }}>
                <ShoppingCart className="h-7 w-7 opacity-25" />
                <p className="text-[12px]">اختر منتجًا أو امسح الباركود للإضافة</p>
              </div>
            ) : (
              <div className="divide-y max-h-72 overflow-y-auto -mx-1 px-1" style={{ borderColor: 'var(--border-subtle)' }}>
                <AnimatePresence initial={false}>
                  {cart.map((l) => (
                    <motion.div
                      key={l.item.id}
                      layout
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="font-semibold truncate">{l.item.name_ar}</div>
                        <MoneyDisplay value={Number(l.item.sale_price) * l.qty} size="xs" />
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((p) =>
                              p.map((x) => (x.item.id === l.item.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x))
                            )
                          }
                          className="rounded-[5px] border p-1 cursor-pointer hover:bg-[var(--surface-hover)]"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="font-num font-bold w-6 text-center">{l.qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((p) => p.map((x) => (x.item.id === l.item.id ? { ...x, qty: x.qty + 1 } : x)))
                          }
                          className="rounded-[5px] border p-1 cursor-pointer hover:bg-[var(--surface-hover)]"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCart((p) => p.filter((x) => x.item.id !== l.item.id))}
                          className="p-1 rounded-[5px] hover:bg-[var(--surface-hover)] cursor-pointer"
                          style={{ color: '#be123c' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}

            <div className="space-y-3 border-t pt-3.5 text-[12px]" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--text-muted)' }}>خصم (%)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(Number(e.target.value))}
                  className="bravo-input font-num w-20 px-2.5 py-1 text-end text-[12px]"
                />
              </div>

              <div
                className="rounded-[8px] border p-3 space-y-1.5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-muted)' }}>المجموع الفرعي</span>
                  <MoneyDisplay value={subtotal} size="xs" />
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-muted)' }}>الضريبة ({taxPct}%)</span>
                  <MoneyDisplay value={tax} size="xs" />
                </div>
                <div
                  className="flex justify-between items-baseline pt-2 mt-1.5 border-t"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="font-bold text-[13px]">الإجمالي</span>
                  <MoneyDisplay value={total} size="lg" />
                </div>
              </div>

              <SegmentedTabs
                layoutId="pos-pay"
                size="sm"
                className="w-full grid grid-cols-3"
                value={payMethod}
                onChange={(v) => setPayMethod(v as typeof payMethod)}
                options={[
                  { id: 'cash', label: 'نقدي', icon: <Banknote className="h-3.5 w-3.5" /> },
                  { id: 'card', label: 'بطاقة', icon: <CreditCard className="h-3.5 w-3.5" /> },
                  { id: 'transfer', label: 'تحويل', icon: <Landmark className="h-3.5 w-3.5" /> },
                ]}
              />

              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => void checkout()}
                className="bravo-btn bravo-btn-primary w-full rounded-[9px] py-3 text-[13px] disabled:opacity-40"
              >
                تحصيل وإصدار الإيصال ({fmtMoney(total)})
              </button>
            </div>
          </div>
        </div>
      </div>

      {shifts.length > 0 && (
        <div className="bravo-card overflow-hidden">
          <div className="px-4 py-3 border-b font-display text-[13px] font-bold" style={{ background: 'var(--table-head)', borderColor: 'var(--border-subtle)' }}>
            سجل ورديات الكاشير
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse" style={{ borderColor: 'var(--border-subtle)' }}>
            {shifts.slice(0, 6).map((s) => (
              <div key={s.id} className="p-3.5 flex justify-between items-center text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="space-y-0.5">
                  <CodeTag>{s.shift_no}</CodeTag>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {s.cashier_name} · {fmtMoney(s.expected_cash)}
                  </div>
                </div>
                <StatusBadge status={s.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={Boolean(receipt)} onClose={() => setReceipt(null)} title="إيصال نقطة البيع" maxWidth="max-w-sm">
        {receipt && (
          <div className="space-y-4 text-xs text-center">
            <div className="space-y-1">
              <div className="font-display font-bold text-base">{user?.companyName}</div>
              <CodeTag>{receipt.invoiceNo} · {receipt.method}</CodeTag>
            </div>
            <div className="border-y py-3 space-y-2 text-start" style={{ borderColor: 'var(--border-subtle)' }}>
              {receipt.lines.map((l) => (
                <div key={l.item.id} className="flex justify-between gap-2">
                  <span>{l.qty}× {l.item.name_ar}</span>
                  <MoneyDisplay value={Number(l.item.sale_price) * l.qty} size="xs" />
                </div>
              ))}
            </div>
            <div>
              <MoneyDisplay value={receipt.total} size="xl" />
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="bravo-btn bravo-btn-primary w-full rounded-[8px] py-2.5 inline-flex items-center justify-center gap-1.5 no-print"
            >
              <Printer className="h-4 w-4" /> طباعة الإيصال
            </button>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(shiftModal)}
        onClose={() => setShiftModal(null)}
        title={shiftModal === 'open' ? 'فتح وردية كاشير' : 'إغلاق وردية ومطابقة الدرج'}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleShift} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold block">
              {shiftModal === 'open' ? 'عهدة افتتاح الدرج' : 'الجرد الفعلي للنقدية بالدرج'}
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={cashVal}
              onChange={(e) => setCashVal(e.target.value)}
              className="bravo-input font-num w-full px-3.5 py-2.5 text-base font-bold"
            />
          </div>
          <button type="submit" className="bravo-btn bravo-btn-primary w-full rounded-[8px] py-2.5">
            تأكيد
          </button>
        </form>
      </Modal>
    </div>
  );
}
