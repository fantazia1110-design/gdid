import { canonicalJson, generateUuid, sha256Hex, signEd25519, verifyEd25519 } from '@bravo/core';
import { getDbManager, getPlatformKeyring, type MultiTenantDbManager } from '@bravo/db';
import { DomainError, type AuthContext } from './context';
import { createEncryptedTenantBackup } from './backup.service';

function assertSuperAdmin(ctx: AuthContext) {
  if (!ctx.isSuperAdmin) {
    throw new DomainError('FORBIDDEN', 'BRAVO Update Center management requires Platform Super Admin role.', 403);
  }
}

export async function getUpdateCenterOverview(ctx: AuthContext, manager: MultiTenantDbManager = getDbManager()) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const keyring = getPlatformKeyring(manager.getBaseDataDir());

  const releases = await central.queryRaw<{
    id: string; version: string; channel: string; platforms_json: string; update_types_json: string;
    changelog_ar: string; changelog_en: string; artifact_url: string; artifact_sha256: string;
    signature_b64: string; min_compatible_version: string; db_migration_version: number; status: string;
    scheduled_at: string | null; created_by: string; created_at: string;
  }>('SELECT * FROM public.releases ORDER BY created_at DESC');

  const rollouts = await central.queryRaw('SELECT * FROM public.release_rollouts ORDER BY started_at DESC');
  const deviceStatuses = await central.queryRaw(
    `SELECT dus.*, r.version, t.slug AS tenant_slug, t.company_name, d.device_name, d.platform
     FROM public.device_update_statuses dus
     JOIN public.releases r ON r.id = dus.release_id
     JOIN public.tenants t ON t.id = dus.tenant_id
     JOIN public.devices d ON d.id = dus.device_id
     ORDER BY dus.updated_at DESC LIMIT 100`
  );
  const tenants = await central.queryRaw(
    `SELECT t.id, t.slug, t.company_name, t.db_version, t.is_beta_canary, s.sale_type, s.cloud_support_ends_at, s.ends_at, s.status AS sub_status
     FROM public.tenants t
     LEFT JOIN LATERAL (SELECT * FROM public.subscriptions s2 WHERE s2.tenant_id = t.id ORDER BY s2.created_at DESC LIMIT 1) s ON TRUE
     ORDER BY t.created_at ASC`
  );

  const enrichedReleases = releases.map((r) => {
    const manifest = { version: r.version, channel: r.channel, dbMigrationVersion: r.db_migration_version, artifactSha256: r.artifact_sha256 };
    const signatureValid = verifyEd25519(canonicalJson(manifest), r.signature_b64, keyring.updatePublicKeyPem);
    return {
      ...r,
      platforms: JSON.parse(r.platforms_json || '[]'),
      updateTypes: JSON.parse(r.update_types_json || '[]'),
      signatureValid,
      rollouts: (rollouts as { release_id: string }[]).filter((ro) => ro.release_id === r.id),
    };
  });

  return { releases: enrichedReleases, deviceStatuses, tenants };
}

