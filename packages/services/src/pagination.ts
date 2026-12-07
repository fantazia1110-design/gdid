/**
 * Shared server-side pagination & safe SQL search utilities designed for
 * million-row ERP tables (supports both page/limit offset and O(1) keyset cursors).
 */

export interface PaginationInput {
  page?: number | string | null;
  limit?: number | string | null;
  search?: string | null;
  cursor?: string | null;
}

export interface NormalizedPagination {
  page: number;
  limit: number;
  offset: number;
  search: string;
  cursor: string | null;
  /** True when caller explicitly supplied page, limit, or cursor */
  explicit: boolean;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
  hasPrev: boolean;
  nextCursor?: string | null;
}

export function normalizePagination(
  input?: PaginationInput,
  defaults?: { limit?: number; maxLimit?: number }
): NormalizedPagination {
  const defaultLimit = defaults?.limit ?? 100;
  const maxLimit = defaults?.maxLimit ?? 500;

  const rawPage = input?.page;
  const rawLimit = input?.limit;
  const explicit =
    (rawPage !== undefined && rawPage !== null && String(rawPage).trim() !== '') ||
    (rawLimit !== undefined && rawLimit !== null && String(rawLimit).trim() !== '') ||
    Boolean(input?.cursor && String(input.cursor).trim() !== '');

  const parsedPage = rawPage !== undefined && rawPage !== null ? Number.parseInt(String(rawPage), 10) : 1;
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.min(parsedPage, 1_000_000) : 1;

  const parsedLimit = rawLimit !== undefined && rawLimit !== null ? Number.parseInt(String(rawLimit), 10) : defaultLimit;
  const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(parsedLimit, maxLimit) : defaultLimit;

  const search = typeof input?.search === 'string' ? input.search.trim().slice(0, 120) : '';
  const cursor = typeof input?.cursor === 'string' && input.cursor.trim() ? input.cursor.trim().slice(0, 160) : null;

  return {
    page,
    limit,
    offset: (page - 1) * limit,
    search,
    cursor,
    explicit,
  };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number,
  nextCursor?: string | null
): PaginationMeta {
  const safeTotal = Math.max(0, Math.floor(total));
  const totalPages = Math.max(1, Math.ceil(safeTotal / Math.max(1, limit)));
  return {
    page,
    limit,
    total: safeTotal,
    totalPages,
    hasMore: page * limit < safeTotal || Boolean(nextCursor),
    hasPrev: page > 1,
    ...(nextCursor !== undefined ? { nextCursor } : {}),
  };
}

/**
 * Escapes `%`, `_`, and `\` for parameterized `ILIKE $n ESCAPE '\'` queries.
 */
export function toSafeLikePattern(raw: string): string {
  const escaped = raw.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
  return `%${escaped}%`;
}
