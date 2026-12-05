import { NextResponse } from 'next/server';
import { createCourseOrBook, enrollCourseBuyer, listCoursesAndBooks } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  return NextResponse.json(await listCoursesAndBooks(ctx));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'enroll') {
    return NextResponse.json(await enrollCourseBuyer(ctx, body), { status: 201 });
  }
  return NextResponse.json(await createCourseOrBook(ctx, body), { status: 201 });
});
