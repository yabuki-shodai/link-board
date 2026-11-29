import { z } from "zod";

export const DATA_VERSION = 2;
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const urlSchema = z.string().trim().min(1, "URLを入力してください").max(4096, "URLは4096文字以内で入力してください").transform((value, ctx) => {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error();
    return url.href;
  } catch {
    ctx.addIssue({ code: "custom", message: "http:// または https:// で始まる、有効なURLを入力してください（認証情報は含められません）" });
    return z.NEVER;
  }
});
export const customIconSchema = z.string().max(32768).regex(/^data:image\/(?:png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, "PNGまたはWebP形式の小さな画像を指定してください").nullable().default(null);
export const bookmarkInputSchema = z.object({
  title: z.string().trim().min(1, "サイト名を入力してください").max(200, "サイト名は200文字以内で入力してください"),
  url: urlSchema,
  categoryId: z.string().min(1).nullable(),
  memo: z.string().max(2000, "メモは2000文字以内で入力してください"),
  customIcon: customIconSchema,
});
export const categoryNameSchema = z.string().trim().min(1, "カテゴリ名を入力してください").max(80, "カテゴリ名は80文字以内で入力してください");
const id = z.string().uuid();
const order = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const settingsSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  viewMode: z.enum(["grid", "list"]),
  openInNewTab: z.boolean(),
  // 旧データに取得設定がなければ外部通信を無効にする。Googleは常に明示的な選択が必要。
  showFavicons: z.boolean().default(false),
  useGoogleFavicons: z.boolean().default(false),
  cardSize: z.enum(["compact", "standard", "large"]).default("standard"),
  sidebarCollapsed: z.boolean().default(false),
  collapsedCategoryIds: z.array(z.string().max(100)).max(2001).default([]),
  showRecentSites: z.boolean().default(true),
  showFrequentSites: z.boolean().default(true),
  recentSitesLimit: z.number().int().min(1).max(24).default(6),
  frequentSitesLimit: z.number().int().min(1).max(24).default(6),
  trackAccessHistory: z.boolean().default(true),
});
const currentDataSchema = z.object({
  version: z.literal(DATA_VERSION),
  bookmarks: z.array(bookmarkInputSchema.extend({
    id, isPinned: z.boolean(), order,
    lastAccessedAt: z.string().datetime({ offset: true }).nullable().default(null),
    accessCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).default(0),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.string().datetime({ offset: true }),
  })).max(20000),
  categories: z.array(z.object({ id, name: categoryNameSchema, order })).max(2000),
  settings: settingsSchema,
}).superRefine((data, ctx) => {
  const categoryIds = new Set(data.categories.map((category) => category.id));
  const bookmarkIds = new Set(data.bookmarks.map((bookmark) => bookmark.id));
  if (categoryIds.size !== data.categories.length || bookmarkIds.size !== data.bookmarks.length) {
    ctx.addIssue({ code: "custom", message: "IDが重複しています" });
  }
  if (new Set(data.categories.map((c) => c.name.toLocaleLowerCase())).size !== data.categories.length) {
    ctx.addIssue({ code: "custom", message: "カテゴリ名が重複しています" });
  }
  data.bookmarks.forEach((bookmark, index) => {
    if (bookmark.categoryId !== null && !categoryIds.has(bookmark.categoryId)) {
      ctx.addIssue({ code: "custom", path: ["bookmarks", index, "categoryId"], message: "存在しないカテゴリが指定されています" });
    }
  });
});
// 保存領域とJSONインポートの両方で同じ移行を使う。元の値は変更しない。
export const appDataSchema = z.preprocess((value) => {
  if (typeof value !== "object" || value === null || !("version" in value) || value.version !== 1) return value;
  return { ...value, version: DATA_VERSION };
}, currentDataSchema);
export type AppData = z.infer<typeof appDataSchema>;
export type Bookmark = AppData["bookmarks"][number];
export type Category = AppData["categories"][number];
export type Settings = AppData["settings"];
export type BookmarkInput = z.infer<typeof bookmarkInputSchema>;
export function emptyData(): AppData {
  return { version: DATA_VERSION, bookmarks: [], categories: [], settings: settingsSchema.parse({ theme: "system", viewMode: "grid", openInNewTab: true, showFavicons: true }) };
}
