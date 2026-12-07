import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateUuid,
  type EncryptedBlob,
} from '@bravo/core';
import {
  getDbManager,
  getPlatformKeyring,
  parseAndValidatePostgresUrl,
  testAndInitPostgresConnection,
  type MultiTenantDbManager,
  type PostgresProbeResult,
} from '@bravo/db';
import { DomainError, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import {
  exportEncryptedSyncBundle,
  importEncryptedSyncBundle,
  saveNetworkHubConfig,
  type EncryptedSyncBundleEnvelope,
} from './network-license.service';
import { publishRealtimeEvent } from './realtime';

const execFileAsync = promisify(execFile);

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export interface CloudflareRuntimeStatus {
  installed: boolean;
  binaryPath: string | null;
  running: boolean;
  starting: boolean;
  autoRestart: boolean;
  publicUrl: string | null;
  pid: number | null;
  startedAt: string | null;
  restartCount: number;
  lastError: string | null;
  recentLogs: string[];
  installSupported: boolean;
  downloadUrl: string | null;
}

export interface TailscaleRuntimeStatus {
  installed: boolean;
  binaryPath: string | null;
  backendState: 'NotInstalled' | 'Running' | 'NeedsLogin' | 'Stopped' | 'Unknown';
  ip: string | null;
  dnsName: string | null;
  publicUrl: string | null;
  authUrl: string | null;
  peersOnline: number;
  servingActive: boolean;
  lastError: string | null;
}

export interface AutoFolderSyncLogEntry {
  at: string;
  action: 'export' | 'import' | 'skip' | 'error';
  fileName: string;
  detail: string;
}

export interface AutoFolderSyncConfig {
  enabled: boolean;
  folderPath: string;
  intervalMinutes: number;
  branchCode: string;
  autoExport: boolean;
  autoImport: boolean;
  hasPassphrase: boolean;
  lastExportAt: string | null;
  lastImportAt: string | null;
  lastCheckAt: string | null;
  lastError: string | null;
  filesExported: number;
  filesImported: number;
  watcherActive: boolean;
  recentLogs: AutoFolderSyncLogEntry[];
}

interface StoredAutoFolderSyncConfig {
  enabled: boolean;
  folderPath: string;
  intervalMinutes: number;
  branchCode: string;
  autoExport: boolean;
  autoImport: boolean;
  encryptedPassphrase?: EncryptedBlob | null;
  appliedHashes: string[];
  lastExportAt: string | null;
  lastImportAt: string | null;
  lastCheckAt: string | null;
  lastError: string | null;
  filesExported: number;
  filesImported: number;
  recentLogs: AutoFolderSyncLogEntry[];
}

export interface SuggestedSyncFolder {
  id: string;
  labelAr: string;
  provider: 'local' | 'gdrive' | 'onedrive' | 'dropbox' | 'icloud';
  path: string;
  exists: boolean;
}

export interface ByoDbSavedStatus {
  configured: boolean;
  provider: string;
  hostHint: string;
  configFilePath: string;
  activeDriver: 'pglite' | 'postgres';
  restartRequired: boolean;
  appliedAt: string | null;
  appliedBy: string | null;
  lastTestOk: boolean | null;
  lastTestLatencyMs: number | null;
  lastServerVersion: string | null;
}

/* -------------------------------------------------------------------------- */
/* Singleton Runtime State (survives Next.js route reloads)                   */
/* -------------------------------------------------------------------------- */

interface AutomationRuntime {
  cf: {
    proc: ChildProcess | null;
    port: number;
    tenantSlug: string | null;
    running: boolean;
    starting: boolean;
    autoRestart: boolean;
    stopRequested: boolean;
    publicUrl: string | null;
    startedAt: string | null;
    restartCount: number;
    restartTimer: ReturnType<typeof setTimeout> | null;
    lastError: string | null;
    recentLogs: string[];
  };
  tailscaleServing: boolean;
  folderTimers: Map<
    string,
    {
      interval: ReturnType<typeof setInterval>;
      watcher: fs.FSWatcher | null;
      debounce: ReturnType<typeof setTimeout> | null;
      running: boolean;
    }
  >;
  exitHookRegistered: boolean;
}

const g = globalThis as unknown as { __bravoNetAuto?: AutomationRuntime };

function getRuntime(): AutomationRuntime {
  if (!g.__bravoNetAuto) {
    g.__bravoNetAuto = {
      cf: {
        proc: null,
        port: Number(process.env.PORT || 3000),
        tenantSlug: null,
        running: false,
        starting: false,
        autoRestart: true,
        stopRequested: false,
        publicUrl: null,
        startedAt: null,
        restartCount: 0,
        restartTimer: null,
        lastError: null,
        recentLogs: [],
      },
      tailscaleServing: false,
      folderTimers: new Map(),
      exitHookRegistered: false,
    };
  }
  if (!g.__bravoNetAuto.exitHookRegistered) {
    g.__bravoNetAuto.exitHookRegistered = true;
    const cleanup = () => {
      stopAllNetworkAutomation();
    };
    process.once('exit', cleanup);
  }
  return g.__bravoNetAuto;
}

export function stopAllNetworkAutomation(): void {
  const rt = g.__bravoNetAuto;
  if (!rt) return;
  rt.cf.stopRequested = true;
  if (rt.cf.restartTimer) {
    clearTimeout(rt.cf.restartTimer);
    rt.cf.restartTimer = null;
  }
  if (rt.cf.proc && !rt.cf.proc.killed) {
    try {
      rt.cf.proc.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  rt.cf.proc = null;
  rt.cf.running = false;
  rt.cf.starting = false;

  for (const [, entry] of rt.folderTimers.entries()) {
    clearInterval(entry.interval);
    if (entry.debounce) clearTimeout(entry.debounce);
    try {
      entry.watcher?.close();
    } catch {
      // ignore
    }
  }
  rt.folderTimers.clear();
}

/* -------------------------------------------------------------------------- */
/* Tenant settings helpers                                                    */
/* -------------------------------------------------------------------------- */

async function readSetting<T>(
  conn: Awaited<ReturnType<typeof openVerifiedTenant>>,
  engine: string,
  key: string
): Promise<T | null> {
  const rows = await conn.queryRaw<{ value_json: string }>(
    `SELECT value_json FROM public.settings WHERE engine = $1 AND key = $2 AND section_scope = 'global' LIMIT 1`,
    [engine, key]
  );
  if (!rows[0]) return null;
  try {
    return JSON.parse(rows[0].value_json) as T;
  } catch {
    return null;
  }
}

async function writeSetting(
  conn: Awaited<ReturnType<typeof openVerifiedTenant>>,
  engine: string,
  key: string,
  value: unknown,
  updatedBy: string
): Promise<void> {
  const json = JSON.stringify(value);
  const existing = await conn.queryRaw<{ id: string }>(
    `SELECT id FROM public.settings WHERE engine = $1 AND key = $2 AND section_scope = 'global' LIMIT 1`,
    [engine, key]
  );
  if (existing[0]) {
    await conn.queryRaw(
      `UPDATE public.settings SET value_json = $1, enabled = TRUE, updated_by = $2, updated_at = NOW() WHERE id = $3`,
      [json, updatedBy, existing[0].id]
    );
  } else {
    await conn.queryRaw(
      `INSERT INTO public.settings (id, engine, key, section_scope, value_json, default_json, enabled, updated_by, updated_at)
       VALUES ($1,$2,$3,'global',$4,$4,TRUE,$5,NOW())`,
      [generateUuid(), engine, key, json, updatedBy]
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Binary detection & safe official Cloudflare download                       */
/* -------------------------------------------------------------------------- */

async function locateBinary(name: string, dataDir: string): Promise<string | null> {
  const isWin = process.platform === 'win32';
  const ext = isWin ? '.exe' : '';
  const localCandidate = path.join(dataDir, 'bin', `${name}${ext}`);
  if (fs.existsSync(localCandidate)) {
    return localCandidate;
  }
  try {
    const cmd = isWin ? 'where' : 'which';
    const { stdout } = await execFileAsync(cmd, [name], { timeout: 2000 });
    const first = stdout.trim().split(/\r?\n/)[0]?.trim();
    if (first && fs.existsSync(first)) return first;
  } catch {
    // not in PATH
  }
  return null;
}

export function getCloudflaredDownloadInfo(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): { supported: boolean; url: string | null; fileName: string } {
  const base = 'https://github.com/cloudflare/cloudflared/releases/latest/download';
  if (platform === 'linux') {
    if (arch === 'x64') return { supported: true, url: `${base}/cloudflared-linux-amd64`, fileName: 'cloudflared' };
    if (arch === 'arm64') return { supported: true, url: `${base}/cloudflared-linux-arm64`, fileName: 'cloudflared' };
  }
  if (platform === 'win32') {
    if (arch === 'x64') return { supported: true, url: `${base}/cloudflared-windows-amd64.exe`, fileName: 'cloudflared.exe' };
    if (arch === 'ia32') return { supported: true, url: `${base}/cloudflared-windows-386.exe`, fileName: 'cloudflared.exe' };
  }
  return { supported: false, url: null, fileName: platform === 'win32' ? 'cloudflared.exe' : 'cloudflared' };
}

function downloadFileFollowingRedirects(urlStr: string, destPath: string, maxRedirects = 5): Promise<number> {
  return new Promise((resolve, reject) => {
    const allowedHosts = new Set([
      'github.com',
      'objects.githubusercontent.com',
      'release-assets.githubusercontent.com',
      'codeload.github.com',
    ]);
    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch {
      reject(new Error('INVALID_DOWNLOAD_URL'));
      return;
    }
    if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname)) {
      reject(new Error(`UNTRUSTED_DOWNLOAD_HOST: ${parsed.hostname}`));
      return;
    }
    const req = https.get(
      urlStr,
      { headers: { 'User-Agent': 'BravoERP-AutoInstaller/2027' }, timeout: 25_000 },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (maxRedirects <= 0) {
            reject(new Error('TOO_MANY_REDIRECTS'));
            return;
          }
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          downloadFileFollowingRedirects(nextUrl, destPath, maxRedirects - 1).then(resolve, reject);
          return;
        }
        if (status !== 200) {
          res.resume();
          reject(new Error(`HTTP_${status}`));
          return;
        }
        const tmpFile = `${destPath}.part`;
        const out = fs.createWriteStream(tmpFile, { mode: 0o755 });
        let bytes = 0;
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length;
        });
        res.pipe(out);
        out.on('finish', () => {
          out.close(() => {
            fs.renameSync(tmpFile, destPath);
            if (process.platform !== 'win32') {
              try {
                fs.chmodSync(destPath, 0o755);
              } catch {
                // ignore
              }
            }
            resolve(bytes);
          });
        });
        out.on('error', (err) => {
          try {
            fs.unlinkSync(tmpFile);
          } catch {
            // ignore
          }
          reject(err);
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('DOWNLOAD_TIMEOUT'));
    });
    req.on('error', reject);
  });
}

/* -------------------------------------------------------------------------- */
/* 1) Automatic Cloudflare Tunnel Manager                                     */
/* -------------------------------------------------------------------------- */

function appendCfLog(line: string) {
  const rt = getRuntime();
  const clean = line.replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!clean) return;
  rt.cf.recentLogs.push(clean);
  if (rt.cf.recentLogs.length > 25) {
    rt.cf.recentLogs.splice(0, rt.cf.recentLogs.length - 25);
  }
}

