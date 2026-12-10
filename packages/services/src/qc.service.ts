import { generateUuid } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, DomainError, makeDocNumber, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { buildPaginationMeta, normalizePagination, type PaginationInput } from './pagination';

export interface QcParameter {
  name: string;
  spec: string;
  actual: string;
  passed: boolean;
}

export async function listQcInspectionsPaged(
  ctx: AuthContext,
  options?: { department?: string } & PaginationInput,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'qc', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = options?.department && options.department !== 'all' ? options.department : null;
  const pg = normalizePagination(options, { limit: 100, maxLimit: 500 });
  const depParams = dep ? [dep] : [];

  const [countRows, rows] = await Promise.all([
    conn.queryRaw<{ c: string }>(
      `SELECT COUNT(*)::text AS c
       FROM public.qc_inspections q
       LEFT JOIN public.items i ON i.id = q.item_id
       LEFT JOIN public.manufacturing_orders mo ON mo.id = q.mo_id
       LEFT JOIN public.formulations f ON f.id = q.formulation_id
       ${dep ? 'WHERE COALESCE(q.department, i.department, mo.department, f.department) = $1' : ''}`,
      depParams
    ),
    conn.queryRaw<{
      id: string; inspection_no: string; inspection_type: string; mo_id: string | null; batch_id: string | null;
      item_id: string | null; formulation_id: string | null; lot_number: string; status: string;
      parameters_json: string; inspector_name: string; approved_by: string | null; decided_at: string | null;
      quarantined_batch: boolean; notes: string; created_at: string;
      item_code: string | null; item_name_ar: string | null; mo_no: string | null; formula_name_ar: string | null; batch_status: string | null;
      department: string | null;
    }>(
      `SELECT q.*,
         i.code AS item_code, i.name_ar AS item_name_ar,
         mo.order_no AS mo_no,
         f.name_ar AS formula_name_ar,
         b.status AS batch_status,
         COALESCE(q.department, i.department, mo.department, f.department) AS department
       FROM public.qc_inspections q
       LEFT JOIN public.items i ON i.id = q.item_id
       LEFT JOIN public.manufacturing_orders mo ON mo.id = q.mo_id
       LEFT JOIN public.formulations f ON f.id = q.formulation_id
       LEFT JOIN public.stock_batches b ON b.id = q.batch_id
       ${dep ? 'WHERE COALESCE(q.department, i.department, mo.department, f.department) = $1' : ''}
       ORDER BY q.created_at DESC
       LIMIT $${dep ? 2 : 1} OFFSET $${dep ? 3 : 2}`,
      dep ? [dep, pg.limit, pg.offset] : [pg.limit, pg.offset]
    ),
  ]);

  return {
    inspections: rows.map((r) => ({ ...r, parameters: JSON.parse(r.parameters_json || '[]') as QcParameter[] })),
    pagination: buildPaginationMeta(Number(countRows[0]?.c ?? 0), pg.page, pg.limit),
  };
}

export async function listQcInspections(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string
) {
  const res = await listQcInspectionsPaged(ctx, { department, page: 1, limit: 500 }, manager);
  return res.inspections;
}

export async function createQcInspection(
  ctx: AuthContext,
  input: {
    inspectionType: 'incoming' | 'in_process' | 'final';
    moId?: string | null;
    batchId?: string | null;
    itemId?: string | null;
    formulationId?: string | null;
    lotNumber?: string;
    parameters: QcParameter[];
    notes?: string;
    department?: string;
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'qc', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  let dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department);
  let lot = input.lotNumber || '';
  let itemId = input.itemId ?? null;
  if (input.batchId) {
    const b = await conn.queryRaw<{ lot_number: string; item_id: string; department: string }>(
      `SELECT b.lot_number, b.item_id, i.department FROM public.stock_batches b JOIN public.items i ON i.id = b.item_id WHERE b.id = $1`,
      [input.batchId]
    );
    if (!b[0]) throw new DomainError('NOT_FOUND', 'Batch not found', 404);
    if (!dep) dep = normalizeDepartment(b[0].department);
    assertSameDepartment(b[0].department, dep, 'التشغيلة / الباتش');
    lot = lot || b[0].lot_number;
    itemId = itemId || b[0].item_id;
  }
  if (itemId) {
    const iRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.items WHERE id = $1', [itemId]);
    if (!iRow[0]) throw new DomainError('NOT_FOUND', 'Item not found', 404);
    if (!dep) dep = normalizeDepartment(iRow[0].department);
    assertSameDepartment(iRow[0].department, dep, 'الصنف');
  }
  if (input.moId) {
    const mRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.manufacturing_orders WHERE id = $1', [input.moId]);
    if (!mRow[0]) throw new DomainError('NOT_FOUND', 'Manufacturing order not found', 404);
    if (!dep) dep = normalizeDepartment(mRow[0].department);
    assertSameDepartment(mRow[0].department, dep, 'أمر التصنيع');
  }
  if (input.formulationId) {
    const fRow = await conn.queryRaw<{ department: string }>('SELECT department FROM public.formulations WHERE id = $1', [input.formulationId]);
    if (!fRow[0]) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
    if (!dep) dep = normalizeDepartment(fRow[0].department);
    assertSameDepartment(fRow[0].department, dep, 'التركيبة');
  }
  const finalDept = dep ?? 'detergents';
  const id = generateUuid();
  const no = makeDocNumber('QC');
  await conn.queryRaw(
    `INSERT INTO public.qc_inspections (id, inspection_no, department, inspection_type, mo_id, batch_id, item_id, formulation_id, lot_number, status, parameters_json, inspector_name, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10,$11,$12)`,
    [id, no, finalDept, input.inspectionType, input.moId ?? null, input.batchId ?? null, itemId, input.formulationId ?? null, lot, JSON.stringify(input.parameters), ctx.fullName, input.notes ?? '']
  );
  await recordAudit(conn, ctx, { action: 'QC_INSPECTION_CREATED', module: 'qc', entityType: 'qc_inspection', entityId: id, after: { inspectionNo: no, department: finalDept, type: input.inspectionType } });
  return { id, inspectionNo: no, department: finalDept };
}

