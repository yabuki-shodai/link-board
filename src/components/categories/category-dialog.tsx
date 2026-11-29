"use client";
import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { categoryNameSchema, type Category } from "@/lib/validation/data";
import { Modal } from "@/components/ui/modal";
import { SortableGroup, SortableItem } from "@/components/ui/sortable";

export function CategoryDialog({ categories, counts, onSave, onDelete, onMove, onClose }: { categories: Category[]; counts: Map<string | null, number>; onSave: (name: string, id?: string) => boolean; onDelete: (category: Category) => void; onMove: (active: string, over: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");
  function save(value: string, id?: string) {
    const parsed = categoryNameSchema.safeParse(value);
    if (!parsed.success) { setError(parsed.error.issues[0].message); return false; }
    if (categories.some((c) => c.id !== id && c.name.toLocaleLowerCase() === parsed.data.toLocaleLowerCase())) { setError("同じ名前のカテゴリがすでにあります。"); return false; }
    if (!onSave(parsed.data, id)) { setError("保存できませんでした。画面のエラーを確認してください。"); return false; }
    setError(""); return true;
  }
  function add(event: FormEvent) { event.preventDefault(); if (save(name)) setName(""); }
  return <Modal title="カテゴリを管理" onClose={onClose}><div className="modal-body"><p className="muted text-sm">用途に合わせて整理できます。ドラッグや矢印で順番を変更できます。</p><form onSubmit={add} className="inline-form"><label className="sr-only" htmlFor="new-category">新しいカテゴリ名</label><input id="new-category" placeholder="新しいカテゴリ名" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} aria-describedby={error ? "category-error" : undefined} /><button className="button primary" type="submit"><Plus size={16} />追加</button></form>{error && <p className="field-error" id="category-error" role="alert">{error}</p>}
    <SortableGroup ids={categories.map((c) => c.id)} onMove={onMove} label="カテゴリ"><div className="category-manager">{categories.map((category, index) => <SortableItem key={category.id} id={category.id} label={category.name} className="category-row">{editing === category.id ? <form className="category-edit" onSubmit={(event) => { event.preventDefault(); if (save(editName, category.id)) setEditing(null); }}><input autoFocus aria-label="変更後のカテゴリ名" value={editName} maxLength={80} onChange={(e) => setEditName(e.target.value)} /><button className="icon-button" aria-label="名前の変更を保存"><Check size={17} /></button><button type="button" className="icon-button" onClick={() => { setEditing(null); setError(""); }} aria-label="名前の変更をキャンセル"><X size={17} /></button></form> : <><span className="category-row-name">{category.name}<small className="count-badge">{counts.get(category.id) ?? 0}件</small></span><button className="icon-button" disabled={index === 0} onClick={() => onMove(category.id, categories[index - 1].id)} aria-label={`${category.name}を上へ`}><ArrowUp size={16} /></button><button className="icon-button" disabled={index === categories.length - 1} onClick={() => onMove(category.id, categories[index + 1].id)} aria-label={`${category.name}を下へ`}><ArrowDown size={16} /></button><button className="icon-button" onClick={() => { setEditing(category.id); setEditName(category.name); setError(""); }} aria-label={`${category.name}の名前を変更`}><Pencil size={16} /></button><button className="icon-button text-danger" onClick={() => onDelete(category)} aria-label={`${category.name}を削除`}><Trash2 size={16} /></button></>}</SortableItem>)}</div></SortableGroup>
    {categories.length === 0 && <p className="small-empty">カテゴリはまだありません。</p>}</div><div className="modal-footer"><button className="button" onClick={onClose}>閉じる</button></div></Modal>;
}
