import React, { useEffect, useRef } from 'react';
import { useLanguage } from './LanguageContext';
import type { LanguageCode } from './types';

const OLD_CACHE_PREFIX = 'nexora_ui_tx_v1_';
const CACHE_PREFIX = 'nexora_ui_tx_v2_';
const MAX_LOCAL_CACHE_ENTRIES = 800;
const BATCH_SIZE = 28;
const DEBOUNCE_MS = 55;
const MAX_CONCURRENT_REQUESTS = 2;
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'PATH',
  'CIRCLE',
  'RECT',
  'LINE',
  'POLYLINE',
  'POLYGON',
  'DEFS',
  'LINEARGRADIENT',
  'RADIALGRADIENT',
  'STOP',
  'CODE',
  'PRE',
  'CANVAS',
  'VIDEO',
  'AUDIO',
  'IFRAME',
]);

const BRAND_SKIP_EXACT = new Set([
  'nexora',
  'nexora ai',
  'nexora fin-calculator',
  'nexora fintech',
  'nexora financial',
]);

const CODE_TOKEN_ONLY =
  /^(?:USD|BDT|EUR|GBP|INR|JPY|KRW|CNY|CAD|AUD|SAR|AED|TRY|RUB|IDR|PKR|SGD|MYR|PHP|THB|VND|ZAR|NGN|KES|EGP|GLOBAL|ALL|RTL|LTR|AI|FAQ|PDF|CSV|JSON|URL|API|HTTP|HTTPS|OK|ID|BD|US|GB|IN|CA|AU|SG|MY|PK|JP|KR|CN|DE|FR|ES|PT|TR|RU|SA|AE|EG)$/i;

