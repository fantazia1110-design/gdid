'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon3D } from '../Icons3D';
import { useApp } from '../AppContext';
import { BravoSelect, KpiCard, StatusBadge } from '../ui';
import {
  clearOfflineApiCache,
  getDeviceDocPrefix,
  getOfflineStorageStats,
  nextOfflineDocNumber,
  registerBravoServiceWorker,
  type OfflineStorageStats,
} from '@/lib/offline-client';
import { buildQrSvgPath, generateQrMatrix } from '@/lib/qr-svg';

interface LanEntry {
  iface: string;
  address: string;
  url: string;
  kind: 'lan' | 'tailscale' | 'other';
  labelAr: string;
  labelEn: string;
}

type RemoteAccessMode = 'lan_only' | 'cloudflare_tunnel' | 'tailscale' | 'byo_postgres' | 'file_bundle';

interface NetworkHubData {
  tenantSlug: string;
  hostname: string;
  platform: string;
  port: number;
  dbDriver: 'pglite' | 'postgres';
  requestOrigin: string | null;
  primaryUrl: string;
  lanAddresses: LanEntry[];
  config: {
    mode: RemoteAccessMode;
    branchCode: string;
    branchName: string;
    remoteTunnelUrl: string;
    byoDbProvider: 'none' | 'supabase' | 'neon' | 'aiven' | 'self_hosted';
    byoDbHostHint: string;
    autoRealtimeRefresh: boolean;
    updatedAt: string | null;
    updatedBy: string | null;
  };
  commands: {
    cloudflareQuick: string;
    cloudflareNamed: string;
    tailscaleServe: string;
    tailscaleFunnel: string;
    lanStart: string;
    byoEnvTemplate: string;
  };
  presence: {
    peersCount: number;
    uniqueUsers: number;
    peers: {
      clientId: string;
      userId: string;
      fullName: string;
      deviceId: string;
      department: string | null;
      connectedAt: string;
    }[];
    recentEvents: {
      id: number;
      type: string;
      module: string;
      summaryAr?: string;
      summaryEn?: string;
      actorName?: string;
      at: string;
    }[];
  };
  realtimeStats: {
    activeConnections: number;
    redisPubSubEnabled: boolean;
    redisBridgeActive: boolean;
  };
  automation?: {
    cloudflare: {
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
    };
    tailscale: {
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
    };
    byoDb: {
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
    };
    folderSync: {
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
      recentLogs: { at: string; action: 'export' | 'import' | 'skip' | 'error'; fileName: string; detail: string }[];
    };
    suggestedFolders: {
      id: string;
      labelAr: string;
      provider: 'local' | 'gdrive' | 'onedrive' | 'dropbox' | 'icloud';
      path: string;
      exists: boolean;
    }[];
  };
}

interface OfflineLicenseStatusData {
  tenantSlug: string;
  canGenerate: boolean;
  deviceId: string;
  algorithm: string;
  publicKeyPem: string;
  publicKeyFingerprint: string;
  activatedOffline: {
    licenseKey: string;
    payload: {
      companyName: string;
      tenantSlug: string;
      saleType: string;
      seatLimit: number;
      offlineGraceDays: number;
      expiresAt: string | null;
      deviceFingerprint?: string | null;
      issuedAt: string;
    };
    activatedAt: string;
    activatedBy: string;
    verification?: { valid: boolean; status: string; accessMode: string; warnings: string[] } | null;
  } | null;
}

