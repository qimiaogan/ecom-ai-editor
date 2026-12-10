import { useMemo, useState } from "react";
import type { FavoriteItem, UserAsset } from "../api/client";
import "./MinePanel.css";

type MineTab = "space" | "favorites";
type Category = "all" | "template" | "asset" | "other";

const CATS: { key: Category; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "template", label: "模板" },
  { key: "asset", label: "素材" },
  { key: "other", label: "其他" },
];

interface Props {
  assets: UserAsset[];
  favorites: FavoriteItem[];
  onOpen: (a: UserAsset) => void;
  onUpload: () => void;
}

/** 编辑器左侧「我的」：我的空间（全部/模板/素材）+ 收藏夹。 */
export default function MinePanel({ assets, favorites, onOpen, onUpload }: Props) {
  const [tab, setTab] = useState<MineTab>("space");
  const [cat, setCat] = useState<Category>("all");
  const [q, setQ] = useState("");
  const visible = useMemo(() => assets.filter((a) => {
    const byCat = cat === "all"
      || (cat === "template" && a.source === "template")
      || (cat === "asset" && a.source === "asset")
      || (cat === "other" && a.source !== "template" && a.source !== "asset");
    const key = q.trim();
    return byCat && (!key || `${a.name} ${a.category}`.includes(key));
  }), [assets, cat, q]);

  return (
    <div className="mine-panel" data-testid="mine-panel">
      <div className="mine-tabs" role="tablist" aria-label="我的内容">
        <button role="tab" data-testid="mine-tab-space" aria-selected={tab === "space"}
                onClick={() => setTab("space")}>我的空间</button>
        <button role="tab" data-testid="mine-tab-favorites" aria-selected={tab === "favorites"}
                onClick={() => setTab("favorites")}>收藏夹</button>
      </div>
      <button className="btn btn-primary mine-upload" data-testid="mine-upload"
              onClick={onUpload}>文件上传</button>
      {tab === "space" ? (
        <>
          <div className="mine-cats" role="tablist" aria-label="文件分类">
            {CATS.map((c) => (
              <button key={c.key} role="tab" data-testid={`mine-cat-${c.key}`}
                      aria-selected={cat === c.key} onClick={() => setCat(c.key)}>{c.label}</button>
            ))}
          </div>
          <input className="mine-search" data-testid="mine-search" placeholder="在全部中搜索"
                 value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="mine-count">文件({visible.length})</div>
          <div className="mine-grid">
            {visible.map((a) => (
              <button key={a.id} className="mine-file" data-testid={`mine-file-${a.id}`}
                      title={a.name} onClick={() => onOpen(a)}>
                <span className="mine-thumb">{a.name.slice(0, 1)}</span>
                <span className="mine-name">{a.name}</span>
              </button>
            ))}
            {visible.length === 0 && <p className="mine-empty" data-testid="mine-empty">暂无文件</p>}
          </div>
        </>
      ) : (
        <div className="mine-grid">
          {favorites.map((f) => (
            <div key={`${f.target_type}-${f.target_id}`} className="mine-file"
                 data-testid={`mine-fav-${f.target_id}`}>
              <span className="mine-thumb">{f.thumb ? <img src={f.thumb} alt="" /> : f.title.slice(0, 1)}</span>
              <span className="mine-name">{f.title}</span>
            </div>
          ))}
          {favorites.length === 0 && <p className="mine-empty" data-testid="mine-empty">暂无收藏</p>}
        </div>
      )}
    </div>
  );
}