const PURE_NON_LETTER =
  /^[\s\d.,:;!?()[\]{}<>+\-*/=%$£€₹৳¥₩₽₺฿₫|&@#^~`'"\\–—•·…✓×→←↑↓°]+$/;
const COMPACT_MONEY_ONLY =
  /^(?:[+\-−]?\s?(?:[$€£¥₹৳₺₽₩₫]|Tk\.?|Rs\.?|BDT|USD|EUR|GBP|INR|JPY|KRW|CNY|CAD|AUD|SAR|AED|PKR|SGD)\s?[\d,.]+\s?[KMBT]?|[+\-−]?\s?[\d,.]+\s?(?:[KMBT]|%)(?:\s?\/?\s?(?:yr|yrs|mo|m|d))?)$/i;
const XML_TAG_TEST_RE = /<\/?[a-zA-Z][^>]*>/;
const XML_TAG_STRIP_RE = /<\/?[a-zA-Z][^>]*>/g;

function sanitizeClientTranslation(raw: string, original: string): string {
  const cleaned = raw.replace(XML_TAG_STRIP_RE, '').replace(/\s{2,}/g, ' ').trim();
  if (!cleaned) return original;
  const origSymbols = original.match(/[৳$€£₹¥₩₽₺₫]/g);
  if (origSymbols && origSymbols.some((sym) => !cleaned.includes(sym))) {
    return original;
  }
  return cleaned;
}

// Script regexes to avoid re-translating text already written in the user's chosen script
const NON_LATIN_SCRIPT_RE =
  /[\u0980-\u09FF\u0900-\u097F\u0600-\u06FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/;

const TARGET_SCRIPT_RE: Partial<Record<LanguageCode, RegExp>> = {
  bn: /[\u0980-\u09FF]/,
  hi: /[\u0900-\u097F]/,
  ar: /[\u0600-\u06FF]/,
  ur: /[\u0600-\u06FF]/,
  ru: /[\u0400-\u04FF]/,
  zh: /[\u4E00-\u9FFF]/,
  ja: /[\u3040-\u30FF\u4E00-\u9FFF]/,
  ko: /[\uAC00-\uD7AF]/,
};

const KNOWN_LATIN_KEEP_RE =
  /\b(?:Nexora fin-calculator|Nexora|fin-calculator|FinTech|Fintech|Financial|AI|USD|BDT|EUR|GBP|INR|JPY|KRW|CNY|CAD|AUD|SAR|AED|TRY|RUB|IDR|PKR|SGD|RTL|LTR|API|JSON|CSV|PDF|URL|FAQ|ID|SMS|OTP|GPS|SIP|ETF|EMI|APR|ROI|GDP|CPI|BD|US|UK|GB|IN|CA|AU|SG|MY|PK|DE|FR|AE|SA|kg|gm|ml|pcs|pc|oz|lb|gal|unit|pack|bar|tube|bottle|Daraz|Chaldal|Shwapno|Meena Bazar|Unimart|TCB|Walmart|Target|Kroger|Costco|Aldi|Lidl|Tesco|ASDA|BigBasket|DMart|Blinkit|Carrefour|Amazon|Flipkart|Google|Apple|Facebook|WhatsApp|YouTube|Chrome|Safari|Android|iOS)\b/gi;

const LATIN_WORD_RE = /[A-Za-z]{2,}/;

interface TextRecord {
  original: string;
  lastApplied: string;
  lastLang: LanguageCode;
}

const memoryCaches = new Map<LanguageCode, Map<string, string>>();
const saveTimers = new Map<LanguageCode, number>();

function getLangCache(lang: LanguageCode): Map<string, string> {
  const existing = memoryCaches.get(lang);
  if (existing) return existing;
  const map = new Map<string, string>();
  try {
    // Purge legacy v1 cache entries that may contain corrupted XML tags like <g id="1">
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(OLD_CACHE_PREFIX)) {
        window.localStorage.removeItem(k);
      }
    }
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${lang}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim() && !XML_TAG_TEST_RE.test(v)) {
          map.set(k, v);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  memoryCaches.set(lang, map);
  return map;
}

function persistLangCacheSoon(lang: LanguageCode): void {
  if (saveTimers.has(lang)) return;
  const timer = window.setTimeout(() => {
    saveTimers.delete(lang);
    try {
      const map = memoryCaches.get(lang);
      if (!map) return;
      const entries = Array.from(map.entries()).slice(-MAX_LOCAL_CACHE_ENTRIES);
      const obj: Record<string, string> = {};
      for (const [k, v] of entries) {
        obj[k] = v;
      }
      window.localStorage.setItem(`${CACHE_PREFIX}${lang}`, JSON.stringify(obj));
    } catch {
      // ignore quota errors
    }
  }, 450);
  saveTimers.set(lang, timer);
}

function hasProtectedAncestor(node: Node): boolean {
  let curr: Node | null = node.nodeType === Node.ELEMENT_NODE ? node : node.parentNode;
  while (curr && curr !== document.documentElement) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const el = curr as Element;
      if (SKIP_TAGS.has(el.tagName)) return true;
      const tr = el.getAttribute('translate');
      if (tr === 'no') return true;
      if (el.getAttribute('data-no-translate') === 'true') return true;
      if (el.classList?.contains('notranslate')) return true;
      if (el.classList?.contains('font-mono-num')) return true;
      if (el.classList?.contains('recharts-wrapper') || el.classList?.contains('recharts-surface')) return true;
      if ((el as HTMLElement).isContentEditable) return true;
    }
    curr = curr.parentNode;
  }
  return false;
}

function isSkippableString(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 580) return true;
  if (PURE_NON_LETTER.test(trimmed)) return true;
  if (COMPACT_MONEY_ONLY.test(trimmed)) return true;
  if (XML_TAG_TEST_RE.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  if (BRAND_SKIP_EXACT.has(trimmed.toLowerCase())) return true;
  if (CODE_TOKEN_ONLY.test(trimmed)) return true;
  return false;
}

