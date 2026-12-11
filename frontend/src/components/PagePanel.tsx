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
}

/** 右侧「页面」面板：多张设计稿以缩略图卡片管理，支持新增/导入/删除/排序/选中。 */
export default function PagePanel({
  pages, activeId, srcMap, onSelect, onAdd, onImport, onDelete, onMove,
}: Props) {
  const [addOpen, setAddOpen] = useState(false);
  return (
    <div className="page-panel" data-testid="page-panel">
      <div className="page-panel-head">
        <strong>页面</strong>
        <div className="page-add-wrap">
          <button data-testid="page-add" onClick={() => setAddOpen((v) => !v)}>+ 新增页</button>
          {addOpen && (
            <div className="page-add-menu" data-testid="page-add-menu">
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
                 data-testid={`page-item-${p.id}`} onClick={() => onSelect(p.id)}>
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
            </div>
          );
        })}
      </div>
    </div>
  );
}
