"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
  type Locale,
} from "@/lib/i18n/config";
import { translations } from "@/lib/i18n/translations";
import { useRouter } from "next/navigation";
import {
  getDefaultProductCurrency,
  normalizeProductCurrency,
  type ProductCurrency,
  PRODUCT_CURRENCY_COOKIE_NAME,
  PRODUCT_CURRENCY_OVERRIDE_STORAGE_KEY,
  PRODUCT_CURRENCY_STORAGE_KEY,
} from "@/lib/product/pricing";

type I18nValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (value: string) => string;
};

const I18nContext = createContext<I18nValue | null>(null);
const reverseEn = Object.fromEntries(
  Object.entries(translations.en).map(([pt, translated]) => [translated, pt])
);
const NON_TRANSLATABLE_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEMPLATE",
]);

function translateText(value: string, locale: Locale) {
  const normalized = value.replace(/\s+/g, " ").trim();
  const source = reverseEn[normalized] ?? normalized;
  return locale === "en" ? translations.en[source] ?? source : source;
}

function translateNode(node: Node, locale: Locale) {
  // MutationObserver may enqueue a descendant directly, bypassing the root's opt-out.
  const element = node instanceof Element ? node : node.parentElement;
  if (element?.closest("[data-i18n-ignore]")) return;

  if (node.nodeType === Node.TEXT_NODE) {
    const value = node.textContent ?? "";
    const trimmed = value.trim();
    if (!trimmed) return;
    const translated = translateText(trimmed, locale);
    if (translated !== trimmed) {
      node.textContent = value.replace(trimmed, translated);
    }
    return;
  }

  if (!(node instanceof HTMLElement)) return;
  if (node.dataset.i18nIgnore !== undefined) return;
  if (NON_TRANSLATABLE_TAGS.has(node.tagName) || node.isContentEditable) return;

  for (const attribute of ["placeholder", "aria-label", "title"]) {
    const value = node.getAttribute(attribute);
    if (!value) continue;
    const translated = translateText(value, locale);
    if (translated !== value) node.setAttribute(attribute, translated);
  }

  for (const child of node.childNodes) translateNode(child, locale);
}

function getInitialLocale() {
  if (typeof window === "undefined") return DEFAULT_LOCALE;

  const urlLocale = new URLSearchParams(window.location.search).get("lang");
  let stored: string | null = null;
  let cookieLocale: string | undefined;

  try {
    stored = window.localStorage?.getItem(LOCALE_STORAGE_KEY) ?? null;
  } catch {
    stored = null;
  }

  try {
    cookieLocale = document.cookie
      .split("; ")
      .find((item) => item.startsWith(`${LOCALE_COOKIE_NAME}=`))
      ?.split("=")[1];
  } catch {
    cookieLocale = undefined;
  }

  return normalizeLocale(urlLocale ?? stored ?? cookieLocale ?? navigator.language);
}

export function I18nProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, updateLocale] = useState<Locale>(initialLocale);
  const router = useRouter();
  // Capture only the incoming URL, not a currency later derived from language.
  const initialUrlCurrency = useRef<ProductCurrency | null | undefined>(undefined);

  const setLocale = useCallback((nextLocale: Locale) => {
    updateLocale(nextLocale);

    try {
      const url = new URL(window.location.href);
      url.searchParams.set("lang", nextLocale);
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // URL synchronization is best-effort; state and persistence remain primary.
    }

    try {
      window.localStorage?.setItem(LOCALE_STORAGE_KEY, nextLocale);
    } catch {
      // Locale still changes in-session even if browser storage is unavailable.
    }

    try {
      document.cookie = `${LOCALE_COOKIE_NAME}=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      // Cookie persistence is best-effort; the visible locale state is primary.
    }

    let hasManualCurrencyOverride = Boolean(initialUrlCurrency.current);
    try {
      hasManualCurrencyOverride = Boolean(initialUrlCurrency.current) ||
        window.localStorage?.getItem(PRODUCT_CURRENCY_OVERRIDE_STORAGE_KEY) === "1";
    } catch {
      hasManualCurrencyOverride = Boolean(initialUrlCurrency.current);
    }

    if (!hasManualCurrencyOverride) {
      const nextCurrency = getDefaultProductCurrency(nextLocale);
      try {
        window.localStorage?.setItem(PRODUCT_CURRENCY_STORAGE_KEY, nextCurrency);
      } catch {
        // Currency still follows the locale for this session.
      }
      try {
        const secure = window.location.protocol === "https:" ? "; secure" : "";
        document.cookie = `${PRODUCT_CURRENCY_COOKIE_NAME}=${nextCurrency}; path=/; max-age=31536000; samesite=lax${secure}`;
      } catch {
        // Currency persistence is best-effort.
      }
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("currency", nextCurrency);
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      } catch {
        // URL synchronization is best-effort.
      }
      window.dispatchEvent(new CustomEvent("pdu:currency-changed", { detail: { currency: nextCurrency } }));
    }

    // Server-rendered routes also need to see the updated locale cookie.
    // Without a refresh, their locale-specific content remains in the old language.
    router.refresh();
  }, [router]);

  useEffect(() => {
    if (initialUrlCurrency.current === undefined) {
      initialUrlCurrency.current = normalizeProductCurrency(new URLSearchParams(window.location.search).get("currency"));
      if (initialUrlCurrency.current) {
        const currency = initialUrlCurrency.current;
        try {
          window.localStorage?.setItem(PRODUCT_CURRENCY_STORAGE_KEY, currency);
          window.localStorage?.setItem(PRODUCT_CURRENCY_OVERRIDE_STORAGE_KEY, "1");
        } catch { /* Keep the explicit choice in memory if storage is unavailable. */ }
        try {
          const secure = window.location.protocol === "https:" ? "; secure" : "";
          document.cookie = `${PRODUCT_CURRENCY_COOKIE_NAME}=${currency}; path=/; max-age=31536000; samesite=lax${secure}`;
        } catch { /* Cookie persistence is best-effort. */ }
        window.dispatchEvent(new CustomEvent("pdu:currency-changed", { detail: { currency } }));
      }
    }
    const preferredLocale = getInitialLocale();
    const timeout = window.setTimeout(() => {
      if (preferredLocale !== initialLocale) setLocale(preferredLocale);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [initialLocale, setLocale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title =
      locale === "en" ? "Palavras do Universo | Daily clarity ritual" : "Palavras do Universo";
    translateNode(document.body, locale);

    const pendingNodes = new Set<Node>();
    let frameId: number | null = null;
    const scheduleTranslation = (node: Node) => {
      pendingNodes.add(node);
      if (frameId !== null) return;
      frameId = window.requestAnimationFrame(() => {
        for (const pendingNode of pendingNodes) translateNode(pendingNode, locale);
        pendingNodes.clear();
        frameId = null;
      });
    };

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "characterData") {
          scheduleTranslation(mutation.target);
        }
        for (const node of mutation.addedNodes) scheduleTranslation(node);
      }
    });
    observer.observe(document.body, {
      characterData: true,
      childList: true,
      subtree: true,
    });
    return () => {
      observer.disconnect();
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, [locale]);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale,
      t: (text) => translateText(text, locale),
    }),
    [locale, setLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
