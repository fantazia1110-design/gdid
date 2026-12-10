import {
  add,
  buildReversalLines,
  generateUuid,
  roundMoney,
  sub,
  toDec,
  validateDoubleEntryLines,
  type JournalLineInput,
} from '@bravo/core';
import { getDbManager, type MultiTenantDbManager, type TenantConnection } from '@bravo/db';
import { assertSameDepartment, deptToCostCenter, DomainError, makeDocNumber, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { buildPaginationMeta, normalizePagination, toSafeLikePattern, type PaginationInput } from './pagination';

const DEPT_EXCLUSIVE_REV_ACCOUNTS: Record<string, string> = {
  '4110': 'detergents',
  '4120': 'cosmetics',
  '4130': 'perfumes',
};

export async function postJournalEntryInternal(
  conn: TenantConnection,
  input: {
    entryDate?: string;
    description: string;
    docType?: string;
    docId?: string;
    department?: string | null;
    currencyCode?: string;
    exchangeRate?: string | number;
    lines: JournalLineInput[];
    createdBy: string;
    operationId?: string;
    reversesId?: string | null;
  }
): Promise<{ id: string; entryNo: string; totalDebit: string; totalCredit: string; duplicate?: boolean }> {
  // Idempotency guard for offline/sync replay
  if (input.operationId) {
    const dup = await conn.queryRaw<{ id: string; entry_no: string; total_debit: string; total_credit: string }>(
      'SELECT id, entry_no, total_debit::text, total_credit::text FROM public.journal_entries WHERE operation_id = $1',
      [input.operationId]
    );
    if (dup[0]) {
      return {
        id: dup[0].id,
        entryNo: dup[0].entry_no,
        totalDebit: dup[0].total_debit,
        totalCredit: dup[0].total_credit,
        duplicate: true,
      };
    }
  }

  // Strict Double-Entry balance check via Decimal.js
  const validated = validateDoubleEntryLines(input.lines);

  const entryDate = input.entryDate ? new Date(input.entryDate) : new Date();
  const fpRows = await conn.queryRaw<{ id: string; code: string; status: string }>(
    `SELECT id, code, status FROM public.fiscal_periods
     WHERE start_date <= $1 AND end_date >= $1 LIMIT 1`,
    [entryDate.toISOString()]
  );
  const fp = fpRows[0];
  if (fp && fp.status === 'closed') {
    throw new DomainError(
      'FISCAL_PERIOD_CLOSED',
      `Cannot post journal entry into closed fiscal period '${fp.code}'.`,
      409
    );
  }

  // Verify every referenced account exists and is not a group header
  for (const line of validated.lines) {
    const acc = await conn.queryRaw<{ code: string; is_group: boolean; is_active: boolean }>(
      'SELECT code, is_group, is_active FROM public.accounts WHERE code = $1',
      [line.accountCode]
    );
    if (!acc[0]) {
      throw new DomainError('UNKNOWN_ACCOUNT', `Account code '${line.accountCode}' does not exist in Chart of Accounts.`, 400);
    }
    if (acc[0].is_group) {
      throw new DomainError('GROUP_ACCOUNT_POSTING', `Cannot post directly to summary group account '${line.accountCode}'.`, 400);
    }
    if (!acc[0].is_active) {
      throw new DomainError('INACTIVE_ACCOUNT', `Account '${line.accountCode}' is inactive.`, 400);
    }
  }

  const entryDept = normalizeDepartment(input.department);
  const fallbackCc = deptToCostCenter(entryDept);
  const id = generateUuid();
  const entryNo = makeDocNumber('JE');
  await conn.queryRaw(
    `INSERT INTO public.journal_entries (id, entry_no, department, entry_date, fiscal_period_id, description, doc_type, doc_id, currency_code, exchange_rate, status, is_immutable, reverses_id, total_debit, total_credit, created_by, operation_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'posted',TRUE,$11,$12,$13,$14,$15)`,
    [
      id, entryNo, entryDept, entryDate.toISOString(), fp?.id ?? null,
      input.description.trim(), input.docType || 'manual', input.docId || '',
      input.currencyCode || 'EGP', String(input.exchangeRate ?? '1.000000'),
      input.reversesId ?? null, validated.totalDebit, validated.totalCredit,
      input.createdBy, input.operationId ?? null,
    ]
  );

  for (const line of validated.lines) {
    await conn.queryRaw(
      `INSERT INTO public.journal_lines (id, entry_id, account_code, cost_center_code, partner_id, description, debit, credit)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [generateUuid(), id, line.accountCode, line.costCenterCode || fallbackCc, line.partnerId, line.description, line.debit, line.credit]
    );
  }

  return { id, entryNo, totalDebit: validated.totalDebit, totalCredit: validated.totalCredit };
}

export async function createManualJournal(
  ctx: AuthContext,
  input: { entryDate?: string; description: string; department?: string; currencyCode?: string; exchangeRate?: string | number; lines: JournalLineInput[]; operationId?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'accounting', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department);
  const forcedCc = deptToCostCenter(dep);
  const scopedLines = input.lines.map((l) => {
    if (dep) {
      const ownerDept = DEPT_EXCLUSIVE_REV_ACCOUNTS[l.accountCode];
      if (ownerDept && ownerDept !== dep) {
        assertSameDepartment(ownerDept, dep, `حساب الإيراد (${l.accountCode})`);
      }
    }
    return forcedCc ? { ...l, costCenterCode: forcedCc } : l;
  });
  const res = await postJournalEntryInternal(conn, {
    ...input,
    department: dep,
    lines: scopedLines,
    docType: 'manual',
    createdBy: ctx.fullName,
  });
  await recordAudit(conn, ctx, { action: 'JOURNAL_POSTED', module: 'accounting', entityType: 'journal_entry', entityId: res.id, after: { ...res, department: dep } });
  return res;
}

/**
 * STRICT IMMUTABILITY GUARD: Direct edits or deletions on posted journals are ALWAYS forbidden.
 */
export async function attemptEditPostedJournal(
  ctx: AuthContext,
  entryId: string,
  manager: MultiTenantDbManager = getDbManager()
): Promise<never> {
  requirePerm(ctx, 'accounting', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ entry_no: string; status: string }>('SELECT entry_no, status FROM public.journal_entries WHERE id = $1', [entryId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Journal entry not found', 404);
  throw new DomainError(
    'IMMUTABLE_POSTED_JOURNAL',
    `Posted journal entry '${rows[0].entry_no}' is immutable and cannot be edited or deleted directly. Issue a documented reversal entry instead.`,
    409
  );
}

/**
 * Documented Reversal & Optional Correction Entry for posted journals.
 */
export async function reverseJournalEntry(
  ctx: AuthContext,
  entryId: string,
  reason: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'accounting', 'cancel');
  if (!reason || reason.trim().length < 3) {
    throw new DomainError('REASON_REQUIRED', 'A documented reversal reason is required.');
  }
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{
    id: string; entry_no: string; department: string | null; description: string; status: string; reversed_by_id: string | null; currency_code: string; exchange_rate: string;
  }>('SELECT * FROM public.journal_entries WHERE id = $1', [entryId]);
  const orig = rows[0];
  if (!orig) throw new DomainError('NOT_FOUND', 'Journal entry not found', 404);
  const dep = normalizeDepartment(departmentScope);
  if (dep) {
    assertSameDepartment(orig.department, dep, 'القيد المحاسبي');
  }
  if (orig.status === 'reversed' || orig.reversed_by_id) {
    throw new DomainError('ALREADY_REVERSED', `Journal entry '${orig.entry_no}' was already reversed.`, 409);
  }

  const origLines = await conn.queryRaw<{
    account_code: string; cost_center_code: string | null; partner_id: string | null; description: string; debit: string; credit: string;
  }>('SELECT account_code, cost_center_code, partner_id, description, debit::text, credit::text FROM public.journal_lines WHERE entry_id = $1', [entryId]);

  const revLines = buildReversalLines(
    origLines.map((l) => ({
      accountCode: l.account_code,
      costCenterCode: l.cost_center_code,
      partnerId: l.partner_id,
      description: l.description,
      debit: l.debit,
      credit: l.credit,
    })),
    reason.trim()
  );

  const reversal = await postJournalEntryInternal(conn, {
    description: `قيد عكسي للقيد ${orig.entry_no} — السبب: ${reason.trim()}`,
    docType: 'reversal',
    docId: orig.id,
    department: orig.department,
    currencyCode: orig.currency_code,
    exchangeRate: orig.exchange_rate,
    lines: revLines,
    createdBy: ctx.fullName,
    reversesId: orig.id,
  });

  await conn.queryRaw(
    `UPDATE public.journal_entries SET status = 'reversed', reversed_by_id = $1 WHERE id = $2`,
    [reversal.id, orig.id]
  );

  await recordAudit(conn, ctx, {
    action: 'JOURNAL_REVERSED', module: 'accounting', entityType: 'journal_entry', entityId: orig.id,
    after: { reversedById: reversal.id, reversalEntryNo: reversal.entryNo, reason },
  });
  return { originalEntryNo: orig.entry_no, reversal };
}

export async function createAccount(
  ctx: AuthContext,
  input: { code: string; parentCode?: string | null; nameAr: string; nameEn: string; accountType: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense'; isGroup?: boolean },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'accounting', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const normalBalance = input.accountType === 'asset' || input.accountType === 'expense' ? 'debit' : 'credit';
  let level = 1;
  if (input.parentCode) {
    const p = await conn.queryRaw<{ level: number }>('SELECT level FROM public.accounts WHERE code = $1', [input.parentCode]);
    if (p[0]) level = Number(p[0].level) + 1;
  }
  const id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.accounts (id, code, parent_code, name_ar, name_en, account_type, normal_balance, level, is_group)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id, input.code.trim(), input.parentCode || null, input.nameAr, input.nameEn, input.accountType, normalBalance, level, Boolean(input.isGroup)]
  );
  await recordAudit(conn, ctx, { action: 'ACCOUNT_CREATED', module: 'accounting', entityType: 'account', entityId: id, after: input });
  return { id, code: input.code.trim(), level, normalBalance };
}

const DEPT_COST_CENTER: Record<string, string> = {
  detergents: 'CC-DET',
  cosmetics: 'CC-COS',
  perfumes: 'CC-PER',
};

export async function getAccountingOverview(
  ctx: AuthContext,
  options?: {
    mode?: 'simplified' | 'full';
    accountCode?: string;
    department?: string;
    /** When true (e.g. Executive Dashboard KPIs), skips loading journals, ledger, cost centers & periods. */
    summaryOnly?: boolean;
    ledgerLimit?: number | string | null;
  } & PaginationInput,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'accounting', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(options?.department);
  const cc = dep ? DEPT_COST_CENTER[dep] ?? null : null;

  const [modeSetting, rawAccounts, cashRows] = await Promise.all([
    options?.mode
      ? Promise.resolve([] as { value_json: string }[])
      : conn.queryRaw<{ value_json: string }>(
          `SELECT value_json FROM public.settings WHERE engine = 'permissions_workflow' AND key = 'accountingMode' AND section_scope = 'global'`
        ),
    // Single grouped LEFT JOIN instead of 2 correlated subqueries per account (O(N) vs O(N²))
    conn.queryRaw<{
      id: string; code: string; parent_code: string | null; name_ar: string; name_en: string;
      account_type: string; normal_balance: string; level: number; is_group: boolean;
      is_active: boolean; is_simplified_visible: boolean;
      sum_debit: string; sum_credit: string;
    }>(
      `WITH jl_agg AS (
         SELECT jl.account_code,
                COALESCE(SUM(jl.debit), 0) AS sum_debit,
                COALESCE(SUM(jl.credit), 0) AS sum_credit
         FROM public.journal_lines jl
         JOIN public.journal_entries je ON je.id = jl.entry_id
         ${cc ? 'WHERE jl.cost_center_code = $1' : ''}
         GROUP BY jl.account_code
       )
       SELECT a.*,
              COALESCE(ja.sum_debit, 0)::text AS sum_debit,
              COALESCE(ja.sum_credit, 0)::text AS sum_credit
       FROM public.accounts a
       LEFT JOIN jl_agg ja ON ja.account_code = a.code
       ORDER BY a.code ASC`,
      cc ? [cc] : []
    ),
    conn.queryRaw<{ inflow: string; outflow: string }>(
      `SELECT COALESCE(SUM(debit),0)::text AS inflow, COALESCE(SUM(credit),0)::text AS outflow
       FROM public.journal_lines WHERE account_code IN ('1110','1111','1120') ${cc ? 'AND cost_center_code = $1' : ''}`,
      cc ? [cc] : []
    ),
  ]);

  const activeMode = options?.mode ?? (modeSetting[0] ? JSON.parse(modeSetting[0].value_json) : 'full');

  // Hide sibling departments' dedicated revenue accounts (4110/4120/4130) when scoped to one department
  const accounts = dep
    ? rawAccounts.filter((a) => {
        const owner = DEPT_EXCLUSIVE_REV_ACCOUNTS[a.code];
        return !owner || owner === dep;
      })
    : rawAccounts;

  const trialBalance = accounts
    .filter((a) => !a.is_group && (toDec(a.sum_debit).gt(0) || toDec(a.sum_credit).gt(0)))
    .map((a) => {
      const net = a.normal_balance === 'debit' ? sub(a.sum_debit, a.sum_credit) : sub(a.sum_credit, a.sum_debit);
      return {
        code: a.code,
        name_ar: a.name_ar,
        name_en: a.name_en,
        account_type: a.account_type,
        normal_balance: a.normal_balance,
        total_debit: roundMoney(a.sum_debit, 4),
        total_credit: roundMoney(a.sum_credit, 4),
        ending_balance: roundMoney(net, 4),
      };
    });

  const tbTotalDebit = roundMoney(add(...trialBalance.map((t) => t.total_debit)), 4);
  const tbTotalCredit = roundMoney(add(...trialBalance.map((t) => t.total_credit)), 4);

  // Income Statement (P&L)
  const revenueAccounts = trialBalance.filter((t) => t.account_type === 'revenue');
  const expenseAccounts = trialBalance.filter((t) => t.account_type === 'expense');
  const totalRevenue = add(...revenueAccounts.map((r) => (r.normal_balance === 'credit' ? toDec(r.ending_balance) : toDec(r.ending_balance).neg())));
  const totalExpenses = add(...expenseAccounts.map((e) => toDec(e.ending_balance)));
  const netIncome = sub(totalRevenue, totalExpenses);

  // Balance Sheet (Assets = Liabilities + Equity + Current Period Net Income)
  const assetAccounts = trialBalance.filter((t) => t.account_type === 'asset');
  const liabilityAccounts = trialBalance.filter((t) => t.account_type === 'liability');
  const equityAccounts = trialBalance.filter((t) => t.account_type === 'equity');
  const totalAssets = add(...assetAccounts.map((a) => (a.normal_balance === 'debit' ? toDec(a.ending_balance) : toDec(a.ending_balance).neg())));
  const totalLiabilities = add(...liabilityAccounts.map((l) => toDec(l.ending_balance)));
  const totalEquity = add(...equityAccounts.map((eq) => toDec(eq.ending_balance)), netIncome);

  // Cash Flow summary (accounts 1110, 1111, 1120)
  const cashIn = toDec(cashRows[0]?.inflow ?? 0);
  const cashOut = toDec(cashRows[0]?.outflow ?? 0);

  const ledgerAccount = options?.accountCode || '1110';

  if (options?.summaryOnly) {
    return {
      mode: activeMode,
      accounts: activeMode === 'simplified' ? accounts.filter((a) => a.is_simplified_visible) : accounts,
      allAccounts: accounts,
      costCenters: [],
      fiscalPeriods: [],
      journals: [],
      ledgerAccount,
      ledger: [],
      pagination: {
        journals: buildPaginationMeta(0, 1, 80),
        ledger: { total: 0, limit: 0, truncated: false, openingBalance: '0.0000' },
      },
      trialBalance: {
        lines: trialBalance,
        totalDebit: tbTotalDebit,
        totalCredit: tbTotalCredit,
        isBalanced: tbTotalDebit === tbTotalCredit,
      },
      incomeStatement: {
        revenues: revenueAccounts,
        expenses: expenseAccounts,
        totalRevenue: roundMoney(totalRevenue, 4),
        totalExpenses: roundMoney(totalExpenses, 4),
        netIncome: roundMoney(netIncome, 4),
      },
      balanceSheet: {
        assets: assetAccounts,
        liabilities: liabilityAccounts,
        equity: equityAccounts,
        currentNetIncome: roundMoney(netIncome, 4),
        totalAssets: roundMoney(totalAssets, 4),
        totalLiabilities: roundMoney(totalLiabilities, 4),
        totalEquity: roundMoney(totalEquity, 4),
        totalLiabilitiesAndEquity: roundMoney(add(totalLiabilities, totalEquity), 4),
        isBalanced: roundMoney(totalAssets, 2) === roundMoney(add(totalLiabilities, totalEquity), 2),
      },
      cashFlow: {
        totalInflow: roundMoney(cashIn, 4),
        totalOutflow: roundMoney(cashOut, 4),
        netCashBalance: roundMoney(sub(cashIn, cashOut), 4),
      },
    };
  }

  // Paginated journals with scoped cost-center EXISTS filter (prevents empty pages & full-table scans)
  const jPg = normalizePagination(options, { limit: 80, maxLimit: 500 });
  const jClauses: string[] = [];
  const jParams: unknown[] = [];
  if (cc) {
    jParams.push(cc);
    jClauses.push(`EXISTS (SELECT 1 FROM public.journal_lines jlf WHERE jlf.entry_id = je.id AND jlf.cost_center_code = $${jParams.length})`);
  }
  if (jPg.search) {
    jParams.push(toSafeLikePattern(jPg.search));
    const idx = jParams.length;
    jClauses.push(`(je.entry_no ILIKE $${idx} ESCAPE '\\' OR je.description ILIKE $${idx} ESCAPE '\\' OR COALESCE(je.doc_type, '') ILIKE $${idx} ESCAPE '\\')`);
  }
  const jWhere = jClauses.length > 0 ? `WHERE ${jClauses.join(' AND ')}` : '';

  const rawLedgerLim = options?.ledgerLimit !== undefined && options?.ledgerLimit !== null
    ? Number.parseInt(String(options.ledgerLimit), 10)
    : 250;
  const ledgerLimit = Number.isFinite(rawLedgerLim) && rawLedgerLim >= 1 ? Math.min(rawLedgerLim, 1000) : 250;

  const [jCountRows, journals, ledgerCountRows, ledgerLinesDesc, costCenters, fiscalPeriods] = await Promise.all([
    conn.queryRaw<{ c: string }>(`SELECT COUNT(*)::text AS c FROM public.journal_entries je ${jWhere}`, jParams),
    conn.queryRaw<{ id: string }>(
      `SELECT je.* FROM public.journal_entries je ${jWhere}
       ORDER BY je.entry_date DESC, je.created_at DESC
       LIMIT $${jParams.length + 1} OFFSET $${jParams.length + 2}`,
      [...jParams, jPg.limit, jPg.offset]
    ),
    conn.queryRaw<{ c: string; total_d: string; total_c: string }>(
      `SELECT COUNT(*)::text AS c, COALESCE(SUM(jl.debit), 0)::text AS total_d, COALESCE(SUM(jl.credit), 0)::text AS total_c
       FROM public.journal_lines jl
       WHERE jl.account_code = $1 ${cc ? 'AND jl.cost_center_code = $2' : ''}`,
      cc ? [ledgerAccount, cc] : [ledgerAccount]
    ),
    conn.queryRaw<{
      entry_no: string; entry_date: string; description: string; debit: string; credit: string; cost_center_code: string | null; status: string;
    }>(
      `SELECT je.entry_no, je.entry_date::text, jl.description, jl.debit::text, jl.credit::text, jl.cost_center_code, je.status
       FROM public.journal_lines jl
       JOIN public.journal_entries je ON je.id = jl.entry_id
       WHERE jl.account_code = $1 ${cc ? 'AND jl.cost_center_code = $2' : ''}
       ORDER BY je.entry_date DESC, je.created_at DESC, jl.id DESC
       LIMIT $${cc ? 3 : 2}`,
      cc ? [ledgerAccount, cc, ledgerLimit] : [ledgerAccount, ledgerLimit]
    ),
    conn.queryRaw(
      `SELECT * FROM public.cost_centers ${cc ? 'WHERE code = $1' : ''} ORDER BY code ASC`,
      cc ? [cc] : []
    ),
    conn.queryRaw('SELECT * FROM public.fiscal_periods ORDER BY start_date DESC'),
  ]);

  // Fetch journal lines ONLY for the current page of journal entries (eliminates full-DB OOM)
  const journalIds = journals.map((j) => j.id);
  const journalLinesPage =
    journalIds.length === 0
      ? []
      : await conn.queryRaw<{ entry_id: string; debit: string; credit: string }>(
          `SELECT jl.*, a.name_ar AS account_name_ar, a.name_en AS account_name_en
           FROM public.journal_lines jl
           LEFT JOIN public.accounts a ON a.code = jl.account_code
           WHERE jl.entry_id = ANY($1::text[]) ${cc ? 'AND jl.cost_center_code = $2' : ''}
           ORDER BY jl.id ASC`,
          cc ? [journalIds, cc] : [journalIds]
        );

  const linesByEntry = new Map<string, { entry_id: string; debit: string; credit: string }[]>();
  for (const l of journalLinesPage) {
    const arr = linesByEntry.get(l.entry_id) ?? [];
    arr.push(l);
    linesByEntry.set(l.entry_id, arr);
  }
  const enrichedJournals = journals.map((j) => {
    const lines = linesByEntry.get(j.id) ?? [];
    if (!cc) return { ...j, lines };
    return {
      ...j,
      total_debit: roundMoney(add(...lines.map((l) => l.debit)), 4),
      total_credit: roundMoney(add(...lines.map((l) => l.credit)), 4),
      lines,
    };
  });

  // General Ledger: reverse latest window to chronological ASC & compute exact opening balance for truncated history
  const accInfo = accounts.find((a) => a.code === ledgerAccount);
  const ledgerLines = [...ledgerLinesDesc].reverse();
  const ledgerTotal = Number(ledgerCountRows[0]?.c ?? 0);
  const ledgerTruncated = ledgerTotal > ledgerLines.length;
  const windowDebit = add(...ledgerLines.map((l) => l.debit));
  const windowCredit = add(...ledgerLines.map((l) => l.credit));
  const priorDebit = sub(ledgerCountRows[0]?.total_d ?? 0, windowDebit);
  const priorCredit = sub(ledgerCountRows[0]?.total_c ?? 0, windowCredit);
  const openingBalDec = accInfo?.normal_balance === 'credit'
    ? sub(priorCredit, priorDebit)
    : sub(priorDebit, priorCredit);

  let running = ledgerTruncated ? openingBalDec : toDec(0);
  const ledger = ledgerLines.map((l) => {
    running = accInfo?.normal_balance === 'credit'
      ? add(running, sub(l.credit, l.debit))
      : add(running, sub(l.debit, l.credit));
    return { ...l, running_balance: roundMoney(running, 4) };
  });

  const journalTotal = Number(jCountRows[0]?.c ?? 0);

  return {
    mode: activeMode,
    accounts: activeMode === 'simplified' ? accounts.filter((a) => a.is_simplified_visible) : accounts,
    allAccounts: accounts,
    costCenters,
    fiscalPeriods,
    journals: enrichedJournals,
    ledgerAccount,
    ledger,
    pagination: {
      journals: buildPaginationMeta(journalTotal, jPg.page, jPg.limit),
      ledger: {
        total: ledgerTotal,
        limit: ledgerLimit,
        truncated: ledgerTruncated,
        openingBalance: roundMoney(openingBalDec, 4),
      },
    },
    trialBalance: {
      lines: trialBalance,
      totalDebit: tbTotalDebit,
      totalCredit: tbTotalCredit,
      isBalanced: tbTotalDebit === tbTotalCredit,
    },
    incomeStatement: {
      revenues: revenueAccounts,
      expenses: expenseAccounts,
      totalRevenue: roundMoney(totalRevenue, 4),
      totalExpenses: roundMoney(totalExpenses, 4),
      netIncome: roundMoney(netIncome, 4),
    },
    balanceSheet: {
      assets: assetAccounts,
      liabilities: liabilityAccounts,
      equity: equityAccounts,
      currentNetIncome: roundMoney(netIncome, 4),
      totalAssets: roundMoney(totalAssets, 4),
      totalLiabilities: roundMoney(totalLiabilities, 4),
      totalEquity: roundMoney(totalEquity, 4),
      totalLiabilitiesAndEquity: roundMoney(add(totalLiabilities, totalEquity), 4),
      isBalanced: roundMoney(totalAssets, 2) === roundMoney(add(totalLiabilities, totalEquity), 2),
    },
    cashFlow: {
      totalInflow: roundMoney(cashIn, 4),
      totalOutflow: roundMoney(cashOut, 4),
      netCashBalance: roundMoney(sub(cashIn, cashOut), 4),
    },
  };
}

export async function toggleFiscalPeriod(
  ctx: AuthContext,
  periodId: string,
  close: boolean,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'accounting', 'approve');
  const conn = await openVerifiedTenant(ctx, manager);
  await conn.queryRaw(
    `UPDATE public.fiscal_periods SET status = $1, closed_by = $2, closed_at = $3 WHERE id = $4`,
    [close ? 'closed' : 'open', close ? ctx.fullName : null, close ? new Date().toISOString() : null, periodId]
  );
  await recordAudit(conn, ctx, { action: close ? 'FISCAL_PERIOD_CLOSED' : 'FISCAL_PERIOD_REOPENED', module: 'accounting', entityType: 'fiscal_period', entityId: periodId });
  return { periodId, status: close ? 'closed' : 'open' };
}

export async function updateAccount(
  ctx: AuthContext,
  accountId: string,
  input: { code?: string; nameAr?: string; nameEn?: string; accountType?: string; normalBalance?: string; parentCode?: string | null; isActive?: boolean; isSimplifiedVisible?: boolean },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'accounting', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.accounts WHERE id = $1', [accountId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Account not found', 404);

  const nextCode = input.code?.trim() || String(ex.code);
  if (nextCode !== String(ex.code)) {
    const dup = await conn.queryRaw('SELECT id FROM public.accounts WHERE code = $1 AND id <> $2', [nextCode, accountId]);
    if (dup.length > 0) throw new DomainError('DUPLICATE_CODE', `Account code '${nextCode}' already exists.`, 409);
  }

  await conn.queryRaw(
    `UPDATE public.accounts
     SET code = $1, name_ar = $2, name_en = $3, account_type = $4, normal_balance = $5,
         parent_code = $6, is_active = $7, is_simplified_visible = $8
     WHERE id = $9`,
    [
      nextCode,
      input.nameAr?.trim() || ex.name_ar,
      input.nameEn !== undefined ? input.nameEn.trim() : ex.name_en,
      input.accountType?.trim() || ex.account_type,
      input.normalBalance?.trim() || ex.normal_balance,
      input.parentCode !== undefined ? (input.parentCode || null) : ex.parent_code,
      input.isActive !== undefined ? input.isActive : ex.is_active,
      input.isSimplifiedVisible !== undefined ? input.isSimplifiedVisible : ex.is_simplified_visible,
      accountId,
    ]
  );
  if (nextCode !== String(ex.code)) {
    await conn.queryRaw('UPDATE public.journal_lines SET account_code = $1 WHERE account_code = $2', [nextCode, String(ex.code)]);
  }
  await recordAudit(conn, ctx, { action: 'ACCOUNT_UPDATED', module: 'accounting', entityType: 'account', entityId: accountId, after: { code: nextCode } });
  return (await conn.queryRaw('SELECT * FROM public.accounts WHERE id = $1', [accountId]))[0];
}

export async function deleteAccount(
  ctx: AuthContext,
  accountId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'accounting', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; code: string; name_ar: string }>('SELECT id, code, name_ar FROM public.accounts WHERE id = $1', [accountId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Account not found', 404);
  const used = await conn.queryRaw<{ c: string }>('SELECT COUNT(*)::text AS c FROM public.journal_lines WHERE account_code = $1', [rows[0].code]);
  if (Number(used[0]?.c ?? 0) > 0) {
    throw new DomainError('ACCOUNT_IN_USE', `الحساب (${rows[0].code}) مرتبط بـ ${used[0].c} سطر قيد — احذف القيود المرتبطة أولاً أو عطّل الحساب من التعديل.`, 409);
  }
  await conn.queryRaw('DELETE FROM public.accounts WHERE id = $1', [accountId]);
  await recordAudit(conn, ctx, { action: 'ACCOUNT_DELETED', module: 'accounting', entityType: 'account', entityId: accountId, before: { code: rows[0].code, nameAr: rows[0].name_ar } });
  return { deleted: true, id: accountId };
}

export async function updateJournalEntry(
  ctx: AuthContext,
  entryId: string,
  input: { entryDate?: string; description?: string; lines?: JournalLineInput[] },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'accounting', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.journal_entries WHERE id = $1', [entryId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Journal entry not found', 404);
  if (ex.department && departmentScope) {
    assertSameDepartment(String(ex.department), departmentScope, 'القيد المحاسبي');
  }

  let totalDebit = String(ex.total_debit);
  let totalCredit = String(ex.total_credit);
  if (input.lines && input.lines.length > 0) {
    const check = validateDoubleEntryLines(input.lines);
    if (!check.isBalanced) {
      throw new DomainError('UNBALANCED_JOURNAL', `القيد غير متوازن (المدين ${check.totalDebit} ≠ الدائن ${check.totalCredit}).`, 400);
    }
    totalDebit = check.totalDebit;
    totalCredit = check.totalCredit;
    await conn.queryRaw('DELETE FROM public.journal_lines WHERE entry_id = $1', [entryId]);
    for (const l of input.lines) {
      await conn.queryRaw(
        `INSERT INTO public.journal_lines (id, entry_id, account_code, cost_center_code, partner_id, description, debit, credit)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [generateUuid(), entryId, l.accountCode, l.costCenterCode ?? null, l.partnerId ?? null, l.description ?? '', roundMoney(l.debit, 4), roundMoney(l.credit, 4)]
      );
    }
  }

  await conn.queryRaw(
    `UPDATE public.journal_entries SET entry_date = $1, description = $2, total_debit = $3, total_credit = $4 WHERE id = $5`,
    [
      input.entryDate?.trim() || ex.entry_date,
      input.description !== undefined ? input.description.trim() : ex.description,
      totalDebit,
      totalCredit,
      entryId,
    ]
  );
  await recordAudit(conn, ctx, { action: 'JOURNAL_UPDATED', module: 'accounting', entityType: 'journal_entry', entityId: entryId, after: { entryNo: ex.entry_no, description: input.description ?? ex.description } });
  return (await conn.queryRaw('SELECT * FROM public.journal_entries WHERE id = $1', [entryId]))[0];
}

