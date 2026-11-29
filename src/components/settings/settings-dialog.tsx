"use client";
import { useState, type ChangeEvent } from "react";
import { Download, FileJson, FileUp, HardDrive, Info, ShieldCheck, Trash2 } from "lucide-react";
import { MAX_FILE_SIZE, emptyData, type AppData, type Settings } from "@/lib/validation/data";
import { downloadText, mergeImport, parseImport } from "@/lib/utils/data";
import { readRawData } from "@/lib/storage";
import { Modal, type Confirmation } from "@/components/ui/modal";

export function SettingsDialog({ data, onSettings, onReplace, onConfirm, onNotice, onClose, onClearUsage }: { data: AppData; onSettings: (settings: Settings) => boolean; onReplace: (data: AppData, recover: boolean) => boolean; onConfirm: (confirmation: Confirmation) => void; onNotice: (message: string) => void; onClose: () => void; onClearUsage: (kind: "recent" | "frequent") => boolean }) {
  const [tab, setTab] = useState<"appearance" | "home" | "sites" | "data">("appearance");
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [imported, setImported] = useState<AppData | null>(null);
  const [filename, setFilename] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setImported(null); setFilename(""); setError("");
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) { setError("ファイルは10MB以内にしてください。"); return; }
    const format = /\.json$/i.test(file.name) ? "json" : /\.html?$/i.test(file.name) ? "html" : null;
    if (!format) { setError("JSONまたはHTMLファイルを選択してください。"); return; }
    setReading(true);
    try { setImported(parseImport(await file.text(), format)); setFilename(file.name); }
    catch (error) { setError(error instanceof Error ? error.message : "ファイルを読み込めませんでした。"); }
    finally { setReading(false); }
  }
  function applyImport(): boolean {
    if (!imported) return false;
    try {
      const result = mergeImport(data, imported, mode);
      if (!onReplace(result.data, mode === "replace")) { setError("保存できませんでした。既存データは変更していません。"); return false; }
      setImported(null); setFilename(""); setError("");
      onNotice(`${result.added}件を取り込みました。重複する${result.skipped}件はスキップしました。`);
      return true;
    } catch { setError("取り込み後のデータが上限を超えているか、不正な形式です。既存データは変更していません。"); return false; }
  }
  const preview = imported ? mergePreview() : null;
  function mergePreview() {
    try { const urls = new Set(mode === "append" ? data.bookmarks.map((b) => b.url) : []); let skipped = 0; for (const bookmark of imported!.bookmarks) { if (urls.has(bookmark.url)) skipped++; else urls.add(bookmark.url); } return { added: imported!.bookmarks.length - skipped, skipped }; }
    catch { return null; }
  }
  function exportRaw() {
    try { const raw = readRawData(window.localStorage); if (raw === null) { setError("保存領域に元データはありません。"); return; } downloadText(raw, "linkboard-original-data.json"); }
    catch { setError("元データを取得できませんでした。"); }
  }
  return <Modal title="設定・データ管理" onClose={onClose} wide><div className="modal-body settings-body">
    <nav className="settings-tabs" aria-label="設定の分類">{([{ id: "appearance", label: "外観" }, { id: "home", label: "ホーム画面" }, { id: "sites", label: "サイトの動作" }, { id: "data", label: "データ管理" }] as const).map((item) => <button key={item.id} aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>{item.label}</button>)}</nav>
    {tab === "appearance" && <section className="settings-section"><h3>外観</h3><div className="setting-line"><label htmlFor="theme">テーマ</label><select id="theme" value={data.settings.theme} onChange={(event) => onSettings({ ...data.settings, theme: event.target.value as Settings["theme"] })}><option value="system">システムに合わせる</option><option value="light">ライト</option><option value="dark">ダーク</option></select></div><div className="setting-line"><label htmlFor="card-size">カードサイズ</label><select id="card-size" value={data.settings.cardSize} onChange={(event) => onSettings({ ...data.settings, cardSize: event.target.value as Settings["cardSize"] })}><option value="compact">コンパクト</option><option value="standard">標準</option><option value="large">大</option></select></div><div className="setting-line"><label htmlFor="view-mode">表示形式</label><select id="view-mode" value={data.settings.viewMode} onChange={(event) => onSettings({ ...data.settings, viewMode: event.target.value as Settings["viewMode"] })}><option value="grid">グリッド</option><option value="list">リスト</option></select></div><label className="check-line"><input type="checkbox" checked={!data.settings.sidebarCollapsed} onChange={(event) => onSettings({ ...data.settings, sidebarCollapsed: !event.target.checked })} /><span>デスクトップでサイドバーを表示</span></label><p className="setting-help">モバイルではメニューからカテゴリを開けます。</p></section>}
    {tab === "home" && <section className="settings-section"><h3>ホーム画面</h3><label className="check-line"><input type="checkbox" checked={data.settings.showRecentSites} onChange={(event) => onSettings({ ...data.settings, showRecentSites: event.target.checked })} /><span>最近使ったサイトを表示</span></label><div className="setting-line"><label htmlFor="recent-limit">最近使ったサイトの件数</label><input id="recent-limit" className="limit-input" type="number" min={1} max={24} value={data.settings.recentSitesLimit} onChange={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 1 && value <= 24) onSettings({ ...data.settings, recentSitesLimit: value }); }} /></div><label className="check-line"><input type="checkbox" checked={data.settings.showFrequentSites} onChange={(event) => onSettings({ ...data.settings, showFrequentSites: event.target.checked })} /><span>よく使うサイトを表示</span></label><div className="setting-line"><label htmlFor="frequent-limit">よく使うサイトの件数</label><input id="frequent-limit" className="limit-input" type="number" min={1} max={24} value={data.settings.frequentSitesLimit} onChange={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 1 && value <= 24) onSettings({ ...data.settings, frequentSitesLimit: value }); }} /></div><p className="setting-help">各1〜24件。LinkBoardから開いたサイトのみを表示します。データがないセクションは表示しません。</p></section>}
    {tab === "sites" && <section className="settings-section"><h3>サイトの動作</h3><label className="check-line"><input type="checkbox" checked={data.settings.openInNewTab} onChange={(event) => onSettings({ ...data.settings, openInNewTab: event.target.checked })} /><span>サイトを新しいタブで開く</span></label><label className="check-line"><input type="checkbox" checked={data.settings.showFavicons} onChange={(event) => onSettings({ ...data.settings, showFavicons: event.target.checked })} /><span>サイトのファビコンを自動取得する</span></label><p className="setting-help">有効にすると登録先サイトへ直接アイコンを取得し、IPアドレスなどが伝わります。独自の画像アイコンを優先し、取得できない場合は頭文字を表示します。無効にすると外部画像を取得しません。</p><label className="check-line"><input type="checkbox" checked={data.settings.useGoogleFavicons} disabled={!data.settings.showFavicons} onChange={(event) => onSettings({ ...data.settings, useGoogleFavicons: event.target.checked })} /><span>Googleのファビコン取得サービスを利用する</span></label><p className="setting-help">初期状態は無効です。登録先から取得できない場合に、ホスト名だけをGoogleに送信します。URLのパス・クエリ・認証情報は送りません。IPアドレスや内部向けの名前は送信しません。社内専用の独自ドメインを登録する場合は無効にしてください。Googleが汎用アイコンを返す場合や利用できない場合があります。</p><label className="check-line"><input type="checkbox" checked={data.settings.trackAccessHistory} onChange={(event) => onSettings({ ...data.settings, trackAccessHistory: event.target.checked })} /><span>アクセス履歴・回数を記録</span></label><p className="setting-help">LinkBoardから開いた日時と回数だけをこのブラウザに保存します。無効にすると新たな記録を停止します。ブラウザ全体の履歴は取得しません。記録済みデータは「データ管理」から消去できます。</p></section>}
    {tab === "data" && <>
    <section className="settings-section"><h3><HardDrive size={17} />バックアップ</h3><p className="muted text-sm">このブラウザのデータをJSONファイルとして保存します。</p><button className="button" onClick={() => { downloadText(JSON.stringify(data, null, 2), `linkboard-${new Date().toISOString().slice(0, 10)}.json`); onNotice("バックアップを書き出しました。"); }}><Download size={16} />JSONをエクスポート</button></section>
    <section className="settings-section"><h3><FileUp size={17} />データをインポート</h3><p className="muted text-sm">LinkBoardのJSON、またはChromeなどから書き出したブックマークHTMLに対応しています。最大10MB。</p><label className={`button file-picker ${reading ? "is-disabled" : ""}`}><FileJson size={16} />{reading ? "検証しています…" : "ファイルを選択"}<input type="file" accept=".json,.html,.htm" disabled={reading} onChange={readFile} /></label><fieldset className="import-modes"><legend>取り込み方法</legend><label><input type="radio" name="import-mode" checked={mode === "append"} onChange={() => setMode("append")} />既存データに追加</label><label><input type="radio" name="import-mode" checked={mode === "replace"} onChange={() => setMode("replace")} />すべて上書き</label></fieldset><p className="setting-help">同じURLはスキップします。追加時は表示設定を維持し、上書き時はバックアップの設定を復元します。HTMLの階層は「親 / 子」のカテゴリに変換します。</p>{imported && <div className="import-preview"><strong>{filename}</strong><p>{imported.bookmarks.length}件のサイト・{imported.categories.length}件のカテゴリ</p><p>{preview ? `${preview.added}件を追加 / 重複${preview.skipped}件をスキップ` : "データの上限を超えています。"}</p><button className="button primary" disabled={!preview} onClick={() => mode === "replace" ? onConfirm({ title: "すべてのデータを上書きしますか？", message: "現在のサイト・カテゴリ・設定を、選択したファイルの内容に置き換えます。この操作は元に戻せません。必要な場合は先にJSONをエクスポートしてください。", label: "上書きする", onConfirm: applyImport }) : applyImport()}>取り込む</button></div>}{error && <p className="field-error" role="alert">{error}</p>}</section>
    <div className="privacy-note"><ShieldCheck size={20} /><p>データはこのブラウザ内に保存されます。<br />デバイス間の自動同期はありません。ブラウザデータの削除に備え、定期的なバックアップをおすすめします。</p></div>
    <section className="settings-section danger-section"><h3>データの復旧・初期化</h3><p className="muted text-sm">読み込みに失敗した場合は、初期化する前に保存領域の元データを控えてください。</p><div className="button-row"><button className="button" onClick={exportRaw}><Info size={16} />元データを保存</button><button className="button text-danger" onClick={() => onConfirm({ title: "全データを初期化しますか？", message: "すべてのサイト・カテゴリ・設定を削除します。この操作は元に戻せません。必要な場合は先にJSONをエクスポートしてください。", label: "初期化する", onConfirm: () => { if (!onReplace(emptyData(), true)) { setError("初期化できませんでした。保存領域の設定を確認してください。"); return false; } setImported(null); setError(""); onNotice("すべてのデータを初期化しました。"); return true; } })}><Trash2 size={16} />全データを初期化</button></div></section>
    <section className="settings-section"><h3>アクセス記録の初期化</h3><div className="button-row"><button className="button" onClick={() => onConfirm({ title: "最近使ったサイトの履歴を消去しますか？", message: "最終アクセス日時を消去します。登録サイトとアクセス回数は保持します。", label: "履歴を消去", onConfirm: () => { if (!onClearUsage("recent")) { setError("履歴を消去できませんでした。"); return false; } onNotice("アクセス履歴を消去しました。"); return true; } })}>アクセス履歴を消去</button><button className="button" onClick={() => onConfirm({ title: "アクセス回数をリセットしますか？", message: "すべてのサイトのアクセス回数をゼロにします。登録サイトと最終アクセス日時は保持します。", label: "回数をリセット", onConfirm: () => { if (!onClearUsage("frequent")) { setError("アクセス回数をリセットできませんでした。"); return false; } onNotice("アクセス回数をリセットしました。"); return true; } })}>アクセス回数をリセット</button></div></section>
    </>}
  </div><div className="modal-footer"><button className="button" onClick={onClose}>閉じる</button></div></Modal>;
}
