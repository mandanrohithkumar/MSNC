"use client";

import { useEffect } from "react";
import { translateCustomerText } from "@/lib/customer-translator";
import type { Language } from "@/lib/types";

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "SVG",
  "PATH",
  "CIRCLE",
  "RECT",
  "LINE",
  "POLYLINE",
  "POLYGON",
  "G",
  "DEFS",
  "LINEARGRADIENT",
  "STOP",
  "INPUT",
  "TEXTAREA",
]);

const TRANSLATED_ATTRS = ["placeholder", "title", "aria-label"] as const;

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest('[data-no-translate="true"]')) return true;
  if (el.closest(".font-mono")) return true;
  return false;
}

/**
 * Dynamically translates all visible text nodes and form/button attributes
 * inside the active Customer View webpage into Telugu or Hindi, restoring exact
 * original English strings whenever switched back to English or unmounted.
 */
export function CustomerLanguageTranslator({
  language,
  enabled,
}: {
  language: Language;
  enabled: boolean;
}) {
  useEffect(() => {
    const root = document.body;
    if (!root) return;

    const originalText = new WeakMap<Text, string>();
    const lastWrittenText = new WeakMap<Text, string>();
    const originalAttrs = new WeakMap<Element, Map<string, string>>();
    const lastWrittenAttrs = new WeakMap<Element, Map<string, string>>();

    let isApplying = false;

    const processTextNode = (node: Text, targetLang: Language) => {
      const parent = node.parentElement;
      if (!parent || shouldSkipElement(parent)) return;

      const currentVal = node.nodeValue ?? "";
      if (!currentVal.trim()) return;

      const prevWritten = lastWrittenText.get(node);
      // If React changed the text since our last write, treat it as fresh original text
      if (prevWritten !== undefined && currentVal !== prevWritten) {
        originalText.set(node, currentVal);
      } else if (!originalText.has(node)) {
        originalText.set(node, currentVal);
      }

      const sourceVal = originalText.get(node) ?? currentVal;
      const nextVal = targetLang === "en" ? sourceVal : translateCustomerText(sourceVal, targetLang);

      if (currentVal !== nextVal) {
        node.nodeValue = nextVal;
      }
      lastWrittenText.set(node, nextVal);
    };

    const processElementAttrs = (el: Element, targetLang: Language) => {
      if (el.closest('[data-no-translate="true"]')) return;
      for (const attr of TRANSLATED_ATTRS) {
        const current = el.getAttribute(attr);
        if (current === null || !current.trim()) continue;

        let origMap = originalAttrs.get(el);
        if (!origMap) {
          origMap = new Map<string, string>();
          originalAttrs.set(el, origMap);
        }
        let writtenMap = lastWrittenAttrs.get(el);
        if (!writtenMap) {
          writtenMap = new Map<string, string>();
          lastWrittenAttrs.set(el, writtenMap);
        }

        const prevWritten = writtenMap.get(attr);
        if (prevWritten !== undefined && current !== prevWritten) {
          origMap.set(attr, current);
        } else if (!origMap.has(attr)) {
          origMap.set(attr, current);
        }

        const source = origMap.get(attr) ?? current;
        const nextVal = targetLang === "en" ? source : translateCustomerText(source, targetLang);
        if (current !== nextVal) {
          el.setAttribute(attr, nextVal);
        }
        writtenMap.set(attr, nextVal);
      }
    };

    const walkSubtree = (node: Node, targetLang: Language) => {
      if (node.nodeType === Node.TEXT_NODE) {
        processTextNode(node as Text, targetLang);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      if (el.getAttribute("data-no-translate") === "true") return;

      processElementAttrs(el, targetLang);
      if (SKIP_TAGS.has(el.tagName)) return;

      const walker = document.createTreeWalker(
        el,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
      );
      let current: Node | null = walker.nextNode();
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) {
          processTextNode(current as Text, targetLang);
        } else if (current.nodeType === Node.ELEMENT_NODE) {
          const childEl = current as Element;
          if (!childEl.closest('[data-no-translate="true"]')) {
            processElementAttrs(childEl, targetLang);
          }
        }
        current = walker.nextNode();
      }
    };

    const activeLang: Language = enabled ? language : "en";

    const applyAll = (targetLang: Language) => {
      isApplying = true;
      try {
        walkSubtree(root, targetLang);
      } finally {
        isApplying = false;
      }
    };

    // Always restore immediately on English or disabled; translate when te/hi is active
    applyAll(activeLang);

    if (!enabled || language === "en") {
      return;
    }

    const observer = new MutationObserver((mutations) => {
      if (isApplying) return;
      isApplying = true;
      try {
        for (const mutation of mutations) {
          if (mutation.type === "characterData") {
            processTextNode(mutation.target as Text, language);
          } else if (mutation.type === "attributes") {
            processElementAttrs(mutation.target as Element, language);
          } else if (mutation.type === "childList") {
            mutation.addedNodes.forEach((added) => walkSubtree(added, language));
          }
        }
      } finally {
        isApplying = false;
      }
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATED_ATTRS],
    });

    return () => {
      observer.disconnect();
      // Restore original English strings cleanly when language changes or leaving Customer View
      applyAll("en");
    };
  }, [language, enabled]);

  return null;
}
