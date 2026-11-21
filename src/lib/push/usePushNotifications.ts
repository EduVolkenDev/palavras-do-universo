"use client";

import { useEffect, useRef, useState } from "react";

export type PushState = "unsupported" | "default" | "granted" | "denied" | "loading";

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const arr = new Uint8Array([...rawData].map((c) => c.charCodeAt(0)));
  return arr.buffer as ArrayBuffer;
}

export function usePushNotifications() {
  const [state, setState] = useState<PushState>("default");
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);

  const [error, setError] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const updateState = (nextState: PushState) => {
      if (!cancelled) window.setTimeout(() => setState(nextState), 0);
    };

    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      updateState("unsupported");
      return () => {
        cancelled = true;
      };
    }

    // Register service worker
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(async (reg) => {
        if (cancelled) return;
        const existing = await reg.pushManager.getSubscription();
        if (cancelled) return;
        if (existing) {
          setSubscription(existing);
          updateState("granted");
        } else {
          updateState(Notification.permission === "denied" ? "denied" : "default");
        }
      })
      .catch(() => updateState("unsupported"));

    return () => {
      cancelled = true;
    };
  }, []);

  async function subscribe(): Promise<boolean> {
    if (!("serviceWorker" in navigator) || busy.current) return false;
    busy.current = true;
    setError(false);
    setState("loading");
    let created: PushSubscription | null = null;

    try {
      const keyRes = await fetch("/api/push/vapid-public-key");
      if (!keyRes.ok) {
        throw new Error("Push configuration unavailable");
      }
      const { publicKey } = (await keyRes.json()) as { publicKey: string };

      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub = existing ?? await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      if (!existing) created = sub;
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });

      if (!response.ok) throw new Error("Push subscription could not be saved");

      setSubscription(sub);
      setState("granted");
      return true;
    } catch {
      // Roll back only a subscription created by this attempt.
      if (created) await created.unsubscribe().catch(() => false);
      setError(true);
      setState(Notification.permission === "denied" ? "denied" : "default");
      return false;
    } finally {
      busy.current = false;
    }
  }

  async function unsubscribe(): Promise<void> {
    if (!subscription || busy.current) return;
    busy.current = true;
    setError(false);
    setState("loading");
    try {
      const response = await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      if (!response.ok) throw new Error("Push subscription could not be removed");
      await subscription.unsubscribe();
      setSubscription(null);
      setState("default");
    } catch {
      setError(true);
      setState("granted");
    } finally {
      busy.current = false;
    }
  }

  return { state, error, subscribe, unsubscribe };
}
