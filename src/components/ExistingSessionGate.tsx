"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "@/components/I18nProvider";
import { getExistingSessionDestination } from "@/lib/auth/redirect";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function ExistingSessionGate({ children }: { children: ReactNode }) {
  const [checking, setChecking] = useState(true);
  const { locale } = useI18n();
  useEffect(() => {
    let active = true;
    const destination = getExistingSessionDestination(window.location.search);
    const client = getSupabaseBrowserClient();
    // getSession renews an expired access token using the persisted refresh
    // token. This only skips a form; every destination still validates access.
    const sessionRequest = destination && client
      ? client.auth.getSession() : Promise.resolve(null);
    void sessionRequest.then((result) => {
      if (!active) return;
      if (destination && result?.data.session && !result.error) window.location.replace(destination);
      else setChecking(false);
    }).catch(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);
  if (!checking) return children;
  return <main className="grid min-h-screen place-items-center bg-[#151326] px-6 text-[#fff7e8]">
    <p role="status">{locale === "en" ? "Checking your session…" : "Conferindo sua sessão…"}</p>
  </main>;
}