function OfflineQrBox({ value, title, size = 160 }: { value: string; title: string; size?: number }) {
  const { pathD, matrixSize } = useMemo(() => {
    const m = generateQrMatrix(value || 'http://localhost:3000');
    return { pathD: buildQrSvgPath(m), matrixSize: m.size };
  }, [value]);

  // ISO/IEC 18004 mandates a minimum 4-module white quiet zone for reliable phone camera scanning
  const quiet = 4;
  const vb = matrixSize + quiet * 2;

  return (
    <div
      className="rounded-2xl border-2 p-3 flex flex-col items-center gap-2 shrink-0"
      style={{ background: '#ffffff', borderColor: '#cbd5e1' }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${vb} ${vb}`}
        role="img"
        aria-label={title}
        shapeRendering="crispEdges"
      >
        <rect x="0" y="0" width={vb} height={vb} fill="#ffffff" />
        <g transform={`translate(${quiet},${quiet})`}>
          <path d={pathD} fill="#000000" />
        </g>
      </svg>
      <span className="text-[11px] font-black text-center" style={{ color: '#0f172a' }}>
        {title}
      </span>
    </div>
  );
}

function classifyQrReachability(rawUrl: string): {
  kind: 'public' | 'lan' | 'vpn' | 'internal';
  badge: string;
  hint: string;
  bg: string;
  border: string;
} {
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h === '[::1]' ||
      h.startsWith('169.254.')
    ) {
      return {
        kind: 'internal',
        badge: 'عنوان داخلي — لا يفتح من الهاتف',
        hint: 'اختر رابط HTTPS أو عنوان Wi-Fi (192.168.x.x)، أو شغّل Cloudflare Tunnel بالأسفل.',
        bg: '#b45309',
        border: '#92400e',
      };
    }
    if (h.endsWith('.ts.net') || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) {
      return {
        kind: 'vpn',
        badge: 'جاهز لهواتف نفس شبكة Tailscale VPN',
        hint: 'تأكد من تشغيل تطبيق Tailscale على الهاتف بنفس حساب الشركة.',
        bg: '#0d9488',
        border: '#0f766e',
      };
    }
    if (
      h.startsWith('192.168.') ||
      h.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return {
        kind: 'lan',
        badge: 'جاهز لهواتف نفس شبكة Wi-Fi فقط',
        hint: 'وصّل الهاتف بنفس راوتر Wi-Fi الكمبيوتر (وأغلق بيانات الهاتف 4G/5G أثناء المسح).',
        bg: '#0284c7',
        border: '#0369a1',
      };
    }
    return {
      kind: 'public',
      badge: 'جاهز للمسح من أي هاتف عبر الإنترنت (HTTPS)',
      hint: 'افتح كاميرا الهاتف وامسح الكود مباشرة — يعمل على Wi-Fi أو 4G/5G.',
      bg: '#059669',
      border: '#047857',
    };
  } catch {
    return {
      kind: 'internal',
      badge: 'رابط غير صالح للمسح',
      hint: 'أدخل رابطًا صحيحًا يبدأ بـ https:// أو http://',
      bg: '#b91c1c',
      border: '#991b1b',
    };
  }
}

export function NetworkHubPanel() {
  const {
    apiFetch,
    user,
    locale,
    isOnline,
    realtimeStatus,
    realtimePeers,
    swStatus,
    canInstallPwa,
    triggerPwaInstall,
    deviceId,
    offlineBackend,
    offlineQueue,
    syncNow,
    syncing,
    refreshAuth,
    toast,
    tenantSwitchCounter,
    fmtNum,
  } = useApp();

  const [hub, setHub] = useState<NetworkHubData | null>(null);
  const [licInfo, setLicInfo] = useState<OfflineLicenseStatusData | null>(null);
  const [storageStats, setStorageStats] = useState<OfflineStorageStats | null>(null);
  const [loading, setLoading] = useState(false);

  const [selectedQrUrl, setSelectedQrUrl] = useState('');
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [remoteTab, setRemoteTab] = useState<'cloudflare' | 'tailscale' | 'byo_db' | 'bundle'>('cloudflare');
  const [cfgForm, setCfgForm] = useState({
    mode: 'lan_only' as RemoteAccessMode,
    branchCode: 'MAIN',
    branchName: 'الفرع الرئيسي',
    remoteTunnelUrl: '',
    byoDbProvider: 'none' as 'none' | 'supabase' | 'neon' | 'aiven' | 'self_hosted',
    byoDbHostHint: '',
    autoRealtimeRefresh: true,
  });
  const [savingCfg, setSavingCfg] = useState(false);

  // Sync Bundle state
  const [bundlePass, setBundlePass] = useState('');
  const [bundleSince, setBundleSince] = useState('');
  const [bundleBusy, setBundleBusy] = useState(false);
  const [importPass, setImportPass] = useState('');
  const [importResult, setImportResult] = useState<{
    sourceBranch: string;
    partnersInserted: number;
    partnersSkipped: number;
    operations: { processed: number; applied: number; duplicates: number; conflicts: number };
    verifiedSha256: string;
  } | null>(null);
  const bundleInputRef = useRef<HTMLInputElement | null>(null);

  // Zero-CLI Automation state (Cloudflare, Tailscale, BYO DB, Auto Folder Sync)
  const [cfBusy, setCfBusy] = useState(false);
  const [cfAutoRestart, setCfAutoRestart] = useState(true);
  const [showCfManual, setShowCfManual] = useState(false);
  const [tsBusy, setTsBusy] = useState(false);
  const [showTsManual, setShowTsManual] = useState(false);
  const [byoBusy, setByoBusy] = useState(false);
  const [byoProvider, setByoProvider] = useState<'neon' | 'supabase' | 'aiven' | 'self_hosted'>('neon');
  const [byoConnUrl, setByoConnUrl] = useState('');
  const [byoInitSchema, setByoInitSchema] = useState(true);
  const [byoProbe, setByoProbe] = useState<{
    ok: boolean;
    latencyMs: number;
    host: string;
    database: string;
    sslActive: boolean;
    serverVersion: string | null;
    errorMessage?: string;
  } | null>(null);
  const [showByoManual, setShowByoManual] = useState(false);

  const [fsBusy, setFsBusy] = useState(false);
  const [fsForm, setFsForm] = useState({
    folderPath: '',
    intervalMinutes: '5',
    branchCode: 'MAIN',
    autoExport: true,
    autoImport: true,
    passphrase: '',
  });
  const [showManualBundle, setShowManualBundle] = useState(false);

  // Offline prefetch & sample offline doc number
  const [prefetching, setPrefetching] = useState(false);
  const [sampleDocNo, setSampleDocNo] = useState('');

  // Offline Ed25519 License verify/activate
  const [keyInput, setKeyInput] = useState('');
  const [verifyOut, setVerifyOut] = useState<{
    valid: boolean;
    status: string;
    tenantMatches: boolean;
    warnings: string[];
    payload: {
      licenseKey: string;
      companyName: string;
      tenantSlug: string;
      saleType: string;
      seatLimit: number;
      offlineGraceDays: number;
      expiresAt: string | null;
      deviceFingerprint?: string | null;
    };
  } | null>(null);
  const [licBusy, setLicBusy] = useState(false);
  const [showPubKey, setShowPubKey] = useState(false);

  // Owner (super_admin) Offline License Generator
  const [genForm, setGenForm] = useState({
    companyName: user?.companyName || '',
    tenantSlug: user?.tenantSlug || 'bravo-elite',
    saleType: 'lifetime' as 'monthly' | 'annual' | 'lifetime',
    seatLimit: '25',
    durationDays: '365',
    offlineGraceDays: '36500',
    bindDevice: '',
  });
  const [generatedKey, setGeneratedKey] = useState<{
    licenseKey: string;
    activationKey: string;
    publicKeyFingerprint: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [stats, netRes, licRes] = await Promise.all([
        getOfflineStorageStats(),
        apiFetch<NetworkHubData>('/api/v1/network').catch(() => null),
        apiFetch<OfflineLicenseStatusData>(`/api/v1/licenses/offline?deviceId=${encodeURIComponent(deviceId)}`).catch(() => null),
      ]);
      setStorageStats(stats);
      if (netRes) {
        setHub(netRes);
        setCfgForm({
          mode: netRes.config.mode,
          branchCode: netRes.config.branchCode,
          branchName: netRes.config.branchName,
          remoteTunnelUrl: netRes.config.remoteTunnelUrl,
          byoDbProvider: netRes.config.byoDbProvider,
          byoDbHostHint: netRes.config.byoDbHostHint,
          autoRealtimeRefresh: netRes.config.autoRealtimeRefresh,
        });
        setSelectedQrUrl((prev) => {
          if (prev && classifyQrReachability(prev).kind !== 'internal') return prev;
          const winUrl =
            typeof window !== 'undefined'
              ? `${window.location.origin}${window.location.pathname && window.location.pathname !== '/' ? window.location.pathname : ''}`
              : '';
          if (netRes.config.remoteTunnelUrl) return netRes.config.remoteTunnelUrl;
          if (winUrl && classifyQrReachability(winUrl).kind === 'public') return winUrl;
          if (netRes.primaryUrl && classifyQrReachability(netRes.primaryUrl).kind !== 'internal') {
            return netRes.primaryUrl;
          }
          return winUrl || netRes.primaryUrl || 'http://localhost:3000';
        });
        if (netRes.automation?.folderSync) {
          const fsCfg = netRes.automation.folderSync;
          setFsForm((prev) => ({
            ...prev,
            folderPath: prev.folderPath || fsCfg.folderPath,
            intervalMinutes: String(fsCfg.intervalMinutes || 5),
            branchCode: fsCfg.branchCode || netRes.config.branchCode || 'MAIN',
            autoExport: fsCfg.autoExport,
            autoImport: fsCfg.autoImport,
          }));
        }
        if (netRes.automation?.cloudflare) {
          setCfAutoRestart(netRes.automation.cloudflare.autoRestart);
        }
      }
      if (licRes) {
        setLicInfo(licRes);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, deviceId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, tenantSwitchCounter, realtimePeers]);

  useEffect(() => {
    if (user) {
      setGenForm((prev) => ({
        ...prev,
        companyName: prev.companyName || user.companyName,
        tenantSlug: prev.tenantSlug || user.tenantSlug,
      }));
    }
  }, [user]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`تم نسخ ${label}`, 'success');
    } catch {
      toast('تعذر النسخ التلقائي — يمكنك التحديد والنسخ يدويًا', 'warning');
    }
  };

  const sendLivePing = async () => {
    try {
      const res = await apiFetch<{ presence: NetworkHubData['presence'] }>('/api/v1/realtime', {
        method: 'POST',
        body: JSON.stringify({
          message: `إشارة اختبار لحظية من ${user?.fullName || 'مستخدم'} — جهاز ${deviceId}`,
        }),
      });
      setHub((prev) => (prev ? { ...prev, presence: res.presence } : prev));
      toast('تم بث الإشارة اللحظية لكل الأجهزة المتصلة بنفس الشركة', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'فشل إرسال الإشارة', 'error');
    }
  };

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      const res = await apiFetch<{ config: NetworkHubData['config'] }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({ action: 'save_config', ...cfgForm }),
      });
      toast('تم حفظ إعدادات الشبكة والربط الخارجي بنجاح', 'success');
      if (res.config.remoteTunnelUrl) {
        setSelectedQrUrl(res.config.remoteTunnelUrl);
      }
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const prefetchOfflineData = async () => {
    setPrefetching(true);
    const urls = [
      '/api/v1/dashboard',
      '/api/v1/formulations',
      '/api/v1/inventory',
      '/api/v1/partners?page=1&limit=100',
      '/api/v1/sales?page=1&limit=50',
      '/api/v1/purchasing',
      '/api/v1/manufacturing',
      '/api/v1/qc',
      '/api/v1/accounting?summaryOnly=1',
      '/api/v1/costing',
      '/api/v1/settings',
    ];
    let ok = 0;
    for (const u of urls) {
      try {
        await apiFetch(u);
        ok += 1;
      } catch {
        // skip restricted role endpoints cleanly
      }
    }
    await registerBravoServiceWorker();
    setStorageStats(await getOfflineStorageStats());
    setPrefetching(false);
    toast(`تم حفظ ${ok} نسخة محلية داخل IndexedDB + Service Worker للعمل أوفلاين بالكامل`, 'success');
  };

  const clearLocalCache = async () => {
    await clearOfflineApiCache();
    setStorageStats(await getOfflineStorageStats());
    toast('تم مسح الكاش المحلي وذاكرة Service Worker بنجاح (قائمة الانتظار المعلقة محفوظة)', 'info');
  };

  const handleInstallPwa = async () => {
    const out = await triggerPwaInstall();
    if (out === 'accepted') {
      toast('تم تثبيت BRAVO ERP كتطبيق مستقل على جهازك!', 'success');
    } else if (out === 'dismissed') {
      toast('تم إلغاء نافذة التثبيت — يمكنك التثبيت في أي وقت', 'info');
    } else {
      toast('لتثبيت التطبيق: افتح الرابط مباشرة في Chrome أو Edge ثم اضغط أيقونة التثبيت في شريط العنوان (أو "إضافة للشاشة الرئيسية" في الموبايل)', 'info');
    }
  };

  // --- Zero-CLI Automation Handlers ---
  const downloadAutoLauncher = async (tool: 'cloudflare' | 'tailscale', osKind: 'windows' | 'unix') => {
    try {
      const res = await apiFetch<{ script: { fileName: string; content: string; mimeType: string } }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({ action: 'build_launcher', tool, osKind, branchCode: cfgForm.branchCode }),
      });
      const blob = new Blob([res.script.content], { type: res.script.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.script.fileName;
      a.click();
      URL.revokeObjectURL(url);
      toast(`تم تحميل ملف التشغيل التلقائي (${res.script.fileName}) — شغّله بدبل كليك`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر إنشاء ملف التشغيل', 'error');
    }
  };

  const handleInstallCloudflare = async () => {
    setCfBusy(true);
    try {
      const res = await apiFetch<{ binaryPath: string; bytes: number }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({ action: 'install_cloudflare' }),
      });
      toast(`تم تثبيت cloudflared تلقائيًا (${(res.bytes / 1048576).toFixed(1)} MB)`, 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر تثبيت cloudflared تلقائيًا', 'error');
    } finally {
      setCfBusy(false);
    }
  };

  const handleStartCloudflare = async (autoInstall: boolean) => {
    setCfBusy(true);
    try {
      const res = await apiFetch<{ cloudflare: { running: boolean; publicUrl: string | null } }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({ action: 'start_cloudflare', autoRestart: cfAutoRestart, autoInstall }),
      });
      if (res.cloudflare.publicUrl) {
        setSelectedQrUrl(res.cloudflare.publicUrl);
        toast(`النفق شغال تلقائيًا الآن! تم حفظ الرابط وتحديث كود QR: ${res.cloudflare.publicUrl}`, 'success');
      } else {
        toast('بدأ تشغيل النفق في الخلفية — اضغط «تحديث الحالة» بعد ثوانٍ لالتقاط الرابط', 'info');
      }
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر تشغيل نفق Cloudflare', 'error');
    } finally {
      setCfBusy(false);
    }
  };

  const handleStopCloudflare = async () => {
    setCfBusy(true);
    try {
      await apiFetch('/api/v1/network', { method: 'POST', body: JSON.stringify({ action: 'stop_cloudflare' }) });
      toast('تم إيقاف نفق Cloudflare بنجاح', 'info');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر إيقاف النفق', 'error');
    } finally {
      setCfBusy(false);
    }
  };

  const handleStartTailscale = async () => {
    setTsBusy(true);
    try {
      const res = await apiFetch<{ tailscale: { backendState: string; publicUrl: string | null; authUrl: string | null } }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({ action: 'start_tailscale' }),
      });
      if (res.tailscale.backendState === 'NeedsLogin' && res.tailscale.authUrl) {
        toast('Tailscale جاهز — اضغط زر «تسجيل الدخول» لإكمال الربط في المتصفح', 'info');
      } else if (res.tailscale.publicUrl) {
        setSelectedQrUrl(res.tailscale.publicUrl);
        toast(`تمت مشاركة البرنامج عبر Tailscale وتحديث كود QR: ${res.tailscale.publicUrl}`, 'success');
      } else {
        toast('تم تحديث حالة Tailscale بنجاح', 'success');
      }
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر تشغيل Tailscale تلقائيًا', 'error');
    } finally {
      setTsBusy(false);
    }
  };

  const handleStopTailscale = async () => {
    setTsBusy(true);
    try {
      await apiFetch('/api/v1/network', { method: 'POST', body: JSON.stringify({ action: 'stop_tailscale' }) });
      toast('تم إيقاف مشاركة Tailscale Serve', 'info');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر الإيقاف', 'error');
    } finally {
      setTsBusy(false);
    }
  };

  const handleTestByoDb = async () => {
    if (!byoConnUrl.trim()) {
      toast('الصق رابط اتصال PostgreSQL أولًا (من Neon أو Supabase)', 'warning');
      return;
    }
    setByoBusy(true);
    setByoProbe(null);
    try {
      const res = await apiFetch<{ probe: NonNullable<typeof byoProbe> }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({ action: 'test_byo_db', connectionString: byoConnUrl.trim() }),
      });
      setByoProbe(res.probe);
      toast(
        res.probe.ok
          ? `الاتصال ناجح! (${res.probe.latencyMs}ms — ${res.probe.database})`
          : res.probe.errorMessage || 'فشل الاتصال بقاعدة البيانات',
        res.probe.ok ? 'success' : 'error'
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'فشل اختبار الاتصال', 'error');
    } finally {
      setByoBusy(false);
    }
  };

  const handleApplyByoDb = async (verifyFirst: boolean) => {
    if (!byoConnUrl.trim()) {
      toast('الصق رابط اتصال PostgreSQL أولًا', 'warning');
      return;
    }
    setByoBusy(true);
    try {
      const res = await apiFetch<{ probe: typeof byoProbe; status: { hostHint: string } }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({
          action: 'apply_byo_db',
          provider: byoProvider,
          connectionString: byoConnUrl.trim(),
          verifyFirst,
          initSchema: verifyFirst && byoInitSchema,
        }),
      });
      if (res.probe) setByoProbe(res.probe);
      setByoConnUrl(''); // Clear raw password from browser memory immediately after saving!
      toast(`تم حفظ إعدادات PostgreSQL تلقائيًا وإخفاء كلمة السر (${res.status.hostHint}). أعد تشغيل الخادم للتبديل للسحابة.`, 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر حفظ إعدادات قاعدة البيانات', 'error');
    } finally {
      setByoBusy(false);
    }
  };

  const handleResetByoDb = async () => {
    setByoBusy(true);
    try {
      await apiFetch('/api/v1/network', { method: 'POST', body: JSON.stringify({ action: 'reset_byo_db' }) });
      setByoProbe(null);
      toast('تمت العودة للوضع المحلي المجاني (PGlite) وحذف ملف byo-db.env', 'info');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر الإلغاء', 'error');
    } finally {
      setByoBusy(false);
    }
  };

  const handleSaveFolderSync = async (enabled: boolean, runImmediately = false) => {
    setFsBusy(true);
    try {
      await apiFetch('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({
          action: 'configure_folder_sync',
          enabled,
          folderPath: fsForm.folderPath.trim() || undefined,
          intervalMinutes: Number(fsForm.intervalMinutes) || 5,
          branchCode: fsForm.branchCode.trim() || cfgForm.branchCode || 'MAIN',
          autoExport: fsForm.autoExport,
          autoImport: fsForm.autoImport,
          passphrase: fsForm.passphrase.trim() || undefined,
          runImmediately,
        }),
      });
      setFsForm((p) => ({ ...p, passphrase: '' }));
      toast(
        enabled
          ? `تم تفعيل المزامنة المشفّرة التلقائية كل ${fsForm.intervalMinutes} دقيقة + مراقبة المجلد فوريًا!`
          : 'تم إيقاف المزامنة التلقائية للمجلد',
        enabled ? 'success' : 'info'
      );
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر ضبط المزامنة التلقائية', 'error');
    } finally {
      setFsBusy(false);
    }
  };

  const handleRunFolderSyncNow = async (forceExport: boolean) => {
    setFsBusy(true);
    try {
      const res = await apiFetch<{
        exportedFile: string | null;
        importedFiles: number;
        partnersInserted: number;
        opsApplied: number;
        skippedFiles: number;
        errors: string[];
      }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({ action: 'run_folder_sync_now', forceExport }),
      });
      toast(
        `اكتملت الدورة: ${res.exportedFile ? 'تم تصدير حزمة' : 'لا تغييرات للتصدير'} · استيراد ${res.importedFiles} ملف (${res.partnersInserted} شريك / ${res.opsApplied} عملية) · متخطى ${res.skippedFiles}`,
        res.errors.length > 0 ? 'warning' : 'success'
      );
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'فشلت دورة المزامنة', 'error');
    } finally {
      setFsBusy(false);
    }
  };

  const exportBundle = async () => {
    setBundleBusy(true);
    try {
      const res = await apiFetch<{ bundle: { format: string; sourceBranch: string; exportedAt: string; counts: Record<string, number> } }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({
          action: 'export_bundle',
          passphrase: bundlePass.trim() || null,
          sinceIso: bundleSince ? new Date(bundleSince).toISOString() : null,
          branchCode: cfgForm.branchCode,
        }),
      });
      const blob = new Blob([JSON.stringify(res.bundle, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      a.href = url;
      a.download = `bravo-sync-${hub?.tenantSlug || 'tenant'}-${cfgForm.branchCode}-${stamp}.bravosync.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('تم تصدير حزمة المزامنة المشفّرة (AES-256-GCM + SHA-256) بنجاح', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'فشل تصدير الحزمة', 'error');
    } finally {
      setBundleBusy(false);
    }
  };

  const handleImportFile = async (file: File) => {
    setBundleBusy(true);
    setImportResult(null);
    try {
      const raw = await file.text();
      const bundle = JSON.parse(raw);
      const res = await apiFetch<{ result: NonNullable<typeof importResult> }>('/api/v1/network', {
        method: 'POST',
        body: JSON.stringify({
          action: 'import_bundle',
          bundle,
          passphrase: importPass.trim() || null,
        }),
      });
      setImportResult(res.result);
      toast(`تم استيراد حزمة فرع ${res.result.sourceBranch} بنجاح والتحقق من سلامة SHA-256`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'فشل استيراد حزمة المزامنة', 'error');
    } finally {
      setBundleBusy(false);
      if (bundleInputRef.current) bundleInputRef.current.value = '';
    }
  };

  const runVerifyKey = async () => {
    if (!keyInput.trim()) {
      toast('الصق مفتاح الترخيص أولًا (BRAVO-LIC-V1....)', 'warning');
      return;
    }
    setLicBusy(true);
    try {
      const res = await apiFetch<{
        verification: { valid: boolean; status: string; warnings: string[] };
        tenantMatches: boolean;
        token: { payload: NonNullable<typeof verifyOut>['payload'] };
      }>('/api/v1/licenses/offline', {
        method: 'POST',
        body: JSON.stringify({ action: 'verify', activationKey: keyInput.trim(), deviceFingerprint: deviceId }),
      });
      setVerifyOut({
        valid: res.verification.valid,
        status: res.verification.status,
        tenantMatches: res.tenantMatches,
        warnings: res.verification.warnings || [],
        payload: res.token.payload,
      });
      toast(
        res.verification.valid
          ? 'التوقيع الرقمي Ed25519 سليم 100% (تم التحقق أوفلاين بدون سيرفر)'
          : `فشل التحقق: ${res.verification.status}`,
        res.verification.valid ? 'success' : 'error'
      );
    } catch (err) {
      setVerifyOut(null);
      toast(err instanceof Error ? err.message : 'مفتاح غير صالح', 'error');
    } finally {
      setLicBusy(false);
    }
  };

  const runActivateKey = async () => {
    if (!keyInput.trim()) {
      toast('الصق مفتاح الترخيص أولًا', 'warning');
      return;
    }
    setLicBusy(true);
    try {
      const res = await apiFetch<{ licenseKey: string; payload: { seatLimit: number } }>('/api/v1/licenses/offline', {
        method: 'POST',
        body: JSON.stringify({ action: 'activate', activationKey: keyInput.trim(), deviceFingerprint: deviceId }),
      });
      toast(`تم تفعيل الترخيص ${res.licenseKey} (${res.payload.seatLimit} مقعد) بنجاح!`, 'success');
      await Promise.all([loadAll(), refreshAuth()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذر تفعيل الترخيص', 'error');
    } finally {
      setLicBusy(false);
    }
  };

  const runGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setLicBusy(true);
    try {
      const res = await apiFetch<{
        licenseKey: string;
        activationKey: string;
        publicKeyFingerprint: string;
      }>('/api/v1/licenses/offline', {
        method: 'POST',
        body: JSON.stringify({
          action: 'generate',
          companyName: genForm.companyName,
          tenantSlug: genForm.tenantSlug,
          saleType: genForm.saleType,
          seatLimit: Number(genForm.seatLimit) || 15,
          durationDays: genForm.saleType === 'lifetime' ? undefined : Number(genForm.durationDays) || 365,
          offlineGraceDays: Number(genForm.offlineGraceDays) || (genForm.saleType === 'lifetime' ? 36500 : 365),
          bindDevice: genForm.bindDevice.trim() || null,
        }),
      });
      setGeneratedKey(res);
      toast(`تم توليد مفتاح أوفلاين موقّع (${res.licenseKey}) بنجاح`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'فشل توليد المفتاح', 'error');
    } finally {
      setLicBusy(false);
    }
  };

  const downloadLicenseFile = () => {
    if (!generatedKey) return;
    const blob = new Blob(
      [
        `BRAVO ERP 2027 — Signed Offline License (Ed25519)\n` +
          `License Key: ${generatedKey.licenseKey}\n` +
          `Company: ${genForm.companyName} (${genForm.tenantSlug})\n` +
          `Type: ${genForm.saleType} | Seats: ${genForm.seatLimit} | Grace Days: ${genForm.offlineGraceDays}\n` +
          `Device Lock: ${genForm.bindDevice.trim() || 'ANY DEVICE'}\n` +
          `Public Key Fingerprint: ${generatedKey.publicKeyFingerprint}\n\n` +
          `Activation Key:\n${generatedKey.activationKey}\n`,
      ],
      { type: 'text/plain;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${generatedKey.licenseKey}.bravolic.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const urlChoices = useMemo(() => {
    const out: Array<{ id: string; label: string; url: string; badge: string }> = [];
    const pushUnique = (item: { id: string; label: string; url: string; badge: string }) => {
      const cleaned = item.url.trim();
      if (!cleaned || out.some((x) => x.url === cleaned)) return;
      out.push({ ...item, url: cleaned });
    };

    if (hub?.config.remoteTunnelUrl) {
      pushUnique({
        id: 'tunnel',
        label: 'رابط النفق الخارجي (أونلاين من أي مكان)',
        url: hub.config.remoteTunnelUrl,
        badge: 'ONLINE',
      });
    }

    const browserUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname && window.location.pathname !== '/' ? window.location.pathname : ''}`
        : '';

    // When opened over a real public HTTPS domain (live preview, GitHub Pages, Railway/Render, custom domain), prioritize it first!
    if (browserUrl && classifyQrReachability(browserUrl).kind === 'public') {
      pushUnique({
        id: 'browser-public',
        label: 'الرابط العام المباشر (يعمل من أي هاتف عبر الإنترنت)',
        url: browserUrl,
        badge: 'HTTPS',
      });
    } else if (hub?.requestOrigin && classifyQrReachability(hub.requestOrigin).kind === 'public') {
      pushUnique({
        id: 'origin-public',
        label: 'الرابط العام المباشر (يعمل من أي هاتف عبر الإنترنت)',
        url: hub.requestOrigin,
        badge: 'HTTPS',
      });
    }

    for (const entry of hub?.lanAddresses ?? []) {
      if (entry.address.startsWith('169.254.')) continue;
      pushUnique({
        id: `lan-${entry.address}`,
        label: locale === 'ar' ? entry.labelAr : entry.labelEn,
        url: entry.url,
        badge: entry.kind === 'tailscale' ? 'VPN' : 'LAN',
      });
    }

    if (browserUrl) {
      pushUnique({
        id: 'browser-current',
        label: 'الرابط المفتوح حاليًا في المتصفح',
        url: browserUrl,
        badge: 'CURRENT',
      });
    }
    if (hub?.requestOrigin) {
      pushUnique({
        id: 'origin',
        label: 'عنوان الخادم المستقبِل للطلب',
        url: hub.requestOrigin,
        badge: 'SERVER',
      });
    }
    return out;
  }, [hub, locale]);

  const activeQrUrl = selectedQrUrl || urlChoices[0]?.url || 'http://localhost:3000';
  const qrReach = useMemo(() => classifyQrReachability(activeQrUrl), [activeQrUrl]);
  const pendingCount = offlineQueue.filter((q) => q.status === 'pending' || q.status === 'failed').length;
  const effectiveSw = storageStats?.swStatus ?? swStatus;
  const effectiveBackend = storageStats?.backend ?? offlineBackend;

  const rtBadge =
    realtimeStatus === 'connected'
      ? { label: 'متصل لحظيًا (SSE)', bg: '#059669', border: '#047857' }
      : realtimeStatus === 'connecting'
        ? { label: 'جاري إعادة الاتصال...', bg: '#d97706', border: '#b45309' }
        : realtimeStatus === 'static'
          ? { label: 'معاينة ثابتة', bg: '#475569', border: '#334155' }
          : { label: 'أوفلاين محلي', bg: '#b45309', border: '#92400e' };

  return (
    <div className="space-y-6">
      {/* Top 4 KPI summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="البث اللحظي للشركة (SSE)"
          value={realtimeStatus === 'connected' ? `${fmtNum(realtimePeers, 0)} متصل` : 'محلي / أوفلاين'}
          sub={hub?.realtimeStats.redisPubSubEnabled ? 'Redis Pub/Sub متعدد العقد' : 'بث مباشر مجاني ($0) معزول للشركة'}
          icon={<Icon3D name={realtimeStatus === 'connected' ? 'online' : 'offline'} size="md" />}
          accent="#10b981"
        />
        <KpiCard
          label="محرك التخزين أوفلاين"
          value={effectiveBackend === 'indexeddb' ? 'IndexedDB' : 'LocalStorage'}
          sub={`${fmtNum(storageStats?.cachedSnapshots ?? 0, 0)} لقطة مخبأة · ${fmtNum(pendingCount, 0)} معلقة`}
          icon={<Icon3D name="database" size="md" />}
          accent="#2563eb"
        />
        <KpiCard
          label="تطبيق الويب (PWA / SW)"
          value={effectiveSw === 'active' ? 'مفعّل' : effectiveSw === 'installing' ? 'قيد التجهيز' : 'غير مسجل'}
          sub="يعمل حتى بعد Refresh أوفلاين"
          icon={<Icon3D name="rocket" size="md" />}
          accent="#d97706"
        />
        <KpiCard
          label="تكلفة الاستضافة والسيرفر"
          value="$0 / شهر"
          sub={`قاعدة ${hub?.dbDriver === 'postgres' ? 'PostgreSQL' : 'PGlite المحلية'} · توقيع Ed25519`}
          icon={<Icon3D name="shield" size="md" />}
          accent="#0d9488"
        />
      </div>

      {/* SECTION 1: LAN Hub + Offline QR + Live Real-Time Employees */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon3D name="online" size="md" />
            <div>
              <h3 className="text-sm font-black">1) الشبكة المحلية (LAN) والتحديث اللحظي بين الموظفين</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                أي موظف أو موبايل على نفس الواي فاي يمسح كود QR ويدخل فورًا على نفس قاعدة البيانات — أي فاتورة أو حركة مخزون تظهر للجميع لحظيًا بدون إنترنت.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-xl border px-3 py-1.5 text-[11px] font-black"
              style={{ background: rtBadge.bg, borderColor: rtBadge.border, color: '#ffffff' }}
            >
              {rtBadge.label}
            </span>
            <button
              type="button"
              onClick={() => void sendLivePing()}
              disabled={!isOnline}
              className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
            >
              <Icon3D name="sparkles" size="xs" glow={false} />
              <span>إرسال إشارة اختبار لحظية</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="bravo-btn bravo-btn-primary rounded-xl px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Icon3D name="sync_center" size="xs" glow={false} />
              <span>{loading ? 'جاري التحديث...' : 'تحديث الحالة'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* QR + active URL */}
          <div className="lg:col-span-4 flex flex-col items-center gap-3 rounded-2xl border p-4" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <OfflineQrBox value={activeQrUrl} title="امسح الكود بكاميرا الهاتف" size={196} />
            <div className="w-full text-center space-y-2">
              <div
                className="rounded-xl px-2.5 py-1.5 text-[10.5px] font-black border"
                style={{ background: qrReach.bg, borderColor: qrReach.border, color: '#ffffff' }}
              >
                {qrReach.badge}
              </div>
              <p className="text-[10.5px] font-bold leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {qrReach.hint}
              </p>
              <div
                className="font-mono text-[11px] font-bold px-3 py-2 rounded-xl border break-all select-all"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                dir="ltr"
              >
                {activeQrUrl}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(activeQrUrl, 'رابط الاتصال')}
                  className="bravo-btn bravo-btn-primary w-full rounded-xl py-2 px-2.5 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Icon3D name="globe" size="xs" glow={false} />
                  <span>نسخ الرابط</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrZoomOpen(true)}
                  className="bravo-btn w-full rounded-xl py-2 px-2.5 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ background: '#0f172a', borderColor: '#334155', color: '#ffffff' }}
                >
                  <Icon3D name="eye" size="xs" glow={false} />
                  <span>تكبير QR للمسح</span>
                </button>
              </div>
            </div>
          </div>

          {qrZoomOpen && (
            <div
              className="bravo-modal-backdrop fixed inset-0 z-[120] flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="تكبير كود QR لمسح الهاتف"
              onClick={() => setQrZoomOpen(false)}
            >
              <div
                className="bravo-modal-panel max-w-md w-full rounded-[22px] overflow-hidden flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none block h-[4px] w-full shrink-0"
                  style={{ background: 'linear-gradient(90deg, var(--accent-deep), var(--accent), var(--accent-bright), var(--accent), var(--accent-deep))' }}
                />
                <div className="bravo-modal-header flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>
                    وجّه كاميرا الهاتف نحو الكود
                  </div>
                  <button
                    type="button"
                    onClick={() => setQrZoomOpen(false)}
                    className="bravo-modal-close"
                    aria-label="إغلاق"
                  >
                    <Icon3D name="close" size="xs" glow={false} />
                    <span>إغلاق</span>
                  </button>
                </div>
                <div className="p-4 sm:p-6 flex flex-col items-center gap-4 text-center">
                  <div className="rounded-2xl border-2 p-3 shadow-sm max-w-full overflow-hidden [&_svg]:max-w-full [&_svg]:h-auto" style={{ background: '#ffffff', borderColor: '#cbd5e1' }}>
                    <OfflineQrBox value={activeQrUrl} title={qrReach.badge} size={264} />
                  </div>
                  <div
                    className="w-full font-mono text-xs font-bold px-3 py-2 rounded-xl border break-all select-all"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-medium)', color: 'var(--text-primary)' }}
                    dir="ltr"
                  >
                    {activeQrUrl}
                  </div>
                  <p className="text-xs font-semibold leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {qrReach.hint}
                  </p>
                </div>
                <div className="bravo-modal-footer flex flex-wrap items-center justify-end gap-2 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => void copyText(activeQrUrl, 'رابط الاتصال')}
                    className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    نسخ رابط الدخول
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrZoomOpen(false)}
                    className="bravo-btn bravo-btn-danger rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Detected LAN URLs + Active Live Peers */}
          <div className="lg:col-span-8 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-black">عناوين الدخول المكتشفة على هذا الجهاز ({hub?.hostname || 'local'} — منفذ {hub?.port || 3000}):</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {urlChoices.map((ch) => {
                  const active = ch.url === activeQrUrl;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedQrUrl(ch.url)}
                      className="bravo-btn text-start rounded-xl border p-3 flex flex-col gap-1 cursor-pointer"
                      style={
                        active
                          ? { background: 'var(--accent)', borderColor: 'var(--accent-deep)', color: '#ffffff' }
                          : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                      }
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="text-[11px] font-black">{ch.label}</span>
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[9.5px] font-black"
                          style={{
                            background: active ? '#0f172a' : '#1e293b',
                            color: '#ffffff',
                          }}
                        >
                          {ch.badge}
                        </span>
                      </div>
                      <span className="font-mono text-[10.5px] break-all" dir="ltr">
                        {ch.url}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                className="rounded-xl border p-3 text-[11px] font-bold leading-relaxed space-y-1"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <div className="font-black" style={{ color: 'var(--text-primary)' }}>
                  كيف تربط الهاتف بالبرنامج في 30 ثانية؟
                </div>
                <div>
                  <strong style={{ color: 'var(--text-primary)' }}>1)</strong> افتح <strong>كاميرا الهاتف</strong> (أو Google Lens) وامسح كود QR الأخضر (HTTPS) أو الأزرق (Wi-Fi) — اضغط «تكبير QR للمسح» لو الشاشة صغيرة.
                </div>
                <div>
                  <strong style={{ color: 'var(--text-primary)' }}>2)</strong> عند تشغيل البرنامج على <strong>كمبيوتر الشركة</strong>: داخل نفس الراوتر اختر عنوان <span className="font-mono" dir="ltr">192.168.x.x:3000</span> واسمح بالمنفذ <span className="font-mono">3000</span> في جدار حماية ويندوز؛ ومن <strong>خارج الشركة (4G/5G)</strong> شغّل <strong>Cloudflare Tunnel</strong> أو <strong>Tailscale</strong> من القسم (3) بالأسفل ليتحدّث كود QR تلقائيًا.
                </div>
                <div>
                  <strong style={{ color: 'var(--text-primary)' }}>3)</strong> بعد الفتح على الهاتف: سجّل الدخول بحساب الموظف، واضغط من القائمة <strong>«إضافة إلى الشاشة الرئيسية»</strong> ليعمل كتطبيق مستقل (PWA) أونلاين وأوفلاين.
                </div>
              </div>
            </div>

            {/* Online peers list */}
            <div className="rounded-xl border p-3.5 space-y-2.5" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black">
                  الموظفون والأجهزة المتصلة لحظيًا بشركة ({user?.companyName}): {fmtNum(hub?.presence.peersCount ?? realtimePeers, 0)} اتصال / {fmtNum(hub?.presence.uniqueUsers ?? 1, 0)} مستخدم
                </span>
                <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  كود هذا الجهاز: <span className="font-mono">{deviceId}</span>
                </span>
              </div>
              {hub?.presence.peers && hub.presence.peers.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {hub.presence.peers.map((p) => (
                    <div
                      key={p.clientId}
                      className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold truncate">{p.fullName}</div>
                        <div className="font-mono text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {p.deviceId} {p.department ? `· ${p.department}` : ''}
                        </div>
                      </div>
                      <StatusBadge status="active" label={p.deviceId === deviceId ? 'جهازك' : 'متصل'} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  افتح البرنامج في تبويب آخر أو من موبايل على نفس الشبكة لترى جميع الأجهزة المتصلة والتحديث اللحظي فورًا.
                </div>
              )}

              {hub?.presence.recentEvents && hub.presence.recentEvents.length > 0 && (
                <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10.5px] font-black" style={{ color: 'var(--text-muted)' }}>
                    آخر التحديثات اللحظية المبثوثة:
                  </div>
                  {hub.presence.recentEvents.slice(0, 5).map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-semibold">{locale === 'ar' ? ev.summaryAr : ev.summaryEn}</span>
                      <span className="font-num text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {new Date(ev.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: Full Offline PWA + Service Worker + IndexedDB */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon3D name="database" size="md" />
            <div>
              <h3 className="text-sm font-black">2) العمل أوفلاين الكامل (PWA Service Worker + IndexedDB)</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                يحفظ ملفات الواجهة وبيانات الجداول الضخمة داخل IndexedDB (سعة مئات الميجابايت) حتى يفتح البرنامج بعد Refresh أو إغلاق المتصفح بدون شبكة.
              </p>
            </div>
          </div>
          <span
            className="rounded-xl border px-3 py-1 text-[11px] font-black font-mono"
            style={{ background: '#1d4ed8', borderColor: '#1e40af', color: '#ffffff' }}
          >
            بادئة فواتير الجهاز: {storageStats?.devicePrefix || getDeviceDocPrefix()}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border p-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>حالة Service Worker</div>
            <div className="font-black mt-1">
              {effectiveSw === 'active' ? 'نشط (جاهز أوفلاين)' : effectiveSw === 'installing' ? 'قيد التفعيل' : effectiveSw === 'unsupported' ? 'غير مدعوم' : 'غير مسجل'}
            </div>
          </div>
          <div className="rounded-xl border p-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>ملفات الكاش (SW)</div>
            <div className="font-black font-num mt-1">
              {storageStats?.swCaches
                ? `${storageStats.swCaches.staticCount} ثابت · ${storageStats.swCaches.shellCount} صفحة · ${storageStats.swCaches.apiCount} API`
                : 'متاح بعد التسجيل'}
            </div>
          </div>
          <div className="rounded-xl border p-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>المساحة المستخدمة</div>
            <div className="font-black font-num mt-1">
              {storageStats?.usageMb !== null && storageStats?.usageMb !== undefined
                ? `${fmtNum(storageStats.usageMb, 2)} MB / ${fmtNum(storageStats.quotaMb ?? 0, 0)} MB`
                : 'غير متاح بالمتصفح'}
            </div>
          </div>
          <div className="rounded-xl border p-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>طابور المزامنة</div>
            <div className="font-black font-num mt-1">
              {fmtNum(pendingCount, 0)} معلق · {fmtNum(storageStats?.queueConflicts ?? 0, 0)} تعارض
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleInstallPwa()}
            className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
          >
            <Icon3D name="download" size="xs" glow={false} />
            <span>{canInstallPwa ? 'تثبيت البرنامج الآن (PWA App)' : 'طريقة تثبيت البرنامج كـ App'}</span>
          </button>
          <button
            type="button"
            onClick={() => void prefetchOfflineData()}
            disabled={!isOnline || prefetching}
            className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Icon3D name="database" size="xs" glow={false} />
            <span>{prefetching ? 'جاري تحميل النسخ المحلية...' : 'تحميل وتجهيز بيانات الأوفلاين الآن'}</span>
          </button>
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={!isOnline || syncing || pendingCount === 0}
            className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: '#2563eb', borderColor: '#1d4ed8', color: '#ffffff' }}
          >
            <Icon3D name="sync_center" size="xs" glow={false} />
            <span>{syncing ? 'جاري المزامنة...' : `مزامنة المعلق (${pendingCount})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setSampleDocNo(nextOfflineDocNumber('INV'))}
            className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: '#334155', borderColor: '#1e293b', color: '#ffffff' }}
          >
            <Icon3D name="sales" size="xs" glow={false} />
            <span>توليد رقم فاتورة أوفلاين بدون تصادم</span>
          </button>
          <button
            type="button"
            onClick={() => void clearLocalCache()}
            className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: '#be123c', borderColor: '#9f1239', color: '#ffffff' }}
          >
            <Icon3D name="alert" size="xs" glow={false} />
            <span>مسح الكاش المحلي</span>
          </button>
        </div>

        {sampleDocNo && (
          <div
            className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
          >
            <span>
              رقم فاتورة فريد خاص بهذا الجهاز (لا يتصادم مع أي كاشير آخر أثناء انقطاع الشبكة):{' '}
              <strong className="font-mono" dir="ltr">{sampleDocNo}</strong>
            </span>
            <button
              type="button"
              onClick={() => void copyText(sampleDocNo, 'رقم الفاتورة')}
              className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-extrabold cursor-pointer"
            >
              نسخ الرقم
            </button>
          </div>
        )}
      </div>

      {/* SECTION 3: Zero-Cost AUTOMATIC External Access & Branch Sync (Zero CLI!) */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon3D name="globe" size="md" />
            <div>
              <h3 className="text-sm font-black">3) التشغيل التلقائي للربط الخارجي والفروع مجانًا ($0 — بدون كتابة أوامر)</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                تشغيل وإيقاف تلقائي بزر واحد لـ Cloudflare Tunnel و Tailscale وربط Neon/Supabase ومزامنة مجلد Google Drive / OneDrive المشفّرة بالخلفية.
              </p>
            </div>
          </div>
          <span
            className="rounded-xl border px-3 py-1 text-[10.5px] font-black"
            style={{ background: '#047857', borderColor: '#065f46', color: '#ffffff' }}
          >
            تلقائي 100% · بدون Terminal
          </span>
        </div>

        {/* Mode selector buttons with live status badges (solid opaque labeled) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {(
            [
              {
                id: 'cloudflare',
                label: 'Cloudflare Tunnel',
                sub: 'تشغيل نفق HTTPS تلقائيًا',
                badge: hub?.automation?.cloudflare.running ? 'يعمل الآن' : hub?.automation?.cloudflare.installed ? 'مثبّت' : 'تلقائي',
                badgeBg: hub?.automation?.cloudflare.running ? '#059669' : '#334155',
              },
              {
                id: 'tailscale',
                label: 'Tailscale VPN',
                sub: 'مشاركة مشفّرة تلقائيًا',
                badge: hub?.automation?.tailscale.backendState === 'Running' ? 'متصل' : hub?.automation?.tailscale.installed ? 'مثبّت' : 'تلقائي',
                badgeBg: hub?.automation?.tailscale.backendState === 'Running' ? '#059669' : '#334155',
              },
              {
                id: 'byo_db',
                label: 'Neon / Supabase',
                sub: 'فحص وحفظ وتهيئة تلقائيًا',
                badge: hub?.automation?.byoDb.configured ? 'مربوط' : 'محلي PGlite',
                badgeBg: hub?.automation?.byoDb.configured ? '#2563eb' : '#334155',
              },
              {
                id: 'bundle',
                label: 'مزامنة Drive / USB',
                sub: 'مراقبة وتشفير تلقائي بالخلفية',
                badge: hub?.automation?.folderSync.enabled ? 'نشط بالخلفية' : 'متوقف',
                badgeBg: hub?.automation?.folderSync.enabled ? '#059669' : '#334155',
              },
            ] as const
          ).map((t) => {
            const active = remoteTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setRemoteTab(t.id)}
                className="bravo-btn rounded-xl border p-3 text-start cursor-pointer"
                style={
                  active
                    ? { background: 'var(--accent)', borderColor: 'var(--accent-deep)', color: '#ffffff' }
                    : { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                }
              >
                <div className="flex items-center justify-between gap-1.5 w-full">
                  <span className="text-xs font-black">{t.label}</span>
                  <span className="rounded-md px-1.5 py-0.5 text-[9px] font-black" style={{ background: active ? '#0f172a' : t.badgeBg, color: '#ffffff' }}>
                    {t.badge}
                  </span>
                </div>
                <div className="text-[10px] mt-1" style={{ color: active ? '#f8fafc' : 'var(--text-muted)' }}>
                  {t.sub}
                </div>
              </button>
            );
          })}
        </div>

        {/* 3A) Auto Cloudflare Tunnel */}
        {remoteTab === 'cloudflare' && (
          <div className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black">التشغيل التلقائي لنفق Cloudflare (يحفظ الرابط ويحدّث QR تلقائيًا)</div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  الحالة:{' '}
                  <strong>
                    {hub?.automation?.cloudflare.running
                      ? `يعمل الآن (PID ${hub.automation.cloudflare.pid})`
                      : hub?.automation?.cloudflare.installed
                        ? 'أداة cloudflared مثبّتة وجاهزة للتشغيل الفوري'
                        : 'أداة cloudflared غير مثبّتة بعد — يمكن تثبيتها تلقائيًا بضغطة زر'}
                  </strong>
                </div>
              </div>
              <span
                className="rounded-lg px-2.5 py-1 text-[10.5px] font-black"
                style={{
                  background: hub?.automation?.cloudflare.running ? '#059669' : '#475569',
                  color: '#ffffff',
                }}
              >
                {hub?.automation?.cloudflare.running ? 'ONLINE · HTTPS' : 'متوقف'}
              </span>
            </div>

            {hub?.automation?.cloudflare.publicUrl && (
              <div
                className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
                style={{ background: '#065f46', borderColor: '#047857', color: '#ffffff' }}
              >
                <div className="text-xs">
                  <div className="font-black">الرابط المباشر النشط (تم ربطه بـ QR تلقائيًا):</div>
                  <div className="font-mono text-[11px] break-all select-all" dir="ltr">
                    {hub.automation.cloudflare.publicUrl}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(hub.automation?.cloudflare.publicUrl || '', 'رابط Cloudflare المباشر')}
                  className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                  style={{ background: '#0f172a', borderColor: '#1e293b', color: '#ffffff' }}
                >
                  نسخ الرابط
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!hub?.automation?.cloudflare.running ? (
                <button
                  type="button"
                  disabled={cfBusy}
                  onClick={() => void handleStartCloudflare(true)}
                  className="bravo-btn rounded-xl border px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
                >
                  <Icon3D name="rocket" size="xs" glow={false} />
                  <span>
                    {cfBusy
                      ? 'جاري التثبيت/التشغيل التلقائي...'
                      : hub?.automation?.cloudflare.installed
                        ? 'تشغيل النفق تلقائيًا الآن'
                        : 'تثبيت وتشغيل النفق تلقائيًا الآن'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cfBusy}
                  onClick={() => void handleStopCloudflare()}
                  className="bravo-btn rounded-xl border px-4 py-2 text-xs font-extrabold cursor-pointer"
                  style={{ background: '#be123c', borderColor: '#9f1239', color: '#ffffff' }}
                >
                  {cfBusy ? 'جاري الإيقاف...' : 'إيقاف النفق الآن'}
                </button>
              )}

              {!hub?.automation?.cloudflare.installed && (
                <button
                  type="button"
                  disabled={cfBusy}
                  onClick={() => void handleInstallCloudflare()}
                  className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                >
                  تثبيت cloudflared فقط
                </button>
              )}

              <button
                type="button"
                onClick={() => setCfAutoRestart((v) => !v)}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{
                  background: cfAutoRestart ? '#1d4ed8' : '#475569',
                  borderColor: cfAutoRestart ? '#1e40af' : '#334155',
                  color: '#ffffff',
                }}
              >
                إعادة اتصال تلقائية: {cfAutoRestart ? 'مفعّلة' : 'معطّلة'}
              </button>

              <button
                type="button"
                onClick={() => void downloadAutoLauncher('cloudflare', 'windows')}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: '#334155', borderColor: '#1e293b', color: '#ffffff' }}
              >
                ملف تشغيل Windows (.bat)
              </button>
              <button
                type="button"
                onClick={() => void downloadAutoLauncher('cloudflare', 'unix')}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: '#334155', borderColor: '#1e293b', color: '#ffffff' }}
              >
                ملف تشغيل Mac/Linux (.sh)
              </button>
              <button
                type="button"
                onClick={() => setShowCfManual((v) => !v)}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: '#475569', borderColor: '#334155', color: '#ffffff' }}
              >
                {showCfManual ? 'إخفاء الأمر اليدوي' : 'عرض الأمر اليدوي'}
              </button>
            </div>

            {hub?.automation?.cloudflare.lastError && (
              <div className="rounded-lg border px-3 py-2 text-[11px] font-bold" style={{ background: '#9f1239', borderColor: '#881337', color: '#ffffff' }}>
                آخر تنبيه: {hub.automation.cloudflare.lastError}
              </div>
            )}

            {showCfManual && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="flex-1 min-w-[220px] rounded-lg border px-3 py-2 text-[11px] font-mono break-all" dir="ltr" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  {hub?.commands.cloudflareQuick || 'cloudflared tunnel --url http://localhost:3000'}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(hub?.commands.cloudflareQuick || 'cloudflared tunnel --url http://localhost:3000', 'أمر Cloudflare')}
                  className="bravo-btn bravo-btn-primary rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer"
                >
                  نسخ الأمر
                </button>
              </div>
            )}
          </div>
        )}

        {/* 3B) Auto Tailscale VPN */}
        {remoteTab === 'tailscale' && (
          <div className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black">التشغيل والمشاركة التلقائية عبر Tailscale VPN (مجاني حتى 100 جهاز وفرع)</div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  الحالة: <strong>{hub?.automation?.tailscale.backendState || 'NotInstalled'}</strong>
                  {hub?.automation?.tailscale.ip ? ` · IP: ${hub.automation.tailscale.ip}` : ''}
                  {hub?.automation?.tailscale.dnsName ? ` · DNS: ${hub.automation.tailscale.dnsName}` : ''}
                  {hub?.automation?.tailscale.installed ? ` · أجهزة متصلة: ${hub.automation.tailscale.peersOnline}` : ''}
                </div>
              </div>
              <span
                className="rounded-lg px-2.5 py-1 text-[10.5px] font-black"
                style={{
                  background: hub?.automation?.tailscale.backendState === 'Running' ? '#059669' : '#475569',
                  color: '#ffffff',
                }}
              >
                {hub?.automation?.tailscale.backendState === 'Running' ? 'VPN متصل' : 'جاهز للإعداد'}
              </span>
            </div>

            {hub?.automation?.tailscale.authUrl && hub.automation.tailscale.backendState === 'NeedsLogin' && (
              <div className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2" style={{ background: '#b45309', borderColor: '#92400e', color: '#ffffff' }}>
                <span className="text-xs font-black">يلزم تسجيل الدخول مرة واحدة لربط الجهاز بشبكة Tailscale الخاصة بك:</span>
                <a
                  href={hub.automation.tailscale.authUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold"
                  style={{ background: '#0f172a', borderColor: '#1e293b', color: '#ffffff' }}
                >
                  فتح رابط تسجيل الدخول
                </a>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={tsBusy}
                onClick={() => void handleStartTailscale()}
                className="bravo-btn rounded-xl border px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
              >
                <Icon3D name="shield" size="xs" glow={false} />
                <span>{tsBusy ? 'جاري الفحص والمشاركة...' : 'تشغيل ومشاركة Tailscale تلقائيًا'}</span>
              </button>
              {hub?.automation?.tailscale.servingActive && (
                <button
                  type="button"
                  disabled={tsBusy}
                  onClick={() => void handleStopTailscale()}
                  className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                  style={{ background: '#be123c', borderColor: '#9f1239', color: '#ffffff' }}
                >
                  إيقاف المشاركة
                </button>
              )}
              <button
                type="button"
                onClick={() => void downloadAutoLauncher('tailscale', 'windows')}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: '#334155', borderColor: '#1e293b', color: '#ffffff' }}
              >
                ملف تثبيت وتشغيل Windows (.bat)
              </button>
              <button
                type="button"
                onClick={() => void downloadAutoLauncher('tailscale', 'unix')}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: '#334155', borderColor: '#1e293b', color: '#ffffff' }}
              >
                ملف تثبيت وتشغيل Mac/Linux (.sh)
              </button>
              <button
                type="button"
                onClick={() => setShowTsManual((v) => !v)}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: '#475569', borderColor: '#334155', color: '#ffffff' }}
              >
                {showTsManual ? 'إخفاء الأمر اليدوي' : 'عرض الأمر اليدوي'}
              </button>
            </div>

            {showTsManual && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="flex-1 min-w-[220px] rounded-lg border px-3 py-2 text-[11px] font-mono break-all" dir="ltr" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  {hub?.commands.tailscaleServe || 'tailscale up && tailscale serve --bg http://localhost:3000'}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(hub?.commands.tailscaleServe || 'tailscale up && tailscale serve --bg http://localhost:3000', 'أمر Tailscale')}
                  className="bravo-btn bravo-btn-primary rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer"
                >
                  نسخ الأمر
                </button>
              </div>
            )}
          </div>
        )}

        {/* 3C) Auto BYO PostgreSQL (Neon / Supabase / Aiven) */}
        {remoteTab === 'byo_db' && (
          <div className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black">معالج الربط التلقائي بقاعدة العميل المجانية (Neon / Supabase)</div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  الصق رابط اتصال PostgreSQL واحد فقط ← يختبر الاتصال تلقائيًا + ينشئ جميع الجداول + يحفظ ملف <span className="font-mono">byo-db.env</span> محميًا (<span className="font-mono">0600</span>) بدون كشف كلمة السر.
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href="https://console.neon.tech"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bravo-btn rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold"
                  style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
                >
                  حساب Neon مجاني
                </a>
                <a
                  href="https://supabase.com/dashboard"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bravo-btn rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold"
                  style={{ background: '#1d4ed8', borderColor: '#1e40af', color: '#ffffff' }}
                >
                  حساب Supabase مجاني
                </a>
              </div>
            </div>

            {hub?.automation?.byoDb.configured && (
              <div className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ background: '#1e3a8a', borderColor: '#1e40af', color: '#ffffff' }}>
                <div>
                  <div className="font-black">
                    تم حفظ قاعدة بيانات سحابية ({hub.automation.byoDb.provider}): <span className="font-mono" dir="ltr">{hub.automation.byoDb.hostHint}</span>
                  </div>
                  <div className="text-[10.5px]">
                    {hub.automation.byoDb.restartRequired
                      ? 'أعد تشغيل البرنامج مع تحميل ملف data/config/byo-db.env للتبديل الكامل من PGlite إلى PostgreSQL.'
                      : 'PostgreSQL نشط الآن!'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={byoBusy}
                  onClick={() => void handleResetByoDb()}
                  className="bravo-btn rounded-xl border px-3 py-1.5 text-[11px] font-extrabold cursor-pointer"
                  style={{ background: '#be123c', borderColor: '#9f1239', color: '#ffffff' }}
                >
                  الرجوع للمحلي (PGlite)
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              <div className="lg:col-span-3">
                <label className="block text-[10.5px] font-bold mb-1">المزوّد المجاني</label>
                <BravoSelect
                  value={byoProvider}
                  onValueChange={(v) => setByoProvider(v as typeof byoProvider)}
                  options={[
                    { value: 'neon', label: 'Neon (مجاني)' },
                    { value: 'supabase', label: 'Supabase (مجاني)' },
                    { value: 'aiven', label: 'Aiven PostgreSQL' },
                    { value: 'self_hosted', label: 'PostgreSQL خاص' },
                  ]}
                />
              </div>
              <div className="lg:col-span-9">
                <label className="block text-[10.5px] font-bold mb-1">رابط الاتصال (Connection String — يُمسح من المتصفح فور الحفظ)</label>
                <input
                  type="password"
                  value={byoConnUrl}
                  onChange={(e) => setByoConnUrl(e.target.value)}
                  placeholder="postgresql://user:password@ep-xxxx.neon.tech:5432/neondb?sslmode=require"
                  className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                  dir="ltr"
                  autoComplete="off"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={byoBusy}
                onClick={() => void handleTestByoDb()}
                className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                style={{ background: '#2563eb', borderColor: '#1d4ed8', color: '#ffffff' }}
              >
                {byoBusy ? 'جاري الفحص...' : '1) اختبار الاتصال تلقائيًا'}
              </button>
              <button
                type="button"
                disabled={byoBusy}
                onClick={() => void handleApplyByoDb(true)}
                className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
              >
                {byoInitSchema ? '2) حفظ وتهيئة الجداول تلقائيًا' : '2) فحص وحفظ تلقائيًا'}
              </button>
              <button
                type="button"
                disabled={byoBusy}
                onClick={() => void handleApplyByoDb(false)}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: '#d97706', borderColor: '#b45309', color: '#ffffff' }}
              >
                حفظ ملف الإعداد بدون فحص الآن
              </button>
              <button
                type="button"
                onClick={() => setByoInitSchema((v) => !v)}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: byoInitSchema ? '#0f766e' : '#475569', borderColor: '#115e59', color: '#ffffff' }}
              >
                إنشاء الجداول تلقائيًا: {byoInitSchema ? 'نعم' : 'لا'}
              </button>
              <button
                type="button"
                onClick={() => setShowByoManual((v) => !v)}
                className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                style={{ background: '#475569', borderColor: '#334155', color: '#ffffff' }}
              >
                {showByoManual ? 'إخفاء قالب .env' : 'عرض قالب .env اليدوي'}
              </button>
            </div>

            {byoProbe && (
              <div
                className="rounded-xl border p-3 text-xs space-y-1"
                style={{
                  background: byoProbe.ok ? '#065f46' : '#9f1239',
                  borderColor: byoProbe.ok ? '#047857' : '#881337',
                  color: '#ffffff',
                }}
              >
                <div className="font-black">
                  {byoProbe.ok
                    ? `اتصال ناجح (${byoProbe.latencyMs}ms · SSL: ${byoProbe.sslActive ? 'مشفّر' : 'محلي'})`
                    : `فشل الاتصال (${byoProbe.latencyMs}ms)`}
                </div>
                {byoProbe.ok ? (
                  <div className="font-mono text-[11px]" dir="ltr">
                    {byoProbe.host} · {byoProbe.serverVersion || 'PostgreSQL'}
                  </div>
                ) : (
                  <div className="text-[11px]">{byoProbe.errorMessage}</div>
                )}
              </div>
            )}

            {showByoManual && (
              <div className="space-y-2 pt-1">
                <pre className="rounded-lg border p-3 text-[10.5px] font-mono overflow-x-auto leading-relaxed" dir="ltr" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  {hub?.commands.byoEnvTemplate || ''}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyText(hub?.commands.byoEnvTemplate || '', 'قالب ملف .env')}
                  className="bravo-btn bravo-btn-primary rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                >
                  نسخ قالب .env
                </button>
              </div>
            )}
          </div>
        )}

        {/* 3D) Automatic Encrypted Folder Sync (Google Drive / OneDrive / Dropbox / USB) + Manual fallback */}
        {remoteTab === 'bundle' && (
          <div className="space-y-4">
            <div className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-base)', borderColor: hub?.automation?.folderSync.enabled ? '#059669' : 'var(--border-subtle)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black">المزامنة التلقائية بالخلفية عبر مجلد مشترك (Google Drive / OneDrive / Dropbox / USB)</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    البرنامج يصدّر تعديلات هذا الفرع مشفّرة تلقائيًا (<span className="font-mono">AES-256-GCM</span>) ويراقب المجلد لحظيًا لاستيراد ملفات الفروع الأخرى بدون أي تدخل يدوي أو تكرار فواتير!
                  </div>
                </div>
                <span
                  className="rounded-lg px-2.5 py-1 text-[10.5px] font-black"
                  style={{
                    background: hub?.automation?.folderSync.enabled ? '#059669' : '#475569',
                    color: '#ffffff',
                  }}
                >
                  {hub?.automation?.folderSync.enabled
                    ? `نشط كل ${hub.automation.folderSync.intervalMinutes} د${hub.automation.folderSync.watcherActive ? ' · مراقبة فورية' : ''}`
                    : 'متوقف'}
                </span>
              </div>

              {/* 1-click suggested Drive / OneDrive / Local folders */}
              {hub?.automation?.suggestedFolders && hub.automation.suggestedFolders.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>اختيار مجلد جاهز بضغطة واحدة:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {hub.automation.suggestedFolders.map((sf) => (
                      <button
                        key={sf.id}
                        type="button"
                        onClick={() => setFsForm((p) => ({ ...p, folderPath: sf.path }))}
                        className="bravo-btn rounded-lg border px-2.5 py-1.5 text-[10.5px] font-extrabold cursor-pointer"
                        style={
                          fsForm.folderPath === sf.path
                            ? { background: 'var(--accent)', borderColor: 'var(--accent-deep)', color: '#ffffff' }
                            : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                        }
                      >
                        {sf.labelAr}{sf.exists ? ' (مكتشف)' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                <div className="lg:col-span-5">
                  <label className="block text-[10.5px] font-bold mb-1">مسار المجلد المشترك (Drive / OneDrive / محلي)</label>
                  <input
                    type="text"
                    value={fsForm.folderPath}
                    onChange={(e) => setFsForm((p) => ({ ...p, folderPath: e.target.value }))}
                    placeholder="اتركه فارغًا للمجلد الافتراضي"
                    className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                    dir="ltr"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-[10.5px] font-bold mb-1">كود هذا الفرع</label>
                  <input
                    type="text"
                    value={fsForm.branchCode}
                    onChange={(e) => setFsForm((p) => ({ ...p, branchCode: e.target.value.toUpperCase() }))}
                    placeholder="MAIN"
                    className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                    dir="ltr"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-[10.5px] font-bold mb-1">فترة المزامنة</label>
                  <BravoSelect
                    value={fsForm.intervalMinutes}
                    onValueChange={(v) => setFsForm((p) => ({ ...p, intervalMinutes: v }))}
                    options={[
                      { value: '1', label: 'كل دقيقة' },
                      { value: '5', label: 'كل 5 دقائق' },
                      { value: '15', label: 'كل 15 دقيقة' },
                      { value: '30', label: 'كل 30 دقيقة' },
                      { value: '60', label: 'كل ساعة' },
                    ]}
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className="block text-[10.5px] font-bold mb-1">
                    كلمة سر التشفير المشتركة {hub?.automation?.folderSync.hasPassphrase ? '(محفوظة ومشفّرة)' : '(اختياري)'}
                  </label>
                  <input
                    type="password"
                    value={fsForm.passphrase}
                    onChange={(e) => setFsForm((p) => ({ ...p, passphrase: e.target.value }))}
                    placeholder={hub?.automation?.folderSync.hasPassphrase ? 'اتركه لإبقاء الحالية' : 'نفس كلمة السر في كل الفروع'}
                    className="bravo-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!hub?.automation?.folderSync.enabled ? (
                  <button
                    type="button"
                    disabled={fsBusy}
                    onClick={() => void handleSaveFolderSync(true, true)}
                    className="bravo-btn rounded-xl border px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
                  >
                    <Icon3D name="sync_center" size="xs" glow={false} />
                    <span>{fsBusy ? 'جاري التفعيل...' : 'تفعيل المزامنة التلقائية الآن'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={fsBusy}
                      onClick={() => void handleSaveFolderSync(true, false)}
                      className="bravo-btn bravo-btn-primary rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                    >
                      حفظ وتحديث الجدول
                    </button>
                    <button
                      type="button"
                      disabled={fsBusy}
                      onClick={() => void handleSaveFolderSync(false, false)}
                      className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                      style={{ background: '#be123c', borderColor: '#9f1239', color: '#ffffff' }}
                    >
                      إيقاف المزامنة التلقائية
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={fsBusy}
                  onClick={() => void handleRunFolderSyncNow(true)}
                  className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                  style={{ background: '#2563eb', borderColor: '#1d4ed8', color: '#ffffff' }}
                >
                  {fsBusy ? 'جاري المزامنة...' : 'مزامنة المجلد الآن (تصدير + استيراد)'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualBundle((v) => !v)}
                  className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                  style={{ background: '#475569', borderColor: '#334155', color: '#ffffff' }}
                >
                  {showManualBundle ? 'إخفاء التصدير/الاستيراد اليدوي' : 'تصدير/استيراد يدوي (واتساب/USB)'}
                </button>
              </div>

              {/* Stats & recent automatic logs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="rounded-lg border px-3 py-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>حزم مُصدّرة: </span>
                  <strong className="font-num">{fmtNum(hub?.automation?.folderSync.filesExported ?? 0, 0)}</strong>
                </div>
                <div className="rounded-lg border px-3 py-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>حزم مُستوردة: </span>
                  <strong className="font-num">{fmtNum(hub?.automation?.folderSync.filesImported ?? 0, 0)}</strong>
                </div>
                <div className="rounded-lg border px-3 py-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>آخر تصدير: </span>
                  <strong className="font-num">
                    {hub?.automation?.folderSync.lastExportAt
                      ? new Date(hub.automation.folderSync.lastExportAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
                      : '—'}
                  </strong>
                </div>
                <div className="rounded-lg border px-3 py-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>آخر استيراد: </span>
                  <strong className="font-num">
                    {hub?.automation?.folderSync.lastImportAt
                      ? new Date(hub.automation.folderSync.lastImportAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
                      : '—'}
                  </strong>
                </div>
              </div>

              {hub?.automation?.folderSync.recentLogs && hub.automation.folderSync.recentLogs.length > 0 && (
                <div className="pt-2 border-t space-y-1 text-[10.5px]" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="font-black" style={{ color: 'var(--text-muted)' }}>سجل المزامنة التلقائية الأخير:</div>
                  {hub.automation.folderSync.recentLogs.slice(0, 5).map((lg, idx) => (
                    <div key={`${lg.at}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">
                        [{lg.action.toUpperCase()}] {lg.detail}
                      </span>
                      <span className="font-num shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {new Date(lg.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {showManualBundle && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Export */}
                <div className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-xs font-black">تصدير يدوي لحزمة مشفّرة (AES-256-GCM + SHA-256)</div>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    أرسل الملف الناتج (<span className="font-mono">.bravosync.json</span>) عبر واتساب أو فلاشة USB مجانًا.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">التغييرات منذ تاريخ (اختياري)</label>
                  <input
                    type="date"
                    value={bundleSince}
                    onChange={(e) => setBundleSince(e.target.value)}
                    className="bravo-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">كلمة سر التشفير (اختياري، 6+ أحرف)</label>
                  <input
                    type="password"
                    value={bundlePass}
                    onChange={(e) => setBundlePass(e.target.value)}
                    placeholder="اتركه فارغًا للمفتاح الرئيسي"
                    className="bravo-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={bundleBusy}
                onClick={() => void exportBundle()}
                className="bravo-btn rounded-xl border w-full py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
              >
                <Icon3D name="download" size="xs" glow={false} />
                <span>{bundleBusy ? 'جاري التشفير والتصدير...' : 'تصدير حزمة مزامنة مشفّرة'}</span>
              </button>
            </div>

            {/* Import */}
            <div className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs font-black">استيراد ودمج حزمة فرع آخر (بدون تكرار فواتير)</div>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                يتحقق من تطابق الشركة (<span className="font-mono">{user?.tenantSlug}</span>) وبصمة SHA-256 ويعيد تشغيل العمليات بمعرّف فريد لمنع أي تكرار أو خصم مزدوج.
              </p>
              <div>
                <label className="block text-[10.5px] font-bold mb-1">كلمة سر فك التشفير (إن وُضعت عند التصدير)</label>
                <input
                  type="password"
                  value={importPass}
                  onChange={(e) => setImportPass(e.target.value)}
                  placeholder="أدخل كلمة سر الحزمة إن وجدت"
                  className="bravo-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <input
                ref={bundleInputRef}
                type="file"
                accept=".json,.bravosync.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFile(f);
                }}
              />
              <button
                type="button"
                disabled={bundleBusy}
                onClick={() => bundleInputRef.current?.click()}
                className="bravo-btn rounded-xl border w-full py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: '#2563eb', borderColor: '#1d4ed8', color: '#ffffff' }}
              >
                <Icon3D name="upload" size="xs" glow={false} />
                <span>{bundleBusy ? 'جاري الفحص والدمج...' : 'اختيار ملف .bravosync.json واستيراده'}</span>
              </button>
              {importResult && (
                <div className="rounded-lg border p-2.5 text-[11px] font-bold space-y-1" style={{ background: 'var(--bg-elevated)', borderColor: '#059669' }}>
                  <div>تم الدمج من فرع: <span className="font-mono">{importResult.sourceBranch}</span></div>
                  <div className="font-num">
                    شركاء جدد: {importResult.partnersInserted} (متخطى: {importResult.partnersSkipped}) · عمليات مطبّقة: {importResult.operations.applied} · مكررة: {importResult.operations.duplicates} · تعارضات: {importResult.operations.conflicts}
                  </div>
                </div>
              )}
            </div>
          </div>
            )}
          </div>
        )}

        {/* Persistent Branch & Remote URL Form */}
        <form onSubmit={saveConfig} className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs font-black">حفظ إعدادات هذا الفرع ورابط الوصول الخارجي:</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10.5px] font-bold mb-1">كود الفرع</label>
              <input
                type="text"
                value={cfgForm.branchCode}
                onChange={(e) => setCfgForm((p) => ({ ...p, branchCode: e.target.value.toUpperCase() }))}
                placeholder="MAIN"
                className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                dir="ltr"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold mb-1">اسم الفرع</label>
              <input
                type="text"
                value={cfgForm.branchName}
                onChange={(e) => setCfgForm((p) => ({ ...p, branchName: e.target.value }))}
                placeholder="الفرع الرئيسي"
                className="bravo-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold mb-1">وضع الاتصال النشط</label>
              <BravoSelect
                value={cfgForm.mode}
                onValueChange={(v) => setCfgForm((p) => ({ ...p, mode: v as RemoteAccessMode }))}
                options={[
                  { value: 'lan_only', label: 'شبكة محلية فقط (LAN)' },
                  { value: 'cloudflare_tunnel', label: 'Cloudflare Tunnel مجاني' },
                  { value: 'tailscale', label: 'Tailscale VPN مجاني' },
                  { value: 'byo_postgres', label: 'قاعدة بيانات العميل (BYO DB)' },
                  { value: 'file_bundle', label: 'مزامنة ملفات مشفّرة' },
                ]}
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold mb-1">مزود BYO PostgreSQL</label>
              <BravoSelect
                value={cfgForm.byoDbProvider}
                onValueChange={(v) => setCfgForm((p) => ({ ...p, byoDbProvider: v as typeof p.byoDbProvider }))}
                options={[
                  { value: 'none', label: 'محلي PGlite (بدون سحابة)' },
                  { value: 'neon', label: 'Neon (باقة مجانية)' },
                  { value: 'supabase', label: 'Supabase (باقة مجانية)' },
                  { value: 'aiven', label: 'Aiven PostgreSQL' },
                  { value: 'self_hosted', label: 'سيرفر PostgreSQL خاص' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10.5px] font-bold mb-1">رابط النفق الخارجي (Cloudflare / Tailscale — اختياري)</label>
              <input
                type="url"
                value={cfgForm.remoteTunnelUrl}
                onChange={(e) => setCfgForm((p) => ({ ...p, remoteTunnelUrl: e.target.value }))}
                placeholder="https://erp.mycompany.com أو https://xxxx.trycloudflare.com"
                className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                dir="ltr"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold mb-1">عنوان مضيف BYO DB (يُخفي كلمة السر تلقائيًا)</label>
              <input
                type="text"
                value={cfgForm.byoDbHostHint}
                onChange={(e) => setCfgForm((p) => ({ ...p, byoDbHostHint: e.target.value }))}
                placeholder="ep-demo.eu-central-1.aws.neon.tech:5432/bravo"
                className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                dir="ltr"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              {hub?.config.updatedAt
                ? `آخر حفظ: ${new Date(hub.config.updatedAt).toLocaleString('en-GB')} بواسطة ${hub.config.updatedBy}`
                : 'لم يتم تعديل إعدادات الشبكة بعد (يعمل بالوضع المحلي الافتراضي)'}
            </span>
            <button
              type="submit"
              disabled={savingCfg}
              className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              {savingCfg ? 'جاري الحفظ...' : 'حفظ إعدادات الشبكة وتحديث QR'}
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 4: Zero-Server Offline Ed25519 License System */}
      <div
        className="rounded-2xl border p-5 space-y-5"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon3D name="lock" size="md" />
            <div>
              <h3 className="text-sm font-black">4) التراخيص الأوفلاين الموقّعة رقميًا (Ed25519 — بدون أي سيرفر)</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                العميل يرسل كود جهازه، وتُصدر له مفتاحًا موقّعًا غير قابل للتزوير يتحقق منه البرنامج محليًا بدون إنترنت أو سيرفر مركزي ($0 حتى لمليون شركة).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPubKey((v) => !v)}
            className="bravo-btn rounded-xl border px-3 py-1.5 text-[11px] font-extrabold cursor-pointer"
            style={{ background: '#334155', borderColor: '#1e293b', color: '#ffffff' }}
          >
            {showPubKey ? 'إخفاء المفتاح العام' : 'عرض المفتاح العام (Public Key)'}
          </button>
        </div>

        {showPubKey && licInfo?.publicKeyPem && (
          <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-black">بصمة المفتاح العام Ed25519: <span className="font-mono">{licInfo.publicKeyFingerprint}</span></span>
              <button
                type="button"
                onClick={() => void copyText(licInfo.publicKeyPem, 'المفتاح العام Ed25519')}
                className="bravo-btn bravo-btn-primary rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer"
              >
                نسخ المفتاح العام
              </button>
            </div>
            <pre className="text-[10px] font-mono overflow-x-auto p-2 rounded-lg border" dir="ltr" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              {licInfo.publicKeyPem}
            </pre>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Device ID card for customer */}
          <div className="lg:col-span-4 rounded-2xl border p-4 flex flex-col items-center gap-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <OfflineQrBox value={deviceId} title="بصمة هذا الجهاز (Device ID)" size={136} />
            <div className="w-full space-y-2 text-center">
              <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
                أرسل هذا الكود لمالك البرنامج لربط الترخيص بهذا الجهاز:
              </div>
              <div
                className="font-mono text-xs font-black px-3 py-2 rounded-xl border select-all break-all"
                dir="ltr"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                {deviceId}
              </div>
              <button
                type="button"
                onClick={() => void copyText(deviceId, 'كود الجهاز (Device ID)')}
                className="bravo-btn bravo-btn-primary w-full rounded-xl py-2 text-xs font-extrabold cursor-pointer"
              >
                نسخ كود الجهاز
              </button>
              {licInfo?.activatedOffline && (
                <div className="rounded-xl border p-2.5 text-start text-[10.5px] space-y-1" style={{ background: 'var(--bg-elevated)', borderColor: '#059669' }}>
                  <div className="font-black">الترخيص الأوفلاين المفعّل:</div>
                  <div className="font-mono font-bold">{licInfo.activatedOffline.licenseKey}</div>
                  <div>
                    النوع: <strong>{licInfo.activatedOffline.payload.saleType}</strong> · المقاعد:{' '}
                    <strong className="font-num">{licInfo.activatedOffline.payload.seatLimit}</strong>
                  </div>
                  <div>
                    سماح أوفلاين: <strong className="font-num">{licInfo.activatedOffline.payload.offlineGraceDays}</strong> يوم
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Verify & Activate Offline License Key */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs font-black">فحص وتفعيل مفتاح ترخيص أوفلاين (للعميل / مدير الشركة):</div>
              <textarea
                rows={3}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="الصق هنا مفتاح التفعيل الموقّع الذي يبدأ بـ BRAVO-LIC-V1...."
                className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                dir="ltr"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={licBusy}
                  onClick={() => void runVerifyKey()}
                  className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                  style={{ background: '#2563eb', borderColor: '#1d4ed8', color: '#ffffff' }}
                >
                  فحص التوقيع Ed25519 أوفلاين
                </button>
                <button
                  type="button"
                  disabled={licBusy}
                  onClick={() => void runActivateKey()}
                  className="bravo-btn rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                  style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
                >
                  تفعيل الترخيص على الشركة الآن
                </button>
                {keyInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setKeyInput('');
                      setVerifyOut(null);
                    }}
                    className="bravo-btn rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer"
                    style={{ background: '#475569', borderColor: '#334155', color: '#ffffff' }}
                  >
                    مسح الحقل
                  </button>
                )}
              </div>

              {verifyOut && (
                <div
                  className="rounded-xl border p-3 text-xs space-y-1.5"
                  style={{
                    background: verifyOut.valid && verifyOut.tenantMatches ? '#065f46' : '#9f1239',
                    borderColor: verifyOut.valid && verifyOut.tenantMatches ? '#047857' : '#881337',
                    color: '#ffffff',
                  }}
                >
                  <div className="font-black">
                    {verifyOut.valid
                      ? `توقيع Ed25519 صحيح 100% (${verifyOut.status})`
                      : `مفتاح مرفوض (${verifyOut.status})`}
                  </div>
                  <div className="font-mono text-[11px]">
                    {verifyOut.payload.licenseKey} · {verifyOut.payload.companyName} ({verifyOut.payload.tenantSlug})
                  </div>
                  <div className="text-[11px]">
                    النوع: {verifyOut.payload.saleType} · المقاعد: {verifyOut.payload.seatLimit} · السماح أوفلاين: {verifyOut.payload.offlineGraceDays} يوم · ربط الجهاز:{' '}
                    {verifyOut.payload.deviceFingerprint || 'مفتوح لأي جهاز'}
                  </div>
                  {!verifyOut.tenantMatches && (
                    <div className="text-[11px] font-black">
                      تنبيه: هذا المفتاح مُصدر لشركة ({verifyOut.payload.tenantSlug}) وليس ({user?.tenantSlug}).
                    </div>
                  )}
                  {verifyOut.warnings.length > 0 && (
                    <div className="text-[10.5px]">{verifyOut.warnings.join(' | ')}</div>
                  )}
                </div>
              )}
            </div>

            {/* Owner-only Ed25519 Offline License Key Generator */}
            {user?.isSuperAdmin && (
              <form
                onSubmit={runGenerateKey}
                className="rounded-xl border p-4 space-y-3"
                style={{ background: 'var(--bg-base)', borderColor: 'var(--accent)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black">مولّد مفاتيح الترخيص الأوفلاين (لمالك المنصة Super Admin فقط):</div>
                  <span
                    className="rounded-lg px-2 py-0.5 text-[10px] font-black"
                    style={{ background: '#b45309', color: '#ffffff' }}
                  >
                    Ed25519 Private Key
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">اسم شركة العميل</label>
                    <input
                      type="text"
                      required
                      value={genForm.companyName}
                      onChange={(e) => setGenForm((p) => ({ ...p, companyName: e.target.value }))}
                      className="bravo-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">معرّف الشركة (tenantSlug)</label>
                    <input
                      type="text"
                      required
                      value={genForm.tenantSlug}
                      onChange={(e) => setGenForm((p) => ({ ...p, tenantSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
                      className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">نوع الترخيص</label>
                    <BravoSelect
                      value={genForm.saleType}
                      onValueChange={(v) => {
                        const st = v as 'monthly' | 'annual' | 'lifetime';
                        setGenForm((p) => ({
                          ...p,
                          saleType: st,
                          durationDays: st === 'monthly' ? '30' : '365',
                          offlineGraceDays: st === 'lifetime' ? '36500' : st === 'annual' ? '365' : '30',
                        }));
                      }}
                      options={[
                        { value: 'lifetime', label: 'مدى الحياة (Lifetime)' },
                        { value: 'annual', label: 'سنوي (Annual)' },
                        { value: 'monthly', label: 'شهري (Monthly)' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">عدد الموظفين (المقاعد)</label>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={genForm.seatLimit}
                      onChange={(e) => setGenForm((p) => ({ ...p, seatLimit: e.target.value }))}
                      className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-num"
                    />
                  </div>
                  {genForm.saleType !== 'lifetime' && (
                    <div>
                      <label className="block text-[10.5px] font-bold mb-1">مدة الاشتراك (بالأيام)</label>
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        value={genForm.durationDays}
                        onChange={(e) => setGenForm((p) => ({ ...p, durationDays: e.target.value }))}
                        className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-num"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">سماح العمل أوفلاين (أيام)</label>
                    <input
                      type="number"
                      min={1}
                      max={36500}
                      value={genForm.offlineGraceDays}
                      onChange={(e) => setGenForm((p) => ({ ...p, offlineGraceDays: e.target.value }))}
                      className="bravo-input w-full rounded-xl px-3 py-2 text-xs font-num"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-[10.5px] font-bold mb-1">
                      ربط ببصمة جهاز العميل (اختياري — لمنع نسخ البرنامج لأجهزة أخرى)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={genForm.bindDevice}
                        onChange={(e) => setGenForm((p) => ({ ...p, bindDevice: e.target.value }))}
                        placeholder="اتركه فارغًا لأي جهاز، أو الصق Device ID مثل web-a1b2c3d4e5f6"
                        className="bravo-input flex-1 min-w-[200px] rounded-xl px-3 py-2 text-xs font-mono"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={() => setGenForm((p) => ({ ...p, bindDevice: deviceId }))}
                        className="bravo-btn rounded-xl border px-3 py-2 text-[11px] font-extrabold cursor-pointer"
                        style={{ background: '#334155', borderColor: '#1e293b', color: '#ffffff' }}
                      >
                        استخدام كود هذا الجهاز
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }} dir="ltr">
                    CLI: npx tsx scripts/issue-offline-license.ts --slug={genForm.tenantSlug || 'demo'} --company=&quot;...&quot;
                  </span>
                  <button
                    type="submit"
                    disabled={licBusy}
                    className="bravo-btn bravo-btn-primary rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    {licBusy ? 'جاري التوقيع...' : 'توليد مفتاح ترخيص موقّع Ed25519'}
                  </button>
                </div>

                {generatedKey && (
                  <div className="rounded-xl border p-3 space-y-2" style={{ background: 'var(--bg-elevated)', borderColor: '#059669' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-black">تم التوقيع بنجاح: <span className="font-mono">{generatedKey.licenseKey}</span></span>
                      <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Key FP: {generatedKey.publicKeyFingerprint}
                      </span>
                    </div>
                    <textarea
                      readOnly
                      rows={3}
                      value={generatedKey.activationKey}
                      className="bravo-input w-full rounded-lg px-2.5 py-2 text-[10.5px] font-mono select-all"
                      dir="ltr"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void copyText(generatedKey.activationKey, 'مفتاح التفعيل الموقّع')}
                        className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                        style={{ background: '#059669', borderColor: '#047857', color: '#ffffff' }}
                      >
                        نسخ المفتاح لإرساله للعميل
                      </button>
                      <button
                        type="button"
                        onClick={downloadLicenseFile}
                        className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                        style={{ background: '#2563eb', borderColor: '#1d4ed8', color: '#ffffff' }}
                      >
                        تحميل ملف .bravolic.txt
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setKeyInput(generatedKey.activationKey);
                          setVerifyOut(null);
                          toast('تم وضع المفتاح في خانة الفحص والتفعيل بالأعلى', 'info');
                        }}
                        className="bravo-btn rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                        style={{ background: '#d97706', borderColor: '#b45309', color: '#ffffff' }}
                      >
                        تجربة الفحص بالأعلى
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
