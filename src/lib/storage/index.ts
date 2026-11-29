import { appDataSchema, emptyData, type AppData } from "../validation/data";

export const STORAGE_KEY = "linkboard:data";
type StorageAccess = Pick<Storage, "getItem" | "setItem">;
export type LoadResult = { data: AppData; error: string | null };
export function loadData(storage: StorageAccess): LoadResult {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return { data: emptyData(), error: null };
    return { data: appDataSchema.parse(JSON.parse(raw)), error: null };
  } catch {
    return { data: emptyData(), error: "保存データを読み込めませんでした。元のデータは変更していません。設定から元データを保存するか、有効なバックアップを読み込んでください。" };
  }
}
export function saveData(storage: StorageAccess, data: AppData): string | null {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(appDataSchema.parse(data)));
    return null;
  } catch {
    return "保存できませんでした。ブラウザの保存容量やプライベートモードの設定を確認してください。変更は反映していません。必要に応じてJSONをエクスポートしてください。";
  }
}
export function readRawData(storage: StorageAccess): string | null {
  return storage.getItem(STORAGE_KEY);
}