function needsTranslation(text: string, targetLang: LanguageCode): boolean {
  if (isSkippableString(text)) return false;
  const trimmed = text.trim();

  if (targetLang === 'en') {
    // Only translate to English if text contains non-Latin script (e.g. Bangla news/data)
    return NON_LATIN_SCRIPT_RE.test(trimmed);
  }

  const targetScript = TARGET_SCRIPT_RE[targetLang];
  if (targetScript) {
    const stripped = trimmed.replace(KNOWN_LATIN_KEEP_RE, '').trim();
    if (!stripped) return false;
    // Already written completely in target script? Skip API call!
    if (targetScript.test(stripped) && !LATIN_WORD_RE.test(stripped)) {
      return false;
    }
    // Contains untranslated Latin words (English UI / live news) -> translate!
    return LATIN_WORD_RE.test(stripped) || !targetScript.test(stripped);
  }

  // Latin-script non-English targets (es, fr, de, pt, tr, id): translate unless short token
  return /[A-Za-z]{2,}/.test(trimmed);
}

/**
 * Full-app automatic DOM translator ensuring every single visible label, button,
 * placeholder, tooltip, modal, and live-news card switches cleanly to the user's
 * chosen language (e.g. Bangla -> full Bangla, English -> full English).
 *
 * Uses WeakMaps to preserve exact original English strings for 0ms instant switching,
 * never modifies React tree structure or input values, and persists translations in
 * localStorage for instant reloads.
 */
