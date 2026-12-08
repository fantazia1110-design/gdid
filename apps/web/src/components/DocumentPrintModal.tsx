'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ExternalLink,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BravoSelect } from './ui';
import {
  clearPrintHostFallback,
  DEFAULT_PRINT_PROFILE,
  downloadCsvFile,
  downloadPrintableHtmlFile,
  downloadXlsxFile,
  executePrintDocument,
  loadPrintProfile,
  mountPrintHostFallback,
  openPrintPopupWindow,
  PAPER_META,
  renderPrintableDocumentHtml,
  savePrintProfile,
  STAMP_LABELS,
  type PaperFormat,
  type PrintBundle,
  type PrintCopyStamp,
  type PrintProfile,
} from '@/lib/print-engine';
import { useApp } from './AppContext';

const ALL_PAPERS: PaperFormat[] = [
  'a4-portrait',
  'a4-landscape',
  'a5-portrait',
  'thermal-80',
  'thermal-58',
];

const ALL_STAMPS: PrintCopyStamp[] = [
  '',
  'original',
  'copy',
  'draft',
  'paid',
  'approved',
  'rejected',
  'cancelled',
];

export function DocumentPrintModal() {
  const { activePrintBundle, closePrintPreview, toast, user, locale } = useApp();
  const isAr = locale !== 'en' && locale !== 'fr';

  const bundle: PrintBundle | null = activePrintBundle;
  const doc = bundle?.doc ?? null;
  const tenantSlug = doc?.tenantSlug || user?.tenantSlug || 'default';

  const [mounted, setMounted] = useState(false);
  const [paper, setPaper] = useState<PaperFormat>('a4-portrait');
  const [stamp, setStamp] = useState<PrintCopyStamp>('');
  const [profile, setProfile] = useState<PrintProfile>(DEFAULT_PRINT_PROFILE);
  const [showSettings, setShowSettings] = useState(false);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [stageWidth, setStageWidth] = useState(860);
  const [iframeHeight, setIframeHeight] = useState(1122);
  const [printing, setPrinting] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Initialize format, stamp & tenant profile when a new document opens
  useEffect(() => {
    if (!doc) {
      clearPrintHostFallback();
      return;
    }
    const loaded = loadPrintProfile(tenantSlug);
    setProfile(loaded);
    setPaper(doc.defaultPaper ?? 'a4-portrait');
    setStamp(doc.defaultStamp ?? '');
    setZoomMode('fit');
    setShowSettings(false);
    setIframeHeight(PAPER_META[doc.defaultPaper ?? 'a4-portrait'].minHeightPx);
  }, [doc, tenantSlug]);

  // Measure preview stage width for responsive auto-fit scaling
  useEffect(() => {
    if (!doc) return;
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.max(220, el.clientWidth - 32);
      setStageWidth(w);
    };
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [doc, showSettings]);

  const updateProfile = useCallback(
    (patch: Partial<PrintProfile>) => {
      setProfile((prev) => {
        const next = { ...prev, ...patch };
        savePrintProfile(tenantSlug, next);
        return next;
      });
    },
    [tenantSlug]
  );

  const resetProfile = useCallback(() => {
    const fresh = { ...DEFAULT_PRINT_PROFILE };
    setProfile(fresh);
    savePrintProfile(tenantSlug, fresh);
    toast(isAr ? 'تمت استعادة إعدادات الطباعة الافتراضية' : 'Print settings reset to defaults', 'info');
  }, [tenantSlug, toast, isAr]);

  const renderOpts = useMemo(
    () => ({
      paper,
      profile,
      stamp,
      includeAppFonts: true,
    }),
    [paper, profile, stamp]
  );

  const previewHtml = useMemo(() => {
    if (!doc) return '';
    return renderPrintableDocumentHtml(doc, renderOpts);
  }, [doc, renderOpts]);

  // Keep #bravo-print-host synced while studio is open so native browser Print menu prints ONLY this document
  useEffect(() => {
    if (!doc) return;
    mountPrintHostFallback(doc, renderOpts);
    return () => {
      clearPrintHostFallback();
    };
  }, [doc, renderOpts]);

  const handlePrint = useCallback(
    async (asPdfHint = false) => {
      if (!doc || printing) return;
      setPrinting(true);
      try {
        if (asPdfHint) {
          toast(
            isAr
              ? `اختر "حفظ كملف PDF / Save as PDF" من نافذة الطباعة — اسم الملف: ${doc.fileName}.pdf`
              : `Choose "Save as PDF" in the print dialog — Filename: ${doc.fileName}.pdf`,
            'info'
          );
        }
        await executePrintDocument(doc, renderOpts);
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Print failed', 'error');
      } finally {
        setPrinting(false);
      }
    },
    [doc, printing, renderOpts, toast, isAr]
  );

  // Intercept ESC (close) & Ctrl+P / Cmd+P (print isolated doc, NOT screen!)
  useEffect(() => {
    if (!doc) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePrintPreview();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        void handlePrint(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [doc, closePrintPreview, handlePrint]);

  const handleIframeLoad = useCallback(() => {
    const fr = previewIframeRef.current;
    if (!fr) return;
    try {
      const h = fr.contentDocument?.documentElement?.scrollHeight || fr.contentDocument?.body?.scrollHeight || 0;
      const minH = PAPER_META[paper].minHeightPx;
      setIframeHeight(Math.max(minH, h + 16));
    } catch {
      setIframeHeight(PAPER_META[paper].minHeightPx);
    }
  }, [paper]);

  const handleDownloadXlsx = useCallback(() => {
    if (!doc || !bundle?.xlsxSheets?.length) return;
    try {
      downloadXlsxFile(doc.fileName, bundle.xlsxSheets, {
        title: doc.title,
        company: profile.companyNameOverride.trim() || doc.companyName,
        creator: user?.fullName || 'BRAVO ERP 2027',
      });
      toast(
        isAr
          ? `تم تنزيل ملف Excel أصلي (${doc.fileName}.xlsx — ${bundle.xlsxSheets.length} ورقة عمل)`
          : `Downloaded Excel workbook (${doc.fileName}.xlsx)`,
        'success'
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Excel export failed', 'error');
    }
  }, [doc, bundle, profile.companyNameOverride, user?.fullName, toast, isAr]);

  const handleDownloadCsv = useCallback(() => {
    if (!doc) return;
    try {
      if (bundle?.csv) {
        downloadCsvFile(doc.fileName, bundle.csv.headers, bundle.csv.rows);
      } else if (bundle?.xlsxSheets?.[0]) {
        const s0 = bundle.xlsxSheets[0];
        const headers = s0.columns.map((c) => (typeof c === 'string' ? c : c.header));
        const rows = s0.rows.map((r) =>
          r.map((cell) => (typeof cell === 'object' && cell !== null && 'value' in cell ? cell.value : cell))
        );
        downloadCsvFile(doc.fileName, headers, rows);
      } else {
        return;
      }
      toast(isAr ? `تم تنزيل ملف CSV (${doc.fileName}.csv)` : `Downloaded CSV (${doc.fileName}.csv)`, 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'CSV export failed', 'error');
    }
  }, [doc, bundle, toast, isAr]);

  const handleDownloadHtml = useCallback(() => {
    if (!doc) return;
    downloadPrintableHtmlFile(doc, renderOpts);
    toast(
      isAr
        ? `تم حفظ نسخة أرشيفية مستقلة (${doc.fileName}.html) جاهزة للطباعة أو المشاركة`
        : `Saved standalone printable document (${doc.fileName}.html)`,
      'success'
    );
  }, [doc, renderOpts, toast, isAr]);

  if (!mounted || !doc || !bundle) return null;

  const allowedPapers = doc.allowedPapers && doc.allowedPapers.length > 0 ? doc.allowedPapers : ALL_PAPERS;
  const pm = PAPER_META[paper] ?? PAPER_META['a4-portrait'];
  const fitScale = Math.min(1, Math.max(0.32, stageWidth / pm.previewWidthPx));
  const scale = zoomMode === 'fit' ? fitScale : zoomMode;
  const scaledW = Math.round(pm.previewWidthPx * scale);
  const scaledH = Math.round(iframeHeight * scale);
  const hasXlsx = Boolean(bundle.xlsxSheets && bundle.xlsxSheets.length > 0);
  const hasCsv = Boolean(bundle.csv || hasXlsx);

  return createPortal(
    <div
      className="bravo-modal-backdrop fixed inset-0 z-[130] flex items-center justify-center p-1.5 sm:p-3.5 no-print"
      onClick={closePrintPreview}
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? `معاينة وطباعة: ${doc.title}` : `Print Preview: ${doc.title}`}
    >
      <div
        className="bravo-modal-panel relative flex flex-col w-full max-w-[1320px] h-[96dvh] rounded-2xl overflow-hidden border shadow-2xl"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Strip */}
        <div
          className="h-[3px] w-full shrink-0"
          style={{ background: 'linear-gradient(90deg, var(--accent-deep), var(--accent), var(--accent-deep))' }}
        />

        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-5 py-2.5 border-b shrink-0"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-deep))' }}
            >
              <Printer className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-extrabold truncate">{doc.title}</h2>
                <span
                  className="inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap"
                  style={{
                    background: 'var(--surface-pill)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--accent-bright)',
                  }}
                >
                  {isAr ? 'مستند معزول (ليس لقطة شاشة)' : 'Isolated Document'}
                </span>
              </div>
              <p className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                {doc.fileName} · {isAr ? pm.labelAr : pm.labelEn}
                {profile.colorMode === 'bw' ? (isAr ? ' · أبيض وأسود (توفير حبر)' : ' · B&W Ink Saver') : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className={`bravo-btn rounded-xl border px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1.5 ${
                showSettings ? 'bravo-btn-primary' : ''
              }`}
              style={!showSettings ? { borderColor: 'var(--border-subtle)' } : undefined}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isAr ? 'تخصيص الترويسة' : 'Customize Header'}</span>
            </button>
            <button
              type="button"
              onClick={() => openPrintPopupWindow(doc, renderOpts)}
              title={isAr ? 'فتح في نافذة منفصلة' : 'Open in new window'}
              className="bravo-btn rounded-xl border px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{isAr ? 'نافذة مستقلة' : 'Popout'}</span>
            </button>
            <button
              type="button"
              onClick={closePrintPreview}
              className="bravo-modal-close"
              aria-label={isAr ? 'إغلاق' : 'Close'}
            >
              <X className="h-3.5 w-3.5" />
              <span>{isAr ? 'إغلاق' : 'Close'}</span>
            </button>
          </div>
        </div>

        {/* Paper Size, Color Mode, Stamp & Zoom Toolbar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-5 py-2 border-b text-[11px] shrink-0"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {/* Paper Format Switcher */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-bold me-1 hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
              {isAr ? 'الورق:' : 'Paper:'}
            </span>
            {allowedPapers.map((fmt) => {
              const active = paper === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => {
                    setPaper(fmt);
                    setZoomMode('fit');
                    setIframeHeight(PAPER_META[fmt].minHeightPx);
                  }}
                  className={`bravo-btn rounded-lg border px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap ${
                    active ? 'bravo-btn-primary' : ''
                  }`}
                  style={!active ? { borderColor: 'var(--border-subtle)' } : undefined}
                >
                  {isAr ? PAPER_META[fmt].labelAr : PAPER_META[fmt].labelEn}
                </button>
              );
            })}
          </div>

          {/* Right Controls: Color/B&W, Copy Stamp, Price Toggle, Zoom */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Color Mode */}
            <div
              className="inline-flex rounded-lg border p-0.5"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => updateProfile({ colorMode: 'color' })}
                className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold transition ${
                  profile.colorMode === 'color' ? 'text-white' : ''
                }`}
                style={
                  profile.colorMode === 'color'
                    ? { background: 'var(--accent)', color: '#ffffff' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                {isAr ? 'ملوّن' : 'Color'}
              </button>
              <button
                type="button"
                onClick={() => updateProfile({ colorMode: 'bw' })}
                className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold transition ${
                  profile.colorMode === 'bw' ? 'text-white' : ''
                }`}
                style={
                  profile.colorMode === 'bw'
                    ? { background: '#1e293b', color: '#ffffff' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                {isAr ? 'أبيض/أسود' : 'B&W'}
              </button>
            </div>

            {/* Stamp Selector — Unified Solid BravoSelect */}
            <BravoSelect
              value={stamp}
              onValueChange={(val) => setStamp(val as PrintCopyStamp)}
              aria-label={isAr ? 'علامة النسخة' : 'Copy Stamp'}
              className="bravo-input rounded-lg px-2.5 text-[11px] font-bold h-8 min-w-[128px]"
              menuMinWidth={190}
              options={ALL_STAMPS.map((st) => ({
                value: st,
                label: isAr ? STAMP_LABELS[st].ar : STAMP_LABELS[st].en,
              }))}
            />

            {/* Optional Hide Prices Toggle (Delivery Note Mode!) */}
            {doc.supportsPriceToggle && (
              <button
                type="button"
                onClick={() => updateProfile({ showUnitPrices: !profile.showUnitPrices })}
                className="bravo-btn rounded-lg border px-2 py-1 text-[10.5px] font-bold inline-flex items-center gap-1"
                style={{ borderColor: 'var(--border-subtle)' }}
                title={isAr ? 'إخفاء الأسعار لطباعة إذن تسليم / مخزن' : 'Hide prices for delivery note'}
              >
                {profile.showUnitPrices ? <Check className="h-3 w-3 text-emerald-500" /> : <X className="h-3 w-3 text-amber-500" />}
                <span>{profile.showUnitPrices ? (isAr ? 'بالأسعار' : 'Prices') : (isAr ? 'إذن تسليم' : 'No Prices')}</span>
              </button>
            )}

            {/* Zoom */}
            <div
              className="hidden sm:inline-flex items-center gap-0.5 rounded-lg border px-1 py-0.5"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setZoomMode(Math.max(0.4, Number((scale - 0.1).toFixed(2))))}
                className="p-0.5 rounded hover:opacity-80"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomMode(zoomMode === 'fit' ? 1 : 'fit')}
                className="px-1.5 font-num text-[10.5px] font-extrabold"
                title={isAr ? 'ملاءمة الشاشة / 100%' : 'Fit / 100%'}
              >
                {zoomMode === 'fit' ? `${Math.round(scale * 100)}%` : `${Math.round(scale * 100)}%`}
              </button>
              <button
                type="button"
                onClick={() => setZoomMode(Math.min(1.5, Number((scale + 0.1).toFixed(2))))}
                className="p-0.5 rounded hover:opacity-80"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Content: Paper Preview Stage + Optional Settings Sidebar */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Paper Stage */}
          <div
            ref={stageRef}
            className="flex-1 min-w-0 overflow-auto p-4 sm:p-6 flex justify-center items-start"
            style={{ background: '#cbd5e1' }}
          >
            <div
              dir="ltr"
              className="bravo-no-hover relative shrink-0 bg-white transition-all duration-150"
              style={{
                width: `${scaledW}px`,
                height: `${scaledH}px`,
                boxShadow: pm.isThermal
                  ? '0 10px 28px rgba(15, 23, 42, 0.25), 0 1px 0 #94a3b8'
                  : '0 18px 46px rgba(15, 23, 42, 0.28), 0 0 0 1px rgba(15, 23, 42, 0.1)',
                borderRadius: pm.isThermal ? '4px' : '6px',
                overflow: 'hidden',
              }}
            >
              <iframe
                ref={previewIframeRef}
                title={doc.title}
                srcDoc={previewHtml}
                onLoad={handleIframeLoad}
                style={{
                  width: `${pm.previewWidthPx}px`,
                  height: `${iframeHeight}px`,
                  border: 0,
                  background: '#ffffff',
                  transformOrigin: 'top left',
                  transform: `scale(${scale})`,
                  display: 'block',
                }}
              />
            </div>
          </div>

          {/* Collapsible Letterhead & Print Profile Panel */}
          {showSettings && (
            <aside
              className="w-full lg:w-80 max-h-[42dvh] lg:max-h-none overflow-y-auto border-t lg:border-t-0 lg:border-s p-4 space-y-3 text-xs shrink-0"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="font-extrabold text-xs">
                  {isAr ? 'بيانات الترويسة والفاتورة (تُحفظ للشركة)' : 'Company Letterhead & Options'}
                </span>
                <button
                  type="button"
                  onClick={resetProfile}
                  className="bravo-btn rounded-lg border px-2 py-1 text-[10px] font-bold inline-flex items-center gap-1"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <RotateCcw className="h-3 w-3" /> {isAr ? 'افتراضي' : 'Reset'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'اسم الشركة على الفاتورة' : 'Company Name'}</label>
                  <input
                    value={profile.companyNameOverride}
                    onChange={(e) => updateProfile({ companyNameOverride: e.target.value })}
                    placeholder={doc.companyName}
                    className="bravo-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'الرقم الضريبي (VAT)' : 'VAT / Tax ID'}</label>
                    <input
                      dir="ltr"
                      value={profile.taxId}
                      onChange={(e) => updateProfile({ taxId: e.target.value })}
                      placeholder="300012345600003"
                      className="bravo-input font-num w-full px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'السجل التجاري' : 'CR No'}</label>
                    <input
                      dir="ltr"
                      value={profile.commercialRegister}
                      onChange={(e) => updateProfile({ commercialRegister: e.target.value })}
                      placeholder="1010554433"
                      className="bravo-input font-num w-full px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'الفرع / المصنع' : 'Branch / Plant'}</label>
                  <input
                    value={profile.branchName}
                    onChange={(e) => updateProfile({ branchName: e.target.value })}
                    placeholder={isAr ? 'الفرع الرئيسي — المنطقة الصناعية' : 'Main Plant'}
                    className="bravo-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'العنوان' : 'Address'}</label>
                  <input
                    value={profile.address}
                    onChange={(e) => updateProfile({ address: e.target.value })}
                    placeholder={isAr ? 'القاهرة / الرياض — شارع...' : 'Street, City'}
                    className="bravo-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'الهاتف' : 'Phone'}</label>
                    <input
                      dir="ltr"
                      value={profile.phone}
                      onChange={(e) => updateProfile({ phone: e.target.value })}
                      placeholder="+20 10..."
                      className="bravo-input font-num w-full px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'البريد الإلكتروني' : 'Email'}</label>
                    <input
                      dir="ltr"
                      value={profile.email}
                      onChange={(e) => updateProfile({ email: e.target.value })}
                      placeholder="info@company.com"
                      className="bravo-input w-full px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'اسم البنك' : 'Bank Name'}</label>
                    <input
                      value={profile.bankName}
                      onChange={(e) => updateProfile({ bankName: e.target.value })}
                      placeholder={isAr ? 'البنك الأهلي / الراجحي' : 'Bank'}
                      className="bravo-input w-full px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold mb-1">IBAN</label>
                    <input
                      dir="ltr"
                      value={profile.bankIban}
                      onChange={(e) => updateProfile({ bankIban: e.target.value })}
                      placeholder="EG00 / SA00..."
                      className="bravo-input font-num w-full px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'نص تذييل A4 / A5' : 'A4 Footer Note'}</label>
                  <textarea
                    rows={2}
                    value={profile.footerNote}
                    onChange={(e) => updateProfile({ footerNote: e.target.value })}
                    className="bravo-input w-full px-2.5 py-1.5 text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold mb-1">{isAr ? 'نص تذييل الإيصال الحراري' : 'Thermal Footer'}</label>
                  <input
                    value={profile.thermalFooter}
                    onChange={(e) => updateProfile({ thermalFooter: e.target.value })}
                    className="bravo-input w-full px-2.5 py-1.5 text-[11px]"
                  />
                </div>
              </div>

              {/* Element Toggles */}
              <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10.5px] font-extrabold mb-1" style={{ color: 'var(--text-muted)' }}>
                  {isAr ? 'عناصر المستند' : 'Document Elements'}
                </div>
                {(
                  [
                    ['showQr', isAr ? 'إظهار كود QR الضريبي/التحقق' : 'Show Verification QR'],
                    ['showTafqeet', isAr ? 'إظهار التفقيط (المبلغ بالحروف)' : 'Show Amount in Words'],
                    ['showSignatures', isAr ? 'إظهار خانات التوقيعات' : 'Show Signatures'],
                    ['showStampBox', isAr ? 'إظهار دائرة الختم الرسمي' : 'Show Official Stamp'],
                    ['showBankInfo', isAr ? 'إظهار بيانات التحويل البنكي' : 'Show Bank Details'],
                    ['showNotes', isAr ? 'إظهار الملاحظات والشروط' : 'Show Notes & Terms'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between gap-2 py-0.5 cursor-pointer select-none">
                    <span className="text-[11px] font-semibold">{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(profile[key])}
                      onChange={(e) => updateProfile({ [key]: e.target.checked })}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>
                ))}
              </div>
            </aside>
          )}
        </div>

        {/* Bottom Action Footer */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-5 py-2.5 border-t shrink-0"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {hasXlsx && (
              <button
                type="button"
                onClick={handleDownloadXlsx}
                className="bravo-btn rounded-xl border border-white/20 px-3 py-2 text-xs font-extrabold text-white inline-flex items-center gap-1.5 shadow-xs hover:brightness-110"
                style={{ background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', color: '#ffffff' }}
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>
                  Excel (.xlsx)
                  {bundle.xlsxSheets && bundle.xlsxSheets.length > 1 ? ` · ${bundle.xlsxSheets.length}` : ''}
                </span>
              </button>
            )}
            {hasCsv && (
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <FileText className="h-4 w-4" />
                <span>CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="bravo-btn rounded-xl border px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
              style={{ borderColor: 'var(--border-subtle)' }}
              title={isAr ? 'حفظ ملف مستند مستقل يعمل أوفلاين ويمكن إرساله للعميل' : 'Save offline standalone HTML document'}
            >
              <FileCode2 className="h-4 w-4" />
              <span className="hidden sm:inline">{isAr ? 'حفظ مستند HTML' : 'Save HTML'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={printing}
              onClick={() => void handlePrint(true)}
              className="bravo-btn rounded-xl border border-white/20 px-3.5 py-2 text-xs font-extrabold text-white inline-flex items-center gap-1.5 shadow-xs hover:brightness-110 disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)', color: '#ffffff' }}
            >
              <FileDown className="h-4 w-4" />
              <span>{isAr ? 'حفظ PDF' : 'Save PDF'}</span>
            </button>
            <button
              type="button"
              disabled={printing}
              onClick={() => void handlePrint(false)}
              className="bravo-btn bravo-btn-primary rounded-xl px-5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              <span>{printing ? (isAr ? 'جاري التحضير...' : 'Preparing...') : (isAr ? 'طباعة الآن' : 'Print Now')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default DocumentPrintModal;