export async function getCloudflareStatus(dataDir: string): Promise<CloudflareRuntimeStatus> {
  const rt = getRuntime();
  const bin = await locateBinary('cloudflared', dataDir);
  const dl = getCloudflaredDownloadInfo();
  return {
    installed: Boolean(bin),
    binaryPath: bin,
    running: rt.cf.running,
    starting: rt.cf.starting,
    autoRestart: rt.cf.autoRestart,
    publicUrl: rt.cf.publicUrl,
    pid: rt.cf.proc?.pid ?? null,
    startedAt: rt.cf.startedAt,
    restartCount: rt.cf.restartCount,
    lastError: rt.cf.lastError,
    recentLogs: rt.cf.recentLogs.slice(-10),
    installSupported: dl.supported,
    downloadUrl: dl.url,
  };
}

export async function installCloudflaredBinary(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager()
): Promise<{ installed: boolean; binaryPath: string; bytes: number }> {
  requirePerm(ctx, 'settings', 'settings');
  const dataDir = manager.getBaseDataDir();
  const existing = await locateBinary('cloudflared', dataDir);
  if (existing) {
    const stat = fs.statSync(existing);
    return { installed: true, binaryPath: existing, bytes: stat.size };
  }
  const info = getCloudflaredDownloadInfo();
  if (!info.supported || !info.url) {
    throw new DomainError(
      'UNSUPPORTED_PLATFORM',
      'التحميل التلقائي المباشر يدعم Windows (x64/x86) و Linux (amd64/arm64). على macOS استخدم ملف التشغيل التلقائي (.sh) أو brew install cloudflared.',
      400
    );
  }
  const binDir = path.join(dataDir, 'bin');
  fs.mkdirSync(binDir, { recursive: true });
  const dest = path.join(binDir, info.fileName);
  try {
    const bytes = await downloadFileFollowingRedirects(info.url, dest);
    return { installed: true, binaryPath: dest, bytes };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'download_failed';
    throw new DomainError(
      'CLOUDFLARED_DOWNLOAD_FAILED',
      `تعذر تحميل cloudflared تلقائيًا من GitHub (${reason}). تأكد من توفر الإنترنت أو حمّل ملف التشغيل السريع (.bat / .sh) لتثبيته على جهاز الشركة.`,
      502
    );
  }
}

