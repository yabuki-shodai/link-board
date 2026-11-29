"use client";
import { useRef, useState, type ChangeEvent } from "react";
import { Check, ChevronLeft, ChevronRight, FileUp } from "lucide-react";
import { MAX_FILE_SIZE, type AppData } from "@/lib/validation/data";
import { mergeImport, parseImportWithReport } from "@/lib/utils/data";
import { Modal, type Confirmation } from "@/components/ui/modal";

const steps = ["ブックマークを準備する", "ファイルを選ぶ", "内容を確認して取り込む"];
const browserGuides = {
  chrome: { name: "Chrome", steps: ["右上の「︙」から「ブックマークとリスト」→「ブックマーク マネージャ」を開きます。", "ブックマーク マネージャ内の「︙」から「ブックマークをエクスポート」を選びます。", "HTMLファイルをパソコンに保存します。"] },
  edge: { name: "Edge", steps: ["メニューから「お気に入り」を開きます。", "お気に入りの「…」から「お気に入りのエクスポート」を選びます。", "HTMLファイルをパソコンに保存します。"] },
  firefox: { name: "Firefox", steps: ["「ブックマーク」→「ブックマークを管理」を開きます。", "「インポートとバックアップ」からHTMLへのエクスポートを選びます。", "HTMLファイルをパソコンに保存します。"] },
};

