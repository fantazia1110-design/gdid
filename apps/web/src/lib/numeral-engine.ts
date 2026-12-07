'use client';

import {
  convertLocalizedDigitsInText,
  normalizeDigitsToWestern,
  normalizeNumericString,
  type ArabicDecimalSep,
  type ArabicPercentSign,
  type NumeralFormatOptions,
  type ResolvedNumeralStyle,
  type ThousandsSepMode,
} from '@bravo/core/client';

/**
 * Global Automatic Numeral Synchronization Engine
 * -----------------------------------------------
 * Ensures EVERY number rendered anywhere in BRAVO ERP — existing views, tables,
 * KPI cards, badges, SVG/Recharts labels, tooltips, modals, toasts, dates, counters,
 * AND any brand-new component or user-created record added in the future — automatically
 * mirrors the active numeral system & separator policy from Central Settings.
 */

export interface AutoNumeralConfig {
  style: ResolvedNumeralStyle;
  arabicDecimalSep: ArabicDecimalSep;
  thousandsSep: ThousandsSepMode;
  arabicPercentSign: ArabicPercentSign;
  autoConvertDom: boolean;
  normalizeArabicInput: boolean;
}

interface TrackedText {
  raw: string;
  applied: string;
}

const textCache = new WeakMap<Text, TrackedText>();
const placeholderCache = new WeakMap<HTMLInputElement | HTMLTextAreaElement, TrackedText>();

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'TEXTAREA',
  'INPUT',
  'PRE',
  'TITLE',
]);

const SKIP_PLACEHOLDER_TYPES = new Set(['email', 'url', 'password', 'hidden', 'color', 'file']);
const HAS_ANY_DIGIT_RE = /[0-9٠-٩۰-۹٫٬٪]/;
const ARABIC_OR_PERSIAN_KEY_RE = /[٠-٩۰-۹٫٬]/;

function isInsideSkippedContainer(node: Node | null): boolean {
  let el: Element | null =
    node instanceof Element ? node : node?.parentElement ?? null;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (
      el.hasAttribute('data-numeral-raw') ||
      el.classList.contains('bravo-numeral-raw')
    ) {
      return true;
    }
    if (el instanceof HTMLElement && el.isContentEditable) return true;
    el = el.parentElement;
  }
  return false;
}

function shouldSkipPlaceholder(el: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (el instanceof HTMLInputElement && SKIP_PLACEHOLDER_TYPES.has((el.type || 'text').toLowerCase())) {
    return true;
  }
  return (
    el.hasAttribute('data-numeral-raw') ||
    el.classList.contains('bravo-numeral-raw') ||
    el.closest('[data-numeral-raw], .bravo-numeral-raw') !== null
  );
}

function restoreTextNode(node: Text): void {
  const prev = textCache.get(node);
  if (prev && node.nodeValue === prev.applied && prev.raw !== node.nodeValue) {
    node.nodeValue = prev.raw;
  }
  textCache.delete(node);
}

function restorePlaceholder(el: HTMLInputElement | HTMLTextAreaElement): void {
  const prev = placeholderCache.get(el);
  if (prev && el.getAttribute('placeholder') === prev.applied && prev.raw !== prev.applied) {
    el.setAttribute('placeholder', prev.raw);
  }
  placeholderCache.delete(el);
}

function applyToTextNode(node: Text, config: AutoNumeralConfig): void {
  const current = node.nodeValue;
  if (!current) return;
  if (!config.autoConvertDom || isInsideSkippedContainer(node)) {
    restoreTextNode(node);
    return;
  }

  const cached = textCache.get(node);
  const raw = cached && current === cached.applied ? cached.raw : current;

  if (!HAS_ANY_DIGIT_RE.test(raw)) {
    if (cached) textCache.delete(node);
    return;
  }

  const fmtOpts: NumeralFormatOptions = {
    arabicDecimalSep: config.arabicDecimalSep,
    thousandsSep: config.thousandsSep,
    arabicPercentSign: config.arabicPercentSign,
  };
  const next = convertLocalizedDigitsInText(raw, config.style, fmtOpts);
  textCache.set(node, { raw, applied: next });
  if (next !== current) {
    node.nodeValue = next;
  }
}

