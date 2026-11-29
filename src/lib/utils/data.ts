import { appDataSchema, emptyData, MAX_FILE_SIZE, urlSchema, type AppData, type Bookmark, type Category } from "../validation/data";

export function sorted<T extends { order: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.order - b.order);
}
export function reorder<T extends { id: string; order: number }>(items: T[], active: string, over: string): T[] {
  const ordered = sorted(items);
  const from = ordered.findIndex((item) => item.id === active);
  const to = ordered.findIndex((item) => item.id === over);
  if (from < 0 || to < 0 || from === to) return items;
  const [moved] = ordered.splice(from, 1);
  ordered.splice(to, 0, moved);
  return ordered.map((item, order) => ({ ...item, order }));
}
export function deleteCategory(data: AppData, id: string): AppData {
  const now = new Date().toISOString();
  return { ...data, categories: data.categories.filter((c) => c.id !== id), settings: { ...data.settings, collapsedCategoryIds: data.settings.collapsedCategoryIds.filter((value) => value !== id) }, bookmarks: data.bookmarks.map((b) => b.categoryId === id ? { ...b, categoryId: null, updatedAt: now } : b) };
}
export function mergeImport(current: AppData, incoming: AppData, mode: "append" | "replace", options: { uncategorized?: boolean } = {}): { data: AppData; skipped: number; added: number } {
  const base = mode === "replace" ? { ...emptyData(), settings: incoming.settings } : current;
  const categories = sorted(base.categories);
  const categoryMap = new Map<string, string>();
  for (const category of options.uncategorized ? [] : sorted(incoming.categories)) {
    let match = categories.find((c) => c.name.toLocaleLowerCase() === category.name.toLocaleLowerCase());
    if (!match) {
      match = { ...category, id: crypto.randomUUID(), order: categories.length };
      categories.push(match);
    }
    categoryMap.set(category.id, match.id);
  }
  const urls = new Set(base.bookmarks.map((b) => b.url));
  const bookmarks = sorted(base.bookmarks);
  let skipped = 0;
  let added = 0;
  for (const bookmark of sorted(incoming.bookmarks)) {
    if (urls.has(bookmark.url)) { skipped++; continue; }
    bookmarks.push({ ...bookmark, id: crypto.randomUUID(), categoryId: options.uncategorized || bookmark.categoryId === null ? null : categoryMap.get(bookmark.categoryId) ?? null, order: bookmarks.length });
    urls.add(bookmark.url);
    added++;
  }
  const settings = mode === "replace" ? { ...base.settings, collapsedCategoryIds: base.settings.collapsedCategoryIds.map((id) => id === "uncategorized" ? id : categoryMap.get(id)).filter((id): id is string => !!id) } : base.settings;
  return { data: appDataSchema.parse({ ...base, settings, bookmarks, categories }), skipped, added };
}
function decodeEntities(text: string): string {
  const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (full: string, entity: string) => {
    if (entity[0] !== "#") return named[entity.toLowerCase()] ?? full;
    const point = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "�";
  });
}
export type ImportReport = { data: AppData; skippedUnsupported: number; shortenedTitles: number };

export function parseBookmarkHtml(source: string): AppData {
  return parseBookmarkHtmlWithReport(source).data;
}
// トークンとして読むだけで、HTMLをDOMに挿入せず、画像やスクリプトも読み込まない。
function parseBookmarkHtmlWithReport(source: string): ImportReport {
  let skippedUnsupported = 0;
  let shortenedTitles = 0;
  if (!/NETSCAPE-Bookmark-file-1/i.test(source) || !/<DL\b/i.test(source)) throw new Error("Chromeなどから書き出したブックマークHTMLを選択してください。");
  const categories: Category[] = [];
  const bookmarks: Bookmark[] = [];
  const stack: (string | null)[] = [];
  let pendingFolder: string | null = null;
  let collecting: "folder" | "link" | null = null;
  let title = "";
  let href = "";
  const now = new Date().toISOString();
  const tokens = source.match(/<!--[\s\S]*?-->|<[^>]*>|[^<]+/g) ?? [];
  for (const token of tokens) {
    if (token.startsWith("<!--")) continue;
    if (!token.startsWith("<")) { if (collecting) title += decodeEntities(token); continue; }
    if (/^<H3\b/i.test(token)) { collecting = "folder"; title = ""; }
    else if (/^<\/H3\s*>/i.test(token) && collecting === "folder") { pendingFolder = title.trim(); collecting = null; }
    else if (/^<DL\b/i.test(token)) {
      let categoryId = stack.at(-1) ?? null;
      if (pendingFolder) {
        const name = pendingFolder;
        let category = categories.find((c) => c.name.toLocaleLowerCase() === name.toLocaleLowerCase());
        if (!category) { category = { id: crypto.randomUUID(), name, order: categories.length }; categories.push(category); }
        categoryId = category.id;
      }
      stack.push(categoryId); pendingFolder = null;
    } else if (/^<\/DL\s*>/i.test(token)) stack.pop();
    else if (/^<A\b/i.test(token)) {
      const attribute = token.match(/\sHREF\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      href = attribute ? decodeEntities(attribute[1] ?? attribute[2] ?? attribute[3]) : "";
      collecting = "link"; title = "";
    } else if (/^<\/A\s*>/i.test(token) && collecting === "link") {
      const parsedUrl = urlSchema.safeParse(href);
      collecting = null;
      if (!parsedUrl.success) { skippedUnsupported++; continue; }
      const originalTitle = title.trim() || new URL(parsedUrl.data).hostname;
      const shortened = originalTitle.length > 200;
      const bookmarkTitle = shortened ? originalTitle.slice(0, 200).replace(/[\uD800-\uDBFF]$/, "") : originalTitle;
      const memo = shortened ? `元のサイト名：${originalTitle}` : "";
      if (memo.length > 2000) throw new Error("サイト名が長すぎて元の名前をメモに保存できません。ブラウザで名前を短くしてから再度エクスポートしてください。");
      if (shortened) shortenedTitles++;
      bookmarks.push({ id: crypto.randomUUID(), title: bookmarkTitle, url: parsedUrl.data, categoryId: stack.at(-1) ?? null, memo, customIcon: null, lastAccessedAt: null, accessCount: 0, isPinned: false, order: bookmarks.length, createdAt: now, updatedAt: now });
      collecting = null;
    }
  }
  if (collecting || stack.length || bookmarks.length === 0) throw new Error("HTMLが不完全、または取り込めるブックマークがありません。");
  return { data: appDataSchema.parse({ ...emptyData(), bookmarks, categories }), skippedUnsupported, shortenedTitles };
}
export function parseImport(source: string, format: "json" | "html"): AppData {
  return parseImportWithReport(source, format).data;
}
export function parseImportWithReport(source: string, format: "json" | "html"): ImportReport {
  if (new TextEncoder().encode(source).length > MAX_FILE_SIZE) throw new Error("ファイルは10MB以内にしてください。");
  try {
    return format === "json" ? { data: appDataSchema.parse(JSON.parse(source)), skippedUnsupported: 0, shortenedTitles: 0 } : parseBookmarkHtmlWithReport(source);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("JSONの形式が正しくありません。");
    if (error instanceof Error && error.name !== "ZodError") throw error;
    throw new Error("データ形式が正しくありません。バージョン、必須項目、URL、カテゴリの参照先を確認してください。");
  }
}
export function downloadText(content: string, filename: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
