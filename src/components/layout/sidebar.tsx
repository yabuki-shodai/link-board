"use client";
import { Folder, FolderOpen, LayoutGrid, Pin, Plus, SlidersHorizontal } from "lucide-react";
import { CategoryDropZone } from "@/components/ui/sortable";
import type { Category } from "@/types";

export function SidebarContent({ categories, counts, total, pinned, filter, onSelect, onManage, ready }: { categories: Category[]; counts: Map<string | null, number>; total: number; pinned: number; filter: string; onSelect: (id: string) => void; onManage: () => void; ready: boolean }) {
  const nav = [{ id: "all", label: "すべてのサイト", icon: LayoutGrid, count: total }, { id: "pinned", label: "ピン留め", icon: Pin, count: pinned }, { id: "uncategorized", label: "未分類", icon: FolderOpen, count: counts.get(null) ?? 0 }];
  return <nav aria-label="ブックマークの分類"><div className="nav-items">{nav.map(({ id, label, icon: Icon, count }) => {
    const button = <button className={`nav-item ${filter === id ? "selected" : ""}`} onClick={() => onSelect(id)} aria-current={filter === id ? "page" : undefined}><Icon size={18} /><span>{label}</span><small className="count-badge">{ready ? count : "–"}</small></button>;
    return id === "uncategorized" ? <CategoryDropZone key={id} id="sidebar-uncategorized" categoryId={null}>{button}</CategoryDropZone> : <div key={id}>{button}</div>;
  })}</div><div className="category-heading"><span className="nav-label">カテゴリ</span><button className="icon-button" aria-label="カテゴリを管理" disabled={!ready} onClick={onManage}><SlidersHorizontal size={16} /></button></div><div className="nav-items category-nav">{categories.map((category) => <CategoryDropZone key={category.id} id={`sidebar-${category.id}`} categoryId={category.id}><div className="sidebar-category"><button className={`nav-item ${filter === category.id ? "selected" : ""}`} onClick={() => onSelect(category.id)} aria-current={filter === category.id ? "page" : undefined}><Folder size={17} /><span>{category.name}</span><small className="count-badge">{counts.get(category.id) ?? 0}</small></button></div></CategoryDropZone>)}</div><button className="add-category" disabled={!ready} onClick={onManage}><Plus size={17} />カテゴリを追加</button></nav>;
}