function applyToPlaceholder(
  el: HTMLInputElement | HTMLTextAreaElement,
  config: AutoNumeralConfig
): void {
  const current = el.getAttribute('placeholder');
  if (!current) return;
  if (!config.autoConvertDom || shouldSkipPlaceholder(el)) {
    restorePlaceholder(el);
    return;
  }
  const cached = placeholderCache.get(el);
  const raw = cached && current === cached.applied ? cached.raw : current;
  if (!HAS_ANY_DIGIT_RE.test(raw)) return;
  const fmtOpts: NumeralFormatOptions = {
    arabicDecimalSep: config.arabicDecimalSep,
    thousandsSep: config.thousandsSep,
    arabicPercentSign: config.arabicPercentSign,
  };
  const next = convertLocalizedDigitsInText(raw, config.style, fmtOpts);
  placeholderCache.set(el, { raw, applied: next });
  if (next !== current) {
    el.setAttribute('placeholder', next);
  }
}

const NON_WESTERN_DIGIT_OR_SEP_RE = /[\u0660-\u0669\u06F0-\u06F9\u066B\u066C\u066A]/;

function walkAndApply(root: Node, config: AutoNumeralConfig): void {
  if (root.nodeType === Node.TEXT_NODE) {
    applyToTextNode(root as Text, config);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
    return;
  }
  // 120fps fast-path: in default 'western' mode, skip walking newly mounted subtrees that contain no Arabic-Indic/Persian digits or separators
  if (
    config.autoConvertDom &&
    config.style === 'western' &&
    !config.thousandsSep &&
    root.nodeType === Node.ELEMENT_NODE
  ) {
    const txt = (root as Element).textContent;
    if (txt && !NON_WESTERN_DIGIT_OR_SEP_RE.test(txt)) {
      return;
    }
  }
  if (root instanceof Element && isInsideSkippedContainer(root)) {
    if (root instanceof HTMLInputElement || root instanceof HTMLTextAreaElement) {
      applyToPlaceholder(root, config);
    }
    return;
  }

  const doc = root.ownerDocument || document;
  const walker = doc.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
  );

  let curr: Node | null = walker.currentNode;
  while (curr) {
    if (curr.nodeType === Node.TEXT_NODE) {
      applyToTextNode(curr as Text, config);
    } else if (curr instanceof HTMLInputElement || curr instanceof HTMLTextAreaElement) {
      applyToPlaceholder(curr, config);
    }
    curr = walker.nextNode();
  }
}

function setReactInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function isNumericInput(el: EventTarget | null): el is HTMLInputElement {
  if (!(el instanceof HTMLInputElement)) return false;
  const t = (el.type || '').toLowerCase();
  if (t === 'number') return true;
  const mode = (el.getAttribute('inputmode') || '').toLowerCase();
  return mode === 'decimal' || mode === 'numeric';
}

function installAutoDigitInputNormalizer(isEnabled: () => boolean): () => void {
  const handleBeforeInput = (e: InputEvent) => {
    if (!isEnabled()) return;
    if (!e.data || !ARABIC_OR_PERSIAN_KEY_RE.test(e.data)) return;
    if (!isNumericInput(e.target)) return;
    const input = e.target;
    const inserted = normalizeNumericString(e.data).replace(/,/g, '');
    if (!inserted) return;
    e.preventDefault();

    if (input.type === 'number') {
      const next = (input.value || '') + inserted;
      if (/^-?\d*\.?\d*$/.test(next)) {
        setReactInputValue(input, next);
      }
      return;
    }

    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const next = input.value.slice(0, start) + inserted + input.value.slice(end);
    setReactInputValue(input, next);
    const caret = start + inserted.length;
    try {
      input.setSelectionRange(caret, caret);
    } catch {
      // Ignore inputs without selection API
    }
  };

  const handlePaste = (e: ClipboardEvent) => {
    if (!isEnabled()) return;
    if (!isNumericInput(e.target)) return;
    const raw = e.clipboardData?.getData('text/plain');
    if (!raw || !ARABIC_OR_PERSIAN_KEY_RE.test(raw)) return;
    const input = e.target;
    const normalized = normalizeNumericString(raw).replace(/[^0-9.-]/g, '');
    if (!normalized) return;
    e.preventDefault();
    if (input.type === 'number') {
      setReactInputValue(input, normalized);
      return;
    }
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const next = input.value.slice(0, start) + normalized + input.value.slice(end);
    setReactInputValue(input, next);
  };

  document.addEventListener('beforeinput', handleBeforeInput as EventListener, true);
  document.addEventListener('paste', handlePaste as EventListener, true);
  return () => {
    document.removeEventListener('beforeinput', handleBeforeInput as EventListener, true);
    document.removeEventListener('paste', handlePaste as EventListener, true);
  };
}

