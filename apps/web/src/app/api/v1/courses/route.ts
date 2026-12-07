import { NextResponse } from 'next/server';
import {
  createCourseOrBook,
  deleteCourseEnrollment,
  deleteCourseOrBook,
  enrollCourseBuyer,
  listCoursesAndBooks,
  updateCourseOrBook,
} from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  return NextResponse.json(await listCoursesAndBooks(ctx, undefined, department));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  if (body?.action === 'enroll') {
    return NextResponse.json(await enrollCourseBuyer(ctx, body, undefined, scope), { status: 201 });
  }
  if (scope) body.category = scope;
  return NextResponse.json(await createCourseOrBook(ctx, body, undefined, scope), { status: 201 });
});

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  return NextResponse.json(await updateCourseOrBook(ctx, id, body, undefined, scope));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id');
  const entity = sp.get('entity') ?? 'course';
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (entity === 'enrollment') return NextResponse.json(await deleteCourseEnrollment(ctx, id));
  return NextResponse.json(await deleteCourseOrBook(ctx, id, undefined, scope));
});
