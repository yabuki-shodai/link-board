import { faviconCandidates, canSendHostnameToGoogle, faviconHasFailed, markFaviconFailed } from "../src/lib/utils/favicon";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { appDataSchema, emptyData, urlSchema, MAX_FILE_SIZE, type AppData } from "../src/lib/validation/data";
import { completeUrl, searchBookmarks, recentSites, frequentSites, recordAccess, moveBookmark, restoreBookmark, deleteBookmarks, moveBookmarksToCategory, restoreBookmarks } from "../src/lib/utils/bookmarks";
import { deleteCategory, mergeImport, parseImport, parseImportWithReport, reorder } from "../src/lib/utils/data";
import { loadData, saveData, STORAGE_KEY } from "../src/lib/storage";

function fixture(): AppData {
  const data = emptyData();
  const categoryId = crypto.randomUUID();
  data.categories.push({ id: categoryId, name: "仕事", order: 0 });
  data.bookmarks.push({ id: crypto.randomUUID(), title: "Example", url: "https://example.com/", categoryId, memo: "メモ", customIcon: null, lastAccessedAt: null, accessCount: 0, isPinned: true, order: 0, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" });
  return data;
}
class MemoryStorage {
  values = new Map<string, string>();
  writes = 0;
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.writes++; this.values.set(key, value); }
}
describe("URLとデータの検証", () => {
  it("HTTP・HTTPSを正規化し、既定ポートの重複を検出できる", () => {
    assert.equal(urlSchema.parse(" HTTPS://EXAMPLE.COM:443 "), "https://example.com/");
    assert.equal(urlSchema.parse("http://localhost:8080"), "http://localhost:8080/");
  });
  it("危険なスキーム、認証情報、不正URLを拒否", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,<h1>x</h1>", "file:///etc/passwd", "ftp://example.com", "//example.com", "example.com", "https://a:b@example.com", "https://", ""]) assert.equal(urlSchema.safeParse(url).success, false, url);
  });
  it("未対応バージョン、参照切れ、ID重複、欠落した項目を拒否", () => {
    const data = fixture();
    assert.equal(appDataSchema.safeParse({ ...data, version: 99 }).success, false);
    assert.equal(appDataSchema.safeParse({ ...data, categories: [] }).success, false);
    assert.equal(appDataSchema.safeParse({ ...data, bookmarks: [...data.bookmarks, data.bookmarks[0]] }).success, false);
    assert.equal(appDataSchema.safeParse({ version: 1 }).success, false);
  });
  it("旧設定には外部ファビコン無効を補完", () => {
    const data = fixture();
    const { showFavicons: omitted, ...settings } = data.settings;
    void omitted;
    assert.equal(appDataSchema.parse({ ...data, settings }).settings.showFavicons, false);
  });
});
describe("保存領域", () => {
  it("未保存時は空データを返し、勝手に保存しない", () => {
    const storage = new MemoryStorage();
    assert.deepEqual(loadData(storage), { data: emptyData(), error: null });
    assert.equal(storage.writes, 0);
    assert.equal(loadData(storage).data.settings.theme, "light");
  });
  it("保存済みのテーマを初期テーマで上書きしない", () => {
    for (const theme of ["light", "dark", "system"] as const) {
      const storage = new MemoryStorage(); const data = fixture();
      data.settings.theme = theme;
      assert.equal(saveData(storage, data), null);
      assert.equal(loadData(storage).data.settings.theme, theme);
    }
  });
  it("保存・読込で全項目を維持", () => {
    const storage = new MemoryStorage(); const data = fixture();
    assert.equal(saveData(storage, data), null);
    assert.deepEqual(loadData(storage).data, data);
  });
  it("壊れた保存データをそのまま保持", () => {
    const storage = new MemoryStorage(); storage.values.set(STORAGE_KEY, "{broken");
    assert.ok(loadData(storage).error);
    assert.equal(storage.getItem(STORAGE_KEY), "{broken"); assert.equal(storage.writes, 0);
  });
  it("読み込み禁止や容量超過をエラーとして返す", () => {
    const storage = { getItem(): string | null { throw new Error("blocked"); }, setItem() { throw new Error("quota"); } };
    assert.ok(loadData(storage).error); assert.ok(saveData(storage, fixture()));
  });
  it("無効なデータを保存しない", () => {
    const storage = new MemoryStorage(); const data = fixture(); data.bookmarks[0].url = "javascript:alert(1)";
    assert.ok(saveData(storage, data)); assert.equal(storage.writes, 0);
  });
});
describe("インポートと整理", () => {
  it("JSONを往復でき、追加時はカテゴリ名を統合してURLを重複排除", () => {
    const current = fixture(); const incoming = parseImport(JSON.stringify(current), "json");
    const extra = { ...incoming.bookmarks[0], id: crypto.randomUUID(), url: "https://example.org/", order: 1 };
    incoming.bookmarks.push(extra);
    const result = mergeImport(current, incoming, "append");
    assert.equal(result.skipped, 1); assert.equal(result.added, 1);
    assert.equal(result.data.categories.length, 1); assert.equal(result.data.bookmarks.length, 2);
    assert.equal(result.data.bookmarks[1].categoryId, current.categories[0].id);
    assert.equal(current.bookmarks.length, 1);
  });
  it("未分類で追加すると元のカテゴリを作らず、既存カテゴリと設定を保持", () => {
    const current = fixture();
    const incoming = fixture();
    incoming.bookmarks[0].url = "https://example.org/";
    incoming.categories[0].name = "取り込み元";
    const before = JSON.stringify(incoming);
    const result = mergeImport(current, incoming, "append", { uncategorized: true });
    assert.equal(result.added, 1);
    assert.deepEqual(result.data.categories, current.categories);
    assert.deepEqual(result.data.settings, current.settings);
    assert.equal(result.data.bookmarks[0].categoryId, current.bookmarks[0].categoryId);
    assert.equal(result.data.bookmarks[1].categoryId, null);
    assert.equal(JSON.stringify(incoming), before);
    assert.equal(mergeImport(current, incoming, "append").data.categories.length, 2);
  });
  it("未分類で上書きするとカテゴリを作らず、重複除外とバックアップ設定を維持", () => {
    const current = fixture(); const incoming = fixture();
    incoming.settings.theme = "dark";
    incoming.settings.collapsedCategoryIds = [incoming.categories[0].id, "uncategorized"];
    incoming.bookmarks.push({ ...incoming.bookmarks[0], id: crypto.randomUUID(), order: 1 });
    const result = mergeImport(current, parseImport(JSON.stringify(incoming), "json"), "replace", { uncategorized: true });
    assert.deepEqual(result.data.categories, []);
    assert.equal(result.data.bookmarks.length, 1);
    assert.equal(result.data.bookmarks[0].categoryId, null);
    assert.equal(result.added, 1); assert.equal(result.skipped, 1);
    assert.equal(result.data.settings.theme, "dark");
    assert.deepEqual(result.data.settings.collapsedCategoryIds, ["uncategorized"]);
    assert.equal(saveData(new MemoryStorage(), result.data), null);
  });
  it("上書き時は既存データを取り除き、設定を復元", () => {
    const current = fixture(); const incoming = fixture(); incoming.bookmarks[0].url = "https://example.org/"; incoming.settings.theme = "dark";
    const result = mergeImport(current, incoming, "replace");
    assert.equal(result.data.bookmarks.length, 1); assert.equal(result.data.bookmarks[0].url, "https://example.org/"); assert.equal(result.data.settings.theme, "dark");
  });
  it("HTMLのフォルダ階層と文字参照を読み込み、重複URLをスキップ", () => {
    const html = '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><H3>仕事</H3><DL><DT><H3>開発</H3><DL><DT><A HREF="https://example.com/?a=1&amp;b=2">開発 &amp; Docs</A><DT><A HREF="https://example.com/?a=1&amp;b=2">重複</A></DL></DL><DT><A HREF="https://example.org/">未分類</A></DL>';
    const parsed = parseImport(html, "html");
    assert.equal(parsed.categories[1].name, "開発");
    assert.equal(parsed.bookmarks[0].title, "開発 & Docs"); assert.equal(parsed.bookmarks[0].url, "https://example.com/?a=1&b=2"); assert.equal(parsed.bookmarks[2].categoryId, null);
    assert.equal(mergeImport(emptyData(), parsed, "append").skipped, 1);
  });
  it("末端フォルダ名で分類し、同名カテゴリを統合して親の直下も保持", () => {
    const html = '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><H3>仕事</H3><DL><A HREF="https://example.com/parent">親の直下</A><H3>開発</H3><DL><H3>参考</H3><DL><A HREF="https://example.com/work">仕事の参考</A></DL><A HREF="https://example.com/development">開発の直下</A></DL><A HREF="https://example.com/parent-after">親に戻る</A></DL><H3>個人</H3><DL><H3>参考</H3><DL><A HREF="https://example.com/personal">個人の参考</A></DL></DL><A HREF="https://example.com/root">未分類</A></DL>';
    const parsed = parseImport(html, "html");
    assert.deepEqual(parsed.categories.map((category) => category.name), ["仕事", "開発", "参考", "個人"]);
    const categoryNames = parsed.bookmarks.map((bookmark) => parsed.categories.find((category) => category.id === bookmark.categoryId)?.name ?? null);
    assert.deepEqual(categoryNames, ["仕事", "参考", "開発", "仕事", "参考", null]);
    assert.equal(parsed.bookmarks[1].categoryId, parsed.bookmarks[4].categoryId);
  });
  it("未対応URLだけを除外し、長いサイト名の原文と件数を保持", () => {
    const longTitle = "長い名前".repeat(75);
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><H3>仕事</H3><DL><DT><A HREF="data:text/html,test">未対応</A><DT><A HREF="javascript:alert(1)">未対応</A><DT><A HREF="file:///tmp/test">未対応</A><DT><A HREF="https://user:password@example.com/">認証情報</A><DT><A>URLなし</A><DT><A HREF="https://example.com/">${longTitle}</A><DT><A HREF="http://example.org/">通常</A></DL></DL>`;
    const report = parseImportWithReport(html, "html");
    assert.equal(report.skippedUnsupported, 5);
    assert.equal(report.shortenedTitles, 1);
    assert.equal(report.data.bookmarks.length, 2);
    assert.equal(report.data.bookmarks[0].title, longTitle.slice(0, 200));
    assert.equal(report.data.bookmarks[0].memo, `元のサイト名：${longTitle}`);
    assert.equal(report.data.bookmarks[0].categoryId, report.data.categories[0].id);
    assert.equal(report.data.bookmarks[1].memo, "");
    const merged = mergeImport(emptyData(), report.data, "append");
    const storage = new MemoryStorage();
    assert.equal(saveData(storage, merged.data), null);
    assert.equal(loadData(storage).data.bookmarks[0].memo, `元のサイト名：${longTitle}`);
    assert.equal(parseImportWithReport(JSON.stringify(merged.data), "json").skippedUnsupported, 0);
  });
  it("HTMLで短縮位置に絵文字があっても文字を壊さない", () => {
    const title = "a".repeat(199) + "😀末尾";
    const report = parseImportWithReport(`<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><A HREF="https://example.com/">${title}</A></DL>`, "html");
    assert.equal(report.data.bookmarks[0].title, "a".repeat(199));
    assert.equal(report.data.bookmarks[0].memo, `元のサイト名：${title}`);
  });
  it("不正JSON、危険なHTML内URL、形式違い、サイズ超過を拒否し元データを保護", () => {
    const current = fixture(); const snapshot = JSON.stringify(current);
    for (const source of ["{", '{"version":999}', JSON.stringify({ ...current, bookmarks: [{ ...current.bookmarks[0], url: "javascript:alert(1)" }] })]) assert.throws(() => parseImport(source, "json"));
    assert.throws(() => parseImport('<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><A HREF="javascript:alert(1)">X</A></DL>', "html"));
    assert.throws(() => parseImport("<h1>hello</h1>", "html"));
    assert.throws(() => parseImport(" ".repeat(MAX_FILE_SIZE + 1), "json"));
    assert.equal(JSON.stringify(current), snapshot);
  });
  it("カテゴリ削除後もサイトを未分類で保持", () => {
    const current = fixture(); const next = deleteCategory(current, current.categories[0].id);
    assert.equal(next.categories.length, 0); assert.equal(next.bookmarks.length, 1); assert.equal(next.bookmarks[0].categoryId, null); assert.equal(current.categories.length, 1);
  });
  it("並び順を連番に直し、移動先がない場合は維持", () => {
    const input = [{ id: "a", order: 2 }, { id: "b", order: 8 }, { id: "c", order: 9 }];
    assert.deepEqual(reorder(input, "c", "a"), [{ id: "c", order: 0 }, { id: "a", order: 1 }, { id: "b", order: 2 }]);
    assert.deepEqual(reorder(input, "invalid", "a"), input);
  });
});

describe("データ移行とUI設定", () => {
  it("v1の保存データを消失なくv2へ移行し、元データを変更しない", () => {
    const current = fixture();
    const original = { version: 1, bookmarks: current.bookmarks.map(({ customIcon, accessCount, lastAccessedAt, ...bookmark }) => { void customIcon; void accessCount; void lastAccessedAt; return bookmark; }), categories: current.categories, settings: { theme: "dark", viewMode: "list", openInNewTab: false, showFavicons: true } };
    const before = JSON.stringify(original);
    const migrated = appDataSchema.parse(original);
    assert.equal(migrated.version, 2); assert.equal(migrated.bookmarks[0].id, current.bookmarks[0].id);
    assert.equal(migrated.bookmarks[0].memo, "メモ"); assert.equal(migrated.bookmarks[0].lastAccessedAt, null); assert.equal(migrated.bookmarks[0].accessCount, 0); assert.equal(migrated.bookmarks[0].customIcon, null);
    assert.equal(migrated.settings.theme, "dark"); assert.equal(migrated.settings.viewMode, "list"); assert.equal(migrated.settings.showFavicons, true);
    assert.equal(migrated.settings.cardSize, "standard"); assert.deepEqual(migrated.settings.collapsedCategoryIds, []);
    assert.equal(JSON.stringify(original), before);
    assert.deepEqual(parseImport(before, "json"), migrated);
  });
  it("移行対象に危険URLが含まれていたら全体を拒否し元データを保護", () => {
    const storage = new MemoryStorage(); const current = fixture();
    const original = JSON.stringify({ ...current, version: 1, bookmarks: [{ ...current.bookmarks[0], url: "data:text/html,evil" }] });
    storage.values.set(STORAGE_KEY, original);
    assert.ok(loadData(storage).error); assert.equal(storage.getItem(STORAGE_KEY), original); assert.equal(storage.writes, 0);
  });
  it("カードサイズ、表示件数、外部スクリプトを含む独自画像を検証", () => {
    const data = fixture();
    assert.equal(appDataSchema.safeParse({ ...data, settings: { ...data.settings, recentSitesLimit: 0 } }).success, false);
    assert.equal(appDataSchema.safeParse({ ...data, settings: { ...data.settings, cardSize: "huge" } }).success, false);
    for (const customIcon of ["data:image/svg+xml,<svg onload=alert(1) />", "https://tracker.example/image.png", "data:image/png;base64," + "a".repeat(32768)]) {
      assert.equal(appDataSchema.safeParse({ ...data, bookmarks: [{ ...data.bookmarks[0], customIcon }] }).success, false);
    }
  });
  it("上書きでカテゴリIDを再採番しても折りたたみ設定を保持", () => {
    const incoming = fixture(); incoming.settings.collapsedCategoryIds = [incoming.categories[0].id, "uncategorized"];
    const result = mergeImport(emptyData(), incoming, "replace");
    assert.deepEqual(result.data.settings.collapsedCategoryIds, [result.data.categories[0].id, "uncategorized"]);
  });
});
describe("検索・アクセス記録・カテゴリ移動", () => {
  it("プロトコルを補完し、危険スキームをHTTPSへすり替えない", () => {
    assert.equal(completeUrl(" example.com/docs "), "https://example.com/docs");
    assert.equal(completeUrl("//example.com"), "https://example.com");
    assert.equal(completeUrl("localhost:3000/path"), "https://localhost:3000/path");
    for (const value of ["javascript:alert(1)", "javascript:123", "data:text/html,evil", "file:///etc/passwd", "ftp:123"]) assert.equal(urlSchema.safeParse(completeUrl(value)).success, false);
  });
  it("サイト名、URL、ドメイン、カテゴリ、メモを大文字小文字と空白を無視して検索", () => {
    const data = fixture();
    for (const term of [" EXAMPLE ", "https://", "example.com", "仕事", "メモ"]) assert.equal(searchBookmarks(data.bookmarks, data.categories, term).length, 1);
    assert.equal(searchBookmarks(data.bookmarks, data.categories, "見つからない").length, 0);
    assert.equal(searchBookmarks(data.bookmarks, data.categories, " ").length, 1);
  });
  it("同一サイトの最終日時と回数を更新し、履歴は重複しない", () => {
    const original = fixture();
    const first = recordAccess(original, original.bookmarks[0].id, "2026-02-01T00:00:00.000Z");
    const second = recordAccess(first, original.bookmarks[0].id, "2026-02-02T00:00:00.000Z");
    assert.equal(second.bookmarks[0].accessCount, 2); assert.equal(second.bookmarks[0].lastAccessedAt, "2026-02-02T00:00:00.000Z");
    assert.equal(recentSites(second.bookmarks, 6).length, 1); assert.equal(original.bookmarks[0].accessCount, 0);
    second.settings.trackAccessHistory = false; assert.equal(recordAccess(second, second.bookmarks[0].id), second);
  });
  it("最近は日時順、よく使うサイトは回数順・同数なら日時順で件数制限", () => {
    const item = fixture().bookmarks[0];
    const bookmarks = [
      { ...item, id: crypto.randomUUID(), accessCount: 3, lastAccessedAt: "2026-02-01T00:00:00.000Z" },
      { ...item, id: crypto.randomUUID(), accessCount: 3, lastAccessedAt: "2026-02-02T00:00:00.000Z" },
      { ...item, id: crypto.randomUUID(), accessCount: 5, lastAccessedAt: "2026-01-01T00:00:00.000Z" },
      { ...item, id: crypto.randomUUID(), accessCount: 0, lastAccessedAt: null },
    ];
    assert.deepEqual(recentSites(bookmarks, 2).map((b) => b.id), [bookmarks[1].id, bookmarks[0].id]);
    assert.deepEqual(frequentSites(bookmarks, 3).map((b) => b.id), [bookmarks[2].id, bookmarks[1].id, bookmarks[0].id]);
  });
  it("カテゴリ間移動、未分類への移動、不正な移動先の拒否", () => {
    const data = fixture(); const id = data.bookmarks[0].id;
    assert.equal(moveBookmark(data, id, null).bookmarks[0].categoryId, null);
    const moved = moveBookmark(moveBookmark(data, id, null), id, data.categories[0].id);
    assert.equal(moved.bookmarks[0].categoryId, data.categories[0].id);
    assert.equal(moveBookmark(data, id, "missing"), data);
  });
  it("削除取り消しはサイトを復元し、カテゴリ削除後は未分類へ戻す", () => {
    const data = fixture(); const bookmark = data.bookmarks[0]; const removed = { ...data, bookmarks: [] };
    assert.deepEqual(restoreBookmark(removed, bookmark), data);
    assert.equal(restoreBookmark({ ...removed, categories: [] }, bookmark).bookmarks[0].categoryId, null);
    assert.equal(restoreBookmark(data, bookmark), data);
  });
  it("ファビコン候補は登録先オリジン内だけで生成", () => {
    assert.deepEqual(faviconCandidates("https://example.com/private/page?token=secret", { enabled: true, useGoogle: false }), ["https://example.com/favicon.ico"]);
  });
  it("1000件でも検索・履歴の件数と順番を保つ", () => {
    const data = fixture(); const item = data.bookmarks[0];
    const many = Array.from({ length: 1000 }, (_, index) => ({ ...item, id: crypto.randomUUID(), title: `サイト${index}`, accessCount: index, lastAccessedAt: "2026-02-01T00:00:00.000Z" }));
    assert.equal(searchBookmarks(many, data.categories, "サイト99").length, 11);
    assert.equal(frequentSites(many, 6)[0].accessCount, 999);
  });
});

describe("ファビコンの候補とプライバシー", () => {
  it("指定された公開サイトで同じ順序の候補を生成", () => {
    for (const host of ["github.com", "chatgpt.com", "aws.amazon.com", "www.cloudflare.com", "www.youtube.com", "www.google.com", "blog.example.org"]) {
      assert.deepEqual(faviconCandidates(`https://${host}/private/path?token=secret#fragment`, { enabled: true, useGoogle: true }), [`https://${host}/favicon.ico`, `https://www.google.com/s2/favicons?domain=${host}&sz=64`]);
    }
  });
  it("Googleが無効なら直接取得だけ、外部取得が無効なら候補を生成しない", () => {
    assert.deepEqual(faviconCandidates("https://github.com/", { enabled: true, useGoogle: false }), ["https://github.com/favicon.ico"]);
    assert.deepEqual(faviconCandidates("https://github.com/", { enabled: false, useGoogle: true }), []);
  });
  it("Googleへパス・クエリ・フラグメント・ポートを送らない", () => {
    const result = faviconCandidates("https://public.example.org:8443/secret-path?private_token=123#secret", { enabled: true, useGoogle: true });
    const google = new URL(result[1]);
    assert.equal(google.searchParams.get("domain"), "public.example.org");
    assert.deepEqual([...google.searchParams.keys()], ["domain", "sz"]);
    assert.equal(result.join().includes("private_token"), false);
    assert.equal(result[1].includes("8443"), false);
    assert.deepEqual(faviconCandidates("https://user:password@public.example.org/", { enabled: true, useGoogle: true }), []);
  });
  it("内部名・ローカル・IPv4・IPv6をGoogleへ送らない", () => {
    for (const host of ["localhost", "sub.localhost", "printer", "nas.local", "office.internal", "wiki.intranet", "server.lan", "machine.home.arpa", "service.corp", "node.ts.net", "internal.company.com", "127.0.0.1", "10.0.0.1", "172.16.1.2", "192.168.0.1", "169.254.169.254", "100.64.0.1", "8.8.8.8", "[::1]", "[fc00::1]", "[fe80::1]"]) {
      assert.equal(canSendHostnameToGoogle(host), false, host);
      const candidates = faviconCandidates(`http://${host}/`, { enabled: true, useGoogle: true });
      assert.equal(candidates.some((url) => url.startsWith("https://www.google.com/s2/")), false, host);
    }
    for (const raw of ["http://2130706433/", "http://0x7f000001/", "http://127.1/"]) assert.equal(faviconCandidates(raw, { enabled: true, useGoogle: true }).length, 1);
  });
  it("HTTPS配信ではHTTP画像を生成せず、HTTP配信なら元のプロトコルを利用", () => {
    assert.deepEqual(faviconCandidates("http://public.example.org/a", { enabled: true, useGoogle: false, pageProtocol: "https:" }), ["https://public.example.org/favicon.ico"]);
    assert.deepEqual(faviconCandidates("http://localhost:3000/a", { enabled: true, useGoogle: true, pageProtocol: "http:" }), ["http://localhost:3000/favicon.ico"]);
  });
  it("不正な登録URLからは画像候補を生成しない", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,x", "file:///tmp/test", "ftp://example.com", "bad", "https://"]) assert.deepEqual(faviconCandidates(url, { enabled: true, useGoogle: true }), []);
  });
  it("同一オリジンの異なるページで同じ候補を再利用し、末尾ドットも正規化", () => {
    const options = { enabled: true, useGoogle: true };
    assert.deepEqual(faviconCandidates("https://GITHUB.COM./a?secret=1", options), faviconCandidates("https://github.com/b", options));
  });
  it("失敗URLをページ内で記憶し、画像本体やカスタム画像はキャッシュしない", () => {
    const url = "https://missing-favicon.example.org/favicon.ico";
    assert.equal(faviconHasFailed(url), false); markFaviconFailed(url); assert.equal(faviconHasFailed(url), true);
    const dataUrl = "data:image/png;base64,aGVsbG8=";
    markFaviconFailed(dataUrl); assert.equal(faviconHasFailed(dataUrl), false);
  });
  it("新規利用では自動取得を有効、Googleは無効。既存設定と旧JSONの選択を維持", () => {
    assert.equal(emptyData().settings.showFavicons, true);
    assert.equal(emptyData().settings.useGoogleFavicons, false);
    const original = fixture();
    const { useGoogleFavicons: omitted, ...settings } = original.settings; void omitted;
    const old = JSON.stringify({ ...original, version: 1, settings: { ...settings, showFavicons: false } });
    const imported = parseImport(old, "json");
    assert.equal(imported.settings.showFavicons, false); assert.equal(imported.settings.useGoogleFavicons, false);
    const enabled = { ...original, settings: { ...original.settings, useGoogleFavicons: true } };
    assert.equal(parseImport(JSON.stringify(enabled), "json").settings.useGoogleFavicons, true);
  });
});

