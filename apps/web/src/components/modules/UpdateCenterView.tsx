'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { ConfirmDeleteModal, Modal, QuickEditModal, RowActionButtons, SectionFilterBar, SectionHeader, SpotlightCard, StatusBadge, BravoSelect, matchesAnyField } from '../ui';

export function UpdateCenterView() {
  const { apiFetch, toast } = useApp();
  const [data, setData] = useState<{
    releases: {
      id: string; version: string; channel: string; changelog_ar: string; status: string;
      artifact_sha256: string; signature_b64: string; signatureValid: boolean;
      db_migration_version: number; platforms: string[]; updateTypes: string[]; created_at: string;
      rollouts: { rollout_percent: number; target_mode: string; status: string }[];
    }[];
    deviceStatuses: { id: string; version: string; tenant_slug: string; device_name: string; platform: string; status: string; backup_id: string | null }[];
  } | null>(null);

  const [newOpen, setNewOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editRel, setEditRel] = useState<{ id: string; version: string; channel: string; changelog_ar: string; status: string } | null>(null);
  const [delRel, setDelRel] = useState<{ id: string; version: string } | null>(null);
  const [form, setForm] = useState({
    version: '2027.2.0',
    channel: 'stable' as 'stable' | 'beta' | 'security_critical',
    changelogAr: 'تحسين سرعة المزامنة، دعم باركود إضافي، وتقوية الحماية والتقارير.',
    dbMigrationVersion: '2',
  });

  const load = async () => {
    try {
      const res = await apiFetch<typeof data>('/api/v1/updates');
      setData(res);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (body: Record<string, unknown>, msg: string) => {
    try {
      await apiFetch('/api/v1/updates', { method: 'POST', body: JSON.stringify(body) });
      toast(msg, 'success');
      void load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Error', 'error');
    }
  };

  const createRel = async (e: React.FormEvent) => {
    e.preventDefault();
    await act(
      {
        action: 'create_release',
        version: form.version,
        channel: form.channel,
        platforms: ['windows', 'android', 'ios', 'web'],
        updateTypes: ['feature', 'db_migration'],
        changelogAr: form.changelogAr,
        dbMigrationVersion: Number(form.dbMigrationVersion),
      },
      `تم إنشاء الإصدار v${form.version} وتوقيعه رقميًا بـ SHA-256 وEd25519!`
    );
    setNewOpen(false);
  };

  const filteredReleases = useMemo(() => {
    return (data?.releases || []).filter((r) => {
      if (channelFilter !== 'all' && r.channel !== channelFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return matchesAnyField([r.version, r.channel, r.changelog_ar, r.status, r.artifact_sha256], searchQuery);
    });
  }, [data, searchQuery, channelFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="إدارة التحديثات والطرح"
        subtitle="نشر الإصدارات والترحيل الآمن والتراجع"
        icon={<Icon3D name="update_center" className="h-7 w-7" />}
        actions={
          <button type="button" onClick={() => setNewOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
            <Icon3D name="plus" size="sm" glow={false} /> إصدار جديد
          </button>
        }
      />

      <SectionFilterBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        placeholder="ابحث برقم الإصدار (v...)، سجل التغييرات، القناة، أو بصمة SHA-256..."
        totalCount={data?.releases?.length ?? 0}
        filteredCount={filteredReleases.length}
        countLabel="إصدار"
        filters={[
          {
            id: 'upd-channel',
            label: 'القناة',
            value: channelFilter,
            onChange: setChannelFilter,
            options: [
              { value: 'all', label: 'كل القنوات' },
              { value: 'stable', label: 'Stable (مستقر)' },
              { value: 'beta', label: 'Beta (تجريبي)' },
              { value: 'canary', label: 'Canary (مبكر)' },
            ],
          },
          {
            id: 'upd-status',
            label: 'الحالة',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: 'all', label: 'كل الحالات' },
              { value: 'draft', label: 'مسودة' },
              { value: 'rolling_out', label: 'قيد الطرح' },
              { value: 'completed', label: 'مكتمل' },
              { value: 'rolled_back', label: 'تم التراجع' },
            ],
          },
        ]}
      />

      {data && (
        <div className="space-y-4">
          {filteredReleases.length === 0 ? (
            <div className="bravo-card py-12 px-6 text-center text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              لا توجد إصدارات مطابقة لفلتر البحث الحالي
            </div>
          ) : filteredReleases.map((r, idx) => {
            const latestRollout = r.rollouts?.[0];
            const pct = latestRollout?.rollout_percent ?? (r.status === 'completed' ? 100 : 0);
            return (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: Math.min(idx, 8) * 0.04, ease: [0.22, 1, 0.36, 1] }}
              >
              <SpotlightCard
                spotColor={r.status === 'completed' ? '#10b981' : r.status === 'rolling_out' ? '#f59e0b' : 'var(--accent)'}
                className="p-5 space-y-3 text-xs"
              >
                <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-num text-base font-extrabold" style={{ color: 'var(--accent)' }}>v{r.version}</span>
                      <StatusBadge status={r.status} />
                      <StatusBadge status={r.channel} />
                      {r.signatureValid && (
                        <span
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-400/50 text-white px-2 py-0.5 text-[10px] font-extrabold shadow-xs"
                          style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)' }}
                        >
                          <Icon3D name="shield" className="h-3.5 w-3.5" glow={false} /> Ed25519 Verified
                        </span>
                      )}
                      {r.db_migration_version > 0 && (
                        <span
                          className="rounded-md border border-sky-400/50 text-white px-2 py-0.5 text-[10px] font-extrabold shadow-xs"
                          style={{ background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' }}
                        >
                          DB Migration v{r.db_migration_version}
                        </span>
                      )}
                    </div>
                    <p style={{ color: 'var(--text-muted)' }}>{r.changelog_ar}</p>
                    <div className="font-num text-[10px] opacity-60">SHA-256: {String(r.artifact_sha256 || '').slice(0, 32)}…</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['draft', 'paused'].includes(r.status) && (
                      <button type="button" onClick={() => void act({ action: 'start_rollout', releaseId: r.id, rolloutPercent: 50, targetMode: 'all' }, `بدأ الطرح التدريجي 50% للإصدار v${r.version}!`)} className="bravo-btn bravo-btn-primary rounded-lg px-3 py-1.5 inline-flex items-center gap-1">
                        <Icon3D name="rocket" className="h-4 w-4" glow={false} /> بدء الطرح التدريجي
                      </button>
                    )}
                    {r.status === 'rolling_out' && (
                      <button type="button" onClick={() => void act({ action: 'pause', releaseId: r.id }, 'تم إيقاف الطرح مؤقتًا')} className="bravo-btn bravo-btn-warning rounded-lg px-2.5 py-1.5 text-xs">
                        <Icon3D name="pause" size="xs" glow={false} /> إيقاف
                      </button>
                    )}
                    {r.status !== 'rolled_back' && (
                      <button type="button" onClick={() => void act({ action: 'rollback', releaseId: r.id, reason: 'Rollback from Update Center' }, `تم التراجع عن الإصدار v${r.version}!`)} className="bravo-btn bravo-btn-danger rounded-lg px-2.5 py-1.5 text-xs">
                        <Icon3D name="reset" size="xs" glow={false} /> تراجع
                      </button>
                    )}
                    <button type="button" onClick={() => void act({ action: 'run_safe_migration', releaseId: r.id, targetMode: 'canary' }, `تم أخذ نسخة احتياطية مشفّرة إلزامية ثم ترقية قواعد Canary للإصدار v${r.version}!`)} className="bravo-btn bravo-btn-info rounded-lg px-2.5 py-1.5 text-xs">
                      <Icon3D name="backup" className="h-3.5 w-3.5" glow={false} /> Backup + Migrate
                    </button>
                    <RowActionButtons
                      size="xs"
                      onEdit={() => setEditRel(r)}
                      onDelete={() => setDelRel({ id: r.id, version: r.version })}
                    />
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap items-center gap-3">
                  <div className="flex gap-1.5">
                    {(r.platforms || []).map((p) => (
                      <span key={p} className="rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>{p}</span>
                    ))}
                  </div>
                  <div className="flex-1 h-2 rounded-full overflow-hidden max-w-xs" style={{ background: 'var(--surface-pill)' }}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full rounded-full bravo-progress-glow"
                      style={{
                        background:
                          r.status === 'completed'
                            ? 'linear-gradient(90deg, #059669, #34d399, #059669)'
                            : 'linear-gradient(90deg, var(--accent-deep), var(--accent-bright), var(--accent-deep))',
                      }}
                    />
                  </div>
                  <span className="font-num font-bold">{pct}%</span>
                </div>
              </SpotlightCard>
              </motion.div>
            );
          })}

          <SpotlightCard className="p-4 space-y-2.5 text-xs">
            <h4 className="relative z-10 font-extrabold">حالة التحديث لكل جهاز وشركة ({data.deviceStatuses?.length ?? 0})</h4>
            <div className="relative z-10 max-h-64 overflow-y-auto space-y-1.5 pe-0.5">
              {(data.deviceStatuses || []).slice(0, 15).map((d) => (
                <div
                  key={d.id}
                  className="bravo-tile-interactive flex flex-wrap justify-between items-center rounded-xl border px-3 py-2 ps-4"
                  style={{
                    background: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    '--tile-accent': d.status === 'installed' ? '#10b981' : '#f59e0b',
                  } as React.CSSProperties}
                >
                  <span><strong>{d.tenant_slug}</strong> · {d.device_name} ({d.platform}) — v{d.version}</span>
                  <div className="flex items-center gap-2">
                    {d.backup_id && <span className="text-[10px] text-emerald-400 font-bold">✓ Pre-Backup</span>}
                    <StatusBadge status={d.status === 'installed' ? 'approved' : d.status} label={d.status} />
                  </div>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </div>
      )}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="إنشاء إصدار جديد موقّع رقميًا" subtitle="توقيع Ed25519 + بصمة SHA-256 لنشر آمن عبر القنوات" icon={<Icon3D name="update_center" className="h-5 w-5" glow={false} />} maxWidth="max-w-lg">
        <form onSubmit={createRel} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><label className="font-bold block mb-1">الإصدار</label><input required dir="ltr" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
            <div><label className="font-bold block mb-1">القناة</label><BravoSelect value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as 'stable' | 'beta' | 'security_critical' })} className="bravo-input w-full px-3 py-2"><option value="stable">Stable</option><option value="beta">Beta / Canary</option><option value="security_critical">Security Critical</option></BravoSelect></div>
            <div><label className="font-bold block mb-1">Schema v</label><input type="number" min={1} value={form.dbMigrationVersion} onChange={(e) => setForm({ ...form, dbMigrationVersion: e.target.value })} className="bravo-input font-num w-full px-3 py-2" /></div>
          </div>
          <textarea required rows={3} placeholder="سجل التغييرات (Changelog)" value={form.changelogAr} onChange={(e) => setForm({ ...form, changelogAr: e.target.value })} className="bravo-input w-full px-3 py-2" />
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={() => setNewOpen(false)} className="bravo-btn bravo-btn-ghost w-full sm:w-auto rounded-xl px-4 py-2 font-bold">إلغاء</button>
            <button type="submit" className="bravo-btn bravo-btn-primary w-full sm:w-auto rounded-xl px-5 py-2">إنشاء مسودة موقّعة</button>
          </div>
        </form>
      </Modal>

      <QuickEditModal
        open={Boolean(editRel)}
        onClose={() => setEditRel(null)}
        title={`تعديل الإصدار v${editRel?.version || ''}`}
        initialValues={{
          version: editRel?.version || '',
          channel: editRel?.channel || 'stable',
          status: editRel?.status || 'draft',
          changelogAr: editRel?.changelog_ar || '',
        }}
        fields={[
          { key: 'version', label: 'رقم الإصدار', required: true },
          {
            key: 'channel', label: 'القناة', type: 'select',
            options: [
              { value: 'stable', label: 'Stable' },
              { value: 'beta', label: 'Beta / Canary' },
              { value: 'security_critical', label: 'Security Critical' },
            ],
          },
          {
            key: 'status', label: 'الحالة', type: 'select', fullWidth: true,
            options: [
              { value: 'draft', label: 'مسودة (draft)' },
              { value: 'rolling_out', label: 'قيد الطرح (rolling_out)' },
              { value: 'paused', label: 'متوقف (paused)' },
              { value: 'completed', label: 'مكتمل (completed)' },
              { value: 'rolled_back', label: 'متراجع عنه (rolled_back)' },
            ],
          },
          { key: 'changelogAr', label: 'سجل التغييرات', type: 'textarea', fullWidth: true },
        ]}
        onSave={async (v) => {
          if (!editRel) return;
          try {
            await apiFetch('/api/v1/updates', { method: 'PATCH', body: JSON.stringify({ id: editRel.id, ...v }) });
            toast('تم تحديث الإصدار بنجاح', 'success');
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
            throw e;
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(delRel)}
        onClose={() => setDelRel(null)}
        itemName={delRel ? `v${delRel.version}` : ''}
        onConfirm={async () => {
          if (!delRel) return;
          try {
            await apiFetch(`/api/v1/updates?id=${encodeURIComponent(delRel.id)}`, { method: 'DELETE' });
            toast('تم حذف الإصدار بنجاح', 'success');
            setDelRel(null);
            await load();
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Error', 'error');
          }
        }}
      />
    </div>
  );
}
