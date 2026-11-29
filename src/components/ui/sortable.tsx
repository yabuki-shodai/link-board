"use client";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, pointerWithin, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useId, type ReactNode } from "react";

export function BoardDragContext({ children, onDrop }: { children: ReactNode; onDrop: (event: DragEndEvent) => void }) {
  const id = useId();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 7 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  return <DndContext id={id} sensors={sensors} collisionDetection={(args) => { const hits = pointerWithin(args); return hits.length ? hits : closestCenter(args); }} onDragEnd={onDrop} accessibility={{ screenReaderInstructions: { draggable: "スペースで選択、矢印キーで移動、スペースで確定します。Escapeで中止します。カテゴリ変更は操作メニューからも行えます。" }, announcements: { onDragStart: () => "移動を開始しました。", onDragOver: ({ over }) => over ? "移動先を選択しています。" : "移動先がありません。", onDragEnd: () => "移動を終了しました。", onDragCancel: () => "移動を中止しました。" } }}>{children}</DndContext>;
}
export function SortableGroup({ ids, onMove, children }: { ids: string[]; onMove: (active: string, over: string) => void; children: ReactNode; label: string }) {
  return <BoardDragContext onDrop={(event) => { if (event.over) onMove(String(event.active.id), String(event.over.id)); }}><SortableContext items={ids} strategy={rectSortingStrategy}>{children}</SortableContext></BoardDragContext>;
}
export function SortableItem({ id, label, children, className = "", disabled = false, data }: { id: string; label: string; children: ReactNode; className?: string; disabled?: boolean; data?: Record<string, unknown> }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled, data });
  return <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`${className} ${isDragging ? "is-dragging" : ""}`}><button className="drag-handle" disabled={disabled} aria-label={`${label}を並び替え`} {...attributes} {...listeners}><GripVertical size={16} /></button>{children}</div>;
}
export function CategoryDropZone({ id, categoryId, children, className = "" }: { id: string; categoryId: string | null; children: ReactNode; className?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id, data: { kind: "category", categoryId } });
  return <div ref={setNodeRef} className={`${className} ${isOver ? "drop-highlight" : ""}`}>{children}</div>;
}
