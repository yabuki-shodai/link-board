import type { AppData, Bookmark, Category } from "../validation/data";

export function completeUrl(input: string): string {
  const value = input.trim();
  if (!value || /^[a-z][a-z\d+.-]*:/i.test(value) && !/^(?:localhost|[\w-]+(?:\.[\w-]+)+):\d+(?:[/?#]|$)/i.test(value)) return value;
  return value.startsWith("//") ? `https:${value}` : `https://${value}`;
}
export function searchBookmarks(bookmarks: Bookmark[], categories: Category[], query: string): Bookmark[] {
  const term = query.trim().toLocaleLowerCase();
  if (!term) return bookmarks;
  const names = new Map(categories.map((category) => [category.id, category.name]));
  return bookmarks.filter((bookmark) => [bookmark.title, bookmark.url, bookmark.memo, bookmark.categoryId ? names.get(bookmark.categoryId) : "未分類"].some((value) => value?.toLocaleLowerCase().includes(term)));
}
export function recentSites(bookmarks: Bookmark[], limit: number): Bookmark[] {
  return bookmarks.filter((b) => b.lastAccessedAt !== null).sort((a, b) => Date.parse(b.lastAccessedAt!) - Date.parse(a.lastAccessedAt!)).slice(0, limit);
}
export function frequentSites(bookmarks: Bookmark[], limit: number): Bookmark[] {
  return bookmarks.filter((b) => b.accessCount > 0).sort((a, b) => b.accessCount - a.accessCount || Date.parse(b.lastAccessedAt ?? "1970-01-01") - Date.parse(a.lastAccessedAt ?? "1970-01-01")).slice(0, limit);
}
export function recordAccess(data: AppData, id: string, time = new Date().toISOString()): AppData {
  if (!data.settings.trackAccessHistory) return data;
  return { ...data, bookmarks: data.bookmarks.map((bookmark) => bookmark.id === id ? { ...bookmark, lastAccessedAt: time, accessCount: Math.min(Number.MAX_SAFE_INTEGER, bookmark.accessCount + 1) } : bookmark) };
}
export function moveBookmark(data: AppData, id: string, categoryId: string | null): AppData {
  if (categoryId !== null && !data.categories.some((c) => c.id === categoryId)) return data;
  return { ...data, bookmarks: data.bookmarks.map((b) => b.id === id ? { ...b, categoryId, updatedAt: new Date().toISOString() } : b) };
}
export function restoreBookmark(data: AppData, bookmark: Bookmark): AppData {
  if (data.bookmarks.some((b) => b.id === bookmark.id || b.url === bookmark.url)) return data;
  const categoryId = data.categories.some((c) => c.id === bookmark.categoryId) ? bookmark.categoryId : null;
  return { ...data, bookmarks: [...data.bookmarks, { ...bookmark, categoryId }] };
}

export function deleteBookmarks(data: AppData, ids: ReadonlySet<string>): AppData {
  return { ...data, bookmarks: data.bookmarks.filter((bookmark) => !ids.has(bookmark.id)) };
}
export function moveBookmarksToCategory(data: AppData, ids: ReadonlySet<string>, categoryId: string | null): AppData {
  if (categoryId !== null && !data.categories.some((category) => category.id === categoryId)) return data;
  const updatedAt = new Date().toISOString();
  return { ...data, bookmarks: data.bookmarks.map((bookmark) => ids.has(bookmark.id) && bookmark.categoryId !== categoryId ? { ...bookmark, categoryId, updatedAt } : bookmark) };
}
export function restoreBookmarks(data: AppData, removed: Bookmark[]): AppData {
  const ids = new Set(data.bookmarks.map((bookmark) => bookmark.id));
  const urls = new Set(data.bookmarks.map((bookmark) => bookmark.url));
  const categories = new Set(data.categories.map((category) => category.id));
  const restored: Bookmark[] = [];
  for (const bookmark of removed) {
    if (ids.has(bookmark.id) || urls.has(bookmark.url)) continue;
    restored.push({ ...bookmark, categoryId: bookmark.categoryId !== null && categories.has(bookmark.categoryId) ? bookmark.categoryId : null });
    ids.add(bookmark.id); urls.add(bookmark.url);
  }
  return restored.length ? { ...data, bookmarks: [...data.bookmarks, ...restored] } : data;
}
