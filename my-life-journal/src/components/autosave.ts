"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { update } from "@/lib/db/local";
import type { Local, TableName, Tables } from "@/lib/db/types";
import { useApp } from "./app";

/**
 * Edits one stored row as someone types. Give the component a key of
 * `${row.id}:${row._ext}` so a newer version from another device reloads it.
 */
export function useAutosave<T extends TableName>(table: T, row: Local<T>) {
  const { db } = useApp();
  const [value, setValue] = useState(row);
  const [saving, setSaving] = useState(false);
  const patch = useRef<Partial<Tables[T]>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const flush = useCallback((leaving = false) => {
    clearTimeout(timer.current);
    return (chain.current = chain.current.then(async () => {
      const p = patch.current;
      if (!Object.keys(p).length) return;
      patch.current = {};
      try { await update(db, table, row.id, ((r: Local<T>) => ({ ...p, ...(leaving ? { _ext: r._ext + 1 } : {}) })) as never); }
      catch (e) { console.error("Could not save", e); patch.current = { ...p, ...patch.current }; timer.current = setTimeout(() => void flush(), 3000); return; }
      setSaving(false);
    }));
  }, [db, table, row.id]);
  const set = useCallback((p: Partial<Tables[T]>) => {
    setValue((v) => ({ ...v, ...p }));
    patch.current = { ...patch.current, ...p };
    setSaving(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 500);
  }, [flush]);
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") void flush(); };
    const leave = () => void flush();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", leave); void flush(true); };
  }, [flush]);
  return { value, set, saving, flush };
}
