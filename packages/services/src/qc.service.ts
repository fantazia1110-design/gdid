import { generateUuid } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { DomainError, makeDocNumber, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';

export interface QcParameter {
  name: string;
  spec: string;
  actual: string;
  passed: boolean;
}

export async function listQcInspections(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string
) {
  requirePerm(ctx, 'qc', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = department && department !== 'all' ? department : null;
  const rows = await conn.queryRaw<{
    id: string; inspection_no: string; inspection_type: string; mo_id: string | null; batch_id: string | null;
    item_id: string | null; formulation_id: string | null; lot_number: string; status: string;
    parameters_json: string; inspector_name: string; approved_by: string | null; decided_at: string | null;
    quarantined_batch: boolean; notes: string; created_at: string;
    item_code: string | null; item_name_ar: string | null; mo_no: string | null; formula_name_ar: string | null; batch_status: string | null;
    department: string | null;
  }>(`
    SELECT q.*,
      i.code AS item_code, i.name_ar AS item_name_ar,
      mo.order_no AS mo_no,
      f.name_ar AS formula_name_ar,
      b.status AS batch_status,
      COALESCE(i.department, mo.department, f.department) AS department
    FROM public.qc_inspections q
    LEFT JOIN public.items i ON i.id = q.item_id
    LEFT JOIN public.manufacturing_orders mo ON mo.id = q.mo_id
    LEFT JOIN public.formulations f ON f.id = q.formulation_id
    LEFT JOIN public.stock_batches b ON b.id = q.batch_id
    ${dep ? 'WHERE COALESCE(i.department, mo.department, f.department) = $1' : ''}
    ORDER BY q.created_at DESC
  `, dep ? [dep] : []);
  return rows.map((r) => ({ ...r, parameters: JSON.parse(r.parameters_json || '[]') as QcParameter[] }));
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
  },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'qc', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  let lot = input.lotNumber || '';
  let itemId = input.itemId ?? null;
  if (input.batchId && (!lot || !itemId)) {
    const b = await conn.queryRaw<{ lot_number: string; item_id: string }>('SELECT lot_number, item_id FROM public.stock_batches WHERE id = $1', [input.batchId]);
    if (b[0]) {
      lot = lot || b[0].lot_number;
      itemId = itemId || b[0].item_id;
    }
  }
  const id = generateUuid();
  const no = makeDocNumber('QC');
  await conn.queryRaw(
    `INSERT INTO public.qc_inspections (id, inspection_no, inspection_type, mo_id, batch_id, item_id, formulation_id, lot_number, status, parameters_json, inspector_name, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9,$10,$11)`,
    [id, no, input.inspectionType, input.moId ?? null, input.batchId ?? null, itemId, input.formulationId ?? null, lot, JSON.stringify(input.parameters), ctx.fullName, input.notes ?? '']
  );
  await recordAudit(conn, ctx, { action: 'QC_INSPECTION_CREATED', module: 'qc', entityType: 'qc_inspection', entityId: id, after: { inspectionNo: no, type: input.inspectionType } });
  return { id, inspectionNo: no };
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
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'qc', 'approve');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; inspection_no: string; batch_id: string | null; mo_id: string | null; parameters_json: string }>(
    'SELECT id, inspection_no, batch_id, mo_id, parameters_json FROM public.qc_inspections WHERE id = $1',
    [inspectionId]
  );
  const qc = rows[0];
  if (!qc) throw new DomainError('NOT_FOUND', 'QC inspection not found', 404);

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
