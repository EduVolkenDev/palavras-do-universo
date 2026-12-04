"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "pdu-numeros-v1";

export type Keep = {
  saved: string[];
  notes: Record<string, string>;
};

function empty(): Keep {
  return { saved: [], notes: {} };
}

export function loadKeep(): Keep {
  if (typeof window === "undefined") return empty();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<Keep>;
    const saved = Array.isArray(parsed.saved)
      ? parsed.saved.filter((item): item is string => typeof item === "string")
      : [];
    const notes: Record<string, string> = {};
    if (parsed.notes && typeof parsed.notes === "object") {
      for (const [key, value] of Object.entries(parsed.notes)) {
        if (typeof value === "string") notes[key] = value;
      }
    }
    return { saved, notes };
  } catch {
    return empty();
  }
}

function writeKeep(keep: Keep) {
  localStorage.setItem(KEY, JSON.stringify(keep));
  window.dispatchEvent(new Event(KEY));
}

export function todayKey(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const EMPTY_KEEP = empty();
let cachedRaw: string | null | undefined;
let cachedKeep = EMPTY_KEEP;

function snapshot() {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return EMPTY_KEEP; }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedKeep = loadKeep();
  }
  return cachedKeep;
}

function subscribe(callback: () => void) {
  window.addEventListener(KEY, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(KEY, callback);
    window.removeEventListener("storage", callback);
  };
}
const serverSnapshot = () => EMPTY_KEEP;
const readySnapshot = () => true;
const serverReadySnapshot = () => false;

export function useKeep() {
  const keep = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const ready = useSyncExternalStore(subscribe, readySnapshot, serverReadySnapshot);
  const toggle = useCallback((slug: string) => {
    const prev = snapshot();
    const saved = prev.saved.includes(slug)
      ? prev.saved.filter((item) => item !== slug)
      : [...prev.saved, slug];
    writeKeep({ ...prev, saved });
  }, []);
  const setNote = useCallback((key: string, note: string) => {
    const prev = snapshot();
    const notes = { ...prev.notes };
    const trimmed = note.trim();
    if (trimmed) notes[key] = trimmed;
    else delete notes[key];
    writeKeep({ ...prev, notes });
  }, []);
  return { keep, ready, toggle, setNote };
}
