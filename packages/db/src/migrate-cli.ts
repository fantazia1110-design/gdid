import { getDbManager } from './manager';
import { CURRENT_TENANT_SCHEMA_VERSION } from './ddl';

async function main() {
  const manager = getDbManager();
  const central = await manager.getCentral();
  const tenants = await central.queryRaw<{ slug: string; db_version: number }>(
    'SELECT slug, db_version FROM public.tenants ORDER BY created_at ASC'
  );
  const target = Number(process.argv[2] ?? CURRENT_TENANT_SCHEMA_VERSION);
  console.log(`[BRAVO Migrate] Checking ${tenants.length} isolated tenant databases (target v${target})...`);
  for (const t of tenants) {
    const res = await manager.runTenantMigrations(t.slug, target, `cli-pre-mig-${Date.now()}`);
    await central.queryRaw('UPDATE public.tenants SET db_version = $1, updated_at = NOW() WHERE slug = $2', [res.currentVersion, t.slug]);
    console.log(`  - ${t.slug}: applied=${JSON.stringify(res.applied)} currentVersion=v${res.currentVersion}`);
  }
  await manager.closeAll();
}

main().catch((err) => {
  console.error('[BRAVO Migrate] Failed:', err);
  process.exit(1);
});
