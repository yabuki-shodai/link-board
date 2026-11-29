"use client";
import { useId, useRef, useState, type FormEvent } from "react";
import { bookmarkInputSchema, urlSchema, type Bookmark, type BookmarkInput, type Category } from "@/lib/validation/data";
import { completeUrl } from "@/lib/utils/bookmarks";
import { resizeIcon } from "@/lib/utils/icon";
import { SiteIcon } from "./site-icon";
import { ImagePlus, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";

export function BookmarkDialog({ bookmark, categories, initialCategory, onSave, onClose }: { bookmark: Bookmark | null; categories: Category[]; initialCategory: string | null; onSave: (input: BookmarkInput, id?: string) => string | null; onClose: () => void }) {
  const prefix = useId();
  const [title, setTitle] = useState(bookmark?.title ?? "");
  const [url, setUrl] = useState(bookmark?.url ?? "");
  const [categoryId, setCategoryId] = useState(bookmark?.categoryId ?? initialCategory ?? "");
  const [memo, setMemo] = useState(bookmark?.memo ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [suggested, setSuggested] = useState("");
  const [customIcon, setCustomIcon] = useState(bookmark?.customIcon ?? null);
  const [processing, setProcessing] = useState(false);
  const titleEdited = useRef(!!bookmark);
  const [iconError, setIconError] = useState("");
  function suggest(value: string) {
    const parsed = urlSchema.safeParse(completeUrl(value));
    if (parsed.success) {
      const hostname = new URL(parsed.data).hostname.replace(/^www\./, "");
      if (!titleEdited.current || !title || title === suggested) setTitle(hostname);
      setSuggested(hostname);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const completed = completeUrl(url);
    const parsedUrl = urlSchema.safeParse(completed);
    const parsed = bookmarkInputSchema.safeParse({ title: title.trim() || (parsedUrl.success ? new URL(parsedUrl.data).hostname.replace(/^www\./, "") : ""), url: completed, categoryId: categoryId || null, memo, customIcon });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]))); return;
    }
    const error = onSave(parsed.data, bookmark?.id);
    if (error) setErrors({ form: error }); else onClose();
  }
  return <Modal title={bookmark ? "サイトを編集" : "サイトを追加"} onClose={onClose}><form onSubmit={submit} noValidate><div className="modal-body form-stack">
    <p className="muted text-sm">URLを貼り付けて、Enterで追加できます。</p>
    <label htmlFor={`${prefix}-url`}>URL <span className="required">必須</span></label><input autoFocus data-initial-focus id={`${prefix}-url`} type="url" inputMode="url" placeholder="https://example.com" value={url} onChange={(e) => { setUrl(e.target.value); suggest(e.target.value); }} onBlur={() => { const completed = completeUrl(url); setUrl(completed); suggest(completed); }} maxLength={4096} aria-invalid={!!errors.url} aria-describedby={errors.url ? `${prefix}-url-error` : undefined} />{errors.url && <p id={`${prefix}-url-error`} className="field-error">{errors.url}</p>}
    <label htmlFor={`${prefix}-title`}>サイト名 <span className="required">必須</span></label><input id={`${prefix}-title`} placeholder="サイト名を入力" value={title} onChange={(e) => { titleEdited.current = true; setTitle(e.target.value); }} maxLength={200} aria-invalid={!!errors.title} aria-describedby={errors.title ? `${prefix}-title-error` : undefined} />{errors.title && <p id={`${prefix}-title-error`} className="field-error">{errors.title}</p>}
    <label htmlFor={`${prefix}-category`}>カテゴリ</label><select id={`${prefix}-category`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">未分類</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
    <label htmlFor={`${prefix}-memo`}>メモ <span className="optional">任意</span></label><textarea id={`${prefix}-memo`} placeholder="用途や覚えておきたいこと" rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={2000} aria-invalid={!!errors.memo} aria-describedby={errors.memo ? `${prefix}-memo-error` : undefined} />{errors.memo && <p id={`${prefix}-memo-error`} className="field-error">{errors.memo}</p>}
    <details className="icon-options"><summary>サイトアイコンを変更</summary><div className="icon-upload-row"><SiteIcon bookmark={{ title: title || "?", url: "https://example.invalid", customIcon }} enabled={false} /><label className="button file-picker"><ImagePlus size={16} />{processing ? "変換中…" : "画像を選択"}<input aria-label="サイトアイコンの画像を選択" type="file" accept="image/png,image/jpeg,image/webp" disabled={processing} onChange={async (event) => {
      const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
      setProcessing(true); setIconError("");
      try { setCustomIcon(await resizeIcon(file)); } catch (error) { setIconError(error instanceof Error ? error.message : "画像を読み込めませんでした。"); } finally { setProcessing(false); }
    }} /></label>{customIcon && <button type="button" className="icon-button" aria-label="カスタムアイコンを削除" onClick={() => setCustomIcon(null)}><X size={18} /></button>}</div><p className="setting-help">PNG・JPEG・WebP、2MB以内。64×64pxに縮小し、このブラウザに保存します。</p>{iconError && <p role="alert" className="field-error">{iconError}</p>}</details>
    {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
  </div><div className="modal-footer"><button type="button" className="button" onClick={onClose}>キャンセル</button><button type="submit" className="button primary" disabled={processing}>{bookmark ? "変更を保存" : "追加する"}</button></div></form></Modal>;
}
