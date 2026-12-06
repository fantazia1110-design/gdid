'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Pause, RotateCcw } from 'lucide-react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { Modal, SectionHeader, StatusBadge, BravoSelect } from '../ui';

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

  return (
    <div className="space-y-6">
      <SectionHeader
        title="مركز التحديثات والإصدارات (Update Center)"
        subtitle="إصدارات Windows EXE / Android / iOS / Web · توقيع رقمي Ed25519 + SHA-256 · طرح تدريجي · Canary · إيقاف/تراجع · نسخة احتياطية إلزامية قبل أي Migration"
        icon={<Icon3D name="update_center" className="h-7 w-7" />}
        actions={
          <button type="button" onClick={() => setNewOpen(true)} className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" /> إصدار جديد
          </button>
        }
      />

      {data && (
        <div className="space-y-4">
          {(data.releases || []).map((r) => {
            const latestRollout = r.rollouts?.[0];
            const pct = latestRollout?.rollout_percent ?? (r.status === 'completed' ? 100 : 0);
            return (
              <div key={r.id} className="bravo-card p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-num text-base font-extrabold" style={{ color: 'var(--accent)' }}>v{r.version}</span>
                      <StatusBadge status={r.status} />
                      <StatusBadge status={r.channel} />
                      {r.signatureValid && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 text-emerald-300 px-2 py-0.5 text-[10px] font-bold">
                          <Icon3D name="shield" className="h-3.5 w-3.5" glow={false} /> Ed25519 Verified
                        </span>
                      )}
                      {r.db_migration_version > 0 && (
                        <span className="rounded bg-sky-500/20 text-sky-300 px-2 py-0.5 text-[10px] font-bold">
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
                      <button type="button" onClick={() => void act({ action: 'pause', releaseId: r.id }, 'تم إيقاف الطرح مؤقتًا')} className="bravo-btn rounded-lg border border-amber-500/40 text-amber-300 px-2.5 py-1.5 font-bold inline-flex items-center gap-1">
                        <Pause className="h-3 w-3" /> إيقاف
                      </button>
                    )}
                    {r.status !== 'rolled_back' && (
                      <button type="button" onClick={() => void act({ action: 'rollback', releaseId: r.id, reason: 'Rollback from Update Center' }, `تم التراجع عن الإصدار v${r.version}!`)} className="bravo-btn rounded-lg border border-rose-500/40 text-rose-300 px-2.5 py-1.5 font-bold inline-flex items-center gap-1">
                        <RotateCcw className="h-3 w-3" /> تراجع
                      </button>
                    )}
                    <button type="button" onClick={() => void act({ action: 'run_safe_migration', releaseId: r.id, targetMode: 'canary' }, `تم أخذ نسخة احتياطية مشفّرة إلزامية ثم ترقية قواعد Canary للإصدار v${r.version}!`)} className="bravo-btn rounded-lg border border-sky-500/40 text-sky-300 px-2.5 py-1.5 font-bold inline-flex items-center gap-1">
                      <Icon3D name="backup" className="h-3.5 w-3.5" glow={false} /> Backup + Migrate
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex gap-1.5">
                    {(r.platforms || []).map((p) => (
                      <span key={p} className="rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>{p}</span>
                    ))}
                  </div>
                  <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden max-w-xs">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--accent)' }} />
                  </div>
                  <span className="font-num font-bold">{pct}%</span>
                </div>
              </div>
            );
          })}

          <div className="bravo-card p-4 space-y-2 text-xs">
            <h4 className="font-extrabold">حالة التحديث لكل جهاز وشركة ({data.deviceStatuses?.length ?? 0})</h4>
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {(data.deviceStatuses || []).slice(0, 15).map((d) => (
                <div key={d.id} className="flex flex-wrap justify-between items-center rounded-lg px-3 py-2" style={{ background: 'var(--bg-elevated)' }}>
                  <span><strong>{d.tenant_slug}</strong> · {d.device_name} ({d.platform}) — v{d.version}</span>
                  <div className="flex items-center gap-2">
                    {d.backup_id && <span className="text-[10px] text-emerald-400 font-bold">✓ Pre-Backup</span>}
                    <StatusBadge status={d.status === 'installed' ? 'approved' : d.status} label={d.status} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="إنشاء إصدار جديد موقّع رقميًا" subtitle="توقيع Ed25519 + بصمة SHA-256 لنشر آمن عبر القنوات" icon={<Icon3D name="update_center" className="h-5 w-5" glow={false} />} accent="#0284c7" maxWidth="max-w-lg">
        <form onSubmit={createRel} className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <div><label className="font-bold block mb-1">الإصدار</label><input required dir="ltr" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
            <div><label className="font-bold block mb-1">القناة</label><BravoSelect value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as 'stable' | 'beta' | 'security_critical' })} className="bravo-input w-full px-2.5 py-2"><option value="stable">Stable</option><option value="beta">Beta / Canary</option><option value="security_critical">Security Critical</option></BravoSelect></div>
            <div><label className="font-bold block mb-1">Schema v</label><input type="number" min={1} value={form.dbMigrationVersion} onChange={(e) => setForm({ ...form, dbMigrationVersion: e.target.value })} className="bravo-input font-num w-full px-2.5 py-2" /></div>
          </div>
          <textarea required rows={3} placeholder="سجل التغييرات (Changelog)" value={form.changelogAr} onChange={(e) => setForm({ ...form, changelogAr: e.target.value })} className="bravo-input w-full px-3 py-2" />
          <div className="flex justify-end"><button type="submit" className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2">إنشاء مسودة موقّعة</button></div>
        </form>
      </Modal>
    </div>
  );
}
