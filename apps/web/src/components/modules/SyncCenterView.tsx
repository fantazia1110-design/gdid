'use client';

import React, { useEffect, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { KpiCard, SectionFilterBar, SectionHeader, StatusBadge, matchesAnyField } from '../ui';

export function SyncCenterView() {
  const {
    apiFetch,
    license,
    isOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    enqueueOffline,
    syncNow,
    syncing,
    openSettingsTab,
    realtimeStatus,
    realtimePeers,
    offlineBackend,
    swStatus,
    toast,
    tenantSwitchCounter,
  } = useApp();

  const [syncQuery, setSyncQuery] = useState('');
  const [syncStatusFilter, setSyncStatusFilter] = useState('all');
  const [serverData, setServerData] = useState<{
    summary: { totalOperations: number; pendingConflicts: number; duplicatesPrevented: number };
    conflicts: {
      id: string;
      operation_id: string;
      entity_type: string;
      entity_id: string;
      reason_code: string;
      reason_message: string;
      resolution_status: string;
      created_at: string;
    }[];
    operations: {
      operation_id: string;
      device_id: string;
      entity_type: string;
      action: string;
      status: string;
      result_message: string;
      processed_at: string;
    }[];
  } | null>(null);

  const load = async () => {
    try {
      const res = await apiFetch<typeof serverData>('/api/v1/sync');
      setServerData(res);
    } catch {
      // safe offline
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSwitchCounter, offlineQueue.length]);

  const queueTestAdjustment = () => {
    enqueueOffline({
      entityType: 'partner',
      entityId: `offline-${Date.now()}`,
      action: 'create',
      baseVersion: 0,
      label: 'عميل جديد (مضاف أثناء Offline)',
      payload: {
        code: `OFF-${String(Date.now()).slice(-4)}`,
        kind: 'customer',
        name: 'عميل مُضاف أثناء وضع Offline',
        phone: '+201000000000',
      },
    });
    toast('تم حفظ العملية في قائمة الانتظار المحلية (ستتزامن تلقائيًا عند الاتصال)', 'info');
  };

  const simulateVersionConflict = async () => {
    try {
      const inv = await apiFetch<{ items: { id: string; version: number }[] }>('/api/v1/inventory');
      const first = inv.items[0];
      if (!first) return;
      const res = await apiFetch<{ conflicts: number }>('/api/v1/sync', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: 'demo-offline-tablet',
          operations: [
            {
              operationId: `conflict-demo-${Date.now()}`,
              entityType: 'item',
              entityId: first.id,
              action: 'update',
              baseVersion: Math.max(0, first.version - 1),
              payload: { nameAr: 'تعديل قديم متعارض' },
              createdAtClient: new Date().toISOString(),
            },
          ],
        }),
      });
      toast(`تم اكتشاف وتسجيل ${res.conflicts} تعارض صريح بدلاً من الكتابة العشوائية (No Naive LWW)!`, 'warning');
      void load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const resolveConflict = async (conflictId: string, resolution: 'kept_server' | 'accepted_local') => {
    try {
      await apiFetch('/api/v1/sync', {
        method: 'POST',
        body: JSON.stringify({
          action: 'resolve_conflict',
          conflictId,
          resolution,
          notes: 'تم الحسم من مركز المزامنة',
        }),
      });
      toast('تم حل التعارض وتوثيقه في سجل التدقيق', 'success');
      void load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const pendingLocal = offlineQueue.filter((q) => q.status === 'pending' || q.status === 'failed');
  const payload = (license?.token?.payload || {}) as Record<string, unknown>;
  const graceDays = Number(payload.offlineGraceDays ?? 15);
  const cloudSyncEnabled = Boolean(payload.cloudSyncEnabled ?? true);
  const updatesEnabled = Boolean(license?.verification?.cloudUpdatesEntitled ?? true);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="المزامنة والعمل دون اتصال"
        subtitle={`طابور العمليات المحلية (${offlineBackend === 'indexeddb' ? 'IndexedDB' : 'LocalStorage'}) · PWA SW: ${swStatus === 'active' ? 'مفعّل' : 'متاح'} · البث اللحظي: ${realtimeStatus === 'connected' ? `مباشر (${realtimePeers})` : 'محلي'}`}
        icon={<Icon3D name="sync_center" className="h-7 w-7" />}
        actions={
          <>
            <button
              type="button"
              onClick={() => openSettingsTab('network')}
              className="bravo-btn rounded-xl border px-3 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
            >
              <Icon3D name="globe" size="xs" glow={false} />
              <span>مركز الشبكة وQR وحزم التصدير</span>
            </button>
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {isOnline ? (
                <><Icon3D name="offline" className="h-4 w-4" /> محاكاة انقطاع الإنترنت</>
              ) : (
                <><Icon3D name="online" className="h-4 w-4" /> إعادة الاتصال</>
              )}
            </button>
            <button
              type="button"
              onClick={queueTestAdjustment}
              className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Icon3D name="plus" size="sm" glow={false} /> إضافة عملية لقائمة الانتظار
            </button>
            <button
              type="button"
              onClick={() => void simulateVersionConflict()}
              disabled={!isOnline}
              className="bravo-btn bravo-btn-warning rounded-xl px-3.5 py-2 text-xs"
            >
              <Icon3D name="alert" className="h-4 w-4" glow={false} /> اختبار كشف التعارض
            </button>
            <button
              type="button"
              onClick={() => void syncNow().then(load)}
              disabled={!isOnline || syncing}
              className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Icon3D name="refresh" size="sm" glow={false} className={`.5 .5 ${syncing ? 'animate-spin' : ''}`} /> مزامنة الآن ({pendingLocal.length})
            </button>
          </>
        }
      />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <KpiCard index={0} label="حالة الاتصال" value={isOnline ? 'Online متصل' : 'Offline محلي'} accent={isOnline ? '#10B981' : '#F59E0B'} />
        <KpiCard index={1} label="عمليات محلية معلّقة" value={String(pendingLocal.length)} sub={`إجمالي القائمة: ${offlineQueue.length}`} accent="#38BDF8" />
        <KpiCard index={2} label="عمليات متزامنة بالسيرفر" value={String(serverData?.summary.totalOperations ?? 0)} sub={`تكرارات ممنوعة: ${serverData?.summary.duplicatesPrevented ?? 0}`} accent="#10B981" />
        <KpiCard index={3} label="تعارضات تنتظر الحل" value={String(serverData?.summary.pendingConflicts ?? 0)} accent="#FB7185" />
      </div>

      {/* Signed Offline License Card */}
      {license && (
        <div className="bravo-card p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-center text-xs">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-emerald-400 font-extrabold">
              <Icon3D name="shield" className="h-5 w-5" /> ترخيص موقّع رقميًا (Ed25519)
            </div>
            <div className="font-num font-extrabold text-sm">{license.licenseKey}</div>
            <div style={{ color: 'var(--text-muted)' }}>
              النوع: {license.saleType === 'lifetime' ? 'دائم' : license.saleType === 'annual' ? 'سنوي' : 'شهري'} ·{' '}
              {license.saleType === 'lifetime' || license.verification.daysUntilSubscriptionExpiry == null
                ? 'صلاحية دائمة'
                : `متبقي ${license.verification.daysUntilSubscriptionExpiry} يوم اشتراك`}{' '}
              · المقاعد: {license.usedSeats}/{license.seatLimit}
            </div>
          </div>
          <div className="space-y-1">
            <div className="font-bold">مهلة العمل دون إنترنت (Offline Grace)</div>
            <div className="font-num text-xl font-extrabold" style={{ color: 'var(--accent)' }}>
              {license.verification.daysUntilGraceExpiry} / {graceDays} يوم
            </div>
            <div className="text-[11px] opacity-70">حماية ضد التلاعب بساعة الجهاز مفعّلة</div>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span>المزامنة السحابية:</span>
              <StatusBadge status={cloudSyncEnabled ? 'active' : 'suspended'} label={cloudSyncEnabled ? 'مفعّل' : 'موقوف'} />
            </div>
            <div className="flex items-center justify-between">
              <span>التحديثات التلقائية:</span>
              <StatusBadge status={updatesEnabled ? 'active' : 'suspended'} label={updatesEnabled ? 'مفعّل' : 'موقوف'} />
            </div>
            <div className="text-[10px] opacity-65 pt-1">قاعدة أمان: لا تُحذف بيانات العميل مطلقًا عند انتهاء الترخيص.</div>
          </div>
        </div>
      )}

      {/* Explicit Conflict Resolution Panel */}
      {serverData && serverData.conflicts.length > 0 && (
        <div className="bravo-card p-5 space-y-3 border-rose-500/40 text-xs">
          <h3 className="text-sm font-extrabold text-rose-300 flex items-center gap-2">
            <Icon3D name="alert" className="h-5 w-5" /> تعارضات المزامنة الصريحة ({serverData.conflicts.length})
          </h3>
          {serverData.conflicts.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="space-y-0.5">
                <div className="font-bold">
                  {c.entity_type} · <span className="font-num">{c.entity_id.slice(0, 12)}</span> · <StatusBadge status={c.resolution_status} />
                </div>
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>{c.reason_message}</div>
                <div className="font-num text-[10px] opacity-60">كود السبب: {c.reason_code}</div>
              </div>
              {c.resolution_status === 'pending' ? (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void resolveConflict(c.id, 'kept_server')}
                    className="bravo-btn bravo-btn-success rounded-lg px-3 py-1.5 text-xs"
                  >
                    اعتماد الخادم
                  </button>
                  <button
                    type="button"
                    onClick={() => void resolveConflict(c.id, 'accepted_local')}
                    className="bravo-btn bravo-btn-info rounded-lg px-3 py-1.5 text-xs"
                  >
                    اعتماد نسخة الجهاز
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                  <Icon3D name="toast_success" className="h-4 w-4" glow={false} /> محلول
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Search & Filter Bar for Offline Queue & Server Log */}
      {(() => {
        const filteredQueue = offlineQueue.filter((q) => {
          if (syncStatusFilter !== 'all' && q.status !== syncStatusFilter) return false;
          return matchesAnyField([q.entityType, q.action, q.label, q.operationId, q.status], syncQuery);
        });
        const filteredOps = (serverData?.operations || []).filter((op) => {
          if (syncStatusFilter !== 'all' && op.status !== syncStatusFilter) return false;
          return matchesAnyField([op.entity_type, op.action, op.device_id, op.result_message, op.operation_id, op.status], syncQuery);
        });
        return (
        <>
          <SectionFilterBar
            query={syncQuery}
            onQueryChange={setSyncQuery}
            placeholder="ابحث في طابور الأوفلاين أو سجل المزامنة بالكيان، الجهاز، رقم العملية أو النتيجة..."
            totalCount={offlineQueue.length + (serverData?.operations.length ?? 0)}
            filteredCount={filteredQueue.length + filteredOps.length}
            countLabel="عملية"
            filters={[
              {
                id: 'sync-status',
                label: 'الحالة',
                value: syncStatusFilter,
                onChange: setSyncStatusFilter,
                options: [
                  { value: 'all', label: 'كل الحالات' },
                  { value: 'pending', label: 'قيد الانتظار' },
                  { value: 'synced', label: 'تمت المزامنة' },
                  { value: 'applied', label: 'مطبق بالسيرفر' },
                  { value: 'conflict', label: 'تعارض' },
                  { value: 'failed', label: 'فشل' },
                ],
              },
            ]}
          />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="bravo-card p-4 space-y-2">
              <h4 className="font-extrabold">قائمة الانتظار المحلية (Browser Offline Queue)</h4>
              {filteredQueue.length === 0 ? (
                <p className="py-6 text-center opacity-60">
                  {offlineQueue.length === 0 ? 'القائمة فارغة — اضغط "إضافة عملية لقائمة الانتظار" للتجربة' : 'لا توجد عمليات مطابقة للبحث'}
                </p>
              ) : (
                filteredQueue.slice(0, 15).map((q) => (
                  <div key={q.operationId} className="rounded-lg px-3 py-2 flex justify-between items-center gap-3 min-w-0" style={{ background: 'var(--bg-elevated)' }}>
                    <div className="min-w-0 flex-1">
                      <span className="font-bold block truncate">{q.entityType}.{q.action}</span>
                      <div className="font-num text-[10px] opacity-70 truncate">{q.label} · {q.operationId.slice(0, 14)}…</div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge status={q.status === 'synced' ? 'approved' : q.status} label={q.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="bravo-card p-4 space-y-2">
              <h4 className="font-extrabold">سجل المزامنة بالسيرفر (Idempotent Log)</h4>
              {filteredOps.length === 0 ? (
                <p className="py-6 text-center opacity-60">
                  {!serverData || serverData.operations.length === 0 ? 'لا توجد عمليات مزامنة مسجلة بعد' : 'لا توجد سجلات مطابقة للبحث'}
                </p>
              ) : (
                filteredOps.slice(0, 15).map((op) => (
                  <div key={op.operation_id} className="rounded-lg px-3 py-2 flex justify-between items-center gap-3 min-w-0" style={{ background: 'var(--bg-elevated)' }}>
                    <div className="min-w-0 flex-1">
                      <span className="font-bold block truncate">{op.entity_type}.{op.action}</span>
                      <div className="font-num text-[10px] opacity-70 truncate">{op.device_id} · {op.result_message}</div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge status={op.status === 'applied' ? 'approved' : op.status} label={op.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
        );
      })()}
    </div>
  );
}
