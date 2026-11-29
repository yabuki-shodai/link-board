"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Bookmark as BookmarkIcon, Check, CheckSquare, FolderInput, Trash2, ChevronDown, ChevronRight, Clock3, Folder, LayoutGrid, List, Menu, PanelLeftClose, PanelLeftOpen, Pin, Plus, Search, Settings as SettingsIcon, TrendingUp, X } from "lucide-react";
import { SortableContext, rectSortingStrategy } from "@dnd-kit/sortable";
import type { DragEndEvent } from "@dnd-kit/core";
import { useBoard } from "@/hooks/use-board";
import { useMobile } from "@/hooks/use-mobile";
import { BookmarkDialog } from "@/components/bookmarks/bookmark-dialog";
import { BookmarkCard } from "@/components/bookmarks/bookmark-card";
import { CategoryDialog } from "@/components/categories/category-dialog";
import { CategoryActions } from "@/components/categories/category-title";
import { ImportDialog } from "@/components/settings/import-dialog";
import { SettingsDialog } from "@/components/settings/settings-dialog";
import { SidebarContent } from "@/components/layout/sidebar";
import { Modal, ConfirmDialog, type Confirmation } from "@/components/ui/modal";
import { ActionMenu } from "@/components/ui/action-menu";
import { BoardDragContext, CategoryDropZone } from "@/components/ui/sortable";
import { deleteCategory, reorder, sorted } from "@/lib/utils/data";
import { deleteBookmarks, frequentSites, moveBookmark, moveBookmarksToCategory, recentSites, recordAccess, restoreBookmarks, searchBookmarks } from "@/lib/utils/bookmarks";
import { categoryNameSchema } from "@/lib/validation/data";
import type { AppData, Bookmark, BookmarkInput, Category, Settings } from "@/types";

