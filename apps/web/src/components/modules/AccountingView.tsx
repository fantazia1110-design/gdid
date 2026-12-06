'use client';

import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { DataTable, KpiCard, Modal, SectionHeader, SegmentedTabs, StatusBadge } from '../ui';

interface AcctBalance {
  code: string; name_ar: string; name_en: string; account_type: string;
  normal_balance: string; total_debit: string; total_credit: string; ending_balance: string;
}

export function AccountingView() {
  const { apiFetch, fmtMoney, toast, tenantSwitchCounter } = useApp();
  const [tab, setTab] = useState<'journals' | 'coa' | 'trial' | 'pnl' | 'bs' | 'cf' | 'periods'>('journals');
  const [mode, setMode] = useState<'full' | 'simplified'>('full');
  const [data, setData] = useState<{
    accounts: { id: string; code: string; name_ar: string; account_type: string; parent_code: string | null; is_group: boolean; sum_debit: string; sum_credit: string }[];
    allAccounts: { id: string; code: string; name_ar: string; account_type: string; parent_code: string | null; is_group: boolean }[];
    journals: { id: string; entry_no: string; entry_date: string; description: string; doc_type: string; status: string; total_debit: string; total_credit: string; created_by: string; lines: { account_code: string; account_name_ar: string; debit: string; credit: string }[] }[];
    trialBalance: { lines: AcctBalance[]; totalDebit: string; totalCredit: string; isBalanced: boolean };
    incomeStatement: { revenues: AcctBalance[]; expenses: AcctBalance[]; totalRevenue: string; totalExpenses: string; netIncome: string };
    balanceSheet: { assets: AcctBalance[]; liabilities: AcctBalance[]; equity: AcctBalance[]; currentNetIncome: string; totalAssets: string; totalLiabilities: string; totalEquity: string; totalLiabilitiesAndEquity: string; isBalanced: boolean };
    cashFlow: { totalInflow: string; totalOutflow: string; netCashBalance: string };
    costCenters: { id: string; code: string; name_ar: string; department: string }[];
    fiscalPeriods: { id: string; code: string; name: string; status: string; start_date: string; end_date: string }[];
  } | null>(null);

  const [jOpen, setJOpen] = useState(false);
  const [jForm, setJForm] = useState({
    description: '',
    lines: [
      { accountCode: '5210', debit: '1500', credit: '0' },
      { accountCode: '1110', debit: '0', credit: '1500' },
    ],
  });
  const [expForm, setExpForm] = useState({ description: 'مصاريف كهرباء ومياه المصنع', amount: '1200', accountCode: '5210', payAccountCode: '1110' });
  const [revModal, setRevModal] = useState<{ id: string; entryNo: string } | null>(null);
  const [revReason, setRevReason] = useState('تصحيح قيد مرحّل بقيد عكسي موثق');

  const load = async () => {
    try {
      const res = await apiFetch<typeof data>(`/api/v1/accounting?mode=${mode}`);
      setData(res);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter, mode]);

  const totalDr = jForm.lines.reduce((a, l) => a + (Number(l.debit) || 0), 0);
  const totalCr = jForm.lines.reduce((a, l) => a + (Number(l.credit) || 0), 0);

  const postJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/accounting', { method: 'POST', body: JSON.stringify(jForm) });
      toast('تم ترحيل القيد المحاسبي المتوازن بنجاح (غير قابل للتعديل المباشر)!', 'success');
      setJOpen(false);
      setJForm({ description: '', lines: [{ accountCode: '5210', debit: '1000', credit: '0' }, { accountCode: '1110', debit: '0', credit: '1000' }] });
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const quickExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/accounting', {
        method: 'POST',
        body: JSON.stringify({
          description: expForm.description,
          lines: [
            { accountCode: expForm.accountCode, debit: Number(expForm.amount), credit: 0 },
            { accountCode: expForm.payAccountCode, debit: 0, credit: Number(expForm.amount) },
          ],
        }),
      });
      toast('تم تسجيل المصروف وترحيل قيده المزدوج تلقائيًا!', 'success');
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const reverseEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revModal) return;
    try {
      const res = await apiFetch<{ reversal: { entryNo: string } }>('/api/v1/accounting', {
        method: 'POST',
        body: JSON.stringify({ action: 'reverse_journal', entryId: revModal.id, reason: revReason }),
      });
      toast(`تم إنشاء القيد العكسي الموثّق ${res.reversal?.entryNo || ''} دون تعديل القيد الأصلي!`, 'warning');
      setRevModal(null);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const togglePeriod = async (periodId: string, close: boolean) => {
    try {
      await apiFetch('/api/v1/accounting', { method: 'POST', body: JSON.stringify({ action: 'toggle_period', periodId, close }) });
      toast(close ? 'تم إقفال الفترة المالية بنجاح' : 'تم إعادة فتح الفترة المالية', 'warning');
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const leafAccounts = (data?.allAccounts || []).filter((a) => !a.is_group);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="النظام المحاسبي المتكامل (القيد المزدوج)"
        subtitle="الوضعان المبسط والمتقدم · دليل حسابات شجري · قيود مرحّلة غير قابلة للتعديل (عكس موثق فقط) · ميزان المراجعة · قائمة الدخل · الميزانية العمومية"
        accentVar="var(--dept-accounting)"
        icon={<Icon3D name="accounting" className="h-7 w-7" />}
        actions={
          <>
            <SegmentedTabs
              layoutId="acct-mode"
              size="sm"
              value={mode}
              onChange={(v) => setMode(v as 'simplified' | 'full')}
              options={[
                { id: 'simplified', label: 'مبسّط' },
                { id: 'full', label: 'كامل (Double-Entry)' },
              ]}
            />
            <button type="button" onClick={() => window.print()} className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
              <Icon3D name="printer" className="h-4 w-4" /> طباعة
            </button>
            <button type="button" onClick={() => setJOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> قيد يومية جديد
            </button>
          </>
        }
      />

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard label="إجمالي الإيرادات" value={fmtMoney(data.incomeStatement.totalRevenue)} accent="#10B981" />
          <KpiCard label="صافي الربح" value={fmtMoney(data.incomeStatement.netIncome)} sub={`المصروفات: ${fmtMoney(data.incomeStatement.totalExpenses)}`} accent="var(--accent)" />
          <KpiCard label="ميزان المراجعة" value={data.trialBalance.isBalanced ? 'متوازن ✓' : 'غير متوازن'} sub={fmtMoney(data.trialBalance.totalDebit)} accent="#38BDF8" />
          <KpiCard label="الميزانية العمومية" value={data.balanceSheet.isBalanced ? 'متوازنة ✓' : 'فارق'} sub={`الأصول: ${fmtMoney(data.balanceSheet.totalAssets)}`} accent="#C084FC" />
        </div>
      )}

      {mode === 'simplified' && (
        <form onSubmit={quickExpense} className="bravo-card p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
          <div className="sm:col-span-2"><label className="font-bold block mb-1">تسجيل مصروف سريع (قيد مزدوج تلقائي)</label><input required value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          <div>
            <label className="font-bold block mb-1">بند المصروف</label>
            <select value={expForm.accountCode} onChange={(e) => setExpForm({ ...expForm, accountCode: e.target.value })} className="bravo-input w-full px-2.5 py-2">
              <option value="5200">5200 — مصروفات تشغيلية وإدارية</option>
              <option value="5210">5210 — الكهرباء والمياه والطاقة</option>
              <option value="5220">5220 — مصروف الإهلاك</option>
              <option value="5230">5230 — التسويق والشحن</option>
            </select>
          </div>
          <div><label className="font-bold block mb-1">المبلغ</label><input type="number" step="0.01" required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          <button type="submit" className="bravo-btn bravo-btn-primary rounded-xl py-2.5">ترحيل فوري</button>
        </form>
      )}

      <SegmentedTabs
        layoutId="acct-tabs"
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { id: 'journals', label: 'دفتر اليومية' },
          { id: 'coa', label: 'دليل الحسابات' },
          { id: 'trial', label: 'ميزان المراجعة' },
          { id: 'pnl', label: 'الأرباح والخسائر (P&L)' },
          { id: 'bs', label: 'الميزانية العمومية' },
          { id: 'cf', label: 'التدفقات النقدية' },
          { id: 'periods', label: 'مراكز التكلفة والفترات' },
        ]}
      />

      {data && tab === 'journals' && (
        <div className="space-y-3">
          {(data.journals || []).map((j) => (
            <div key={j.id} className="bravo-card p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-num font-extrabold text-sm">{j.entry_no}</span>
                  <StatusBadge status={j.status} />
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[10px]">{j.doc_type}</span>
                  <span className="font-bold">{j.description}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-num text-[11px] opacity-65">{String(j.entry_date).slice(0, 10)} · {j.created_by}</span>
                  {j.status === 'posted' && (
                    <button type="button" onClick={() => setRevModal({ id: j.id, entryNo: j.entry_no })} className="bravo-btn rounded-lg border border-amber-500/40 text-amber-300 px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1 no-print">
                      <RotateCcw className="h-3 w-3" /> عكس القيد
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1">
                {(j.lines || []).map((l, i) => (
                  <div key={i} className="flex items-center justify-between px-2 py-1 rounded" style={{ background: i % 2 === 0 ? 'var(--bg-elevated)' : 'transparent' }}>
                    <span><strong className="font-num">{l.account_code}</strong> — {l.account_name_ar}</span>
                    <div className="flex gap-5 font-num">
                      <span className={Number(l.debit) > 0 ? 'text-emerald-400 font-bold w-24 text-end' : 'opacity-30 w-24 text-end'}>مدين: {fmtMoney(l.debit)}</span>
                      <span className={Number(l.credit) > 0 ? 'text-sky-400 font-bold w-24 text-end' : 'opacity-30 w-24 text-end'}>دائن: {fmtMoney(l.credit)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {data && tab === 'coa' && (
        <DataTable
          rows={data.accounts || []}
          columns={[
            { key: 'code', header: 'رقم الحساب', render: (r) => <span className="font-num font-bold">{r.code}</span> },
            { key: 'name', header: 'اسم الحساب', render: (r) => <span className={r.is_group ? 'font-extrabold text-amber-300' : 'ps-3'}>{r.name_ar}</span> },
            { key: 'tp', header: 'التصنيف', render: (r) => <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold">{r.account_type}</span> },
            { key: 'dr', header: 'مدين', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.sum_debit)}</span> },
            { key: 'cr', header: 'دائن', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.sum_credit)}</span> },
          ]}
        />
      )}

      {data && tab === 'trial' && (
        <div className="bravo-table-shell">
          <div className="bravo-table-bar flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold">ميزان المراجعة (Trial Balance)</h3>
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <span className="font-num font-extrabold" style={{ color: 'var(--accent)' }}>
                  {(data.trialBalance.lines || []).length}
                </span>
                <span>حساب</span>
              </span>
            </div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs"
              style={{
                background: data.trialBalance.isBalanced
                  ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                  : 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)',
              }}
            >
              <Icon3D name="toast_success" className="h-3.5 w-3.5" glow={false} />
              {data.trialBalance.isBalanced ? 'متوازن رياضيًا' : 'غير متوازن'}
            </span>
          </div>
          <div className="bravo-table-scroll">
            <table className="bravo-table">
              <thead>
                <tr>
                  <th className="w-28 text-center">رمز الحساب</th>
                  <th className="text-start min-w-[220px]">اسم الحساب</th>
                  <th className="text-end">مجموع مدين</th>
                  <th className="text-end">مجموع دائن</th>
                  <th className="text-end bravo-col-emphasis">الرصيد الختامي</th>
                </tr>
              </thead>
              <tbody>
                {(data.trialBalance.lines || []).map((l) => (
                  <tr key={l.code}>
                    <td className="text-center whitespace-nowrap">
                      <span className="bravo-code-chip" dir="ltr">{l.code}</span>
                    </td>
                    <td className="font-bold">{l.name_ar}</td>
                    <td className="text-end font-num whitespace-nowrap">{fmtMoney(l.total_debit)}</td>
                    <td className="text-end font-num whitespace-nowrap">{fmtMoney(l.total_credit)}</td>
                    <td className="text-end font-num font-extrabold text-amber-400 bravo-col-emphasis whitespace-nowrap">
                      {fmtMoney(l.ending_balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2} className="text-start text-[13.5px]">الإجمالي الكلي</td>
                  <td className="text-end font-num text-emerald-400 whitespace-nowrap">
                    {fmtMoney(data.trialBalance.totalDebit)}
                  </td>
                  <td className="text-end font-num text-sky-400 whitespace-nowrap">
                    {fmtMoney(data.trialBalance.totalCredit)}
                  </td>
                  <td className="text-end bravo-col-emphasis whitespace-nowrap">
                    <span className="text-[11px] font-bold text-emerald-400">
                      {data.trialBalance.isBalanced ? 'الفرق 0.00' : 'راجع القيد'}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {data && tab === 'pnl' && (
        <div className="bravo-card p-6 max-w-2xl space-y-4 text-xs">
          <h3 className="text-base font-extrabold">قائمة الدخل — الأرباح والخسائر (P&amp;L)</h3>
          <div className="space-y-1.5">
            <div className="font-extrabold text-emerald-400">الإيرادات</div>
            {(data.incomeStatement.revenues || []).map((r) => <div key={r.code} className="flex justify-between px-2"><span>{r.code} — {r.name_ar}</span><span className="font-num">{fmtMoney(r.ending_balance)}</span></div>)}
            <div className="flex justify-between font-extrabold border-t pt-1.5" style={{ borderColor: 'var(--border-subtle)' }}><span>إجمالي الإيرادات</span><span className="font-num text-emerald-400">{fmtMoney(data.incomeStatement.totalRevenue)}</span></div>
          </div>
          <div className="space-y-1.5">
            <div className="font-extrabold text-rose-400">التكاليف والمصروفات</div>
            {(data.incomeStatement.expenses || []).map((r) => <div key={r.code} className="flex justify-between px-2"><span>{r.code} — {r.name_ar}</span><span className="font-num">{fmtMoney(r.ending_balance)}</span></div>)}
            <div className="flex justify-between font-extrabold border-t pt-1.5" style={{ borderColor: 'var(--border-subtle)' }}><span>إجمالي التكاليف والمصروفات</span><span className="font-num text-rose-400">{fmtMoney(data.incomeStatement.totalExpenses)}</span></div>
          </div>
          <div className="rounded-xl p-4 flex justify-between text-base font-extrabold" style={{ background: 'var(--bg-elevated)', color: 'var(--accent)' }}>
            <span>صافي الربح (Net Income)</span>
            <span className="font-num">{fmtMoney(data.incomeStatement.netIncome)}</span>
          </div>
        </div>
      )}

      {data && tab === 'bs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="bravo-card p-5 space-y-2">
            <h3 className="text-sm font-extrabold text-emerald-400">الأصول (Assets)</h3>
            {(data.balanceSheet.assets || []).map((a) => <div key={a.code} className="flex justify-between py-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}><span>{a.code} — {a.name_ar}</span><span className="font-num font-bold">{fmtMoney(a.ending_balance)}</span></div>)}
            <div className="flex justify-between pt-2 text-sm font-extrabold"><span>إجمالي الأصول</span><span className="font-num text-emerald-400">{fmtMoney(data.balanceSheet.totalAssets)}</span></div>
          </div>
          <div className="bravo-card p-5 space-y-2">
            <h3 className="text-sm font-extrabold text-sky-400">الالتزامات وحقوق الملكية</h3>
            {(data.balanceSheet.liabilities || []).map((a) => <div key={a.code} className="flex justify-between py-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}><span>{a.code} — {a.name_ar}</span><span className="font-num">{fmtMoney(a.ending_balance)}</span></div>)}
            {(data.balanceSheet.equity || []).map((a) => <div key={a.code} className="flex justify-between py-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}><span>{a.code} — {a.name_ar}</span><span className="font-num">{fmtMoney(a.ending_balance)}</span></div>)}
            <div className="flex justify-between py-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}><span>صافي ربح الفترة الحالي</span><span className="font-num text-amber-400 font-bold">{fmtMoney(data.balanceSheet.currentNetIncome)}</span></div>
            <div className="flex justify-between pt-2 text-sm font-extrabold"><span>إجمالي الالتزامات + الملكية</span><span className="font-num text-sky-400">{fmtMoney(data.balanceSheet.totalLiabilitiesAndEquity)}</span></div>
          </div>
        </div>
      )}

      {data && tab === 'cf' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard label="التدفقات النقدية الداخلة" value={fmtMoney(data.cashFlow.totalInflow)} accent="#10B981" />
          <KpiCard label="التدفقات النقدية الخارجة" value={fmtMoney(data.cashFlow.totalOutflow)} accent="#FB7185" />
          <KpiCard label="صافي الرصيد النقدي والبنكي" value={fmtMoney(data.cashFlow.netCashBalance)} accent="var(--accent)" />
        </div>
      )}

      {data && tab === 'periods' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bravo-card p-4 space-y-3">
            <h4 className="font-extrabold flex items-center gap-1.5"><Icon3D name="layers" className="h-4 w-4" /> مراكز التكلفة الصناعية</h4>
            {(data.costCenters || []).map((cc) => (
              <div key={cc.id} className="rounded-xl border p-3 flex justify-between items-center" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <span className="font-bold"><span className="font-num text-amber-400">{cc.code}</span> — {cc.name_ar}</span>
                <span className="text-[11px] opacity-65">{cc.department}</span>
              </div>
            ))}
          </div>
          <div className="bravo-card p-4 space-y-3">
            <h4 className="font-extrabold flex items-center gap-1.5"><Icon3D name="lock" className="h-4 w-4" /> الفترات المالية والإقفال</h4>
            {(data.fiscalPeriods || []).map((p) => (
              <div key={p.id} className="rounded-xl border p-3 flex items-center justify-between" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="font-bold">{p.name} ({p.code})</div>
                  <div className="font-num text-[11px] opacity-60">{String(p.start_date).slice(0, 10)} → {String(p.end_date).slice(0, 10)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={p.status} />
                  <button type="button" onClick={() => void togglePeriod(p.id, p.status === 'open')} className="bravo-btn rounded-lg border px-2.5 py-1 font-bold inline-flex items-center gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
                    {p.status === 'open' ? <><Icon3D name="lock" className="h-3.5 w-3.5" glow={false} /> إقفال</> : <><Icon3D name="unlock" className="h-3.5 w-3.5" glow={false} /> فتح</>}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={jOpen} onClose={() => setJOpen(false)} title="إنشاء وترحيل قيد يومية مزدوج">
        <form onSubmit={postJournal} className="space-y-3 text-xs">
          <div><label className="font-bold block mb-1">البيان</label><input required value={jForm.description} onChange={(e) => setJForm({ ...jForm, description: e.target.value })} className="bravo-input w-full px-3 py-2" placeholder="سداد فاتورة كهرباء / تحويل خزينة..." /></div>
          {jForm.lines.map((l, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <select value={l.accountCode} onChange={(e) => { const a = [...jForm.lines]; a[i].accountCode = e.target.value; setJForm({ ...jForm, lines: a }); }} className="bravo-input col-span-6 px-2 py-1.5">
                {leafAccounts.map((ac) => <option key={ac.code} value={ac.code}>{ac.code} — {ac.name_ar}</option>)}
              </select>
              <input type="number" step="0.01" value={l.debit} onChange={(e) => { const a = [...jForm.lines]; a[i].debit = e.target.value; setJForm({ ...jForm, lines: a }); }} placeholder="مدين" className="bravo-input font-num col-span-3 px-2 py-1.5 text-end" />
              <input type="number" step="0.01" value={l.credit} onChange={(e) => { const a = [...jForm.lines]; a[i].credit = e.target.value; setJForm({ ...jForm, lines: a }); }} placeholder="دائن" className="bravo-input font-num col-span-3 px-2 py-1.5 text-end" />
            </div>
          ))}
          <div className="flex justify-between items-center pt-1">
            <button type="button" onClick={() => setJForm({ ...jForm, lines: [...jForm.lines, { accountCode: '1110', debit: '0', credit: '0' }] })} className="text-sky-400 font-bold">+ سطر</button>
            <span className={`font-num font-extrabold ${Math.abs(totalDr - totalCr) < 0.001 && totalDr > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              مدين: {fmtMoney(totalDr)} | دائن: {fmtMoney(totalCr)}
            </span>
          </div>
          <div className="flex justify-end"><button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">ترحيل القيد</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(revModal)} onClose={() => setRevModal(null)} title={`عكس القيد المرحّل ${revModal?.entryNo}`} maxWidth="max-w-md">
        <form onSubmit={reverseEntry} className="space-y-3 text-xs">
          <p style={{ color: 'var(--text-muted)' }}>وفق قواعد النزاهة المحاسبية، لا يُعدَّل القيد المرحّل مباشرة؛ سيتم توليد قيد عكسي موثق بسجل التدقيق.</p>
          <input required value={revReason} onChange={(e) => setRevReason(e.target.value)} className="bravo-input w-full px-3 py-2" />
          <div className="flex justify-end"><button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">تأكيد العكس</button></div>
        </form>
      </Modal>
    </div>
  );
}