export async function startCloudflareTunnelAuto(
  ctx: AuthContext,
  opts?: { port?: number; autoRestart?: boolean; autoInstall?: boolean },
  manager: MultiTenantDbManager = getDbManager()
): Promise<CloudflareRuntimeStatus> {
  requirePerm(ctx, 'settings', 'settings');
  const rt = getRuntime();
  const dataDir = manager.getBaseDataDir();
  const port = opts?.port && opts.port > 0 ? opts.port : Number(process.env.PORT || 3000);
  rt.cf.autoRestart = opts?.autoRestart !== false;

  if (rt.cf.running && rt.cf.proc && !rt.cf.proc.killed && rt.cf.publicUrl) {
    return getCloudflareStatus(dataDir);
  }

  let bin = await locateBinary('cloudflared', dataDir);
  if (!bin && opts?.autoInstall) {
    const res = await installCloudflaredBinary(ctx, manager);
    bin = res.binaryPath;
  }
  if (!bin) {
    throw new DomainError(
      'CLOUDFLARED_NOT_INSTALLED',
      'أداة cloudflared غير مثبتة على هذا الجهاز بعد. اضغط «تثبيت cloudflared تلقائيًا» أو «تحميل ملف التشغيل (.bat / .sh)».',
      400
    );
  }

  // Stop any stale process before starting fresh
  if (rt.cf.proc && !rt.cf.proc.killed) {
    rt.cf.stopRequested = true;
    try {
      rt.cf.proc.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  if (rt.cf.restartTimer) {
    clearTimeout(rt.cf.restartTimer);
    rt.cf.restartTimer = null;
  }

  rt.cf.stopRequested = false;
  rt.cf.starting = true;
  rt.cf.running = false;
  rt.cf.publicUrl = null;
  rt.cf.lastError = null;
  rt.cf.port = port;
  rt.cf.tenantSlug = ctx.tenantSlug;
  rt.cf.recentLogs = [];

  const launchOnce = (): Promise<string | null> =>
    new Promise((resolve) => {
      let resolved = false;
      const done = (url: string | null) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(waitTimer);
        resolve(url);
      };

      const child = spawn(
        bin!,
        ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`],
        { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
      );
      if (typeof child.unref === 'function') child.unref();
      rt.cf.proc = child;
      rt.cf.startedAt = new Date().toISOString();

      const urlRe = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;
      const handleChunk = (buf: Buffer) => {
        const text = buf.toString('utf8');
        for (const line of text.split(/\r?\n/)) {
          if (!line.trim()) continue;
          appendCfLog(line);
          const m = line.match(urlRe);
          if (m && !rt.cf.publicUrl) {
            rt.cf.publicUrl = m[0];
            rt.cf.running = true;
            rt.cf.starting = false;
            void saveNetworkHubConfig(
              ctx,
              { mode: 'cloudflare_tunnel', remoteTunnelUrl: m[0] },
              manager
            ).catch(() => undefined);
            publishRealtimeEvent({
              tenantSlug: ctx.tenantSlug,
              type: 'mutation',
              module: 'network',
              actorUserId: ctx.userId,
              actorName: ctx.fullName,
              summaryAr: `تم تشغيل نفق Cloudflare تلقائيًا: ${m[0]}`,
              summaryEn: `Cloudflare Tunnel live: ${m[0]}`,
            });
            done(m[0]);
          }
        }
      };

      child.stdout?.on('data', handleChunk);
      child.stderr?.on('data', handleChunk);

      child.on('error', (err) => {
        rt.cf.lastError = err.message;
        rt.cf.running = false;
        rt.cf.starting = false;
        appendCfLog(`ERROR: ${err.message}`);
        done(null);
      });

      child.on('exit', (code) => {
        rt.cf.running = false;
        rt.cf.starting = false;
        rt.cf.proc = null;
        appendCfLog(`Exited with code ${code ?? 'null'}`);
        done(null);
        if (!rt.cf.stopRequested && rt.cf.autoRestart && rt.cf.restartCount < 5) {
          rt.cf.restartCount += 1;
          rt.cf.restartTimer = setTimeout(() => {
            if (!rt.cf.stopRequested) {
              rt.cf.publicUrl = null;
              void launchOnce();
            }
          }, 5000);
          if (typeof rt.cf.restartTimer.unref === 'function') rt.cf.restartTimer.unref();
        }
      });

      const waitTimer = setTimeout(() => {
        rt.cf.starting = false;
        if (!rt.cf.publicUrl && rt.cf.proc && !rt.cf.proc.killed) {
          rt.cf.running = true; // still establishing in background
        }
        done(rt.cf.publicUrl);
      }, 12_000);
    });

  await launchOnce();
  return getCloudflareStatus(dataDir);
}

export async function stopCloudflareTunnelAuto(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager()
): Promise<CloudflareRuntimeStatus> {
  requirePerm(ctx, 'settings', 'settings');
  const rt = getRuntime();
  rt.cf.stopRequested = true;
  if (rt.cf.restartTimer) {
    clearTimeout(rt.cf.restartTimer);
    rt.cf.restartTimer = null;
  }
  if (rt.cf.proc && !rt.cf.proc.killed) {
    try {
      rt.cf.proc.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  rt.cf.proc = null;
  rt.cf.running = false;
  rt.cf.starting = false;
  rt.cf.publicUrl = null;
  rt.cf.restartCount = 0;
  appendCfLog('Stopped by administrator');
  return getCloudflareStatus(manager.getBaseDataDir());
}

/* -------------------------------------------------------------------------- */
/* 2) Automatic Tailscale VPN Manager                                         */
/* -------------------------------------------------------------------------- */

export async function getTailscaleStatus(dataDir: string, port = 3000): Promise<TailscaleRuntimeStatus> {
  const rt = getRuntime();
  const bin = await locateBinary('tailscale', dataDir);
  if (!bin) {
    return {
      installed: false,
      binaryPath: null,
      backendState: 'NotInstalled',
      ip: null,
      dnsName: null,
      publicUrl: null,
      authUrl: null,
      peersOnline: 0,
      servingActive: false,
      lastError: null,
    };
  }
  try {
    const { stdout } = await execFileAsync(bin, ['status', '--json'], { timeout: 3500 });
    const parsed = JSON.parse(stdout) as {
      BackendState?: string;
      AuthURL?: string;
      TailscaleIPs?: string[];
      Self?: { DNSName?: string; TailscaleIPs?: string[] };
      Peer?: Record<string, { Online?: boolean }>;
    };
    const rawState = parsed.BackendState || 'Unknown';
    const backendState: TailscaleRuntimeStatus['backendState'] =
      rawState === 'Running' || rawState === 'NeedsLogin' || rawState === 'Stopped'
        ? rawState
        : 'Unknown';
    const ip =
      (parsed.TailscaleIPs || parsed.Self?.TailscaleIPs || []).find((x) => x.includes('.')) ?? null;
    const dnsName = parsed.Self?.DNSName ? parsed.Self.DNSName.replace(/\.$/, '') : null;
    const peersOnline = parsed.Peer
      ? Object.values(parsed.Peer).filter((p) => Boolean(p?.Online)).length
      : 0;
    const publicUrl =
      backendState === 'Running'
        ? rt.tailscaleServing && dnsName
          ? `https://${dnsName}`
          : ip
            ? `http://${ip}:${port}`
            : dnsName
              ? `https://${dnsName}`
              : null
        : null;
    return {
      installed: true,
      binaryPath: bin,
      backendState,
      ip,
      dnsName,
      publicUrl,
      authUrl: parsed.AuthURL || null,
      peersOnline,
      servingActive: rt.tailscaleServing,
      lastError: null,
    };
  } catch (err) {
    return {
      installed: true,
      binaryPath: bin,
      backendState: 'Unknown',
      ip: null,
      dnsName: null,
      publicUrl: null,
      authUrl: null,
      peersOnline: 0,
      servingActive: false,
      lastError: err instanceof Error ? err.message : 'Unable to query Tailscale status',
    };
  }
}

export async function startTailscaleServeAuto(
  ctx: AuthContext,
  port = 3000,
  manager: MultiTenantDbManager = getDbManager()
): Promise<TailscaleRuntimeStatus> {
  requirePerm(ctx, 'settings', 'settings');
  const dataDir = manager.getBaseDataDir();
  const bin = await locateBinary('tailscale', dataDir);
  if (!bin) {
    throw new DomainError(
      'TAILSCALE_NOT_INSTALLED',
      'برنامج Tailscale غير مثبت على هذا الجهاز بعد. اضغط «تحميل ملف التشغيل (.bat / .sh)» لتثبيته تلقائيًا بضغطة واحدة.',
      400
    );
  }
  const st = await getTailscaleStatus(dataDir, port);
  if (st.backendState === 'NeedsLogin' && st.authUrl) {
    return st;
  }
  try {
    await execFileAsync(bin, ['serve', '--bg', `http://127.0.0.1:${port}`], { timeout: 8000 });
    getRuntime().tailscaleServing = true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'tailscale serve failed';
    // Even if HTTPS serve requires admin toggle in Tailnet, IP:port works directly when Running
    if (st.backendState !== 'Running') {
      throw new DomainError('TAILSCALE_START_FAILED', `تعذر تشغيل Tailscale تلقائيًا: ${msg}`, 400);
    }
  }
  const updated = await getTailscaleStatus(dataDir, port);
  if (updated.publicUrl) {
    await saveNetworkHubConfig(
      ctx,
      { mode: 'tailscale', remoteTunnelUrl: updated.publicUrl },
      manager
    );
  }
  return updated;
}

export async function stopTailscaleServeAuto(
  ctx: AuthContext,
  port = 3000,
  manager: MultiTenantDbManager = getDbManager()
): Promise<TailscaleRuntimeStatus> {
  requirePerm(ctx, 'settings', 'settings');
  const dataDir = manager.getBaseDataDir();
  const bin = await locateBinary('tailscale', dataDir);
  if (bin) {
    try {
      await execFileAsync(bin, ['serve', 'reset'], { timeout: 5000 });
    } catch {
      // ignore
    }
  }
  getRuntime().tailscaleServing = false;
  return getTailscaleStatus(dataDir, port);
}

/* -------------------------------------------------------------------------- */
/* 3) Auto BYO PostgreSQL (Neon / Supabase / Aiven)                           */
/* -------------------------------------------------------------------------- */

function getByoEnvFilePath(dataDir: string): string {
  return path.join(dataDir, 'config', 'byo-db.env');
}

export async function getByoDbStatus(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager()
): Promise<ByoDbSavedStatus> {
  const conn = await openVerifiedTenant(ctx, manager);
  const envPath = getByoEnvFilePath(manager.getBaseDataDir());
  const saved = await readSetting<{
    provider: string;
    hostHint: string;
    appliedAt: string;
    appliedBy: string;
    lastTestOk: boolean | null;
    lastTestLatencyMs: number | null;
    lastServerVersion: string | null;
  }>(conn, 'network', 'byo_db_meta');
  const configured = Boolean(saved?.hostHint && fs.existsSync(envPath));
  return {
    configured,
    provider: saved?.provider ?? 'none',
    hostHint: saved?.hostHint ?? '',
    configFilePath: envPath,
    activeDriver: manager.getDriver(),
    restartRequired: configured && manager.getDriver() !== 'postgres',
    appliedAt: saved?.appliedAt ?? null,
    appliedBy: saved?.appliedBy ?? null,
    lastTestOk: saved?.lastTestOk ?? null,
    lastTestLatencyMs: saved?.lastTestLatencyMs ?? null,
    lastServerVersion: saved?.lastServerVersion ?? null,
  };
}

export async function testByoPostgresAuto(
  ctx: AuthContext,
  connectionString: string
): Promise<PostgresProbeResult> {
  requirePerm(ctx, 'settings', 'settings');
  return testAndInitPostgresConnection(connectionString, { timeoutMs: 5000, initSchema: 'none' });
}

export async function applyByoPostgresAuto(
  ctx: AuthContext,
  input: {
    provider: 'supabase' | 'neon' | 'aiven' | 'self_hosted';
    connectionString: string;
    tenantTemplate?: string;
    verifyFirst?: boolean;
    initSchema?: boolean;
  },
  manager: MultiTenantDbManager = getDbManager()
): Promise<{ status: ByoDbSavedStatus; probe: PostgresProbeResult | null }> {
  requirePerm(ctx, 'settings', 'settings');
  let parsedInfo: ReturnType<typeof parseAndValidatePostgresUrl>;
  try {
    parsedInfo = parseAndValidatePostgresUrl(input.connectionString);
  } catch (err) {
    throw new DomainError('INVALID_DATABASE_URL', err instanceof Error ? err.message : 'رابط غير صالح', 400);
  }

  let probe: PostgresProbeResult | null = null;
  if (input.verifyFirst !== false || input.initSchema) {
    probe = await testAndInitPostgresConnection(input.connectionString, {
      timeoutMs: 6000,
      initSchema: input.initSchema ? 'both' : 'none',
    });
    if (!probe.ok) {
      throw new DomainError(
        'BYO_DB_CONNECT_FAILED',
        `تعذر الاتصال بقاعدة البيانات: ${probe.errorMessage || 'خطأ غير معروف'}`,
        400,
        { probe }
      );
    }
  }

  // Safely build tenant template without exposing raw password anywhere in DB/API responses
  const rawConn = input.connectionString.trim().replace(/[\r\n]/g, '');
  const safeTemplate = (input.tenantTemplate || '').trim().replace(/[\r\n]/g, '') || rawConn;

  const envPath = getByoEnvFilePath(manager.getBaseDataDir());
  fs.mkdirSync(path.dirname(envPath), { recursive: true });
  const content = [
    `# Auto-generated by BRAVO ERP 2027 (mode 0600 — keep private, never commit to Git)`,
    `# Provider: ${input.provider} | Host: ${parsedInfo.hostHint} | Saved: ${new Date().toISOString()}`,
    `BRAVO_DB_DRIVER=postgres`,
    `BRAVO_CENTRAL_DATABASE_URL=${JSON.stringify(rawConn)}`,
    `BRAVO_TENANT_DATABASE_URL_TEMPLATE=${JSON.stringify(safeTemplate)}`,
    `BRAVO_PGBOUNCER_MODE=transaction`,
    `UV_THREADPOOL_SIZE=16`,
    ``,
  ].join('\n');
  fs.writeFileSync(envPath, content, { encoding: 'utf8', mode: 0o600 });

  const conn = await openVerifiedTenant(ctx, manager);
  const meta = {
    provider: input.provider,
    hostHint: parsedInfo.hostHint,
    appliedAt: new Date().toISOString(),
    appliedBy: ctx.fullName,
    lastTestOk: probe ? probe.ok : null,
    lastTestLatencyMs: probe ? probe.latencyMs : null,
    lastServerVersion: probe ? probe.serverVersion : null,
  };
  await writeSetting(conn, 'network', 'byo_db_meta', meta, ctx.fullName);
  await saveNetworkHubConfig(
    ctx,
    { mode: 'byo_postgres', byoDbProvider: input.provider, byoDbHostHint: parsedInfo.hostHint },
    manager
  );
  await recordAudit(conn, ctx, {
    action: 'BYO_DB_CONFIG_SAVED',
    module: 'network',
    entityType: 'byo_postgres',
    entityId: ctx.tenantSlug,
    after: { provider: input.provider, hostHint: parsedInfo.hostHint, schemaInitialized: Boolean(input.initSchema) },
  });

  return { status: await getByoDbStatus(ctx, manager), probe };
}

export async function resetByoPostgresToLocal(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager()
): Promise<ByoDbSavedStatus> {
  requirePerm(ctx, 'settings', 'settings');
  const envPath = getByoEnvFilePath(manager.getBaseDataDir());
  if (fs.existsSync(envPath)) {
    fs.unlinkSync(envPath);
  }
  const conn = await openVerifiedTenant(ctx, manager);
  await writeSetting(conn, 'network', 'byo_db_meta', null, ctx.fullName);
  await saveNetworkHubConfig(
    ctx,
    { mode: 'lan_only', byoDbProvider: 'none', byoDbHostHint: '' },
    manager
  );
  return getByoDbStatus(ctx, manager);
}

/* -------------------------------------------------------------------------- */
/* 4) Auto Encrypted Folder Sync (Google Drive / OneDrive / Dropbox / USB)    */
/* -------------------------------------------------------------------------- */

const FORBIDDEN_SYSTEM_PREFIXES = [
  '/etc',
  '/bin',
  '/sbin',
  '/usr',
  '/proc',
  '/sys',
  '/dev',
  '/boot',
  '/root',
  '/var/run',
  'c:\\windows',
  'c:\\program files',
  'c:\\program files (x86)',
];

export function validateSyncFolderPath(rawPath: string, dataDir: string, tenantSlug: string): string {
  const defaultDir = path.resolve(dataDir, 'sync-share', tenantSlug);
  const trimmed = String(rawPath || '').trim();
  if (!trimmed) return defaultDir;

  if (trimmed.includes('\0')) {
    throw new DomainError('INVALID_FOLDER', 'مسار المجلد يحتوي على رموز غير مسموحة.', 400);
  }

  const expanded = trimmed.startsWith('~/') ? path.join(os.homedir(), trimmed.slice(2)) : trimmed;
  const resolved = path.isAbsolute(expanded)
    ? path.resolve(expanded)
    : path.resolve(dataDir, 'sync-share', expanded);

  const lower = resolved.toLowerCase();
  for (const bad of FORBIDDEN_SYSTEM_PREFIXES) {
    if (lower === bad || lower.startsWith(`${bad}/`) || lower.startsWith(`${bad}\\`)) {
      throw new DomainError('FORBIDDEN_FOLDER', 'غير مسموح باستخدام مجلدات نظام التشغيل للمزامنة.', 400);
    }
  }
  if (resolved === '/' || /^[a-z]:\\?$/i.test(resolved)) {
    throw new DomainError('FORBIDDEN_FOLDER', 'يرجى اختيار مجلد فرعي مخصص للمزامنة وليس القرص الجذري.', 400);
  }

  // Never allow writing sync files inside .git, cryptographic keys, or protected pre-declutter backups!
  const protectedDirs = [
    path.resolve(dataDir, 'keys'),
    path.resolve(dataDir, 'backups'),
    path.resolve(dataDir, 'pg'),
  ];
  for (const pDir of protectedDirs) {
    if (resolved === pDir || resolved.startsWith(pDir + path.sep)) {
      throw new DomainError('FORBIDDEN_FOLDER', 'لا يمكن استخدام مجلد المفاتيح أو النسخ الاحتياطي المحمي كمجلد مزامنة.', 400);
    }
  }
  if (resolved.split(path.sep).includes('.git')) {
    throw new DomainError('FORBIDDEN_FOLDER', 'غير مسموح بالوصول إلى مجلد .git.', 400);
  }

  return resolved;
}

export function detectSuggestedSyncFolders(dataDir: string, tenantSlug: string): SuggestedSyncFolder[] {
  const home = os.homedir();
  const candidates: Array<{ id: string; labelAr: string; provider: SuggestedSyncFolder['provider']; base: string; appendSub: boolean }> = [
    {
      id: 'local_default',
      labelAr: 'مجلد المزامنة الافتراضي (جاهز فورًا)',
      provider: 'local',
      base: path.resolve(dataDir, 'sync-share', tenantSlug),
      appendSub: false,
    },
    { id: 'gdrive_1', labelAr: 'Google Drive (مجلد مشترك تلقائي)', provider: 'gdrive', base: path.join(home, 'Google Drive'), appendSub: true },
    { id: 'gdrive_2', labelAr: 'Google Drive (My Drive)', provider: 'gdrive', base: path.join(home, 'My Drive'), appendSub: true },
    { id: 'onedrive', labelAr: 'Microsoft OneDrive (مجلد مشترك)', provider: 'onedrive', base: path.join(home, 'OneDrive'), appendSub: true },
    { id: 'dropbox', labelAr: 'Dropbox (مجلد مشترك)', provider: 'dropbox', base: path.join(home, 'Dropbox'), appendSub: true },
    {
      id: 'icloud',
      labelAr: 'iCloud Drive',
      provider: 'icloud',
      base: path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'),
      appendSub: true,
    },
  ];

  const out: SuggestedSyncFolder[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const exists = fs.existsSync(c.base);
    const full = c.appendSub ? path.join(c.base, 'BravoERP-Sync', tenantSlug) : c.base;
    if (seen.has(full)) continue;
    seen.add(full);
    if (c.provider === 'local' || exists) {
      out.push({ id: c.id, labelAr: c.labelAr, provider: c.provider, path: full, exists });
    }
  }
  // Always keep 1 Google Drive & 1 OneDrive template visible even if not detected yet on this server
  if (!out.some((x) => x.provider === 'gdrive')) {
    out.push({
      id: 'gdrive_tpl',
      labelAr: 'Google Drive (مثال مسار جاهز)',
      provider: 'gdrive',
      path: path.join(home, 'Google Drive', 'BravoERP-Sync', tenantSlug),
      exists: false,
    });
  }
  if (!out.some((x) => x.provider === 'onedrive')) {
    out.push({
      id: 'onedrive_tpl',
      labelAr: 'OneDrive (مثال مسار جاهز)',
      provider: 'onedrive',
      path: path.join(home, 'OneDrive', 'BravoERP-Sync', tenantSlug),
      exists: false,
    });
  }
  return out;
}

function defaultStoredFolderSync(dataDir: string, tenantSlug: string): StoredAutoFolderSyncConfig {
  return {
    enabled: false,
    folderPath: path.resolve(dataDir, 'sync-share', tenantSlug),
    intervalMinutes: 5,
    branchCode: 'MAIN',
    autoExport: true,
    autoImport: true,
    encryptedPassphrase: null,
    appliedHashes: [],
    lastExportAt: null,
    lastImportAt: null,
    lastCheckAt: null,
    lastError: null,
    filesExported: 0,
    filesImported: 0,
    recentLogs: [],
  };
}

function toPublicFolderConfig(
  stored: StoredAutoFolderSyncConfig,
  tenantSlug: string,
  dataDir: string
): AutoFolderSyncConfig {
  const key = `${dataDir}:${tenantSlug}`;
  const active = getRuntime().folderTimers.has(key);
  return {
    enabled: stored.enabled,
    folderPath: stored.folderPath,
    intervalMinutes: stored.intervalMinutes,
    branchCode: stored.branchCode,
    autoExport: stored.autoExport,
    autoImport: stored.autoImport,
    hasPassphrase: Boolean(stored.encryptedPassphrase),
    lastExportAt: stored.lastExportAt,
    lastImportAt: stored.lastImportAt,
    lastCheckAt: stored.lastCheckAt,
    lastError: stored.lastError,
    filesExported: stored.filesExported,
    filesImported: stored.filesImported,
    watcherActive: active,
    recentLogs: stored.recentLogs.slice(-12).reverse(),
  };
}

function pushFolderLog(stored: StoredAutoFolderSyncConfig, entry: AutoFolderSyncLogEntry) {
  stored.recentLogs.push(entry);
  if (stored.recentLogs.length > 30) {
    stored.recentLogs.splice(0, stored.recentLogs.length - 30);
  }
}

export async function getAutoFolderSyncConfig(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager()
): Promise<AutoFolderSyncConfig> {
  const dataDir = manager.getBaseDataDir();
  const conn = await openVerifiedTenant(ctx, manager);
  const raw = await readSetting<Partial<StoredAutoFolderSyncConfig>>(conn, 'network', 'auto_folder_sync');
  const merged: StoredAutoFolderSyncConfig = {
    ...defaultStoredFolderSync(dataDir, ctx.tenantSlug),
    ...(raw ?? {}),
    appliedHashes: Array.isArray(raw?.appliedHashes) ? raw.appliedHashes : [],
    recentLogs: Array.isArray(raw?.recentLogs) ? raw.recentLogs : [],
  };
  return toPublicFolderConfig(merged, ctx.tenantSlug, dataDir);
}

export async function runAutoFolderSyncOnce(
  ctx: AuthContext,
  opts?: { forceExport?: boolean; passphraseOverride?: string | null },
  manager: MultiTenantDbManager = getDbManager()
): Promise<{
  exportedFile: string | null;
  importedFiles: number;
  partnersInserted: number;
  opsApplied: number;
  skippedFiles: number;
  errors: string[];
  config: AutoFolderSyncConfig;
}> {
  requirePerm(ctx, 'settings', 'settings');
  const dataDir = manager.getBaseDataDir();
  const conn = await openVerifiedTenant(ctx, manager);
  const raw = await readSetting<Partial<StoredAutoFolderSyncConfig>>(conn, 'network', 'auto_folder_sync');
  const stored: StoredAutoFolderSyncConfig = {
    ...defaultStoredFolderSync(dataDir, ctx.tenantSlug),
    ...(raw ?? {}),
    appliedHashes: Array.isArray(raw?.appliedHashes) ? [...raw.appliedHashes] : [],
    recentLogs: Array.isArray(raw?.recentLogs) ? [...raw.recentLogs] : [],
  };

  const folder = validateSyncFolderPath(stored.folderPath, dataDir, ctx.tenantSlug);
  fs.mkdirSync(folder, { recursive: true });
  stored.folderPath = folder;
  stored.lastCheckAt = new Date().toISOString();
  stored.lastError = null;

  const ring = getPlatformKeyring(dataDir);
  let passphrase: string | null = opts?.passphraseOverride?.trim() || null;
  if (!passphrase && stored.encryptedPassphrase) {
    try {
      passphrase = decryptAesGcm(stored.encryptedPassphrase, ring.backupMasterKey);
    } catch {
      passphrase = null;
    }
  }

  let exportedFile: string | null = null;
  let importedFiles = 0;
  let partnersInserted = 0;
  let opsApplied = 0;
  let skippedFiles = 0;
  const errors: string[] = [];

  // 1) Auto-Export delta from THIS branch
  if (stored.autoExport || opts?.forceExport) {
    try {
      const bundle = await exportEncryptedSyncBundle(
        ctx,
        {
          sinceIso: opts?.forceExport ? null : stored.lastExportAt,
          passphrase,
          branchCode: stored.branchCode,
        },
        manager
      );
      const totalItems =
        bundle.counts.items +
        bundle.counts.batches +
        bundle.counts.partners +
        bundle.counts.invoices +
        bundle.counts.formulations +
        bundle.counts.operations;

      if (opts?.forceExport || totalItems > 0) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const safeBranch = stored.branchCode.replace(/[^A-Z0-9_-]/gi, '') || 'MAIN';
        const fileName = `bravo-sync-${ctx.tenantSlug}-${safeBranch}-${stamp}.bravosync.json`;
        const fullPath = path.join(folder, fileName);
        fs.writeFileSync(fullPath, JSON.stringify(bundle, null, 2), 'utf8');
        exportedFile = fileName;
        stored.lastExportAt = bundle.exportedAt;
        stored.filesExported += 1;
        if (!stored.appliedHashes.includes(bundle.plaintextSha256)) {
          stored.appliedHashes.push(bundle.plaintextSha256);
        }
        pushFolderLog(stored, {
          at: new Date().toISOString(),
          action: 'export',
          fileName,
          detail: `تصدير مشفّر (${totalItems} سجل/عملية · ${bundle.keyMode})`,
        });

        // Keep at most 25 latest exports from THIS branch to prevent unbounded disk growth
        const ownPrefix = `bravo-sync-${ctx.tenantSlug}-${safeBranch}-`;
        const ownFiles = fs
          .readdirSync(folder)
          .filter((f) => f.startsWith(ownPrefix) && f.endsWith('.bravosync.json'))
          .sort();
        while (ownFiles.length > 25) {
          const oldest = ownFiles.shift();
          if (oldest) {
            try {
              fs.unlinkSync(path.join(folder, oldest));
            } catch {
              // ignore
            }
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`export: ${msg}`);
      stored.lastError = msg;
      pushFolderLog(stored, { at: new Date().toISOString(), action: 'error', fileName: 'export', detail: msg });
    }
  }

  // 2) Auto-Import encrypted bundles dropped by OTHER branches of the SAME company
  if (stored.autoImport) {
    const entries = fs
      .readdirSync(folder)
      .filter((f) => f.endsWith('.bravosync.json'))
      .sort();
    const appliedSet = new Set(stored.appliedHashes);

    for (const fileName of entries) {
      if (fileName === exportedFile) continue;
      const fullPath = path.join(folder, fileName);
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile() || stat.size > 25 * 1024 * 1024) continue;
        const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as Partial<EncryptedSyncBundleEnvelope>;
        if (parsed.format !== 'BRAVO_SYNC_BUNDLE_V1' || !parsed.plaintextSha256) continue;

        if (parsed.tenantSlug !== ctx.tenantSlug) {
          skippedFiles += 1;
          continue; // Strict tenant isolation — never touch another company's bundle
        }
        if (appliedSet.has(parsed.plaintextSha256)) {
          skippedFiles += 1;
          continue; // Already applied (or exported by self)
        }
        if (parsed.sourceBranch && parsed.sourceBranch.toUpperCase() === stored.branchCode.toUpperCase()) {
          appliedSet.add(parsed.plaintextSha256);
          skippedFiles += 1;
          continue; // Ignore own branch's previous export
        }

        const res = await importEncryptedSyncBundle(ctx, parsed, { passphrase }, manager);
        appliedSet.add(parsed.plaintextSha256);
        importedFiles += 1;
        partnersInserted += res.partnersInserted;
        opsApplied += res.operations.applied;
        stored.filesImported += 1;
        stored.lastImportAt = new Date().toISOString();
        pushFolderLog(stored, {
          at: new Date().toISOString(),
          action: 'import',
          fileName,
          detail: `استيراد من فرع ${res.sourceBranch}: ${res.partnersInserted} شريك جديد · ${res.operations.applied} عملية · ${res.operations.duplicates} مكرر`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${fileName}: ${msg}`);
        stored.lastError = msg;
        pushFolderLog(stored, { at: new Date().toISOString(), action: 'error', fileName, detail: msg });
      }
    }

    stored.appliedHashes = Array.from(appliedSet).slice(-500);
  }

  await writeSetting(conn, 'network', 'auto_folder_sync', stored, ctx.fullName);

  return {
    exportedFile,
    importedFiles,
    partnersInserted,
    opsApplied,
    skippedFiles,
    errors,
    config: toPublicFolderConfig(stored, ctx.tenantSlug, dataDir),
  };
}

function stopFolderScheduler(key: string) {
  const rt = getRuntime();
  const prev = rt.folderTimers.get(key);
  if (!prev) return;
  clearInterval(prev.interval);
  if (prev.debounce) clearTimeout(prev.debounce);
  try {
    prev.watcher?.close();
  } catch {
    // ignore
  }
  rt.folderTimers.delete(key);
}

function startFolderScheduler(
  ctx: AuthContext,
  folderPath: string,
  intervalMinutes: number,
  manager: MultiTenantDbManager
) {
  const rt = getRuntime();
  const key = `${manager.getBaseDataDir()}:${ctx.tenantSlug}`;
  stopFolderScheduler(key);

  fs.mkdirSync(folderPath, { recursive: true });
  const ms = Math.max(1, Math.min(1440, intervalMinutes)) * 60_000;
  const entry: {
    interval: ReturnType<typeof setInterval>;
    watcher: fs.FSWatcher | null;
    debounce: ReturnType<typeof setTimeout> | null;
    running: boolean;
  } = {
    interval: setInterval(() => {
      if (entry.running) return;
      entry.running = true;
      void runAutoFolderSyncOnce(ctx, { forceExport: false }, manager)
        .catch(() => undefined)
        .finally(() => {
          entry.running = false;
        });
    }, ms),
    watcher: null,
    debounce: null,
    running: false,
  };
  if (typeof entry.interval.unref === 'function') entry.interval.unref();

  try {
    entry.watcher = fs.watch(folderPath, { persistent: false }, (_eventType, fileName) => {
      if (!fileName || !String(fileName).endsWith('.bravosync.json')) return;
      if (entry.debounce) clearTimeout(entry.debounce);
      entry.debounce = setTimeout(() => {
        if (entry.running) return;
        entry.running = true;
        void runAutoFolderSyncOnce(ctx, { forceExport: false }, manager)
          .catch(() => undefined)
          .finally(() => {
            entry.running = false;
          });
      }, 1500);
      if (typeof entry.debounce.unref === 'function') entry.debounce.unref();
    });
  } catch {
    entry.watcher = null; // interval timer still handles polling cleanly on network/cloud drives
  }

  rt.folderTimers.set(key, entry);
}

export async function configureAutoFolderSync(
  ctx: AuthContext,
  input: {
    enabled: boolean;
    folderPath?: string;
    intervalMinutes?: number;
    branchCode?: string;
    autoExport?: boolean;
    autoImport?: boolean;
    passphrase?: string | null;
    clearPassphrase?: boolean;
    runImmediately?: boolean;
  },
  manager: MultiTenantDbManager = getDbManager()
): Promise<AutoFolderSyncConfig> {
  requirePerm(ctx, 'settings', 'settings');
  const dataDir = manager.getBaseDataDir();
  const conn = await openVerifiedTenant(ctx, manager);
  const raw = await readSetting<Partial<StoredAutoFolderSyncConfig>>(conn, 'network', 'auto_folder_sync');
  const prev: StoredAutoFolderSyncConfig = {
    ...defaultStoredFolderSync(dataDir, ctx.tenantSlug),
    ...(raw ?? {}),
    appliedHashes: Array.isArray(raw?.appliedHashes) ? raw.appliedHashes : [],
    recentLogs: Array.isArray(raw?.recentLogs) ? raw.recentLogs : [],
  };

  const folderPath = validateSyncFolderPath(input.folderPath ?? prev.folderPath, dataDir, ctx.tenantSlug);
  const intervalMinutes = Math.max(1, Math.min(1440, Math.round(Number(input.intervalMinutes ?? prev.intervalMinutes) || 5)));
  const branchCode =
    String(input.branchCode ?? prev.branchCode)
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 16) || 'MAIN';

  let encryptedPassphrase = prev.encryptedPassphrase ?? null;
  if (input.clearPassphrase) {
    encryptedPassphrase = null;
  } else if (typeof input.passphrase === 'string' && input.passphrase.trim().length > 0) {
    if (input.passphrase.trim().length < 6) {
      throw new DomainError('WEAK_PASSPHRASE', 'كلمة سر التشفير التلقائي يجب أن تكون 6 أحرف على الأقل.', 400);
    }
    const ring = getPlatformKeyring(dataDir);
    encryptedPassphrase = encryptAesGcm(input.passphrase.trim(), ring.backupMasterKey);
  }

  const next: StoredAutoFolderSyncConfig = {
    ...prev,
    enabled: Boolean(input.enabled),
    folderPath,
    intervalMinutes,
    branchCode,
    autoExport: input.autoExport !== undefined ? Boolean(input.autoExport) : prev.autoExport,
    autoImport: input.autoImport !== undefined ? Boolean(input.autoImport) : prev.autoImport,
    encryptedPassphrase,
  };

  if (next.enabled) {
    fs.mkdirSync(folderPath, { recursive: true });
  }
  await writeSetting(conn, 'network', 'auto_folder_sync', next, ctx.fullName);

  const key = `${dataDir}:${ctx.tenantSlug}`;
  if (next.enabled) {
    startFolderScheduler(ctx, folderPath, intervalMinutes, manager);
  } else {
    stopFolderScheduler(key);
  }

  await recordAudit(conn, ctx, {
    action: next.enabled ? 'AUTO_FOLDER_SYNC_ENABLED' : 'AUTO_FOLDER_SYNC_DISABLED',
    module: 'sync',
    entityType: 'auto_folder_sync',
    entityId: branchCode,
    after: { enabled: next.enabled, intervalMinutes, hasPassphrase: Boolean(encryptedPassphrase) },
  });

  if (next.enabled && input.runImmediately) {
    const out = await runAutoFolderSyncOnce(ctx, { forceExport: false }, manager);
    return out.config;
  }

  return toPublicFolderConfig(next, ctx.tenantSlug, dataDir);
}

/* -------------------------------------------------------------------------- */
/* 5) One-Click OS Auto-Launcher Script Generator (.bat / .sh)                */
/* -------------------------------------------------------------------------- */

export function buildAutoLauncherScript(params: {
  tool: 'cloudflare' | 'tailscale';
  osKind: 'windows' | 'unix';
  port: number;
  tenantSlug: string;
  branchCode: string;
}): { fileName: string; content: string; mimeType: string } {
  const safePort = Math.max(1, Math.min(65535, Math.round(params.port || 3000)));
  const safeSlug = params.tenantSlug.replace(/[^a-z0-9-]/gi, '') || 'bravo';
  const safeBranch = params.branchCode.replace(/[^a-z0-9_-]/gi, '') || 'MAIN';

  if (params.tool === 'cloudflare' && params.osKind === 'windows') {
    return {
      fileName: `Bravo-Cloudflare-Auto-${safeSlug}-${safeBranch}.bat`,
      mimeType: 'text/plain; charset=utf-8',
      content: [
        '@echo off',
        'chcp 65001 >nul',
        `title BRAVO ERP 2027 - Cloudflare Auto Tunnel (${safeSlug})`,
        'echo ==========================================================',
        `echo   BRAVO ERP 2027 - Auto Online Tunnel ($0 Free)`,
        `echo   Company: ${safeSlug} ^| Branch: ${safeBranch} ^| Port: ${safePort}`,
        'echo ==========================================================',
        'where cloudflared >nul 2>nul',
        'if %errorlevel% neq 0 (',
        '  echo [1/2] Installing cloudflared automatically via winget...',
        '  winget install --id Cloudflare.cloudflared --accept-package-agreements --accept-source-agreements -e',
        ')',
        'echo [2/2] Starting secure HTTPS tunnel (keep this window open)...',
        'echo Copy the https://xxxx.trycloudflare.com URL into Settings ^> Network Hub.',
        ':loop',
        `cloudflared tunnel --no-autoupdate --url http://127.0.0.1:${safePort}`,
        'echo Reconnecting in 5 seconds...',
        'timeout /t 5 /nobreak >nul',
        'goto loop',
        '',
      ].join('\r\n'),
    };
  }

  if (params.tool === 'cloudflare' && params.osKind === 'unix') {
    return {
      fileName: `bravo-cloudflare-auto-${safeSlug}-${safeBranch}.sh`,
      mimeType: 'text/x-shellscript; charset=utf-8',
      content: [
        '#!/usr/bin/env bash',
        'set -e',
        `echo "=== BRAVO ERP 2027 — Cloudflare Auto Tunnel (${safeSlug} / ${safeBranch}) ==="`,
        'if ! command -v cloudflared >/dev/null 2>&1; then',
        '  echo "[1/2] Installing cloudflared automatically..."',
        '  if [[ "$(uname -s)" == "Darwin" ]] && command -v brew >/dev/null 2>&1; then',
        '    brew install cloudflared',
        '  else',
        '    ARCH=$(uname -m); [[ "$ARCH" == "aarch64" || "$ARCH" == "arm64" ]] && BIN="cloudflared-linux-arm64" || BIN="cloudflared-linux-amd64"',
        '    curl -fsSL "https://github.com/cloudflare/cloudflared/releases/latest/download/${BIN}" -o /tmp/cloudflared',
        '    chmod +x /tmp/cloudflared && sudo mv /tmp/cloudflared /usr/local/bin/cloudflared || export PATH="/tmp:$PATH"',
        '  fi',
        'fi',
        `echo "[2/2] Starting live HTTPS tunnel to http://127.0.0.1:${safePort} (auto-reconnect enabled)..."`,
        'while true; do',
        `  cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:${safePort}" || true`,
        '  echo "Reconnecting in 5s..."',
        '  sleep 5',
        'done',
        '',
      ].join('\n'),
    };
  }

  if (params.tool === 'tailscale' && params.osKind === 'windows') {
    return {
      fileName: `Bravo-Tailscale-Auto-${safeSlug}-${safeBranch}.bat`,
      mimeType: 'text/plain; charset=utf-8',
      content: [
        '@echo off',
        'chcp 65001 >nul',
        `title BRAVO ERP 2027 - Tailscale Private VPN (${safeSlug})`,
        'echo ==========================================================',
        `echo   BRAVO ERP 2027 - Tailscale Free VPN Setup (up to 100 devices)`,
        'echo ==========================================================',
        'where tailscale >nul 2>nul',
        'if %errorlevel% neq 0 (',
        '  echo [1/3] Installing Tailscale automatically via winget...',
        '  winget install --id Tailscale.Tailscale --accept-package-agreements --accept-source-agreements -e',
        ')',
        'echo [2/3] Connecting device to your private Tailscale network...',
        'tailscale up',
        `echo [3/3] Sharing BRAVO ERP (port ${safePort}) over encrypted HTTPS...`,
        `tailscale serve --bg http://127.0.0.1:${safePort}`,
        'tailscale ip -4',
        'echo Done! Refresh Settings ^> Network Hub inside BRAVO ERP to scan the QR code.',
        'pause',
        '',
      ].join('\r\n'),
    };
  }

  return {
    fileName: `bravo-tailscale-auto-${safeSlug}-${safeBranch}.sh`,
    mimeType: 'text/x-shellscript; charset=utf-8',
    content: [
      '#!/usr/bin/env bash',
      'set -e',
      `echo "=== BRAVO ERP 2027 — Tailscale Auto VPN (${safeSlug} / ${safeBranch}) ==="`,
      'if ! command -v tailscale >/dev/null 2>&1; then',
      '  echo "[1/3] Installing Tailscale automatically..."',
      '  if [[ "$(uname -s)" == "Darwin" ]] && command -v brew >/dev/null 2>&1; then',
      '    brew install --cask tailscale',
      '  else',
      '    curl -fsSL https://tailscale.com/install.sh | sh',
      '  fi',
      'fi',
      'echo "[2/3] Signing in / connecting to your private Tailscale network..."',
      'sudo tailscale up || tailscale up',
      `echo "[3/3] Exposing BRAVO ERP port ${safePort} privately over HTTPS..."`,
      `tailscale serve --bg "http://127.0.0.1:${safePort}" || true`,
      'echo "Tailscale IPv4:" && tailscale ip -4 || true',
      'echo "Done! Refresh BRAVO ERP Settings > Network Hub to scan your VPN QR code."',
      '',
    ].join('\n'),
  };
}

/* -------------------------------------------------------------------------- */
/* Combined Automation Status Snapshot                                        */
/* -------------------------------------------------------------------------- */

export async function getAllNetworkAutomationStatus(
  ctx: AuthContext,
  port = 3000,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'view');
  const dataDir = manager.getBaseDataDir();
  const [cloudflare, tailscale, byoDb, folderSync] = await Promise.all([
    getCloudflareStatus(dataDir),
    getTailscaleStatus(dataDir, port),
    getByoDbStatus(ctx, manager),
    getAutoFolderSyncConfig(ctx, manager),
  ]);
  return {
    cloudflare,
    tailscale,
    byoDb,
    folderSync,
    suggestedFolders: detectSuggestedSyncFolders(dataDir, ctx.tenantSlug),
  };
}