export async function createSignedRelease(
  ctx: AuthContext,
  input: {
    version: string;
    channel: 'stable' | 'beta' | 'security_critical';
    platforms: string[];
    updateTypes: string[];
    changelogAr: string;
    changelogEn?: string;
    artifactUrl?: string;
    artifactContentSample?: string;
    minCompatibleVersion?: string;
    dbMigrationVersion?: number;
    scheduledAt?: string | null;
  },
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const keyring = getPlatformKeyring(manager.getBaseDataDir());

  const migVer = input.dbMigrationVersion ?? 1;
  const sha = sha256Hex(input.artifactContentSample || canonicalJson({ version: input.version, channel: input.channel, dbMigrationVersion: migVer }));
  const manifest = { version: input.version.trim(), channel: input.channel, dbMigrationVersion: migVer, artifactSha256: sha };
  const sig = signEd25519(canonicalJson(manifest), keyring.updatePrivateKeyPem);

  const id = generateUuid();
  const status = input.scheduledAt ? 'scheduled' : 'draft';
  await central.queryRaw(
    `INSERT INTO public.releases (id, version, channel, platforms_json, update_types_json, changelog_ar, changelog_en, artifact_url, artifact_sha256, signature_b64, min_compatible_version, db_migration_version, status, scheduled_at, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      id, input.version.trim(), input.channel, JSON.stringify(input.platforms), JSON.stringify(input.updateTypes),
      input.changelogAr, input.changelogEn || input.changelogAr,
      input.artifactUrl || `https://releases.bravo-erp.example/v${input.version.trim()}/manifest.json`,
      sha, sig, input.minCompatibleVersion || '2027.1.0', migVer, status, input.scheduledAt || null, ctx.email,
    ]
  );

  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json)
     VALUES ($1,$2,'RELEASE_CREATED_SIGNED','release',$3,$4)`,
    [generateUuid(), ctx.email, id, JSON.stringify({ source: 'platform_update', module: 'updates', version: input.version, channel: input.channel, sha256: sha, summary: input.changelogAr })]
  );

  return { id, version: input.version.trim(), artifactSha256: sha, signatureB64: sig, signatureValid: true };
}

/**
 * Checks whether a tenant is entitled to install a specific release:
 * - Critical security updates (`security_critical`) are ALWAYS entitled (even for expired maintenance lifetime)
 * - Monthly/Annual subscriptions receive all updates while active
 * - Lifetime licenses receive feature updates until `cloud_support_ends_at`
 */
export function checkTenantUpdateEntitlement(tenantSub: {
  saleType: string;
  subStatus: string;
  cloudSupportEndsAt: string | null;
  endsAt: string | null;
}, releaseChannel: string, nowMs = Date.now()): { entitled: boolean; reason: string } {
  if (releaseChannel === 'security_critical') {
    return { entitled: true, reason: 'Critical security updates are entitled on all active/lifetime installations.' };
  }
  if (tenantSub.saleType === 'lifetime') {
    if (!tenantSub.cloudSupportEndsAt || Date.parse(tenantSub.cloudSupportEndsAt) >= nowMs) {
      return { entitled: true, reason: 'Lifetime license within active updates & cloud support window.' };
    }
    return { entitled: false, reason: 'Lifetime core usage remains valid, but feature-update maintenance period has expired.' };
  }
  if (tenantSub.subStatus !== 'active') {
    return { entitled: false, reason: `Subscription status is '${tenantSub.subStatus}'.` };
  }
  if (tenantSub.endsAt && Date.parse(tenantSub.endsAt) < nowMs) {
    return { entitled: false, reason: 'Subscription period has ended.' };
  }
  return { entitled: true, reason: 'Active subscription entitled to release updates.' };
}

/**
 * Executes a rollout action (`start_rollout`, `pause`, `rollback`, `complete`)
 * AND when deploying a DB migration, ALWAYS takes an encrypted AES-256-GCM backup BEFORE running migration!
 */
export async function executeReleaseAction(
  ctx: AuthContext,
  input: {
    releaseId: string;
    action: 'start_rollout' | 'pause' | 'rollback' | 'complete' | 'run_safe_migration';
    rolloutPercent?: number;
    targetMode?: 'all' | 'canary' | 'selected';
    targetTenantIds?: string[];
    reason?: string;
  },
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const keyring = getPlatformKeyring(manager.getBaseDataDir());

  const rRows = await central.queryRaw<{
    id: string; version: string; channel: string; db_migration_version: number; artifact_sha256: string; signature_b64: string;
  }>('SELECT * FROM public.releases WHERE id = $1', [input.releaseId]);
  const rel = rRows[0];
  if (!rel) throw new DomainError('NOT_FOUND', 'Release not found', 404);

  // Verify digital signature before deploying or migrating!
  const sigOk = verifyEd25519(
    canonicalJson({ version: rel.version, channel: rel.channel, dbMigrationVersion: rel.db_migration_version, artifactSha256: rel.artifact_sha256 }),
    rel.signature_b64,
    keyring.updatePublicKeyPem
  );
  if (!sigOk) {
    throw new DomainError('INVALID_RELEASE_SIGNATURE', 'Release Ed25519 digital signature verification FAILED. Deployment blocked.', 422);
  }

  if (input.action === 'pause') {
    await central.queryRaw(`UPDATE public.releases SET status = 'paused' WHERE id = $1`, [rel.id]);
    await central.queryRaw(`UPDATE public.release_rollouts SET status = 'paused', halted_reason = $1, updated_at = NOW() WHERE release_id = $2`, [input.reason || 'Paused by owner', rel.id]);
    await central.queryRaw(
      `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json) VALUES ($1,$2,'RELEASE_PAUSED','release',$3,$4)`,
      [generateUuid(), ctx.email, rel.id, JSON.stringify({ source: 'platform_update', module: 'updates', version: rel.version, reason: input.reason || 'Paused by owner' })]
    );
    return { releaseId: rel.id, status: 'paused' };
  }

  if (input.action === 'rollback') {
    await central.queryRaw(`UPDATE public.releases SET status = 'rolled_back' WHERE id = $1`, [rel.id]);
    await central.queryRaw(`UPDATE public.release_rollouts SET status = 'rolled_back', halted_reason = $1, updated_at = NOW() WHERE release_id = $2`, [input.reason || 'Rolled back defective release', rel.id]);
    await central.queryRaw(`UPDATE public.device_update_statuses SET status = 'rolled_back', error_message = $1, updated_at = NOW() WHERE release_id = $2`, [input.reason || 'Rolled back to previous stable release', rel.id]);
    await central.queryRaw(
      `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json) VALUES ($1,$2,'RELEASE_ROLLED_BACK','release',$3,$4)`,
      [generateUuid(), ctx.email, rel.id, JSON.stringify({ source: 'platform_update', module: 'updates', version: rel.version, reason: input.reason })]
    );
    return { releaseId: rel.id, status: 'rolled_back' };
  }

  if (input.action === 'complete') {
    await central.queryRaw(`UPDATE public.releases SET status = 'completed' WHERE id = $1`, [rel.id]);
    await central.queryRaw(`UPDATE public.release_rollouts SET status = 'completed', rollout_percent = 100, updated_at = NOW() WHERE release_id = $1`, [rel.id]);
    await central.queryRaw(
      `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json) VALUES ($1,$2,'RELEASE_COMPLETED','release',$3,$4)`,
      [generateUuid(), ctx.email, rel.id, JSON.stringify({ source: 'platform_update', module: 'updates', version: rel.version })]
    );
    return { releaseId: rel.id, status: 'completed' };
  }

  // Resolve targeted tenants for rollout / safe backup-before-migration
  const allTenants = await central.queryRaw<{
    id: string; slug: string; company_name: string; db_version: number; is_beta_canary: boolean;
    sale_type: string; sub_status: string; cloud_support_ends_at: string | null; ends_at: string | null;
  }>(`
    SELECT t.id, t.slug, t.company_name, t.db_version, t.is_beta_canary,
      COALESCE(s.sale_type,'monthly') AS sale_type, COALESCE(s.status,'active') AS sub_status,
      s.cloud_support_ends_at::text, s.ends_at::text
    FROM public.tenants t
    LEFT JOIN LATERAL (SELECT * FROM public.subscriptions s2 WHERE s2.tenant_id = t.id ORDER BY s2.created_at DESC LIMIT 1) s ON TRUE
  `);

  const mode = input.targetMode ?? 'canary';
  const targeted = allTenants.filter((t) => {
    if (mode === 'all') return true;
    if (mode === 'canary') return t.is_beta_canary;
    return (input.targetTenantIds ?? []).includes(t.id);
  });

  if (input.action === 'start_rollout') {
    await central.queryRaw(`UPDATE public.releases SET status = 'rolling_out' WHERE id = $1`, [rel.id]);
    await central.queryRaw(
      `INSERT INTO public.release_rollouts (id, release_id, rollout_percent, target_mode, target_tenant_ids_json, status)
       VALUES ($1,$2,$3,$4,$5,'active')`,
      [generateUuid(), rel.id, input.rolloutPercent ?? 25, mode, JSON.stringify(targeted.map((t) => t.id))]
    );
  }

  // Mandatory Pre-Migration Backup + Migration + Device status tracking
  const migrationResults: { tenantSlug: string; entitled: boolean; reason: string; backupId?: string; applied?: number[]; currentVersion?: number }[] = [];

  for (const t of targeted) {
    const ent = checkTenantUpdateEntitlement(
      { saleType: t.sale_type, subStatus: t.sub_status, cloudSupportEndsAt: t.cloud_support_ends_at, endsAt: t.ends_at },
      rel.channel
    );
    if (!ent.entitled) {
      migrationResults.push({ tenantSlug: t.slug, entitled: false, reason: ent.reason });
      continue;
    }

    // ALWAYS take an encrypted AES-256-GCM backup BEFORE touching tenant DB schema!
    const backup = await createEncryptedTenantBackup(
      ctx,
      { label: `Pre-migration v${rel.db_migration_version} (${rel.version})`, triggerType: 'pre_migration', tenantSlugOverride: t.slug },
      manager
    );

    const mig = await manager.runTenantMigrations(t.slug, rel.db_migration_version, backup.id);
    await central.queryRaw('UPDATE public.tenants SET db_version = $1, updated_at = NOW() WHERE id = $2', [mig.currentVersion, t.id]);

    // Update devices of this tenant
    const devs = await central.queryRaw<{ id: string }>('SELECT id FROM public.devices WHERE tenant_id = $1', [t.id]);
    for (const d of devs) {
      await central.queryRaw(
        `INSERT INTO public.device_update_statuses (id, release_id, tenant_id, device_id, status, backup_id)
         VALUES ($1,$2,$3,$4,'installed',$5)`,
        [generateUuid(), rel.id, t.id, d.id, backup.id]
      );
      await central.queryRaw('UPDATE public.devices SET app_version = $1 WHERE id = $2', [rel.version, d.id]);
    }

    migrationResults.push({
      tenantSlug: t.slug,
      entitled: true,
      reason: ent.reason,
      backupId: backup.id,
      applied: mig.applied,
      currentVersion: mig.currentVersion,
    });
  }

  await central.queryRaw(
    `INSERT INTO public.central_audit_logs (id, actor, action, target_type, target_id, details_json) VALUES ($1,$2,$3,'release',$4,$5)`,
    [
      generateUuid(),
      ctx.email,
      input.action === 'start_rollout' ? 'RELEASE_ROLLOUT_STARTED' : 'RELEASE_MIGRATION_EXECUTED',
      rel.id,
      JSON.stringify({
        source: 'platform_update',
        module: 'updates',
        version: rel.version,
        targetMode: mode,
        rolloutPercent: input.rolloutPercent ?? (input.action === 'start_rollout' ? 25 : 100),
        migratedTenants: migrationResults.filter((m) => m.entitled).map((m) => m.tenantSlug),
      }),
    ]
  );

  return { releaseId: rel.id, version: rel.version, status: 'rolling_out', signatureVerified: true, migrationResults };
}

export async function updateRelease(
  ctx: AuthContext,
  releaseId: string,
  input: { version?: string; channel?: string; changelogAr?: string; changelogEn?: string; status?: string; minCompatibleVersion?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const rows = await central.queryRaw<Record<string, unknown>>('SELECT * FROM public.releases WHERE id = $1', [releaseId]);
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Release not found', 404);

  await central.queryRaw(
    `UPDATE public.releases
     SET version = $1, channel = $2, changelog_ar = $3, changelog_en = $4, status = $5, min_compatible_version = $6
     WHERE id = $7`,
    [
      input.version?.trim() || ex.version,
      input.channel?.trim() || ex.channel,
      input.changelogAr !== undefined ? input.changelogAr : ex.changelog_ar,
      input.changelogEn !== undefined ? input.changelogEn : ex.changelog_en,
      input.status?.trim() || ex.status,
      input.minCompatibleVersion?.trim() || ex.min_compatible_version,
      releaseId,
    ]
  );
  return (await central.queryRaw('SELECT * FROM public.releases WHERE id = $1', [releaseId]))[0];
}

export async function deleteRelease(
  ctx: AuthContext,
  releaseId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  assertSuperAdmin(ctx);
  const central = await manager.getCentral();
  const rows = await central.queryRaw<{ id: string; version: string }>('SELECT id, version FROM public.releases WHERE id = $1', [releaseId]);
  if (!rows[0]) throw new DomainError('NOT_FOUND', 'Release not found', 404);
  await central.queryRaw('DELETE FROM public.releases WHERE id = $1', [releaseId]);
  return { deleted: true, id: releaseId };
}