/**
 * Approves or Rejects a QC Inspection.
 * CRITICAL RULE (Section 14): Rejecting a batch AUTOMATICALLY quarantines it (`status = 'quarantined'`),
 * removing it from FIFO/FEFO allocation immediately!
 */
export async function decideQcInspection(
  ctx: AuthContext,
  inspectionId: string,
  input: { decision: 'approved' | 'rejected'; parameters?: QcParameter[]; notes?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'qc', 'approve');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; inspection_no: string; department: string; batch_id: string | null; mo_id: string | null; parameters_json: string }>(
    'SELECT id, inspection_no, department, batch_id, mo_id, parameters_json FROM public.qc_inspections WHERE id = $1',
    [inspectionId]
  );
  const qc = rows[0];
  if (!qc) throw new DomainError('NOT_FOUND', 'QC inspection not found', 404);
  assertSameDepartment(qc.department, departmentScope, 'فحص الجودة');

  const paramsJson = input.parameters ? JSON.stringify(input.parameters) : qc.parameters_json;
  let quarantined = false;

  if (input.decision === 'rejected' && qc.batch_id) {
    await conn.queryRaw(
      `UPDATE public.stock_batches SET status = 'quarantined', notes = CONCAT(notes, ' | عزل جودة: ', $1::text), version = version + 1 WHERE id = $2`,
      [qc.inspection_no, qc.batch_id]
    );
    quarantined = true;
  } else if (input.decision === 'approved' && qc.batch_id) {
    await conn.queryRaw(
      `UPDATE public.stock_batches SET status = CASE WHEN qty_on_hand > 0 THEN 'available' ELSE 'depleted' END, version = version + 1 WHERE id = $1 AND status = 'quarantined'`,
      [qc.batch_id]
    );
  }

  await conn.queryRaw(
    `UPDATE public.qc_inspections
     SET status = $1, parameters_json = $2, approved_by = $3, decided_at = NOW(), quarantined_batch = $4, notes = COALESCE($5, notes)
     WHERE id = $6`,
    [input.decision, paramsJson, ctx.fullName, quarantined, input.notes ?? null, inspectionId]
  );

  await recordAudit(conn, ctx, {
    action: input.decision === 'approved' ? 'QC_APPROVED' : 'QC_REJECTED_QUARANTINED',
    module: 'qc', entityType: 'qc_inspection', entityId: inspectionId,
    after: { decision: input.decision, batchId: qc.batch_id, quarantinedBatch: quarantined },
  });

  return { id: inspectionId, inspectionNo: qc.inspection_no, status: input.decision, quarantinedBatch: quarantined };
}

export async function updateQcInspection(
  ctx: AuthContext,
  inspectionId: string,
  input: { inspectionType?: string; lotNumber?: string; status?: string; inspectorName?: string; notes?: string; parameters?: QcParameter[] },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'qc', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.qc_inspections WHERE id = $1', [inspectionId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'QC inspection not found', 404);
  assertSameDepartment(String(ex.department ?? ''), departmentScope, 'فحص الجودة');

  await conn.queryRaw(
    `UPDATE public.qc_inspections
     SET inspection_type = $1, lot_number = $2, status = $3, inspector_name = $4, notes = $5, parameters_json = $6
     WHERE id = $7`,
    [
      input.inspectionType?.trim() || ex.inspection_type,
      input.lotNumber !== undefined ? input.lotNumber.trim() : ex.lot_number,
      input.status?.trim() || ex.status,
      input.inspectorName !== undefined ? input.inspectorName.trim() : ex.inspector_name,
      input.notes !== undefined ? input.notes : ex.notes,
      input.parameters !== undefined ? JSON.stringify(input.parameters) : ex.parameters_json,
      inspectionId,
    ]
  );
  await recordAudit(conn, ctx, { action: 'QC_UPDATED', module: 'qc', entityType: 'qc_inspection', entityId: inspectionId });
  return (await conn.queryRaw('SELECT * FROM public.qc_inspections WHERE id = $1', [inspectionId]))[0];
}

export async function deleteQcInspection(
  ctx: AuthContext,
  inspectionId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'qc', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; inspection_no: string; department: string }>(
    'SELECT id, inspection_no, department FROM public.qc_inspections WHERE id = $1',
    [inspectionId]
  );
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'QC inspection not found', 404);
  assertSameDepartment(rows[0].department, departmentScope, 'فحص الجودة');

  await conn.queryRaw('DELETE FROM public.qc_inspections WHERE id = $1', [inspectionId]);
  await recordAudit(conn, ctx, { action: 'QC_DELETED', module: 'qc', entityType: 'qc_inspection', entityId: inspectionId, before: { inspectionNo: rows[0].inspection_no } });
  return { deleted: true, id: inspectionId };
}
