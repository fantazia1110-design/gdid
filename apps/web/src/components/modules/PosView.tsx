'use client';

import React, { useEffect, useState } from 'react';
import { ScanBarcode, Trash2, Printer, CreditCard, Banknote, Landmark, Lock, Unlock, Plus, Minus } from 'lucide-react';
import { useApp } from '../AppContext';
import { DeptBadge, Modal, SectionHeader, StatusBadge } from '../ui';

interface PosProduct {
  id: string; code: string; barcode: string; name_ar: string; department: string;
  sale_price: string; qty_available: string; image_url: string; uom_code: string;
}

interface CartLine {
  item: PosProduct;
  qty: number;
}

export function PosView() {
  const { apiFetch, fmtMoney, fmtNum, toast, tenantSwitchCounter, user } = useApp();
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [shifts, setShifts] = useState<{ id: string; shift_no: string; cashier_name: string; opening_cash: string; expected_cash: string; counted_cash: string | null; variance: string | null; status: string }[]>([]);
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
    const found = products.find((p) => p.barcode.toLowerCase() === q || p.code.toLowerCase() === q || p.name_ar.toLowerCase().includes(q));
    if (found) {
      addToCart(found);
      setBarcodeInput('');
    } else {
      toast('لم يتم العثور على منتج بهذا الباركود', 'warning');
    }
  };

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
        const res = await apiFetch<{ variance: string }>('/api/v1/sales', { method: 'POST', body: JSON.stringify({ action: 'close_shift', shiftId: activeShift.id, countedCash: Number(cashVal) }) });
        toast(`تم إغلاق الوردية — فرق درج النقدية: ${fmtMoney(res.variance)}`, 'info');
      }
      setShiftModal(null);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="نقطة البيع الفورية (POS)"
        subtitle="بحث بالباركود · سلة لمسية سريعة · نقدي/بطاقة/تحويل · إيصال طباعة · فتح وإغلاق الوردية ومطابقة درج النقدية"
        icon={<ScanBarcode className="h-5 w-5" />}
        actions={
          activeShift ? (
            <button type="button" onClick={() => { setCashVal(String(Number(activeShift.expected_cash))); setShiftModal('close'); }} className="bravo-btn rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" /> إغلاق وردية {activeShift.shift_no} ({fmtMoney(activeShift.expected_cash)})
            </button>
          ) : (
            <button type="button" onClick={() => { setCashVal('2000'); setShiftModal('open'); }} className="bravo-btn rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5">
              <Unlock className="h-3.5 w-3.5" /> فتح وردية كاشير
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-3">
          <form onSubmit={handleBarcode} className="flex gap-2">
            <input value={barcodeInput} onChange={(e) => setBarcodeInput(e.target.value)} placeholder="امسح الباركود أو اكتب الكود / الاسم واضغط Enter..." className="bravo-input flex-1 px-4 py-2.5 text-sm" />
            <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-4 text-xs">إضافة</button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {products.map((p) => (
              <button key={p.id} type="button" onClick={() => addToCart(p)} className="bravo-card bravo-card-interactive overflow-hidden text-start flex flex-col">
                <div className="relative h-28 bg-black/40 overflow-hidden">
                  <img src={p.image_url || '/images/dept-perfumes.png'} alt={p.name_ar} className="h-full w-full object-cover bravo-img-zoom" />
                  <div className="absolute top-2 start-2"><DeptBadge department={p.department} /></div>
                  <div className="absolute bottom-2 end-2 rounded-lg bg-black/75 px-2 py-0.5 text-[10px] font-num font-bold text-emerald-300">
                    متاح: {fmtNum(p.qty_available, 0)}
                  </div>
                </div>
                <div className="p-3 space-y-1">
                  <div className="text-xs font-extrabold line-clamp-2">{p.name_ar}</div>
                  <div className="font-num text-sm font-extrabold" style={{ color: 'var(--accent)' }}>{fmtMoney(p.sale_price)}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 bravo-card p-4 flex flex-col justify-between gap-4 h-fit sticky top-20">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="text-sm font-extrabold">سلة المشتريات ({cart.reduce((a, l) => a + l.qty, 0)})</span>
              {cart.length > 0 && <button type="button" onClick={() => setCart([])} className="text-rose-400 text-[11px] font-bold">تفريغ</button>}
            </div>

            {cart.length === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>اضغط على أي منتج أو امسح الباركود للإضافة</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {cart.map((l) => (
                  <div key={l.item.id} className="rounded-xl border p-2.5 flex items-center justify-between gap-2 text-xs" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate">{l.item.name_ar}</div>
                      <div className="font-num text-[11px]" style={{ color: 'var(--accent)' }}>{fmtMoney(Number(l.item.sale_price) * l.qty)}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => setCart((p) => p.map((x) => x.item.id === l.item.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x))} className="rounded bg-white/10 p-1"><Minus className="h-3 w-3" /></button>
                      <span className="font-num font-bold w-6 text-center">{l.qty}</span>
                      <button type="button" onClick={() => setCart((p) => p.map((x) => x.item.id === l.item.id ? { ...x, qty: x.qty + 1 } : x))} className="rounded bg-white/10 p-1"><Plus className="h-3 w-3" /></button>
                      <button type="button" onClick={() => setCart((p) => p.filter((x) => x.item.id !== l.item.id))} className="text-rose-400 p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 border-t pt-3 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <span>خصم (%)</span>
              <input type="number" min={0} max={50} value={discountPct} onChange={(e) => setDiscountPct(Number(e.target.value))} className="bravo-input font-num w-20 px-2 py-1 text-end" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between"><span style={{ color: 'var(--text-muted)' }}>الفرعي</span><span className="font-num">{fmtMoney(subtotal)}</span></div>
              <div className="flex justify-between"><span style={{ color: 'var(--text-muted)' }}>الضريبة ({taxPct}%)</span><span className="font-num">{fmtMoney(tax)}</span></div>
              <div className="flex justify-between text-base font-extrabold pt-1" style={{ color: 'var(--accent)' }}><span>الإجمالي</span><span className="font-num">{fmtMoney(total)}</span></div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'cash', label: 'نقدي', icon: <Banknote className="h-3.5 w-3.5" /> },
                { id: 'card', label: 'بطاقة', icon: <CreditCard className="h-3.5 w-3.5" /> },
                { id: 'transfer', label: 'تحويل', icon: <Landmark className="h-3.5 w-3.5" /> },
              ].map((m) => (
                <button key={m.id} type="button" onClick={() => setPayMethod(m.id as typeof payMethod)} className={`bravo-btn rounded-xl border py-2 flex flex-col items-center gap-1 text-[11px] font-bold ${payMethod === m.id ? 'bravo-btn-primary border-transparent' : ''}`} style={payMethod === m.id ? undefined : { borderColor: 'var(--border-subtle)' }}>
                  {m.icon}{m.label}
                </button>
              ))}
            </div>

            <button type="button" disabled={cart.length === 0} onClick={() => void checkout()} className="bravo-btn bravo-btn-primary w-full rounded-xl py-3 text-sm disabled:opacity-40">
              تحصيل وإصدار الإيصال ({fmtMoney(total)})
            </button>
          </div>
        </div>
      </div>

      {shifts.length > 0 && (
        <div className="bravo-card p-4 space-y-2 text-xs">
          <h4 className="font-extrabold">سجل ورديات الكاشير</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {shifts.slice(0, 6).map((s) => (
              <div key={s.id} className="rounded-xl border p-2.5 flex justify-between items-center" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="font-num font-bold">{s.shift_no}</div>
                  <div className="text-[10px] opacity-70">{s.cashier_name} · متوقع: {fmtMoney(s.expected_cash)}</div>
                </div>
                <StatusBadge status={s.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={Boolean(receipt)} onClose={() => setReceipt(null)} title="إيصال نقطة البيع" maxWidth="max-w-sm">
        {receipt && (
          <div className="space-y-3 text-xs text-center">
            <div className="font-extrabold text-base">{user?.companyName}</div>
            <div className="font-num text-[11px] opacity-70">{receipt.invoiceNo} · {receipt.method}</div>
            <div className="border-y py-2 space-y-1 text-start" style={{ borderColor: 'var(--border-subtle)' }}>
              {receipt.lines.map((l) => (
                <div key={l.item.id} className="flex justify-between">
                  <span>{l.qty}× {l.item.name_ar}</span>
                  <span className="font-num font-bold">{fmtMoney(Number(l.item.sale_price) * l.qty)}</span>
                </div>
              ))}
            </div>
            <div className="text-lg font-num font-extrabold" style={{ color: 'var(--accent)' }}>الإجمالي: {fmtMoney(receipt.total)}</div>
            <button type="button" onClick={() => window.print()} className="bravo-btn bravo-btn-primary w-full rounded-xl py-2 inline-flex items-center justify-center gap-1.5 no-print">
              <Printer className="h-4 w-4" /> طباعة الإيصال
            </button>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(shiftModal)} onClose={() => setShiftModal(null)} title={shiftModal === 'open' ? 'فتح وردية كاشير' : 'إغلاق وردية ومطابقة الدرج'} maxWidth="max-w-sm">
        <form onSubmit={handleShift} className="space-y-3 text-xs">
          <label className="font-bold block">{shiftModal === 'open' ? 'عهدة افتتاح الدرج' : 'الجرد الفعلي للنقدية بالدرج'}</label>
          <input type="number" step="0.01" required value={cashVal} onChange={(e) => setCashVal(e.target.value)} className="bravo-input font-num w-full px-3 py-2.5 text-base" />
          <button type="submit" className="bravo-btn bravo-btn-primary w-full rounded-xl py-2.5">تأكيد</button>
        </form>
      </Modal>
    </div>
  );
}