export async function deleteJournalEntry(
  ctx: AuthContext,
  entryId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'accounting', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; entry_no: string; department: string | null }>('SELECT id, entry_no, department FROM public.journal_entries WHERE id = $1', [entryId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Journal entry not found', 404);
  if (rows[0].department && departmentScope) {
    assertSameDepartment(rows[0].department, departmentScope, 'القيد المحاسبي');
  }
  await conn.queryRaw('UPDATE public.invoices SET journal_entry_id = NULL WHERE journal_entry_id = $1', [entryId]);
  await conn.queryRaw('UPDATE public.payments SET journal_entry_id = NULL WHERE journal_entry_id = $1', [entryId]);
  await conn.queryRaw('UPDATE public.journal_entries SET reversed_by_id = NULL WHERE reversed_by_id = $1', [entryId]);
  await conn.queryRaw('UPDATE public.journal_entries SET reverses_id = NULL WHERE reverses_id = $1', [entryId]);
  await conn.queryRaw('DELETE FROM public.journal_entries WHERE id = $1', [entryId]);
  await recordAudit(conn, ctx, { action: 'JOURNAL_DELETED', module: 'accounting', entityType: 'journal_entry', entityId: entryId, before: { entryNo: rows[0].entry_no } });
  return { deleted: true, id: entryId };
}
