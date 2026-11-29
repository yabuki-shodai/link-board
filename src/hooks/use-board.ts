"use client";

import { useEffect, useRef, useState } from "react";
import { emptyData, type AppData } from "@/lib/validation/data";
import { loadData, saveData } from "@/lib/storage";

export function useBoard() {
  const [data, setData] = useState<AppData>(emptyData);
  const current = useRef(data);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const blocked = useRef(false);
  useEffect(() => {
    let disposed = false;
    const refresh = () => {
      let result;
      try { result = loadData(window.localStorage); }
      catch { result = { data: emptyData(), error: "ブラウザの保存領域にアクセスできません。設定を確認してください。" }; }
      current.current = result.data;
      blocked.current = !!result.error;
      setData(result.data);
      setStorageError(result.error);
      setReady(true);
    };
    // サーバーと初回描画を一致させ、マウント後にのみブラウザの保存領域を読む。
    queueMicrotask(() => { if (!disposed) refresh(); });
    const onStorage = (event: StorageEvent) => {
      if (event.key === "linkboard:data" || event.key === null) refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => { disposed = true; window.removeEventListener("storage", onStorage); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      document.documentElement.dataset.theme = data.settings.theme === "system" ? (media.matches ? "dark" : "light") : data.settings.theme;
    };
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [data.settings.theme, ready]);
  function commit(update: AppData | ((previous: AppData) => AppData), recover = false): boolean {
    if (!ready) return false;
    if (blocked.current && !recover) { setStorageError("元の保存データを保護するため変更を停止しています。設定から元データの保存、バックアップの復元、または初期化を行ってください。"); return false; }
    const next = typeof update === "function" ? update(current.current) : update;
    let error;
    try { error = saveData(window.localStorage, next); }
    catch { error = "保存領域にアクセスできません。ブラウザの設定を確認してください。"; }
    if (error) { setStorageError(error); return false; }
    blocked.current = false; current.current = next;
    setData(next); setStorageError(null);
    return true;
  }
  return { data, ready, storageError, commit };
}