export const FullAppTranslator: React.FC = () => {
  const { language } = useLanguage();
  const languageRef = useRef<LanguageCode>(language);
  const runIdRef = useRef(0);
  const isApplyingRef = useRef(false);
  const textRecordsRef = useRef<WeakMap<Text, TextRecord>>(new WeakMap());
  const attrRecordsRef = useRef<WeakMap<Element, Partial<Record<string, TextRecord>>>>(
    new WeakMap()
  );
  const activeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    languageRef.current = language;
    runIdRef.current += 1;
    const currentRunId = runIdRef.current;

    activeAbortRef.current?.abort();
    const ctrl = new AbortController();
    activeAbortRef.current = ctrl;

    const pendingTexts = new Map<string, Set<Text>>();
    const pendingAttrs = new Map<string, Array<{ el: Element; attr: string; raw: string }>>();
    const inFlightStrings = new Set<string>();
    const retryCounts = new Map<string, number>();
    const failedStrings = new Set<string>();
    let flushTimer: number | null = null;
    let activeRequests = 0;

    const applyTextNodeValue = (node: Text, newValue: string, original: string, lang: LanguageCode) => {
      textRecordsRef.current.set(node, {
        original,
        lastApplied: newValue,
        lastLang: lang,
      });
      if (node.nodeValue !== newValue) {
        isApplyingRef.current = true;
        try {
          node.nodeValue = newValue;
        } finally {
          isApplyingRef.current = false;
        }
      }
    };

    const applyAttrValue = (
      el: Element,
      attr: string,
      newValue: string,
      original: string,
      lang: LanguageCode
    ) => {
      const existingMap = attrRecordsRef.current.get(el) || {};
      existingMap[attr] = { original, lastApplied: newValue, lastLang: lang };
      attrRecordsRef.current.set(el, existingMap);
      if (el.getAttribute(attr) !== newValue) {
        isApplyingRef.current = true;
        try {
          el.setAttribute(attr, newValue);
        } finally {
          isApplyingRef.current = false;
        }
      }
    };

    const processPendingQueue = () => {
      if (ctrl.signal.aborted || runIdRef.current !== currentRunId) return;
      if (activeRequests >= MAX_CONCURRENT_REQUESTS) return;

      const allKeys = new Set<string>([...pendingTexts.keys(), ...pendingAttrs.keys()]);
      const batch: string[] = [];
      for (const k of allKeys) {
        if (batch.length >= BATCH_SIZE) break;
        if (!inFlightStrings.has(k) && !failedStrings.has(k)) {
          batch.push(k);
        }
      }

      if (batch.length === 0) return;
      for (const k of batch) inFlightStrings.add(k);
      activeRequests += 1;

      const targetLang = languageRef.current;
      const cache = getLangCache(targetLang);

      void fetch('/api/translate/ui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts: batch, targetLanguage: targetLang }),
        signal: ctrl.signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return (await res.json()) as { translations?: string[] };
        })
        .then((data) => {
          if (ctrl.signal.aborted || runIdRef.current !== currentRunId) return;
          const translations = Array.isArray(data.translations) ? data.translations : [];

          batch.forEach((trimmedKey, idx) => {
            const rawTranslated = (translations[idx] || '').trim();
            const translated = rawTranslated ? sanitizeClientTranslation(rawTranslated, trimmedKey) : '';
            if (translated && translated !== trimmedKey) {
              cache.set(trimmedKey, translated);
              persistLangCacheSoon(targetLang);
            } else if (!translated) {
              failedStrings.add(trimmedKey);
            }

            const finalVal = translated || trimmedKey;

            const nodes = pendingTexts.get(trimmedKey);
            if (nodes) {
              pendingTexts.delete(trimmedKey);
              nodes.forEach((node) => {
                if (!node.isConnected) return;
                const rec = textRecordsRef.current.get(node);
                // Only apply if React hasn't replaced the text with something completely different
                if (rec && rec.original.trim() === trimmedKey) {
                  const leading = rec.original.match(/^\s*/)?.[0] || '';
                  const trailing = rec.original.match(/\s*$/)?.[0] || '';
                  applyTextNodeValue(node, `${leading}${finalVal}${trailing}`, rec.original, targetLang);
                }
              });
            }

            const attrs = pendingAttrs.get(trimmedKey);
            if (attrs) {
              pendingAttrs.delete(trimmedKey);
              attrs.forEach(({ el, attr, raw }) => {
                if (!el.isConnected) return;
                const existing = attrRecordsRef.current.get(el)?.[attr];
                if (existing && existing.original.trim() === trimmedKey) {
                  const leading = raw.match(/^\s*/)?.[0] || '';
                  const trailing = raw.match(/\s*$/)?.[0] || '';
                  applyAttrValue(el, attr, `${leading}${finalVal}${trailing}`, existing.original, targetLang);
                }
              });
            }
          });
        })
        .catch(() => {
          for (const k of batch) {
            const tries = (retryCounts.get(k) || 0) + 1;
            retryCounts.set(k, tries);
            if (tries >= 2) {
              pendingTexts.delete(k);
              pendingAttrs.delete(k);
              failedStrings.add(k);
            }
          }
        })
        .finally(() => {
          for (const k of batch) inFlightStrings.delete(k);
          activeRequests -= 1;
          if (!ctrl.signal.aborted && runIdRef.current === currentRunId) {
            if (pendingTexts.size > 0 || pendingAttrs.size > 0) {
              processPendingQueue();
            }
          }
        });
    };

    const scheduleFlush = () => {
      if (flushTimer !== null) return;
      flushTimer = window.setTimeout(() => {
        flushTimer = null;
        processPendingQueue();
      }, DEBOUNCE_MS);
    };

    const visitTextNode = (node: Text, targetLang: LanguageCode) => {
      if (!node.isConnected || hasProtectedAncestor(node)) return;
      const currentVal = node.nodeValue || '';
      if (!currentVal.trim()) return;

      let rec = textRecordsRef.current.get(node);
      if (!rec) {
        rec = { original: currentVal, lastApplied: currentVal, lastLang: targetLang };
        textRecordsRef.current.set(node, rec);
      } else if (currentVal !== rec.lastApplied) {
        // React updated this node with new source text!
        rec = { original: currentVal, lastApplied: currentVal, lastLang: targetLang };
        textRecordsRef.current.set(node, rec);
      }

      const sourceText = rec.original;

      // Instant 0ms restore when switching back to English for English-origin UI nodes
      if (targetLang === 'en' && !NON_LATIN_SCRIPT_RE.test(sourceText)) {
        if (currentVal !== sourceText) {
          applyTextNodeValue(node, sourceText, sourceText, 'en');
        } else {
          rec.lastLang = 'en';
        }
        return;
      }

      if (!needsTranslation(sourceText, targetLang)) {
        return;
      }

      const trimmed = sourceText.trim();
      const leading = sourceText.match(/^\s*/)?.[0] || '';
      const trailing = sourceText.match(/\s*$/)?.[0] || '';
      const cache = getLangCache(targetLang);
      const cached = cache.get(trimmed);

      if (cached) {
        applyTextNodeValue(node, `${leading}${cached}${trailing}`, sourceText, targetLang);
        return;
      }

      if (failedStrings.has(trimmed)) return;

      let set = pendingTexts.get(trimmed);
      if (!set) {
        set = new Set();
        pendingTexts.set(trimmed, set);
      }
      set.add(node);
      scheduleFlush();
    };

    const visitElementAttrs = (el: Element, targetLang: LanguageCode) => {
      if (!el.isConnected || hasProtectedAncestor(el)) return;
      for (const attr of TRANSLATABLE_ATTRS) {
        const currentVal = el.getAttribute(attr);
        if (!currentVal || !currentVal.trim()) continue;

        let map = attrRecordsRef.current.get(el);
        if (!map) {
          map = {};
          attrRecordsRef.current.set(el, map);
        }

        let rec = map[attr];
        if (!rec || currentVal !== rec.lastApplied) {
          rec = { original: currentVal, lastApplied: currentVal, lastLang: targetLang };
          map[attr] = rec;
        }

        const sourceText = rec.original;

        if (targetLang === 'en' && !NON_LATIN_SCRIPT_RE.test(sourceText)) {
          if (currentVal !== sourceText) {
            applyAttrValue(el, attr, sourceText, sourceText, 'en');
          } else {
            rec.lastLang = 'en';
          }
          continue;
        }

        if (!needsTranslation(sourceText, targetLang)) continue;

        const trimmed = sourceText.trim();
        const leading = sourceText.match(/^\s*/)?.[0] || '';
        const trailing = sourceText.match(/\s*$/)?.[0] || '';
        const cached = getLangCache(targetLang).get(trimmed);

        if (cached) {
          applyAttrValue(el, attr, `${leading}${cached}${trailing}`, sourceText, targetLang);
          continue;
        }

        if (failedStrings.has(trimmed)) continue;

        let list = pendingAttrs.get(trimmed);
        if (!list) {
          list = [];
          pendingAttrs.set(trimmed, list);
        }
        list.push({ el, attr, raw: sourceText });
        scheduleFlush();
      }
    };

    const scanSubtree = (root: Node, targetLang: LanguageCode) => {
      if (root.nodeType === Node.TEXT_NODE) {
        visitTextNode(root as Text, targetLang);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;

      if (root.nodeType === Node.ELEMENT_NODE) {
        visitElementAttrs(root as Element, targetLang);
        if (hasProtectedAncestor(root)) return;
      }

      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
      );
      let curr: Node | null = walker.nextNode();
      while (curr) {
        if (curr.nodeType === Node.TEXT_NODE) {
          visitTextNode(curr as Text, targetLang);
        } else if (curr.nodeType === Node.ELEMENT_NODE) {
          visitElementAttrs(curr as Element, targetLang);
        }
        curr = walker.nextNode();
      }
    };

    // Initial full-page scan
    scanSubtree(document.body, language);
    processPendingQueue();

    // Observe all dynamic updates (route changes, modals, dropdowns, carousels, live news)
    const observer = new MutationObserver((mutations) => {
      if (isApplyingRef.current || ctrl.signal.aborted) return;
      const targetLang = languageRef.current;
      for (const m of mutations) {
        if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
          visitTextNode(m.target as Text, targetLang);
        } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
          visitElementAttrs(m.target as Element, targetLang);
        } else if (m.type === 'childList') {
          m.addedNodes.forEach((added) => scanSubtree(added, targetLang));
        }
      }
    });

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS],
    });

    return () => {
      observer.disconnect();
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
      }
      ctrl.abort();
    };
  }, [language]);

  return null;
};