export function ImportDialog({ data, onReplace, onConfirm, onNotice, onClose }: { data: AppData; onReplace: (data: AppData, recover: boolean) => boolean; onConfirm: (confirmation: Confirmation) => void; onNotice: (message: string) => void; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [browser, setBrowser] = useState<keyof typeof browserGuides>("chrome");
  const headingRef = useRef<HTMLHeadingElement>(null);
  function goToStep(next: number) {
    setStep(next);
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [result, setResult] = useState("");
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [uncategorized, setUncategorized] = useState(false);
  const [imported, setImported] = useState<AppData | null>(null);
  const [adjustments, setAdjustments] = useState({ skippedUnsupported: 0, shortenedTitles: 0 });
  const [filename, setFilename] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setImported(null); setFilename(""); setError(""); setResult("");
    setAdjustments({ skippedUnsupported: 0, shortenedTitles: 0 });
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) { setError("ファイルは10MB以内にしてください。"); return; }
    const format = /\.json$/i.test(file.name) ? "json" : /\.html?$/i.test(file.name) ? "html" : null;
    if (!format) { setError("JSONまたはHTMLファイルを選択してください。"); return; }
    setReading(true);
    try {
      const report = parseImportWithReport(await file.text(), format);
      setImported(report.data);
      setAdjustments({ skippedUnsupported: report.skippedUnsupported, shortenedTitles: report.shortenedTitles });
      setFilename(file.name);
    }
    catch (error) { setError(error instanceof Error ? error.message : "ファイルを読み込めませんでした。"); }
    finally { setReading(false); }
  }
  function applyImport(): boolean {
    if (!imported) return false;
    try {
      const result = mergeImport(data, imported, mode, { uncategorized });
      if (!onReplace(result.data, mode === "replace")) { setError("保存できませんでした。既存データは変更していません。"); return false; }
      setImported(null); setFilename(""); setError("");
      const message = `${result.added}件を取り込みました。重複する${result.skipped}件はスキップしました。`;
      setResult(message);
      onNotice(message);
      return true;
    } catch { setError("取り込み後のデータが上限を超えているか、不正な形式です。既存データは変更していません。"); return false; }
  }
  const preview = imported ? mergePreview() : null;
  function mergePreview() {
    try {
      const { added, skipped } = mergeImport(data, imported!, mode, { uncategorized });
      return { added, skipped };
    } catch { return null; }
  }
  const adjustmentNotice = <>
    {adjustments.skippedUnsupported > 0 && <p>未対応のURL {adjustments.skippedUnsupported}件は取り込みません。</p>}
    {adjustments.shortenedTitles > 0 && <p>長いサイト名 {adjustments.shortenedTitles}件を200文字以内に短縮し、元の名前をメモに残します。</p>}
  </>;
  return <Modal title="ブックマークをインポート" onClose={onClose} wide className="import-modal">
    <div className="modal-body import-wizard">
      <div className="import-progress">
        <div className="import-dots" aria-hidden="true">{steps.map((label, index) => <span key={label} className={result || index === step ? "active" : ""} />)}</div>
        <p aria-live="polite" aria-label={result ? "取り込み完了" : `全3ステップの${step + 1}番目`}>{result ? "完了" : `${step + 1} / ${steps.length}`}</p>
      </div>
      <section className="import-slide" aria-labelledby="import-step-title">
        <h3 id="import-step-title" ref={headingRef} tabIndex={-1}>{result ? "取り込みが完了しました" : steps[step]}</h3>
        {!result && step === 0 && <>
          <p className="muted text-sm">まずは、お使いのブラウザからブックマークを保存しましょう。</p>
          <div className="import-browsers" role="group" aria-label="取り込み元のブラウザ">{(Object.keys(browserGuides) as (keyof typeof browserGuides)[]).map((id) => <button key={id} className="button" aria-pressed={browser === id} onClick={() => setBrowser(id)}>{browserGuides[id].name}</button>)}</div>
          <ol className="import-instructions">{browserGuides[browser].steps.map((instruction) => <li key={instruction}>{instruction}</li>)}</ol>
          <p className="setting-help">すでにファイルがある方は、そのまま次へ進めます。</p>
          <button className="text-button import-skip" onClick={() => goToStep(1)}>ファイルをお持ちの方はこちら<ChevronRight size={16} /></button>
        </>}
        {!result && step === 1 && <>
          <p id="import-file-help" className="muted text-sm">先ほど保存したファイルを選びましょう。LinkBoardのバックアップも使えます。</p>
          <label className={`button file-picker ${reading ? "is-disabled" : ""}`}><FileUp size={17} />{reading ? "ファイルを確認しています…" : imported ? "別のファイルを選択" : "ファイルを選択"}<input type="file" aria-label="インポートするファイルを選択" aria-describedby="import-file-help" accept=".json,.html,.htm" disabled={reading} onChange={readFile} /></label>
          <p className="setting-help">HTML・JSON形式 / 10MBまで</p>
          {reading && <p className="setting-help" role="status">ファイルを読み込んでいます。しばらくお待ちください。</p>}
          {imported && <div className="import-preview" role="status"><strong>{filename}</strong><p>{imported.bookmarks.length}件のサイト・{imported.categories.length}件のカテゴリ</p><p>このファイルを取り込めます。</p>{adjustmentNotice}</div>}
        </>}
        {!result && step === 2 && imported && <>
          <p className="muted text-sm">取り込む内容はこちらです。よければ、下のボタンで追加しましょう。</p>
          <div className="import-preview"><strong>{filename}</strong><p>{imported.bookmarks.length}件のサイト・{uncategorized ? 0 : imported.categories.length}件のカテゴリ</p><p>{preview ? `${preview.added}件を追加 / 重複${preview.skipped}件をスキップ` : "データの上限を超えています。別のファイルや取り込み方法を選んでください。"}</p>{adjustmentNotice}</div>
          <fieldset className="import-modes"><legend>取り込み方法</legend><label><input type="radio" name="import-mode" checked={mode === "append"} onChange={() => setMode("append")} />既存データに追加</label><label><input type="radio" name="import-mode" checked={mode === "replace"} onChange={() => setMode("replace")} />すべて上書き</label></fieldset>
          <p className="setting-help">{mode === "append" ? "登録済みのサイトと設定を残して追加します。同じURLはスキップします。" : "現在のサイト・カテゴリ・設定を置き換えます。必要な場合は、設定の「データ管理」から先にバックアップを保存してください。"}</p>
          <label className="check-line"><input type="checkbox" checked={uncategorized} onChange={(event) => setUncategorized(event.target.checked)} /><span>すべて未分類で取り込む</span></label>
          <p className="setting-help">{uncategorized ? "元のカテゴリやフォルダは使わず、サイトを未分類に登録します。カテゴリは新しく作りません。" : "サイトが入っている一番下のフォルダ名をカテゴリにします。同じ名前のカテゴリはまとめます。"}</p>
        </>}
        {result && <p className="import-result" role="status"><Check size={20} />{result}</p>}
        {error && <p className="field-error" role="alert">{error}</p>}
      </section>
    </div>
    <div className="modal-footer import-navigation">
      {result ? <button className="button primary" onClick={onClose}>完了</button> : <>
        <button className="button" disabled={reading} onClick={() => step === 0 ? onClose() : goToStep(step - 1)}>{step === 0 ? "キャンセル" : <><ChevronLeft size={16} />戻る</>}</button>
        {step < 2 ? <button className="button primary" disabled={reading || step === 1 && !imported} onClick={() => goToStep(step + 1)}>{step === 0 ? "ファイルを選ぶ" : "内容を確認する"}<ChevronRight size={16} /></button> : <button className="button primary" disabled={!preview} onClick={() => mode === "replace" ? onConfirm({ title: "すべてのデータを上書きしますか？", message: "現在のサイト・カテゴリ・設定を、選択したファイルの内容に置き換えます。この操作は元に戻せません。必要な場合は先にJSONをエクスポートしてください。", label: "上書きする", onConfirm: applyImport }) : applyImport()}>取り込む</button>}
      </>}
    </div>
  </Modal>;
}
