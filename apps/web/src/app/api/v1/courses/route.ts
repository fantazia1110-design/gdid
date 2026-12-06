import { NextResponse } from 'next/server';
import { createCourseOrBook, enrollCourseBuyer, listCoursesAndBooks } from '@bravo/services';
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