export interface AutoNumeralController {
  setConfig: (config: AutoNumeralConfig) => void;
  refreshNow: () => void;
  destroy: () => void;
}

function configsEqual(a: AutoNumeralConfig, b: AutoNumeralConfig): boolean {
  return (
    a.style === b.style &&
    a.arabicDecimalSep === b.arabicDecimalSep &&
    a.thousandsSep === b.thousandsSep &&
    a.arabicPercentSign === b.arabicPercentSign &&
    a.autoConvertDom === b.autoConvertDom &&
    a.normalizeArabicInput === b.normalizeArabicInput
  );
}

/**
 * Mount a single global controller attached to `document.body`.
 * Re-applies immediately on policy changes and queues incremental DOM mutations on rAF.
 */
export function createAutoNumeralEngine(
  initialConfig: AutoNumeralConfig
): AutoNumeralController {
  let currentConfig: AutoNumeralConfig = { ...initialConfig };
  let isApplying = false;
  let rafId = 0;
  let fullRescanQueued = false;
  const dirtyNodes = new Set<Node>();

  const flush = () => {
    rafId = 0;
    if (!document.body || !currentConfig.autoConvertDom) {
      dirtyNodes.clear();
      fullRescanQueued = false;
      return;
    }
    isApplying = true;
    try {
      if (fullRescanQueued) {
        fullRescanQueued = false;
        dirtyNodes.clear();
        walkAndApply(document.body, currentConfig);
      } else {
        for (const node of dirtyNodes) {
          if (node.isConnected) {
            walkAndApply(node, currentConfig);
          }
        }
        dirtyNodes.clear();
      }
    } finally {
      observer.takeRecords();
      isApplying = false;
    }
  };

  const scheduleFlush = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(flush);
  };

  const observer = new MutationObserver((mutations) => {
    if (isApplying || !currentConfig.autoConvertDom) return;
    for (const m of mutations) {
      if (m.type === 'characterData') {
        dirtyNodes.add(m.target);
      } else if (m.type === 'childList') {
        for (let i = 0; i < m.addedNodes.length; i++) {
          dirtyNodes.add(m.addedNodes[i]);
        }
      } else if (m.type === 'attributes' && m.attributeName === 'placeholder') {
        dirtyNodes.add(m.target);
      }
    }
    if (dirtyNodes.size > 200) {
      fullRescanQueued = true;
      dirtyNodes.clear();
    }
    if (fullRescanQueued || dirtyNodes.size > 0) {
      scheduleFlush();
    }
  });

  const applySynchronously = () => {
    if (!document.body) return;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    fullRescanQueued = false;
    dirtyNodes.clear();
    isApplying = true;
    try {
      walkAndApply(document.body, currentConfig);
    } finally {
      observer.takeRecords();
      isApplying = false;
    }
  };

  if (document.body) {
    applySynchronously();
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder'],
    });
  }

  const teardownInputs = installAutoDigitInputNormalizer(() => currentConfig.normalizeArabicInput);

  return {
    setConfig(nextConfig: AutoNumeralConfig) {
      if (configsEqual(currentConfig, nextConfig)) return;
      const domChanged =
        currentConfig.style !== nextConfig.style ||
        currentConfig.arabicDecimalSep !== nextConfig.arabicDecimalSep ||
        currentConfig.thousandsSep !== nextConfig.thousandsSep ||
        currentConfig.arabicPercentSign !== nextConfig.arabicPercentSign ||
        currentConfig.autoConvertDom !== nextConfig.autoConvertDom;
      currentConfig = { ...nextConfig };
      if (domChanged) {
        applySynchronously();
      }
    },
    refreshNow() {
      applySynchronously();
    },
    destroy() {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      teardownInputs();
    },
  };
}

/** Digit-agnostic search helper: searching "٢٠٢٧" matches "2027" and vice versa. */
export function matchesDigitAgnostic(haystack: string | null | undefined, query: string): boolean {
  if (!query) return true;
  if (!haystack) return false;
  const h = normalizeDigitsToWestern(haystack).toLowerCase();
  const q = normalizeDigitsToWestern(query).trim().toLowerCase();
  return !q || h.includes(q);
}
