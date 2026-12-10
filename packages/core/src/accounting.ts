import { add, eqDec, roundMoney, sub, toDec } from './math';

export interface JournalLineInput {
  accountCode: string;
  costCenterCode?: string | null;
  partnerId?: string | null;
  description?: string;
  debit: string | number;
  credit: string | number;
}

export class AccountingValidationError extends Error {
  public readonly code: string;
  public readonly statusCode = 400;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'AccountingValidationError';
    this.code = code;
  }
}

export interface ValidatedJournalSummary {
  totalDebit: string;
  totalCredit: string;
  difference: string;
  isBalanced: boolean;
  lines: {
    accountCode: string;
    costCenterCode: string | null;
    partnerId: string | null;
    description: string;
    debit: string;
    credit: string;
  }[];
}

/**
 * Enforces strict Double-Entry Accounting invariants using Decimal.js.
 */
export function validateDoubleEntryLines(lines: JournalLineInput[]): ValidatedJournalSummary {
  if (!lines || lines.length < 2) {
    throw new AccountingValidationError(
      'MIN_TWO_LINES',
      'A double-entry journal must contain at least 2 lines.'
    );
  }

  const normalized = lines.map((line, idx) => {
    const debit = toDec(line.debit ?? 0);
    const credit = toDec(line.credit ?? 0);

    if (!line.accountCode || !line.accountCode.trim()) {
      throw new AccountingValidationError('MISSING_ACCOUNT', `Line ${idx + 1} is missing an accountCode.`);
    }
    if (debit.lt(0) || credit.lt(0)) {
      throw new AccountingValidationError(
        'NEGATIVE_AMOUNT',
        `Line ${idx + 1} (${line.accountCode}) cannot have negative debit or credit.`
      );
    }
    if (debit.gt(0) && credit.gt(0)) {
      throw new AccountingValidationError(
        'BOTH_SIDES_POPULATED',
        `Line ${idx + 1} (${line.accountCode}) cannot have both debit and credit > 0.`
      );
    }
    if (debit.isZero() && credit.isZero()) {
      throw new AccountingValidationError(
        'ZERO_LINE',
        `Line ${idx + 1} (${line.accountCode}) cannot be zero on both sides.`
      );
    }

    return {
      accountCode: line.accountCode.trim(),
      costCenterCode: line.costCenterCode ?? null,
      partnerId: line.partnerId ?? null,
      description: line.description ?? '',
      debit: roundMoney(debit, 4),
      credit: roundMoney(credit, 4),
    };
  });

  const totalDebit = add(...normalized.map((l) => l.debit));
  const totalCredit = add(...normalized.map((l) => l.credit));
  const diff = sub(totalDebit, totalCredit);
  const balanced = eqDec(totalDebit, totalCredit, '0.0001');

  if (!balanced) {
    throw new AccountingValidationError(
      'UNBALANCED_JOURNAL',
      `Journal entry is unbalanced: total debit (${roundMoney(totalDebit, 4)}) != total credit (${roundMoney(totalCredit, 4)}), difference = ${roundMoney(diff, 4)}.`
    );
  }

  return {
    totalDebit: roundMoney(totalDebit, 4),
    totalCredit: roundMoney(totalCredit, 4),
    difference: roundMoney(diff, 4),
    isBalanced: true,
    lines: normalized,
  };
}

/**
 * Generates exact mirror-reversed journal lines for documented correction of a posted entry.
 */
export function buildReversalLines(lines: JournalLineInput[], reason: string): JournalLineInput[] {
  return lines.map((line) => ({
    accountCode: line.accountCode,
    costCenterCode: line.costCenterCode ?? null,
    partnerId: line.partnerId ?? null,
    description: `[REVERSAL: ${reason}] ${line.description ?? ''}`.trim(),
    debit: roundMoney(line.credit, 4),
    credit: roundMoney(line.debit, 4),
  }));
}
