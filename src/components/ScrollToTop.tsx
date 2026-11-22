"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";

export default function ScrollToTop() {
  const [visible, setVisible] = useState(false);
  const { locale } = useI18n();
  useEffect(() => {
    const update = () => setVisible(window.scrollY > 320);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  if (!visible) return null;
  return (
    <button type="button" aria-label={locale === "en" ? "Back to top" : "Voltar ao topo"}
      className="fixed right-4 bottom-40 z-40 grid h-12 w-12 place-items-center rounded-full border border-[#f4d58d]/50 bg-[#151326] text-[#f4d58d] shadow-lg transition hover:bg-[#28213b] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f4d58d] sm:right-6"
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })}>
      <ArrowUp size={20} aria-hidden="true" />
    </button>
  );
}