describe("サイトの一括操作", () => {
  function bulkFixture() {
    const data = fixture();
    const first = data.bookmarks[0];
    data.bookmarks.push(...[1, 2].map((index) => ({ ...first, id: crypto.randomUUID(), title: `サイト${index}`, url: `https://example.org/${index}`, order: index, memo: `メモ${index}`, accessCount: index })));
    return data;
  }
  it("選択したサイトだけを削除し、登録情報を保って復元", () => {
    const data = bulkFixture();
    const before = JSON.stringify(data);
    const removed = [data.bookmarks[0], data.bookmarks[2]];
    const result = deleteBookmarks(data, new Set(removed.map((bookmark) => bookmark.id)));
    assert.deepEqual(result.bookmarks, [data.bookmarks[1]]);
    const restored = restoreBookmarks(result, removed);
    assert.deepEqual([...restored.bookmarks].sort((a, b) => a.order - b.order), data.bookmarks);
    assert.deepEqual(restored.categories, data.categories);
    assert.deepEqual(restored.settings, data.settings);
    assert.equal(JSON.stringify(data), before);
    const storage = new MemoryStorage();
    assert.equal(saveData(storage, restored), null);
  });
  it("選択したサイトだけを移動し、未分類にも移せる", () => {
    const data = bulkFixture();
    const ids = new Set([data.bookmarks[0].id, data.bookmarks[2].id]);
    const moved = moveBookmarksToCategory(data, ids, null);
    assert.deepEqual(moved.bookmarks.map((bookmark) => bookmark.categoryId), [null, data.categories[0].id, null]);
    assert.deepEqual(moved.bookmarks[1], data.bookmarks[1]);
    assert.equal(moved.bookmarks[0].memo, data.bookmarks[0].memo);
    assert.equal(moved.bookmarks[2].accessCount, data.bookmarks[2].accessCount);
    assert.deepEqual(moveBookmarksToCategory(moved, ids, data.categories[0].id).bookmarks.map((bookmark) => bookmark.categoryId), data.bookmarks.map((bookmark) => bookmark.categoryId));
    assert.equal(moveBookmarksToCategory(data, ids, "missing"), data);
  });
  it("復元時に新しい登録を残し、重複を避け、削除済みカテゴリは未分類に戻す", () => {
    const data = bulkFixture();
    const removed = data.bookmarks;
    const replacement = { ...removed[0], id: crypto.randomUUID(), title: "再登録したサイト" };
    const current = { ...data, categories: [], bookmarks: [{ ...removed[1], categoryId: null }, { ...replacement, categoryId: null }] };
    const restored = restoreBookmarks(current, [...removed, removed[2]]);
    assert.equal(restored.bookmarks.length, 3);
    assert.deepEqual(restored.bookmarks.slice(0, 2), current.bookmarks);
    assert.equal(restored.bookmarks[2].id, removed[2].id);
    assert.equal(restored.bookmarks[2].categoryId, null);
    assert.equal(restoreBookmarks(restored, removed), restored);
    assert.equal(saveData(new MemoryStorage(), restored), null);
  });
});
