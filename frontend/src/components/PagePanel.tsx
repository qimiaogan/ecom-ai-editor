import { useState } from "react";
import type { TruePage } from "../api/client";
import "./PagePanel.css";

interface Props {
  pages: TruePage[];
  activeId: string | null;
  srcMap: Record<string, string>;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onImport: () => void;
  onDelete: (id: string) => void;
  onMove: (id: string, delta: number) => void;
  onPreview: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDeleteOthers: (id: string) => void;
  onDeleteBelow: (id: string) => void;
}

/** 右侧「页面」面板：多张设计稿以缩略图卡片管理，支持新增/导入/删除/排序/选中/右键菜单。 */
export default function PagePanel({
  pages, activeId, srcMap, onSelect, onAdd, onImport, onDelete, onMove,
  onPreview, onRename, onDuplicate, onDeleteOthers, onDeleteBelow,
}: Props) {
  const [addOpen, setAddOpen] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const commitRename = (id: string) => {
    const name = renameValue.trim();
    if (name) onRename(id, name);
    setRenamingId(null);
  };

  const item = (id: string, label: string, fn: () => void,
                extra?: { disabled?: boolean; shortcut?: string; keepMenu?: boolean }) => (
    <button key={id} data-testid={`page-menu-${id}`} disabled={extra?.disabled}
            onClick={() => { if (!extra?.keepMenu) setMenuId(null); fn(); }}>
      <span>{label}</span>{extra?.shortcut && <em>{extra.shortcut}</em>}
    </button>
  );

  const contextMenu = (page: TruePage, index: number) => (
    <div className="page-context-menu" data-testid="page-context-menu" role="menu"
         onClick={(e) => e.stopPropagation()}>
      {item("preview", "预览", () => onPreview(page.id))}
      <div className="page-menu-sep" />
      {renamingId === page.id ? (
        <input className="page-rename-input" data-testid="page-rename-input" autoFocus
               value={renameValue}
               onChange={(e) => setRenameValue(e.target.value)}
               onBlur={() => commitRename(page.id)}
               onKeyDown={(e) => {
                 if (e.key === "Enter") commitRename(page.id);
                 if (e.key === "Escape") setRenamingId(null);
               }} />
      ) : item("rename", "重命名", () => {
        setRenamingId(page.id);
        setRenameValue(page.name);
      }, { keepMenu: true })}
      {item("add", "添加页面", onAdd, { shortcut: "Ctrl Enter" })}
      {item("duplicate", "复制页面", () => onDuplicate(page.id), { shortcut: "Ctrl D" })}
      <div className="page-menu-sep" />
      {item("delete", "删除页面", () => onDelete(page.id),
            { disabled: pages.length <= 1, shortcut: "Del" })}
      {item("delete-others", "删除其他子页面", () => onDeleteOthers(page.id),
            { disabled: pages.length <= 1 })}
      {item("delete-below", "删除下方子页面", () => onDeleteBelow(page.id),
            { disabled: index >= pages.length - 1 })}
    </div>
  );

  return (
    <div className="page-panel" data-testid="page-panel" onClick={() => setMenuId(null)}>
      <div className="page-panel-head">
        <strong>页面</strong>
        <div className="page-add-wrap">
          <button data-testid="page-add" onClick={(e) => { e.stopPropagation(); setAddOpen((v) => !v); }}>+ 新增页</button>
          {addOpen && (
            <div className="page-add-menu" data-testid="page-add-menu" onClick={(e) => e.stopPropagation()}>
              <button data-testid="page-add-blank" onClick={() => { setAddOpen(false); onAdd(); }}>添加页面</button>
              <button data-testid="page-add-import" onClick={() => { setAddOpen(false); onImport(); }}>导入设计稿</button>
            </div>
          )}
        </div>
      </div>
      {pages.length === 0 && <p className="page-empty" data-testid="page-empty">暂无页面</p>}
      <div className="page-list">
        {pages.map((p, i) => {
          const pageThumb = srcMap[p.id];
          const cover = pageThumb
            || p.layers.find((l) => l.type === "image" && l.src && srcMap[l.src])?.src;
          const coverUrl = pageThumb || (cover ? srcMap[cover] : undefined);
          return (
            <div key={p.id} className={`page-item${p.id === activeId ? " active" : ""}`}
                 data-testid={`page-item-${p.id}`}
                 onClick={() => onSelect(p.id)}
                 onContextMenu={(e) => {
                   e.preventDefault();
                   e.stopPropagation();
                   onSelect(p.id);
                   setMenuId(p.id);
                 }}>
              <span className="page-no">{i + 1}</span>
              <span className="page-thumb">
                {coverUrl ? <img data-testid={`page-thumb-${p.id}`} src={coverUrl} alt="" />
                  : <span style={{ background: p.background }} />}
              </span>
              <span className="page-meta">
                <strong>{p.name}</strong>
                <small>{p.width}×{p.height}</small>
              </span>
              <span className="page-ops" onClick={(e) => e.stopPropagation()}>
                <button data-testid={`page-up-${p.id}`} aria-label="上移"
                        disabled={i === 0} onClick={() => onMove(p.id, -1)}>↑</button>
                <button data-testid={`page-down-${p.id}`} aria-label="下移"
                        disabled={i === pages.length - 1} onClick={() => onMove(p.id, 1)}>↓</button>
                <button data-testid={`page-del-${p.id}`} aria-label="删除"
                        disabled={pages.length <= 1} onClick={() => onDelete(p.id)}>✕</button>
              </span>
              {menuId === p.id && contextMenu(p, i)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
