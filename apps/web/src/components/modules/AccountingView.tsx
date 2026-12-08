'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { buildAccountingPackBundle, buildJournalVoucherBundle, deptLabel } from '@/lib/document-templates';
import { getCurrencyShortLabel } from '@/lib/currency-meta';
import {
  BravoSelect,
  ConfirmDeleteModal,
  DataTable,
  KpiCard,
  Modal,
  QuickEditModal,
  RowActionButtons,
  SectionHeader,
  SegmentedTabs,
  ServerPaginationBar,
  StatusBadge,
  type ServerPaginationMeta,
} from '../ui';

interface AcctBalance {
  code: string; name_ar: string; name_en: string; account_type: string;
  normal_balance: string; total_debit: string; total_credit: string; ending_balance: string;
}

export function AccountingView() {
  const { apiFetch, downloadExport, openPrintPreview, user, activeWorld, locale, fmtMoney, fmtMoneyText, fmtNum, activeCurrency, currencyDisplayLocale, toast, tenantSwitchCounter } = useApp();
  const activeCurrSym = getCurrencyShortLabel(activeCurrency, currencyDisplayLocale);
  const [tab, setTab] = useState<'journals' | 'coa' | 'trial' | 'pnl' | 'bs' | 'cf' | 'periods'>('journals');
  const [mode, setMode] = useState<'full' | 'simplified'>('full');
  const [jPage, setJPage] = useState(1);
  const [jLimit, setJLimit] = useState(50);
  const [jSearchInput, setJSearchInput] = useState('');
  const [jDebouncedSearch, setJDebouncedSearch] = useState('');
  const [data, setData] = useState<{
    accounts: { id: string; code: string; name_ar: string; account_type: string; parent_code: string | null; is_group: boolean; sum_debit: string; sum_credit: string }[];
    allAccounts: { id: string; code: string; name_ar: string; account_type: string; parent_code: string | null; is_group: boolean }[];
    journals: { id: string; entry_no: string; entry_date: string; description: string; doc_type: string; status: string; total_debit: string; total_credit: string; created_by: string; lines: { account_code: string; account_name_ar: string; debit: string; credit: string }[] }[];
    pagination?: { journals?: ServerPaginationMeta };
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
  const [editTarget, setEditTarget] = useState<{ entity: 'account' | 'journal'; row: Record<string, unknown> } | null>(null);
  const [delTarget, setDelTarget] = useState<{ entity: 'account' | 'journal'; id: string; name: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setJDebouncedSearch(jSearchInput.trim());
      setJPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [jSearchInput]);

  const load = async () => {
    try {
      const sp = new URLSearchParams({ mode, page: String(jPage), limit: String(jLimit) });
      if (jDebouncedSearch) sp.set('q', jDebouncedSearch);
      const res = await apiFetch<typeof data>(`/api/v1/accounting?${sp.toString()}`);
      setData(res);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter, mode, jPage, jLimit, jDebouncedSearch]);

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
        title="المحاسبة والمالية"
        subtitle="القيود، الحسابات والقوائم المالية"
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
            <button
              type="button"
              onClick={() => void downloadExport('accounting', 'xlsx')}
              className="bravo-btn bravo-btn-success rounded-xl px-3.5 py-2 text-xs"
            >
              <Icon3D name="download" className="h-4 w-4" glow={false} /> Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => {
                if (!data) {
                  toast('جاري تحميل القوائم المالية...', 'info');
                  return;
                }
                openPrintPreview(
                  buildAccountingPackBundle(
                    {
                      activeTab: tab,
                      accounts: data.accounts,
                      journals: data.journals,
                      trialBalance: data.trialBalance,
                      incomeStatement: data.incomeStatement,
                      balanceSheet: data.balanceSheet,
                      cashFlow: data.cashFlow,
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
                    }
                  )
                );
              }}
              className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Icon3D name="printer" className="h-4 w-4" /> طباعة / PDF
            </button>
            <button type="button" onClick={() => setJOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Icon3D name="plus" size="sm" glow={false} /> قيد يومية جديد
            </button>
          </>
        }
      />

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <KpiCard index={0} label="إجمالي الإيرادات" value={fmtMoney(data.incomeStatement.totalRevenue)} accent="#10B981" />
          <KpiCard index={1} label="صافي الربح" value={fmtMoney(data.incomeStatement.netIncome)} sub={<><span>المصروفات:</span>{fmtMoney(data.incomeStatement.totalExpenses)}</>} accent="var(--accent)" />
          <KpiCard index={2} label="ميزان المراجعة" value={data.trialBalance.isBalanced ? 'متوازن ✓' : 'غير متوازن'} sub={fmtMoney(data.trialBalance.totalDebit)} accent="#38BDF8" />
          <KpiCard index={3} label="الميزانية العمومية" value={data.balanceSheet.isBalanced ? 'متوازنة ✓' : 'فارق'} sub={<><span>الأصول:</span>{fmtMoney(data.balanceSheet.totalAssets)}</>} accent="#C084FC" />
        </div>
      )}

      {mode === 'simplified' && (
        <form onSubmit={quickExpense} className="bravo-card p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
          <div className="sm:col-span-2"><label className="font-bold block mb-1">تسجيل مصروف سريع (قيد مزدوج تلقائي)</label><input required value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          <div>
            <label className="font-bold block mb-1">بند المصروف</label>
            <BravoSelect value={expForm.accountCode} onChange={(e) => setExpForm({ ...expForm, accountCode: e.target.value })} className="bravo-input w-full px-2.5 py-2">
              <option value="5200">5200 — مصروفات تشغيلية وإدارية</option>
              <option value="5210">5210 — الكهرباء والمياه والطاقة</option>
              <option value="5220">5220 — مصروف الإهلاك</option>
              <option value="5230">5230 — التسويق والشحن</option>
            </BravoSelect>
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
          <div className="bravo-filter-bar flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex items-center gap-2 min-w-[240px] max-w-md flex-1">
              <Icon3D name="search" size="sm" glow={false} className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={jSearchInput}
                onChange={(e) => setJSearchInput(e.target.value)}
                placeholder="بحث برقم القيد أو البيان أو نوع المستند..."
                className="bravo-input w-full h-9 min-h-[2.25rem] ps-9 pe-3 text-xs font-semibold"
              />
              {jSearchInput && (
                <button
                  type="button"
                  onClick={() => setJSearchInput('')}
                  className="bravo-btn bravo-btn-danger rounded-xl px-3 h-9 text-xs whitespace-nowrap"
                >
                  مسح
                </button>
              )}
            </div>
          </div>
          {(data.journals || []).map((j) => (
            <div key={j.id} className="bravo-card p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-num font-extrabold text-sm">{j.entry_no}</span>
                  <StatusBadge status={j.status} />
                  <span
                    className="rounded-md border px-2 py-0.5 text-[10px] font-bold"
                    style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    {j.doc_type}
                  </span>
                  <span className="font-bold">{j.description}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-num text-[11px] opacity-65">{String(j.entry_date).slice(0, 10)} · {j.created_by}</span>
                  <button
                    type="button"
                    onClick={() =>
                      openPrintPreview(
                        buildJournalVoucherBundle(j, {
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
                    title="طباعة سند القيد (PDF / Excel)"
                    className="bravo-btn bravo-btn-ghost rounded-lg px-2 py-1 text-[10.5px] font-bold inline-flex items-center gap-1 no-print"
                  >
                    <Icon3D name="printer" size="xs" glow={false} /> سند قيد
                  </button>
                  {j.status === 'posted' && (
                    <button type="button" onClick={() => setRevModal({ id: j.id, entryNo: j.entry_no })} className="bravo-btn bravo-btn-warning rounded-lg px-2.5 py-1 text-[11px] no-print">
                      <Icon3D name="reset" size="xs" glow={false} /> عكس القيد
                    </button>
                  )}
                  <RowActionButtons
                    size="xs"
                    className="no-print"
                    onEdit={() => setEditTarget({ entity: 'journal', row: j as unknown as Record<string, unknown> })}
                    onDelete={() => setDelTarget({ entity: 'journal', id: j.id, name: `${j.entry_no} — ${j.description}` })}
                  />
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
          {data.pagination?.journals && (
            <ServerPaginationBar
              meta={data.pagination.journals}
              labelAr="قيد محاسبي"
              labelEn="journal entries"
              onPageChange={setJPage}
              onLimitChange={(n) => { setJLimit(n); setJPage(1); }}
            />
          )}
        </div>
      )}

      {data && tab === 'coa' && (
        <DataTable
          rows={data.accounts || []}
          columns={[
            { key: 'code', header: 'رقم الحساب', render: (r) => <span className="font-num font-bold">{r.code}</span> },
            { key: 'name', header: 'اسم الحساب', render: (r) => <span className={r.is_group ? 'font-extrabold text-amber-300' : 'ps-3'}>{r.name_ar}</span> },
            {
              key: 'tp',
              header: 'التصنيف',
              render: (r) => (
                <span
                  className="rounded-md border px-2 py-0.5 text-[10px] font-bold"
                  style={{ background: 'var(--surface-pill)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  {r.account_type}
                </span>
              ),
            },
            { key: 'dr', header: 'مدين', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.sum_debit)}</span> },
            { key: 'cr', header: 'دائن', align: 'end', render: (r) => <span className="font-num">{fmtMoney(r.sum_credit)}</span> },
            {
              key: 'act', header: 'إجراءات', align: 'center',
              render: (r) => (
                <RowActionButtons
                  size="xs"
                  onEdit={() => setEditTarget({ entity: 'account', row: r as unknown as Record<string, unknown> })}
                  onDelete={() => setDelTarget({ entity: 'account', id: r.id, name: `${r.code} — ${r.name_ar}` })}
                />
              ),
            },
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
        <div className="bravo-table-shell max-w-4xl">
          <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold">قائمة الدخل — الأرباح والخسائر (P&amp;L)</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                ملخص الإيرادات والتكاليف والمصروفات وصافي الربح للفترة المالية الجارية
              </p>
            </div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-num text-xs font-extrabold text-white border border-white/20 shadow-sm"
              style={{
                background:
                  Number(data.incomeStatement.netIncome) >= 0
                    ? 'linear-gradient(135deg, #059669, #047857)'
                    : 'linear-gradient(135deg, #e11d48, #9f1239)',
              }}
            >
              صافي الربح: {fmtMoney(data.incomeStatement.netIncome)}
            </span>
          </div>
          <div className="bravo-table-scroll">
            <table className="bravo-table bravo-table-compact">
              <thead>
                <tr>
                  <th className="w-24 text-start">رقم الحساب</th>
                  <th className="text-start">اسم الحساب</th>
                  <th className="w-28 text-center">البند</th>
                  <th className="w-40 text-end bravo-col-emphasis">الرصيد</th>
                </tr>
              </thead>
              <tbody>
                {(data.incomeStatement.revenues || []).map((r) => (
                  <tr key={r.code}>
                    <td><span className="bravo-code-chip" dir="ltr">{r.code}</span></td>
                    <td className="font-bold text-xs">{r.name_ar}</td>
                    <td className="text-center">
                      <span
                        className="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white border border-white/20"
                        style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
                      >
                        إيراد
                      </span>
                    </td>
                    <td className="text-end font-num font-extrabold text-xs text-emerald-400 bravo-col-emphasis">
                      {fmtMoney(r.ending_balance)}
                    </td>
                  </tr>
                ))}
                <tr style={{ background: 'color-mix(in srgb, #10b981 10%, var(--bg-elevated))' }}>
                  <td colSpan={3} className="font-extrabold text-xs">إجمالي الإيرادات</td>
                  <td className="text-end font-num font-extrabold text-sm text-emerald-400 bravo-col-emphasis">
                    {fmtMoney(data.incomeStatement.totalRevenue)}
                  </td>
                </tr>
                {(data.incomeStatement.expenses || []).map((r) => (
                  <tr key={r.code}>
                    <td><span className="bravo-code-chip" dir="ltr">{r.code}</span></td>
                    <td className="font-bold text-xs">{r.name_ar}</td>
                    <td className="text-center">
                      <span
                        className="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white border border-white/20"
                        style={{ background: 'linear-gradient(135deg, #e11d48, #9f1239)' }}
                      >
                        مصروف / تكلفة
                      </span>
                    </td>
                    <td className="text-end font-num font-extrabold text-xs text-rose-400 bravo-col-emphasis">
                      {fmtMoney(r.ending_balance)}
                    </td>
                  </tr>
                ))}
                <tr style={{ background: 'color-mix(in srgb, #f43f5e 10%, var(--bg-elevated))' }}>
                  <td colSpan={3} className="font-extrabold text-xs">إجمالي التكاليف والمصروفات</td>
                  <td className="text-end font-num font-extrabold text-sm text-rose-400 bravo-col-emphasis">
                    {fmtMoney(data.incomeStatement.totalExpenses)}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="text-sm font-extrabold">صافي الربح (Net Income)</td>
                  <td className="text-end font-num text-base font-extrabold bravo-col-emphasis">
                    {fmtMoney(data.incomeStatement.netIncome)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {data && tab === 'bs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="bravo-table-shell">
            <div className="bravo-table-bar flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">الأصول (Assets)</h3>
              <span
                className="inline-flex rounded-full px-2.5 py-0.5 font-num text-[11px] font-extrabold text-white border border-white/20"
                style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
              >
                {fmtMoney(data.balanceSheet.totalAssets)}
              </span>
            </div>
            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="w-24 text-start">الكود</th>
                    <th className="text-start">الحساب</th>
                    <th className="w-36 text-end bravo-col-emphasis">الرصيد</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.balanceSheet.assets || []).map((a) => (
                    <tr key={a.code}>
                      <td><span className="bravo-code-chip" dir="ltr">{a.code}</span></td>
                      <td className="font-bold text-xs">{a.name_ar}</td>
                      <td className="text-end font-num font-extrabold text-xs bravo-col-emphasis">
                        {fmtMoney(a.ending_balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2} className="font-extrabold text-xs">إجمالي الأصول</td>
                    <td className="text-end font-num font-extrabold text-sm text-emerald-400 bravo-col-emphasis">
                      {fmtMoney(data.balanceSheet.totalAssets)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="bravo-table-shell">
            <div className="bravo-table-bar flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">الالتزامات وحقوق الملكية</h3>
              <span
                className="inline-flex rounded-full px-2.5 py-0.5 font-num text-[11px] font-extrabold text-white border border-white/20"
                style={{ background: 'linear-gradient(135deg, #0284c7, #1d4ed8)' }}
              >
                {fmtMoney(data.balanceSheet.totalLiabilitiesAndEquity)}
              </span>
            </div>
            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="w-24 text-start">الكود</th>
                    <th className="text-start">الحساب</th>
                    <th className="w-24 text-center">الفئة</th>
                    <th className="w-36 text-end bravo-col-emphasis">الرصيد</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.balanceSheet.liabilities || []).map((a) => (
                    <tr key={a.code}>
                      <td><span className="bravo-code-chip" dir="ltr">{a.code}</span></td>
                      <td className="font-bold text-xs">{a.name_ar}</td>
                      <td className="text-center">
                        <span
                          className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white border border-white/20"
                          style={{ background: 'linear-gradient(135deg, #d97706, #b45309)' }}
                        >
                          التزام
                        </span>
                      </td>
                      <td className="text-end font-num font-bold text-xs bravo-col-emphasis">
                        {fmtMoney(a.ending_balance)}
                      </td>
                    </tr>
                  ))}
                  {(data.balanceSheet.equity || []).map((a) => (
                    <tr key={a.code}>
                      <td><span className="bravo-code-chip" dir="ltr">{a.code}</span></td>
                      <td className="font-bold text-xs">{a.name_ar}</td>
                      <td className="text-center">
                        <span
                          className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white border border-white/20"
                          style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
                        >
                          ملكية
                        </span>
                      </td>
                      <td className="text-end font-num font-bold text-xs bravo-col-emphasis">
                        {fmtMoney(a.ending_balance)}
                      </td>
                    </tr>
                  ))}
                  <tr style={{ background: 'color-mix(in srgb, #f59e0b 10%, var(--bg-elevated))' }}>
                    <td><span className="bravo-code-chip" dir="ltr">NET</span></td>
                    <td className="font-extrabold text-xs">صافي ربح الفترة الحالي</td>
                    <td className="text-center">
                      <span
                        className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white border border-white/20"
                        style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
                      >
                        أرباح
                      </span>
                    </td>
                    <td className="text-end font-num font-extrabold text-xs text-amber-400 bravo-col-emphasis">
                      {fmtMoney(data.balanceSheet.currentNetIncome)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="font-extrabold text-xs">إجمالي الالتزامات + الملكية</td>
                    <td className="text-end font-num font-extrabold text-sm text-sky-400 bravo-col-emphasis">
                      {fmtMoney(data.balanceSheet.totalLiabilitiesAndEquity)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {data && tab === 'cf' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
          <KpiCard index={0} label="التدفقات النقدية الداخلة" value={fmtMoney(data.cashFlow.totalInflow)} accent="#10B981" />
          <KpiCard index={1} label="التدفقات النقدية الخارجة" value={fmtMoney(data.cashFlow.totalOutflow)} accent="#FB7185" />
          <KpiCard index={2} label="صافي الرصيد النقدي والبنكي" value={fmtMoney(data.cashFlow.netCashBalance)} accent="var(--accent)" />
        </div>
      )}

      {data && tab === 'periods' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="bravo-table-shell">
            <div className="bravo-table-bar flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold flex items-center gap-1.5">
                <Icon3D name="layers" className="h-4 w-4" />
                مراكز التكلفة الصناعية
              </h4>
              <span
                className="inline-flex rounded-full px-2.5 py-0.5 font-num text-[10.5px] font-extrabold text-white border border-white/20"
                style={{ background: 'linear-gradient(135deg, #4f46e5, #3730a3)' }}
              >
                {(data.costCenters || []).length} مركز
              </span>
            </div>
            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="w-24 text-start">الكود</th>
                    <th className="text-start">اسم مركز التكلفة</th>
                    <th className="w-28 text-center">القسم</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.costCenters || []).map((cc) => (
                    <tr key={cc.id}>
                      <td><span className="bravo-code-chip" dir="ltr">{cc.code}</span></td>
                      <td className="font-bold text-xs">{cc.name_ar}</td>
                      <td className="text-center">
                        <span
                          className="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white border border-white/20"
                          style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
                        >
                          {cc.department}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bravo-table-shell">
            <div className="bravo-table-bar flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold flex items-center gap-1.5">
                <Icon3D name="lock" className="h-4 w-4" />
                الفترات المالية والإقفال
              </h4>
              <span
                className="inline-flex rounded-full px-2.5 py-0.5 font-num text-[10.5px] font-extrabold text-white border border-white/20"
                style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
              >
                {(data.fiscalPeriods || []).length} فترة
              </span>
            </div>
            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="text-start">الفترة المالية</th>
                    <th className="text-center">النطاق الزمني</th>
                    <th className="text-center">الحالة</th>
                    <th className="text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.fiscalPeriods || []).map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="font-bold text-xs">{p.name}</div>
                        <span className="bravo-code-chip mt-0.5" dir="ltr">{p.code}</span>
                      </td>
                      <td className="text-center font-num text-[11px] whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                        {String(p.start_date).slice(0, 10)} → {String(p.end_date).slice(0, 10)}
                      </td>
                      <td className="text-center"><StatusBadge status={p.status} /></td>
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() => void togglePeriod(p.id, p.status === 'open')}
                          className="bravo-btn rounded-lg px-2.5 py-1 text-[11px] font-extrabold text-white border border-white/20 inline-flex items-center gap-1 hover:brightness-110"
                          style={{
                            background:
                              p.status === 'open'
                                ? 'linear-gradient(135deg, #d97706, #b45309)'
                                : 'linear-gradient(135deg, #059669, #047857)',
                          }}
                        >
                          {p.status === 'open' ? (
                            <><Icon3D name="lock" className="h-3.5 w-3.5" glow={false} /> إقفال</>
                          ) : (
                            <><Icon3D name="unlock" className="h-3.5 w-3.5" glow={false} /> فتح</>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <Modal open={jOpen} onClose={() => setJOpen(false)} title="إنشاء وترحيل قيد يومية مزدوج" subtitle="يشترط تساوي إجمالي المدين والدائن قبل الترحيل للأستاذ العام" icon={<Icon3D name="accounting" className="h-5 w-5" glow={false} />} maxWidth="max-w-2xl">
        <form onSubmit={postJournal} className="space-y-4 text-xs">
          <div>
            <label className="bravo-field-label"><span>البيان / وصف القيد المحاسبي</span></label>
            <input required value={jForm.description} onChange={(e) => setJForm({ ...jForm, description: e.target.value })} className="bravo-input w-full px-3.5 py-2" placeholder="سداد فاتورة كهرباء / تحويل خزينة..." />
          </div>

          <div className="bravo-table-shell">
            <div className="bravo-table-bar flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-xs">سطور القيد المزدوج (مدين = دائن)</span>
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 font-num text-[10.5px] font-extrabold text-white border border-white/20"
                  style={{
                    background:
                      Math.abs(totalDr - totalCr) < 0.001 && totalDr > 0
                        ? 'linear-gradient(135deg, #059669, #047857)'
                        : 'linear-gradient(135deg, #e11d48, #9f1239)',
                  }}
                >
                  {Math.abs(totalDr - totalCr) < 0.001 && totalDr > 0 ? 'متوازن ✓' : <span className="inline-flex items-center gap-1"><span>فرق:</span>{fmtMoney(Math.abs(totalDr - totalCr))}</span>}
                </span>
                <button
                  type="button"
                  onClick={() => setJForm({ ...jForm, lines: [...jForm.lines, { accountCode: '1110', debit: '0', credit: '0' }] })}
                  className="bravo-btn bravo-btn-secondary rounded-lg px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
                >
                  + سطر
                </button>
              </div>
            </div>
            <div className="bravo-table-scroll">
              <table className="bravo-table bravo-table-compact">
                <thead>
                  <tr>
                    <th className="w-9 text-center">#</th>
                    <th className="text-start min-w-[200px]">الحساب</th>
                    <th className="w-32 text-center">مدين (Dr)</th>
                    <th className="w-32 text-center">دائن (Cr)</th>
                    <th className="w-11 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody>
                  {jForm.lines.map((l, i) => (
                    <tr key={i}>
                      <td className="text-center font-num text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                        {i + 1}
                      </td>
                      <td>
                        <BravoSelect value={l.accountCode} onChange={(e) => { const a = [...jForm.lines]; a[i].accountCode = e.target.value; setJForm({ ...jForm, lines: a }); }} className="bravo-input bravo-input-cell w-full">
                          {leafAccounts.map((ac) => <option key={ac.code} value={ac.code}>{ac.code} — {ac.name_ar}</option>)}
                        </BravoSelect>
                      </td>
                      <td>
                        <div className="bravo-input-group bravo-input-group-sm">
                          <input type="number" step="0.01" value={l.debit} onChange={(e) => { const a = [...jForm.lines]; a[i].debit = e.target.value; setJForm({ ...jForm, lines: a }); }} placeholder="0" className="bravo-input-bare font-num text-end" />
                          <span className="bravo-input-unit"><span className="bravo-curr-chip">{activeCurrSym}</span></span>
                        </div>
                      </td>
                      <td>
                        <div className="bravo-input-group bravo-input-group-sm">
                          <input type="number" step="0.01" value={l.credit} onChange={(e) => { const a = [...jForm.lines]; a[i].credit = e.target.value; setJForm({ ...jForm, lines: a }); }} placeholder="0" className="bravo-input-bare font-num text-end" />
                          <span className="bravo-input-unit"><span className="bravo-curr-chip">{activeCurrSym}</span></span>
                        </div>
                      </td>
                      <td className="text-center">
                        <button
                          type="button"
                          disabled={jForm.lines.length <= 2}
                          onClick={() => jForm.lines.length > 2 && setJForm({ ...jForm, lines: jForm.lines.filter((_, idx) => idx !== i) })}
                          className="bravo-btn inline-flex h-7 px-2 gap-1 items-center justify-center rounded-lg text-white text-[10.5px] font-extrabold border whitespace-nowrap disabled:opacity-40"
                          style={{ background: 'linear-gradient(135deg, #e11d48, #9f1239)', borderColor: '#881337', color: '#ffffff' }}
                        >
                          حذف
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2} className="font-extrabold text-xs">الإجمالي</td>
                    <td className="text-end font-num font-extrabold text-xs">{fmtMoney(totalDr)}</td>
                    <td className="text-end font-num font-extrabold text-xs">{fmtMoney(totalCr)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setJOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">ترحيل القيد</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(revModal)} onClose={() => setRevModal(null)} title={`عكس القيد المرحّل ${revModal?.entryNo}`} subtitle="توليد قيد عكسي موثق وفق معايير النزاهة المحاسبية" icon={<Icon3D name="lock" className="h-5 w-5" glow={false} />} accent="#e11d48" maxWidth="max-w-md">
        <form onSubmit={reverseEntry} className="space-y-3 text-xs">
          <p style={{ color: 'var(--text-muted)' }}>وفق قواعد النزاهة المحاسبية، لا يُعدَّل القيد المرحّل مباشرة؛ سيتم توليد قيد عكسي موثق بسجل التدقيق.</p>
          <input required value={revReason} onChange={(e) => setRevReason(e.target.value)} className="bravo-input w-full px-3 py-2" />
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setRevModal(null)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-danger w-full sm:w-auto rounded-xl px-5 py-2">تأكيد العكس</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={
          editTarget?.entity === 'journal'
            ? `تعديل القيد: ${String(editTarget.row.entry_no || '')}`
            : `تعديل الحساب: ${String(editTarget?.row.code || '')}`
        }
        initialValues={
          editTarget?.entity === 'journal'
            ? {
                entryDate: String(editTarget.row.entry_date || '').slice(0, 10),
                description: String(editTarget.row.description || ''),
              }
            : {
                code: String(editTarget?.row.code || ''),
                nameAr: String(editTarget?.row.name_ar || ''),
                accountType: String(editTarget?.row.account_type || 'expense'),
                parentCode: String(editTarget?.row.parent_code || ''),
              }
        }
        fields={
          editTarget?.entity === 'journal'
            ? [
                { key: 'entryDate', label: 'تاريخ القيد', type: 'date', required: true, fullWidth: true },
                { key: 'description', label: 'البيان / الوصف', type: 'textarea', required: true, fullWidth: true },
              ]
            : [
                { key: 'code', label: 'رقم الحساب', required: true },
                {
                  key: 'accountType', label: 'التصنيف', type: 'select',
                  options: [
                    { value: 'asset', label: 'أصول (asset)' },
                    { value: 'liability', label: 'خصوم (liability)' },
                    { value: 'equity', label: 'حقوق ملكية (equity)' },
                    { value: 'revenue', label: 'إيرادات (revenue)' },
                    { value: 'cogs', label: 'تكلفة مبيعات (cogs)' },
                    { value: 'expense', label: 'مصروفات (expense)' },
                  ],
                },
                { key: 'nameAr', label: 'اسم الحساب بالعربية', required: true, fullWidth: true },
                { key: 'parentCode', label: 'كود الحساب الأب (اختياري)', fullWidth: true },
              ]
        }
        onSave={async (v) => {
          if (!editTarget) return;
          try {
            await apiFetch('/api/v1/accounting', { method: 'PATCH', body: JSON.stringify({ entity: editTarget.entity, id: editTarget.row.id, ...v }) });
            toast('تم حفظ التعديلات المحاسبية بنجاح', 'success');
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
            await apiFetch(`/api/v1/accounting?entity=${delTarget.entity}&id=${encodeURIComponent(delTarget.id)}`, { method: 'DELETE' });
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
