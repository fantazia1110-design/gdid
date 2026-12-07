import { generateUuid, roundMoney } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, deptToCostCenter, DomainError, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { postJournalEntryInternal } from './accounting.service';

export async function listCoursesAndBooks(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string
) {
  requirePerm(ctx, 'courses', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = department && department !== 'all' ? department.toLowerCase() : null;
  const catalog = await conn.queryRaw(`
    SELECT c.*,
      (SELECT COUNT(*)::text FROM public.course_enrollments e WHERE e.course_id = c.id AND e.status = 'active') AS buyers_count,
      COALESCE((SELECT SUM(e.amount_paid) FROM public.course_enrollments e WHERE e.course_id = c.id AND e.status = 'active'), 0)::text AS total_sales
    FROM public.courses c
    ${dep ? 'WHERE LOWER(c.category) = $1' : ''}
    ORDER BY c.created_at DESC
  `, dep ? [dep] : []);
  const enrollments = await conn.queryRaw(`
    SELECT e.*, c.code AS course_code, c.title_ar, c.content_type, c.category
    FROM public.course_enrollments e
    JOIN public.courses c ON c.id = e.course_id
    ${dep ? 'WHERE LOWER(c.category) = $1' : ''}
    ORDER BY e.enrolled_at DESC LIMIT 80
  `, dep ? [dep] : []);
  return { catalog, enrollments };
}

export async function createCourseOrBook(
  ctx: AuthContext,
  input: { code: string; titleAr: string; titleEn: string; contentType: 'course' | 'book' | 'file' | 'video'; category: string; description?: string; price: number | string; currencyCode?: string; coverUrl?: string; resourceUrl?: string; lessonsCount?: number },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'courses', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const category = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.category) ?? 'detergents';
  const id = generateUuid();
  const cover = input.coverUrl || (category === 'perfumes' ? '/images/dept-perfumes.jpg' : category === 'cosmetics' ? '/images/dept-cosmetics.jpg' : '/images/dept-detergents.jpg');
  await conn.queryRaw(
    `INSERT INTO public.courses (id, code, title_ar, title_en, content_type, category, description, price, currency_code, cover_url, resource_url, lessons_count)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [id, input.code.trim().toUpperCase(), input.titleAr, input.titleEn, input.contentType, category, input.description ?? '', roundMoney(input.price, 4), input.currencyCode || 'EGP', cover, input.resourceUrl ?? '', input.lessonsCount ?? 1]
  );
  await recordAudit(conn, ctx, { action: 'COURSE_CREATED', module: 'courses', entityType: 'course', entityId: id, after: { ...input, category } });
  return { id, category };
}

export async function enrollCourseBuyer(
  ctx: AuthContext,
  input: { courseId: string; partnerId?: string | null; buyerName: string; buyerEmail?: string; amountPaid?: number | string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'courses', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const cRows = await conn.queryRaw<{ id: string; code: string; title_ar: string; price: string; category: string }>(
    'SELECT id, code, title_ar, price::text, category FROM public.courses WHERE id = $1',
    [input.courseId]
  );
  if (!cRows[0]) throw new DomainError('NOT_FOUND', 'Course or book not found', 404);
  const courseDept = normalizeDepartment(cRows[0].category);
  const dep = normalizeDepartment(departmentScope);
  if (dep) assertSameDepartment(cRows[0].category, dep, 'الكورس / الكتاب');
  if (input.partnerId) {
    const pRows = await conn.queryRaw<{ department: string }>('SELECT department FROM public.partners WHERE id = $1', [input.partnerId]);
    if (!pRows[0]) throw new DomainError('NOT_FOUND', 'Partner not found', 404);
    assertSameDepartment(pRows[0].department, dep ?? courseDept, 'العميل');
  }

  const amount = roundMoney(input.amountPaid ?? cRows[0].price, 4);
  const id = generateUuid();
  const accessKey = `ACA-${cRows[0].code.slice(0, 4)}-${Date.now().toString().slice(-4)}-${id.slice(0, 4).toUpperCase()}`;

  await conn.queryRaw(
    `INSERT INTO public.course_enrollments (id, course_id, partner_id, buyer_name, buyer_email, amount_paid, access_license_key, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'active')`,
    [id, input.courseId, input.partnerId ?? null, input.buyerName, input.buyerEmail ?? '', amount, accessKey]
  );

  if (Number(amount) > 0) {
    const cc = deptToCostCenter(dep ?? courseDept);
    await postJournalEntryInternal(conn, {
      description: `بيع محتوى رقمي: ${cRows[0].title_ar} — ${input.buyerName}`,
      docType: 'course_sale',
      docId: id,
      department: (dep ?? courseDept) || undefined,
      lines: [
        { accountCode: '1120', costCenterCode: cc, description: `تحصيل ترخيص ${accessKey}`, debit: amount, credit: '0' },
        { accountCode: '4140', costCenterCode: cc, description: 'إيرادات الكورسات والكتب', debit: '0', credit: amount },
      ],
      createdBy: ctx.fullName,
    });
  }
  return { id, accessLicenseKey: accessKey, amountPaid: amount };
}

export async function updateCourseOrBook(
  ctx: AuthContext,
  id: string,
  input: {
    code?: string;
    titleAr?: string;
    titleEn?: string;
    contentType?: string;
    category?: string;
    description?: string;
    price?: string | number;
    currencyCode?: string;
    coverUrl?: string;
    resourceUrl?: string;
    lessonsCount?: number;
    isPublished?: boolean;
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'courses', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.courses WHERE id = $1', [id]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Course or book not found', 404);
  if (ex.category && ['detergents', 'cosmetics', 'perfumes'].includes(String(ex.category))) {
    assertSameDepartment(String(ex.category), departmentScope, 'الدورة / الكتاب');
  }

  await conn.queryRaw(
    `UPDATE public.courses
     SET code = $1, title_ar = $2, title_en = $3, content_type = $4, category = $5,
         description = $6, price = $7, currency_code = $8, cover_url = $9,
         resource_url = $10, lessons_count = $11, is_published = $12
     WHERE id = $13`,
    [
      input.code?.trim() ? input.code.trim().toUpperCase() : ex.code,
      input.titleAr?.trim() || ex.title_ar,
      input.titleEn !== undefined ? input.titleEn.trim() : ex.title_en,
      input.contentType?.trim() || ex.content_type,
      input.category !== undefined ? input.category.trim() : ex.category,
      input.description !== undefined ? input.description : ex.description,
      input.price !== undefined ? roundMoney(input.price, 4) : ex.price,
      input.currencyCode?.trim() || ex.currency_code,
      input.coverUrl !== undefined ? input.coverUrl.trim() : ex.cover_url,
      input.resourceUrl !== undefined ? input.resourceUrl.trim() : ex.resource_url,
      input.lessonsCount !== undefined ? Math.max(0, Number(input.lessonsCount) || 0) : ex.lessons_count,
      input.isPublished !== undefined ? input.isPublished : ex.is_published,
      id,
    ]
  );
  await recordAudit(conn, ctx, { action: 'COURSE_UPDATED', module: 'courses', entityType: 'course', entityId: id, after: { titleAr: input.titleAr ?? ex.title_ar } });
  return (await conn.queryRaw('SELECT * FROM public.courses WHERE id = $1', [id]))[0];
}

export async function deleteCourseOrBook(
  ctx: AuthContext,
  id: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'courses', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; code: string; title_ar: string; category?: string }>('SELECT id, code, title_ar, category FROM public.courses WHERE id = $1', [id]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Course or book not found', 404);
  if (ex.category && ['detergents', 'cosmetics', 'perfumes'].includes(ex.category)) {
    assertSameDepartment(ex.category, departmentScope, 'الدورة / الكتاب');
  }
  await conn.queryRaw('DELETE FROM public.courses WHERE id = $1', [id]);
  await recordAudit(conn, ctx, { action: 'COURSE_DELETED', module: 'courses', entityType: 'course', entityId: id, before: { code: ex.code, titleAr: ex.title_ar } });
  return { deleted: true, id };
}

export async function deleteCourseEnrollment(
  ctx: AuthContext,
  enrollmentId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'courses', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; buyer_name: string }>('SELECT id, buyer_name FROM public.course_enrollments WHERE id = $1', [enrollmentId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Enrollment not found', 404);
  await conn.queryRaw('DELETE FROM public.course_enrollments WHERE id = $1', [enrollmentId]);
  await recordAudit(conn, ctx, { action: 'ENROLLMENT_DELETED', module: 'courses', entityType: 'course_enrollment', entityId: enrollmentId, before: { buyerName: rows[0].buyer_name } });
  return { deleted: true, id: enrollmentId };
}
