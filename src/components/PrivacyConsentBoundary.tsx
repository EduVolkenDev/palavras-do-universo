"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import { useI18n } from "@/components/I18nProvider";

function EssentialOnlyFallback() {
  const { locale } = useI18n();
  const en = locale === "en";
  return (
    <aside role="status" data-i18n-ignore className="w-full border-b border-[#554735] bg-[#211a28] px-4 py-2 text-center text-sm text-[#f6efe3]">
      {en
        ? "Privacy controls are temporarily unavailable. Optional diagnostics remain off."
        : "Os controles de privacidade estão temporariamente indisponíveis. Os diagnósticos opcionais permanecem desativados."}{" "}
      <a className="underline" href="/privacidade">{en ? "Privacy policy" : "Política de privacidade"}</a>
    </aside>
  );
}

const OptionalPrivacyConsent = lazy(() =>
  import("./PrivacyConsent").then((module) =>
    typeof module.default === "function" ? module : { default: EssentialOnlyFallback }
  ).catch(() => ({ default: EssentialOnlyFallback }))
);

export default function PrivacyConsentBoundary() {
  // Do not server-render an optional client module that the browser may block.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;
  return <Suspense fallback={null}><OptionalPrivacyConsent /></Suspense>;
}
