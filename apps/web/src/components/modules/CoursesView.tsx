'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { getCurrencyShortLabel } from '@/lib/currency-meta';
import { ConfirmDeleteModal, DataTable, DeptBadge, FullFrameImage, Modal, QuickEditModal, RowActionButtons, SectionFilterBar, SectionHeader, StatusBadge, BravoSelect, matchesAnyField } from '../ui';

interface CourseRow {
  id: string; code: string; content_type: string; title_ar: string; title_en: string;
  category: string; description: string; cover_url: string; price: string; currency_code: string;
  lessons_count: number; buyers_count: string;
}

export function CoursesView() {
  const { apiFetch, fmtMoney, activeCurrency, currencyDisplayLocale, toast, tenantSwitchCounter, activeWorld } = useApp();
  const activeCurrSym = getCurrencyShortLabel(activeCurrency, currencyDisplayLocale);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [enrollments, setEnrollments] = useState<{ id: string; buyer_name: string; buyer_email: string; access_license_key: string; title_ar: string; content_type: string; amount_paid: string; status: string; enrolled_at: string }[]>([]);
  const [sellTarget, setSellTarget] = useState<CourseRow | null>(null);
  const [buyer, setBuyer] = useState({ buyerName: '', buyerEmail: '' });
  const [addOpen, setAddOpen] = useState(false);
  const [editCourse, setEditCourse] = useState<CourseRow | null>(null);
  const [delTarget, setDelTarget] = useState<{ kind: 'course' | 'enrollment'; id: string; name: string } | null>(null);
  const [form, setForm] = useState({ code: '', contentType: 'course', titleAr: '', titleEn: '', category: (activeWorld || 'perfumes') as string, price: '1800', description: '', lessonsCount: '18' });

  const load = async () => {
    try {
      const res = await apiFetch<{ catalog: CourseRow[]; enrollments: typeof enrollments }>('/api/v1/courses');
      setCourses(res.catalog || []);
      setEnrollments(res.enrollments || []);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter]);

  const sellCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellTarget) return;
    try {
      const res = await apiFetch<{ accessLicenseKey?: string; licenseKey?: string }>('/api/v1/courses', {
        method: 'POST',
        body: JSON.stringify({ action: 'enroll', courseId: sellTarget.id, ...buyer, amountPaid: Number(sellTarget.price) }),
      });
      toast(`تم البيع وترحيل الإيراد! مفتاح الوصول الرقمي: ${res.accessLicenseKey || res.licenseKey || 'OK'}`, 'success');
      setSellTarget(null);
      setBuyer({ buyerName: '', buyerEmail: '' });
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const addCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/courses', {
        method: 'POST',
        body: JSON.stringify({ ...form, category: activeWorld || form.category, price: Number(form.price), lessonsCount: Number(form.lessonsCount) }),
      });
      toast('تم نشر الدورة/الكتاب بنجاح', 'success');
      setAddOpen(false);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (typeFilter !== 'all' && c.content_type !== typeFilter) return false;
      if (!activeWorld && catFilter !== 'all' && c.category !== catFilter) return false;
      return matchesAnyField([c.code, c.title_ar, c.title_en, c.description, c.category, c.content_type], searchQuery);
    });
  }, [courses, searchQuery, typeFilter, catFilter, activeWorld]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="الدورات والكتب الرقمية"
        subtitle="إدارة وبيع المحتوى التدريبي وتراخيص الوصول"
        icon={<Icon3D name="courses" className="h-7 w-7" />}
        actions={
          <button type="button" onClick={() => setAddOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
            <Icon3D name="plus" size="sm" glow={false} /> دورة / كتاب جديد
          </button>
        }
      />

      <SectionFilterBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        placeholder="ابحث باسم الدورة أو الكتاب، الكود، أو الوصف..."
        totalCount={courses.length}
        filteredCount={filteredCourses.length}
        countLabel="محتوى"
        filters={[
          {
            id: 'crs-type',
            label: 'النوع',
            value: typeFilter,
            onChange: setTypeFilter,
            options: [
              { value: 'all', label: 'كل الأنواع' },
              { value: 'course', label: 'دورات تدريبية' },
              { value: 'book', label: 'كتب رقمية PDF' },
            ],
          },
          ...(!activeWorld
            ? [
                {
                  id: 'crs-cat',
                  label: 'القسم',
                  value: catFilter,
                  onChange: setCatFilter,
                  options: [
                    { value: 'all', label: 'كل الأقسام' },
                    { value: 'detergents', label: 'المنظفات' },
                    { value: 'cosmetics', label: 'التجميل' },
                    { value: 'perfumes', label: 'العطور' },
                  ],
                },
              ]
            : []),
        ]}
      />

      {filteredCourses.length === 0 ? (
        <div className="bravo-card py-12 px-6 text-center text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
          لا توجد دورات أو كتب مطابقة لفلتر البحث الحالي
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredCourses.map((c) => (
          <div key={c.id} className="group bravo-card bravo-card-interactive overflow-hidden flex flex-col">
            <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/10">
              <FullFrameImage
                src={c.cover_url || '/images/hero-lab.png'}
                alt={c.title_ar}
                zoomable
                className="absolute inset-0 h-full w-full"
              />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-12 z-10 bg-gradient-to-b from-black/48 to-transparent" />
              <div className="pointer-events-none absolute top-2.5 start-2.5 z-20 flex gap-1.5">
                {!activeWorld && <DeptBadge department={c.category} />}
                <span className="rounded-lg bg-[#06080d] border border-white/25 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                  {c.content_type === 'book' ? 'كتاب PDF' : `دورة (${c.lessons_count} درس)`}
                </span>
              </div>
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <h3 className="font-extrabold text-sm leading-snug">{c.title_ar}</h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>{c.description}</p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="font-num text-base font-extrabold" style={{ color: 'var(--accent)' }}>{fmtMoney(c.price, c.currency_code)}</span>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => setSellTarget(c)} className="bravo-btn bravo-btn-primary rounded-xl px-3 py-1.5 text-xs inline-flex items-center gap-1">
                    <Icon3D name="purchasing" className="h-3.5 w-3.5" /> بيع
                  </button>
                  <RowActionButtons
                    size="xs"
                    onEdit={() => setEditCourse(c)}
                    onDelete={() => setDelTarget({ kind: 'course', id: c.id, name: `${c.code} — ${c.title_ar}` })}
                  />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-extrabold flex items-center gap-1.5"><Icon3D name="shield" className="h-5 w-5" /> تراخيص الوصول الرقمية الصادرة ({enrollments.length})</h3>
        <DataTable
          rows={enrollments}
          columns={[
            { key: 'k', header: 'مفتاح الوصول', render: (r) => <span className="font-num font-bold text-amber-400">{r.access_license_key}</span> },
            { key: 't', header: 'المحتوى', render: (r) => <span className="font-bold">{r.title_ar}</span> },
            { key: 'b', header: 'المشتري', render: (r) => <div><div className="font-bold">{r.buyer_name}</div><div className="text-[10px] opacity-60">{r.buyer_email}</div></div> },
            { key: 'a', header: 'المبلغ', align: 'end', render: (r) => <span className="font-num font-bold text-emerald-400">{fmtMoney(r.amount_paid)}</span> },
            { key: 's', header: 'الحالة', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'act', header: 'حذف', align: 'center',
              render: (r) => (
                <RowActionButtons
                  size="xs"
                  onDelete={() => setDelTarget({ kind: 'enrollment', id: r.id, name: `${r.buyer_name} — ${r.access_license_key}` })}
                />
              ),
            },
          ]}
        />
      </div>

      <Modal open={Boolean(sellTarget)} onClose={() => setSellTarget(null)} title={`إصدار ترخيص: ${sellTarget?.title_ar}`} subtitle="تسجيل بيانات المتدرب وتوليد إيصال ورخصة الوصول" icon={<Icon3D name="courses" className="h-5 w-5" glow={false} />} maxWidth="max-w-md">
        <form onSubmit={sellCourse} className="space-y-3 text-xs">
          <div><label className="font-bold block mb-1">اسم المشتري / المتدرب</label><input required value={buyer.buyerName} onChange={(e) => setBuyer({ ...buyer, buyerName: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          <div><label className="font-bold block mb-1">البريد الإلكتروني</label><input type="email" dir="ltr" required value={buyer.buyerEmail} onChange={(e) => setBuyer({ ...buyer, buyerEmail: e.target.value })} className="bravo-input w-full px-3 py-2" /></div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setSellTarget(null)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">تأكيد البيع ({sellTarget ? fmtMoney(sellTarget.price, sellTarget.currency_code) : ''})</button>
          </div>
        </form>
      </Modal>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة دورة أو كتاب صناعي" subtitle="نشر محتوى تعليمي أو كتيّب تركيبات في الأكاديمية" icon={<Icon3D name="courses" className="h-5 w-5" glow={false} />} maxWidth="max-w-md">
        <form onSubmit={addCourse} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="bravo-field-label"><span>الكود</span></label>
              <input required dir="ltr" placeholder="CRS-005" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="bravo-input font-num w-full px-3 py-2" />
            </div>
            <div>
              <label className="bravo-field-label"><span>نوع المحتوى</span></label>
              <BravoSelect value={form.contentType} onChange={(e) => setForm({ ...form, contentType: e.target.value })} className="bravo-input w-full px-3 py-2">
                <option value="course">دورة تدريبية</option><option value="book">كتاب رقمي PDF</option><option value="bundle">باقة شاملة</option>
              </BravoSelect>
            </div>
          </div>
          <div>
            <label className="bravo-field-label"><span>العنوان بالعربية</span></label>
            <input required placeholder="صناعة المنظفات الاحترافية..." value={form.titleAr} onChange={(e) => setForm({ ...form, titleAr: e.target.value })} className="bravo-input w-full px-3 py-2" />
          </div>
          <div>
            <label className="bravo-field-label"><span>العنوان بالإنجليزية</span></label>
            <input required dir="ltr" placeholder="English Title" value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} className="bravo-input w-full px-3 py-2" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="bravo-field-label"><span>التصنيف (القسم)</span></label>
              {activeWorld ? (
                <div
                  className="w-full px-3 py-2 rounded-xl text-[11px] font-extrabold text-white border border-white/20"
                  style={{
                    background:
                      activeWorld === 'detergents'
                        ? 'linear-gradient(135deg, #0284c7, #0369a1)'
                        : activeWorld === 'cosmetics'
                          ? 'linear-gradient(135deg, #db2777, #9d174d)'
                          : 'linear-gradient(135deg, #d97706, #92400e)',
                  }}
                >
                  {activeWorld === 'detergents' ? 'المنظفات' : activeWorld === 'cosmetics' ? 'مستحضرات التجميل' : 'العطور'}
                </div>
              ) : (
                <BravoSelect value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="bravo-input w-full px-3 py-2">
                  <option value="detergents">المنظفات</option><option value="cosmetics">التجميل</option><option value="perfumes">العطور</option>
                </BravoSelect>
              )}
            </div>
            <div>
              <label className="bravo-field-label"><span>السعر</span></label>
              <div className="bravo-input-group">
                <input type="number" required placeholder="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="bravo-input-bare font-num text-end" />
                <span className="bravo-input-unit"><span className="bravo-curr-chip">{activeCurrSym}</span></span>
              </div>
            </div>
          </div>
          <div>
            <label className="bravo-field-label"><span>الوصف العلمي</span></label>
            <textarea placeholder="نبذة عن المحاور والتطبيقات..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className="bravo-input w-full px-3 py-2" />
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setAddOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">نشر المحتوى</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editCourse)}
        onClose={() => setEditCourse(null)}
        title={`تعديل المحتوى: ${editCourse?.title_ar || ''}`}
        initialValues={{
          code: editCourse?.code || '',
          contentType: editCourse?.content_type || 'course',
          titleAr: editCourse?.title_ar || '',
          titleEn: editCourse?.title_en || '',
          price: editCourse?.price ? Number(editCourse.price) : 0,
          lessonsCount: editCourse?.lessons_count ?? 0,
          coverUrl: editCourse?.cover_url || '',
          description: editCourse?.description || '',
        }}
        fields={[
          { key: 'code', label: 'الكود', required: true },
          {
            key: 'contentType', label: 'نوع المحتوى', type: 'select',
            options: [
              { value: 'course', label: 'دورة تدريبية' },
              { value: 'book', label: 'كتاب PDF' },
              { value: 'bundle', label: 'باقة شاملة' },
            ],
          },
          { key: 'titleAr', label: 'العنوان بالعربية', required: true },
          { key: 'titleEn', label: 'العنوان بالإنجليزية' },
          { key: 'price', label: 'السعر', type: 'number', required: true },
          { key: 'lessonsCount', label: 'عدد الدروس / الصفحات', type: 'number' },
          { key: 'coverUrl', label: 'رابط صورة الغلاف', fullWidth: true },
          { key: 'description', label: 'الوصف', type: 'textarea', fullWidth: true },
        ]}
        onSave={async (v) => {
          if (!editCourse) return;
          try {
            await apiFetch('/api/v1/courses', { method: 'PATCH', body: JSON.stringify({ id: editCourse.id, ...v }) });
            toast('تم تحديث الدورة / الكتاب بنجاح', 'success');
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delTarget)}
        onClose={() => setDelTarget(null)}
        itemName={delTarget?.name}
        onConfirm={async () => {
          if (!delTarget) return;
          try {
            await apiFetch(`/api/v1/courses?entity=${delTarget.kind}&id=${encodeURIComponent(delTarget.id)}`, { method: 'DELETE' });
            toast(delTarget.kind === 'course' ? 'تم حذف المحتوى بنجاح' : 'تم حذف الترخيص بنجاح', 'success');
            setDelTarget(null);
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />
    </div>
  );
}
