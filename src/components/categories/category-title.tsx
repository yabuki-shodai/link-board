"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Trash2, X } from "lucide-react";
import { ActionMenu } from "@/components/ui/action-menu";
import type { Category } from "@/types";

export function CategoryTitle({ category, onSave, onDelete, onMoveUp, onMoveDown }: { category: Category; onSave: (name: string, id: string) => string | null; onDelete: () => void; onMoveUp?: () => void; onMoveDown?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [error, setError] = useState("");
  if (!editing) return <ActionMenu label={`${category.name}のカテゴリ操作`}><button onClick={() => { setName(category.name); setEditing(true); }}><Pencil size={16} />カテゴリ名を変更</button><button disabled={!onMoveUp} onClick={onMoveUp}><ArrowUp size={16} />上へ移動</button><button disabled={!onMoveDown} onClick={onMoveDown}><ArrowDown size={16} />下へ移動</button><div className="menu-divider" /><button className="text-danger" onClick={onDelete}><Trash2 size={16} />カテゴリを削除</button></ActionMenu>;
  return <form className="inline-category-edit" onSubmit={(event) => { event.preventDefault(); const error = onSave(name, category.id); setError(error ?? ""); if (!error) setEditing(false); }} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setEditing(false); setError(""); } }}><input autoFocus aria-label="カテゴリ名" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} aria-invalid={!!error} /><button className="icon-button" aria-label="カテゴリ名を保存"><Check size={17} /></button><button type="button" className="icon-button" aria-label="変更をキャンセル" onClick={() => { setEditing(false); setError(""); }}><X size={17} /></button>{error && <span className="field-error" role="alert">{error}</span>}</form>;
}

export function CategoryActions({ category, categories, onSave, onDelete, onMove }: { category: Category; categories: Category[]; onSave: (name: string, id: string) => string | null; onDelete: () => void; onMove: (active: string, over: string) => void }) {
  const index = categories.findIndex((item) => item.id === category.id);
  return <CategoryTitle category={category} onSave={onSave} onDelete={onDelete} onMoveUp={index > 0 ? () => onMove(category.id, categories[index - 1].id) : undefined} onMoveDown={index < categories.length - 1 ? () => onMove(category.id, categories[index + 1].id) : undefined} />;
}