type Section = { id: string; title: string; items: Bookmark[]; kind: "pinned" | "recent" | "frequent" | "category" | "search"; category?: Category; categoryId?: string | null };
type Notice = { message: string; error?: boolean; undo?: Bookmark[]; id: number };
export function LinkBoard() {
  const { data, ready, storageError, commit } = useBoard();
  const mobile = useMobile();
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [bulkIds, setBulkIds] = useState<Set<string>>(() => new Set());
  const [bulkDestination, setBulkDestination] = useState("");
  const selectionButtonRef = useRef<HTMLButtonElement>(null);
  function updateQuery(value: string) { setQuery(value); setBulkIds(new Set()); }
  function endSelection() {
    setSelectionMode(false); setBulkIds(new Set()); setBulkDestination("");
    requestAnimationFrame(() => selectionButtonRef.current?.focus());
  }
  function toggleBookmark(id: string) {
    setBulkIds((previous) => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editor, setEditor] = useState<{ bookmark: Bookmark | null; categoryId: string | null } | null>(null);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const noticeId = useRef(0);
  const categories = useMemo(() => sorted(data.categories), [data.categories]);
  const orderedBookmarks = useMemo(() => sorted(data.bookmarks), [data.bookmarks]);
  const counts = useMemo(() => {
    const result = new Map<string | null, number>();
    for (const bookmark of data.bookmarks) result.set(bookmark.categoryId, (result.get(bookmark.categoryId) ?? 0) + 1);
    return result;
  }, [data.bookmarks]);
  const selectedCategory = categories.find((category) => category.id === filter);
  const activeFilter = ["all", "pinned", "uncategorized"].includes(filter) || selectedCategory ? filter : "all";
  const title = activeFilter === "all" ? "すべてのサイト" : activeFilter === "pinned" ? "ピン留め" : activeFilter === "uncategorized" ? "未分類" : selectedCategory?.name ?? "すべてのサイト";
  const term = query.trim();
  const visible = useMemo(() => searchBookmarks(orderedBookmarks.filter((bookmark) => activeFilter === "all" || (activeFilter === "pinned" ? bookmark.isPinned : activeFilter === "uncategorized" ? bookmark.categoryId === null : bookmark.categoryId === activeFilter)), categories, query), [orderedBookmarks, activeFilter, categories, query]);
  const displaySettings: Settings = selectionMode ? { ...data.settings, viewMode: "list" } : data.settings;
  const bulkBookmarks = visible.filter((bookmark) => bulkIds.has(bookmark.id));
  const allVisibleSelected = visible.length > 0 && bulkBookmarks.length === visible.length;
  const selectedIndex = visible.findIndex((bookmark) => bookmark.id === selectedId);
  const sections: Section[] = [];
  if (selectionMode) sections.push({ id: "selection", title: term ? "検索結果" : title, items: visible, kind: "search" });
  else if (term) sections.push({ id: "search", title: "検索結果", items: visible, kind: "search" });
  else {
    const pinned = visible.filter((bookmark) => bookmark.isPinned);
    if (pinned.length) sections.push({ id: "pins", title: "ピン留め", items: pinned, kind: "pinned" });
    if (activeFilter === "all") {
      const recent = data.settings.showRecentSites ? recentSites(visible, data.settings.recentSitesLimit) : [];
      const frequent = data.settings.showFrequentSites ? frequentSites(visible, data.settings.frequentSitesLimit) : [];
      if (recent.length) sections.push({ id: "recent", title: "最近使ったサイト", items: recent, kind: "recent" });
      if (frequent.length) sections.push({ id: "frequent", title: "よく使うサイト", items: frequent, kind: "frequent" });
      for (const category of [...categories].sort((a, b) => Number(!!counts.get(b.id)) - Number(!!counts.get(a.id)))) sections.push({ id: category.id, title: category.name, items: visible.filter((b) => b.categoryId === category.id), kind: "category", category, categoryId: category.id });
      const uncategorized = visible.filter((b) => b.categoryId === null);
      if (uncategorized.length) sections.push({ id: "uncategorized", title: "未分類", items: uncategorized, kind: "category", categoryId: null });
    } else if (activeFilter !== "pinned") sections.push({ id: selectedCategory?.id ?? "uncategorized", title, items: visible, kind: "category", category: selectedCategory, categoryId: selectedCategory?.id ?? null });
  }
  function notify(message: string, error = false, undo?: Bookmark[]) { setNotice({ message, error, undo, id: ++noticeId.current }); }
  function change(update: AppData | ((previous: AppData) => AppData), recover = false) {
    const success = commit(update, recover);
    if (!success) notify("保存できませんでした。変更は反映されていません。保存領域の設定を確認してください。", true);
    return success;
  }
  function changeSettings(patch: Partial<Settings>) { return change((previous) => ({ ...previous, settings: { ...previous.settings, ...patch } })); }
  function add(categoryId: string | null = selectedCategory?.id ?? null) { setEditor({ bookmark: null, categoryId }); }
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.undo ? 10000 : 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.isComposing || document.querySelector("dialog[open]")) return;
      const element = event.target;
      const typing = element instanceof HTMLElement && (element.matches("input, textarea, select") || element.isContentEditable);
      const command = event.ctrlKey || event.metaKey;
      const firefox = /Firefox\//.test(navigator.userAgent);
      const addShortcut = !typing && (firefox ? event.altKey && event.shiftKey && event.code === "KeyN" : command && event.shiftKey && event.key.toLowerCase() === "k");
      if (addShortcut && ready) { event.preventDefault(); setEditor({ bookmark: null, categoryId: selectedCategory?.id ?? null }); return; }
      if (typing) return;
      if ((event.key === "/" && !command && !event.altKey) || (command && !event.shiftKey && event.key.toLowerCase() === "k")) { event.preventDefault(); searchRef.current?.focus(); }
      if (event.key === "Escape") { if (selectionMode) endSelection(); else { updateQuery(""); setSelectedId(null); } }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [ready, selectedCategory?.id, selectionMode]);
  function select(value: string) { setBulkIds(new Set()); setFilter(value); setSelectedId(null); setSidebarOpen(false); }
  function saveBookmark(input: BookmarkInput, id?: string): string | null {
    if (data.bookmarks.some((bookmark) => bookmark.id !== id && bookmark.url === input.url)) return "このURLはすでに登録されています。検索から既存のサイトを確認してください。";
    const now = new Date().toISOString();
    const success = change((previous) => ({ ...previous, bookmarks: id ? previous.bookmarks.map((bookmark) => bookmark.id === id ? { ...bookmark, ...input, updatedAt: now } : bookmark) : [...previous.bookmarks, { ...input, id: crypto.randomUUID(), isPinned: false, order: Math.max(-1, ...previous.bookmarks.map((b) => b.order)) + 1, lastAccessedAt: null, accessCount: 0, createdAt: now, updatedAt: now }] }));
    if (!success) return "保存できませんでした。ブラウザの保存設定を確認してください。";
    notify(id ? "サイトを更新しました。" : "サイトを追加しました。"); return null;
  }
  function saveCategory(name: string, id?: string): string | null {
    const parsed = categoryNameSchema.safeParse(name);
    if (!parsed.success) return parsed.error.issues[0].message;
    if (categories.some((category) => category.id !== id && category.name.toLocaleLowerCase() === parsed.data.toLocaleLowerCase())) return "同じ名前のカテゴリがあります。";
    if (!change((previous) => ({ ...previous, categories: id ? previous.categories.map((category) => category.id === id ? { ...category, name: parsed.data } : category) : [...previous.categories, { id: crypto.randomUUID(), name: parsed.data, order: Math.max(-1, ...previous.categories.map((c) => c.order)) + 1 }] }))) return "カテゴリを保存できませんでした。";
    notify(id ? "カテゴリ名を変更しました。" : "カテゴリを追加しました。"); return null;
  }
  function removeCategory(category: Category) {
    setConfirmation({ title: "カテゴリを削除しますか？", message: `「${category.name}」を削除します。サイトは未分類へ移動します。`, label: "カテゴリを削除", onConfirm: () => { const success = change((previous) => deleteCategory(previous, category.id)); if (success) notify("カテゴリを削除し、サイトを未分類へ移動しました。"); return success; } });
  }
  function access(bookmark: Bookmark) { if (data.settings.trackAccessHistory) change((previous) => recordAccess(previous, bookmark.id)); }
  function searchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") { event.preventDefault(); updateQuery(""); setSelectedId(null); return; }
    if (selectionMode || !term || !visible.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const index = event.key === "ArrowDown" ? (selectedIndex + 1) % visible.length : (selectedIndex <= 0 ? visible.length - 1 : selectedIndex - 1);
      setSelectedId(visible[index].id);
      document.getElementById(`site-search-${visible[index].id}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault(); const bookmark = visible[selectedIndex < 0 ? 0 : selectedIndex];
      document.getElementById(`site-search-${bookmark.id}`)?.click();
    }
  }
  function moveCategories(active: string, over: string) { if (change((previous) => ({ ...previous, categories: reorder(previous.categories, active, over) }))) notify("カテゴリの順番を変更しました。"); }
  function moveBookmarks(active: string, over: string) { if (change((previous) => ({ ...previous, bookmarks: reorder(previous.bookmarks, active, over) }))) notify("サイトの順番を変更しました。"); }
  function drop(event: DragEndEvent) {
    if (selectionMode) return;
    const source = event.active.data.current;
    const target = event.over?.data.current;
    if (!source || !target || source.bookmarkId === target.bookmarkId) return;
    if (target.kind === "category" || target.kind === "bookmark" && target.group !== "recent" && target.group !== "frequent" && target.categoryId !== source.categoryId) {
      const categoryId = target.categoryId as string | null;
      if (source.categoryId === categoryId) return;
      if (change((previous) => moveBookmark(previous, source.bookmarkId as string, categoryId))) notify("カテゴリを変更しました。");
    } else if (target.kind === "bookmark" && source.group === target.group && !["recent", "frequent"].includes(source.group as string)) moveBookmarks(source.bookmarkId as string, target.bookmarkId as string);
  }
  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); notify("URLをコピーしました。"); }
    catch { notify("コピーできませんでした。クリップボードの権限を確認してください。", true); }
  }
  function remove(bookmark: Bookmark) {
    if (change((previous) => ({ ...previous, bookmarks: previous.bookmarks.filter((b) => b.id !== bookmark.id) }))) notify(`「${bookmark.title}」を削除しました。`, false, [bookmark]);
  }
  function removeSelected() {
    if (!bulkBookmarks.length) return;
    let removed: Bookmark[] = [];
    const ids = new Set(bulkBookmarks.map((bookmark) => bookmark.id));
    if (change((previous) => {
      removed = previous.bookmarks.filter((bookmark) => ids.has(bookmark.id));
      return deleteBookmarks(previous, ids);
    })) {
      setBulkIds(new Set());
      notify(`${removed.length}件のサイトを削除しました。`, false, removed);
    }
  }
  function moveSelected() {
    if (!bulkBookmarks.length || !bulkDestination) return;
    const categoryId = bulkDestination === "uncategorized" ? null : bulkDestination;
    if (categoryId !== null && !data.categories.some((category) => category.id === categoryId)) { notify("移動先のカテゴリを選び直してください。", true); return; }
    const ids = new Set(bulkBookmarks.map((bookmark) => bookmark.id));
    if (change((previous) => moveBookmarksToCategory(previous, ids, categoryId))) {
      setBulkIds(new Set()); setBulkDestination("");
      notify(`${ids.size}件のサイトを「${categoryId === null ? "未分類" : categories.find((category) => category.id === categoryId)?.name}」へ移動しました。`);
    }
  }
  function undoRemoval() {
    if (!notice?.undo) return;
    const removed = notice.undo;
    let restored = 0;
    if (change((previous) => {
      const next = restoreBookmarks(previous, removed);
      restored = next.bookmarks.length - previous.bookmarks.length;
      return next;
    })) notify(restored ? `${restored}件のサイトを元に戻しました。${restored < removed.length ? "すでに登録されているサイトはスキップしました。" : ""}` : "同じサイトがすでに登録されています。");
  }
  const sidebar = <SidebarContent categories={categories} counts={counts} total={data.bookmarks.length} pinned={data.bookmarks.filter((b) => b.isPinned).length} filter={activeFilter} onSelect={select} onManage={() => { setSidebarOpen(false); setCategoryOpen(true); }} ready={ready} />;
  return <BoardDragContext onDrop={drop}><div className={`app-shell size-${data.settings.cardSize} ${data.settings.sidebarCollapsed ? "sidebar-collapsed" : ""} ${selectionMode ? "selection-mode" : ""}`}><a href="#main-content" className="skip-link">メインコンテンツへ</a>
    <header className="app-header"><div className="brand-area"><button className="icon-button sidebar-toggle" aria-label={mobile ? "カテゴリを開く" : data.settings.sidebarCollapsed ? "サイドバーを表示" : "サイドバーを隠す"} aria-expanded={mobile ? sidebarOpen : !data.settings.sidebarCollapsed} aria-controls={mobile ? undefined : "sidebar"} disabled={!ready} onClick={() => mobile ? setSidebarOpen(true) : changeSettings({ sidebarCollapsed: !data.settings.sidebarCollapsed })}>{mobile ? <Menu size={21} /> : data.settings.sidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}</button><span className="brand-mark"><BookmarkIcon size={20} /></span><span className="brand-name">LinkBoard</span></div><div className="header-content"><div className="search-box"><Search size={20} aria-hidden="true" /><input ref={searchRef} aria-label="サイトを検索" aria-describedby="search-help" aria-controls={term ? "search-results" : undefined} placeholder="サイト・カテゴリ・メモを検索" value={query} onChange={(event) => { updateQuery(event.target.value); setSelectedId(null); }} onKeyDown={searchKey} /><span id="search-help" className="sr-only">上下キーで検索結果を選択、Enterで開く、Escapeで検索を解除します。</span><kbd className="search-key" aria-hidden="true">/</kbd>{query && <button className="icon-button clear-search" onClick={() => { updateQuery(""); setSelectedId(null); searchRef.current?.focus(); }} aria-label="検索をクリア"><X size={17} /></button>}</div><div className="header-actions"><button className="button primary add-site" aria-label="サイトを追加" disabled={!ready} onClick={() => add()}><Plus size={18} /><span>サイトを追加</span></button><div className="view-toggle" aria-label="表示形式"><button className={`icon-button ${displaySettings.viewMode === "grid" ? "active" : ""}`} aria-label="グリッド表示" aria-pressed={displaySettings.viewMode === "grid"} disabled={!ready || selectionMode} onClick={() => changeSettings({ viewMode: "grid" })}><LayoutGrid size={18} /></button><button className={`icon-button ${displaySettings.viewMode === "list" ? "active" : ""}`} aria-label="リスト表示" aria-pressed={displaySettings.viewMode === "list"} disabled={!ready || selectionMode} onClick={() => changeSettings({ viewMode: "list" })}><List size={20} /></button></div><button className="icon-button settings-button" aria-label="設定を開く" disabled={!ready} onClick={() => setSettingsOpen(true)}><SettingsIcon size={20} /></button></div></div></header>
    {!mobile && <aside id="sidebar" className="sidebar" aria-label="サイトの分類" inert={data.settings.sidebarCollapsed}>{sidebar}</aside>}
    <main id="main-content" className="main-content" tabIndex={-1}><div className="content-heading"><div><h1>{term ? "サイトを検索" : title}</h1><p className="content-count" role="status" aria-live="polite">{ready ? <><span className="count-badge">{visible.length}件</span>{term ? `検索結果${selectedIndex >= 0 ? `・${selectedIndex + 1}件目 ${visible[selectedIndex].title}を選択中` : ""}` : "サイト"}</> : "読み込んでいます…"}</p></div><button ref={selectionButtonRef} className="button selection-toggle" aria-pressed={selectionMode} disabled={!ready || !selectionMode && visible.length === 0} onClick={() => { if (selectionMode) endSelection(); else { setSelectionMode(true); setBulkIds(new Set()); } }}><CheckSquare size={16} />{selectionMode ? "選択を終了" : "選択"}</button>{(mobile || data.settings.sidebarCollapsed) && <div className="content-actions"><label className="sr-only" htmlFor="category-filter">表示するカテゴリ</label><select id="category-filter" value={activeFilter} onChange={(event) => select(event.target.value)}><option value="all">すべてのサイト</option><option value="pinned">ピン留め</option><option value="uncategorized">未分類</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}（{counts.get(category.id) ?? 0}）</option>)}</select></div>}{selectedCategory && visible.length === 0 && <CategoryActions category={selectedCategory} categories={categories} onSave={saveCategory} onDelete={() => removeCategory(selectedCategory)} onMove={moveCategories} />}</div>
      {selectionMode && <div className="selection-controls"><label className="check-line"><input type="checkbox" checked={allVisibleSelected} disabled={!visible.length} ref={(element) => { if (element) element.indeterminate = bulkBookmarks.length > 0 && !allVisibleSelected; }} onChange={() => setBulkIds(allVisibleSelected ? new Set() : new Set(visible.map((bookmark) => bookmark.id)))} /><span>表示中の{visible.length}件をすべて選択</span></label><p className="setting-help">チェックしたサイトをまとめて削除・移動できます。</p></div>}
      {storageError && <div className="storage-alert" role="alert"><p>{storageError}</p><button className="button" onClick={() => setSettingsOpen(true)}>設定・復旧を開く</button></div>}
      {!ready ? <div className="loading-state" role="status">ライブラリを読み込んでいます…</div> : visible.length === 0 ? <div className="empty-state"><div className="empty-icon">{term ? <Search size={27} /> : activeFilter === "pinned" ? <Pin size={27} /> : <BookmarkIcon size={28} />}</div>{(term || activeFilter !== "all") && <h2>{term ? "一致するサイトがありません" : activeFilter === "pinned" ? "ピン留めされたサイトはありません" : "このカテゴリにサイトはありません"}</h2>}<p>{term ? "サイト名・カテゴリ・メモの言葉を変えて検索してみてください。" : activeFilter === "pinned" ? "サイトの操作メニューから、よく使うサイトをピン留めできます。" : activeFilter === "all" ? "サイトを追加するか、ブラウザのブックマークをインポートしてください。" : "このカテゴリに、よく使うサイトを追加しましょう。"}</p>{term ? <button className="button" onClick={() => { updateQuery(""); searchRef.current?.focus(); }}>検索をクリア</button> : activeFilter === "pinned" ? <button className="button" onClick={() => select("all")}>すべてのサイトを見る</button> : <><button className="button primary" onClick={() => add()}><Plus size={17} />サイトを追加</button>{data.bookmarks.length === 0 && <button className="text-button" onClick={() => setImportOpen(true)}>ブックマークをインポート</button>}</>}</div> : <div className="bookmark-sections" id={term ? "search-results" : undefined}>{sections.map((section) => {
        const collapsed = section.kind === "category" && data.settings.collapsedCategoryIds.includes(section.id);
        const automatic = section.kind === "recent" || section.kind === "frequent" || section.kind === "search";
        const Icon = section.kind === "pinned" ? Pin : section.kind === "recent" ? Clock3 : section.kind === "frequent" ? TrendingUp : Folder;
        const contents = <section className="bookmark-section" aria-label={section.title}><div className="section-heading"><div className="section-title"><h2>{section.kind === "category" ? <button className="section-collapse" aria-expanded={!collapsed} aria-controls={`section-${section.id}`} onClick={() => changeSettings({ collapsedCategoryIds: collapsed ? data.settings.collapsedCategoryIds.filter((id) => id !== section.id) : [...data.settings.collapsedCategoryIds, section.id] })}>{collapsed ? <ChevronRight size={17} /> : <ChevronDown size={17} />}<Folder size={17} /><span>{section.title}</span></button> : <><Icon size={17} /><span>{section.title}</span></>}<small className="count-badge">{section.items.length}</small></h2></div>{section.category ? <CategoryActions category={section.category} categories={categories} onSave={saveCategory} onDelete={() => removeCategory(section.category!)} onMove={moveCategories} /> : section.kind === "category" ? <ActionMenu label="未分類のカテゴリ操作"><button onClick={() => setCategoryOpen(true)}>カテゴリを管理</button></ActionMenu> : null}</div><div id={`section-${section.id}`} hidden={collapsed}><SortableContext items={section.items.map((bookmark) => `${section.id}-${bookmark.id}`)} strategy={rectSortingStrategy}><div className={`bookmark-collection ${displaySettings.viewMode}`}>{section.items.map((bookmark, index) => <BookmarkCard key={bookmark.id} bookmark={bookmark} categories={categories} settings={displaySettings} instanceId={`${section.id}-${bookmark.id}`} group={section.id} selectionMode={selectionMode} checked={bulkIds.has(bookmark.id)} onToggle={() => toggleBookmark(bookmark.id)} sortDisabled={automatic || selectionMode} first={index === 0} last={index === section.items.length - 1} selected={section.kind === "search" && bookmark.id === selectedId} onSelect={() => { if (term) setSelectedId(bookmark.id); }} onOpen={() => access(bookmark)} onEdit={() => setEditor({ bookmark, categoryId: bookmark.categoryId })} onPin={() => { if (change((previous) => ({ ...previous, bookmarks: previous.bookmarks.map((b) => b.id === bookmark.id ? { ...b, isPinned: !b.isPinned, updatedAt: new Date().toISOString() } : b) }))) notify(bookmark.isPinned ? "ピン留めを解除しました。" : "ピン留めしました。"); }} onCategory={(categoryId) => { if (change((previous) => moveBookmark(previous, bookmark.id, categoryId))) notify("カテゴリを変更しました。"); }} onCopy={() => copy(bookmark.url)} onDelete={() => remove(bookmark)} onStep={(direction) => { const other = section.items[index + direction]; if (other) moveBookmarks(bookmark.id, other.id); }} />)}{section.kind === "category" && <button className="add-site-card" onClick={() => add(section.categoryId ?? null)} aria-label={`${section.title}にサイトを追加`}><Plus size={20} /><span>サイトを追加</span></button>}</div></SortableContext></div></section>;
        return section.kind === "category" ? <CategoryDropZone key={section.id} id={`section-drop-${section.id}`} categoryId={section.categoryId ?? null}>{contents}</CategoryDropZone> : <div key={section.id}>{contents}</div>;
      })}</div>}
    </main>
    {selectionMode && <div className="bulk-actions" role="region" aria-label="選択したサイトの操作"><p role="status" aria-live="polite"><span className="count-badge">{bulkBookmarks.length}件</span>を選択中</p><div className="bulk-action-buttons"><label className="sr-only" htmlFor="bulk-category">選択したサイトの移動先</label><select id="bulk-category" value={bulkDestination} disabled={!bulkBookmarks.length} onChange={(event) => setBulkDestination(event.target.value)}><option value="">移動先を選ぶ</option><option value="uncategorized">未分類</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select><button className="button" disabled={!bulkBookmarks.length || !bulkDestination} onClick={moveSelected}><FolderInput size={16} />移動</button><button className="button text-danger" disabled={!bulkBookmarks.length} onClick={removeSelected}><Trash2 size={16} />削除</button></div></div>}

    {mobile && sidebarOpen && <Modal title="サイトの分類" className="drawer" onClose={() => setSidebarOpen(false)}><div className="drawer-content">{sidebar}</div></Modal>}
    {editor && <BookmarkDialog bookmark={editor.bookmark} categories={categories} initialCategory={editor.categoryId} onSave={saveBookmark} onClose={() => setEditor(null)} />}
    {categoryOpen && <CategoryDialog categories={categories} counts={counts} onClose={() => setCategoryOpen(false)} onMove={moveCategories} onSave={(name, id) => saveCategory(name, id) === null} onDelete={removeCategory} />}
    {settingsOpen && <SettingsDialog onImport={() => { setSettingsOpen(false); setImportOpen(true); }} data={data} onSettings={(settings) => changeSettings(settings)} onReplace={(incoming, recover) => { const success = change(incoming, recover); if (success) { setFilter("all"); updateQuery(""); } return success; }} onClearUsage={(kind) => change((previous) => ({ ...previous, bookmarks: previous.bookmarks.map((b) => kind === "recent" ? { ...b, lastAccessedAt: null } : { ...b, accessCount: 0 }) }))} onConfirm={setConfirmation} onNotice={notify} onClose={() => setSettingsOpen(false)} />}
    {importOpen && <ImportDialog data={data} onReplace={(incoming, recover) => { const success = change(incoming, recover); if (success) { setFilter("all"); updateQuery(""); } return success; }} onConfirm={setConfirmation} onNotice={notify} onClose={() => setImportOpen(false)} />}
    {confirmation && <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />}
    {notice && <div key={notice.id} className={`toast ${notice.error ? "toast-error" : ""}`} role={notice.error ? "alert" : "status"}><Check size={17} /><span>{notice.message}</span>{notice.undo && <button className="text-button undo-button" onClick={undoRemoval}>元に戻す</button>}<button className="icon-button" aria-label="通知を閉じる" onClick={() => setNotice(null)}><X size={16} /></button></div>}
  </div></BoardDragContext>;
}
