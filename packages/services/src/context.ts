import {
  assertPermission,
  generateUuid,
  type ModuleCode,
  type PermissionAction,
  type PermissionMatrix,
} from '@bravo/core';
import type { MultiTenantDbManager, TenantConnection } from '@bravo/db';
import { getDbManager, assertTenantIsolation } from '@bravo/db';

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  roleCode: string;
  isSuperAdmin: boolean;
  tenantSlug: string;
  tenantId: string;
  deviceId: string;
  customPermissions?: PermissionMatrix | null;
}

export class DomainError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;
  constructor(code: string, message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function requirePerm(ctx: AuthContext, module: ModuleCode, action: PermissionAction): void {
  if (ctx.isSuperAdmin) return;
  assertPermission(ctx.roleCode, module, action, ctx.customPermissions);
}

export async function openVerifiedTenant(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  requestedSlug?: string
): Promise<TenantConnection> {
  const targetSlug = requestedSlug ?? ctx.tenantSlug;
  if (!ctx.isSuperAdmin && targetSlug !== ctx.tenantSlug) {
    throw new DomainError(
      'TENANT_ISOLATION_VIOLATION',
      `Access denied: session for tenant '${ctx.tenantSlug}' cannot access tenant '${targetSlug}'.`,
      403
    );
  }
  const conn = await manager.getTenant(targetSlug);
  assertTenantIsolation(conn, targetSlug);
  return conn;
}

export async function recordAudit(
  conn: TenantConnection,
  ctx: Pick<AuthContext, 'userId' | 'email' | 'deviceId'>,
  entry: {
    action: string;
    module: ModuleCode | string;
    entityType: string;
    entityId: string;
    before?: unknown;
    after?: unknown;
  }
): Promise<void> {
  await conn.queryRaw(
    `INSERT INTO public.audit_logs (id, user_id, user_email, action, module, entity_type, entity_id, before_json, after_json, device_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      generateUuid(),
      ctx.userId,
      ctx.email,
      entry.action,
      entry.module,
      entry.entityType,
      entry.entityId,
      entry.before !== undefined ? JSON.stringify(entry.before) : null,
      entry.after !== undefined ? JSON.stringify(entry.after) : null,
      ctx.deviceId || 'server',
    ]
  );
}

export type IsolatedDepartment = 'detergents' | 'cosmetics' | 'perfumes';
const VALID_ISOLATED_DEPTS = new Set<string>(['detergents', 'cosmetics', 'perfumes']);

export function normalizeDepartment(dep?: string | null): IsolatedDepartment | null {
  if (!dep) return null;
  const cleaned = dep.trim().toLowerCase();
  if (cleaned === 'all' || cleaned === '') return null;
  return VALID_ISOLATED_DEPTS.has(cleaned) ? (cleaned as IsolatedDepartment) : null;
}

export function deptToCostCenter(dep?: string | null): string | null {
  const d = normalizeDepartment(dep);
  if (d === 'detergents') return 'CC-DET';
  if (d === 'cosmetics') return 'CC-COS';
  if (d === 'perfumes') return 'CC-PER';
  return null;
}

export function deptToRevenueAccount(dep?: string | null): string {
  const d = normalizeDepartment(dep);
  if (d === 'detergents') return '4110';
  if (d === 'cosmetics') return '4120';
  if (d === 'perfumes') return '4130';
  return '4100';
}

export function assertSameDepartment(
  actual: string | null | undefined,
  expected: string | null | undefined,
  entityLabel = 'السجل'
): void {
  const exp = normalizeDepartment(expected);
  if (!exp) return;
  const act = (actual || '').trim().toLowerCase();
  if (act !== exp) {
    throw new DomainError(
      'DEPARTMENT_ISOLATION_VIOLATION',
      `ممنوع التداخل بين الأقسام: ${entityLabel} ينتمي إلى قسم (${act || 'غير محدد'}) ولا يمكن الوصول إليه أو ربطه من داخل قسم (${exp}).`,
      403
    );
  }
}

export function makeDocNumber(prefix: string): string {
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const rnd = Math.floor(1000 + Math.random() * 9000);
  const ts = String(Date.now()).slice(-3);
  return `${prefix}-${ym}-${rnd}${ts}`;
}
