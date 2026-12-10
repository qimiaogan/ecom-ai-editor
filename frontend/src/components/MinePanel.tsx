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
  thumbs?: Record<string, string>;
  onOpen: (a: UserAsset) => void;
  onUpload: () => void;
  onUrlUpload?: (url: string) => void;
  onClose?: () => void;
}

const typeTag = (a: UserAsset): string => {
  const m = a.name.match(/\.(png|jpe?g|webp|gif)$/i);
  if (m) return m[1].toUpperCase() === "JPG" ? "JPG" : m[1].toUpperCase();
  return a.source === "upload" ? "图片" : a.source === "template" ? "模板" : "PNG";
};

/** 编辑器左侧「我的」：顶部标题+关闭，我的空间（上传下拉/分类/搜索/缩略图网格）+ 收藏夹。 */
export default function MinePanel({ assets, favorites, thumbs = {}, onOpen, onUpload, onUrlUpload, onClose }: Props) {
  const [tab, setTab] = useState<MineTab>("space");
  const [cat, setCat] = useState<Category>("all");
  const [q, setQ] = useState("");
  const [uploadMenu, setUploadMenu] = useState(false);
  const [urlInput, setUrlInput] = useState(false);
  const [url, setUrl] = useState("");
  const [notice, setNotice] = useState("");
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
      <div className="mine-head">
        <h2>我的</h2>
        {onClose && <button data-testid="mine-close" aria-label="关闭" onClick={onClose}>×</button>}
      </div>
      {notice && <p className="mine-notice" data-testid="mine-notice">{notice}</p>}
      <div className="mine-tabs" role="tablist" aria-label="我的内容">
        <button role="tab" data-testid="mine-tab-space" aria-selected={tab === "space"}
                onClick={() => setTab("space")}>我的空间</button>
        <button role="tab" data-testid="mine-tab-favorites" aria-selected={tab === "favorites"}
                onClick={() => setTab("favorites")}>收藏夹</button>
      </div>
      {tab === "space" && (
        <div className="mine-upload-wrap">
          <button className="btn btn-primary mine-upload" data-testid="mine-upload"
                  onClick={onUpload}>文件上传</button>
          <button className="mine-upload-caret" data-testid="mine-upload-caret"
                  aria-label="更多上传方式" onClick={() => setUploadMenu((v) => !v)}>▾</button>
          {uploadMenu && (
            <div className="mine-upload-menu" data-testid="mine-upload-menu">
              <button data-testid="mine-upload-local" onClick={() => { setUploadMenu(false); onUpload(); }}>电脑本地上传</button>
              <button data-testid="mine-upload-qr" onClick={() => { setUploadMenu(false); setNotice("手机扫码上传暂未开放"); }}>手机扫码上传</button>
              <button data-testid="mine-upload-url" onClick={() => { setUploadMenu(false); setUrlInput(true); }}>URL 链接上传</button>
              <small>上传仅支持 JPG/PNG/WEBP</small>
            </div>
          )}
          {urlInput && (
            <div className="mine-url-row" data-testid="mine-url-row">
              <input value={url} data-testid="mine-url-input" placeholder="粘贴图片 URL"
                     onChange={(e) => setUrl(e.target.value)} />
              <button data-testid="mine-url-go" onClick={() => {
                if (url.trim() && onUrlUpload) onUrlUpload(url.trim());
                setUrlInput(false); setUrl("");
              }}>上传</button>
            </div>
          )}
        </div>
      )}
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
            {visible.map((a) => {
              const key = a.ref_asset_id || a.id;
              return (
                <button key={a.id} className="mine-file" data-testid={`mine-file-${a.id}`}
                        title={a.name} onClick={() => onOpen(a)}>
                  <span className="mine-thumb">
                    {thumbs[key] ? <img src={thumbs[key]} alt="" /> : <span className="mine-ph">图片</span>}
                    <em className="mine-type" data-testid={`mine-type-${a.id}`}>{typeTag(a)}</em>
                  </span>
                  <span className="mine-name">{a.name}</span>
                </button>
              );
            })}
            {visible.length === 0 && <p className="mine-empty" data-testid="mine-empty">暂无文件</p>}
          </div>
        </>
      ) : (
        <div className="mine-grid">
          {favorites.map((f) => (
            <div key={`${f.target_type}-${f.target_id}`} className="mine-file"
                 data-testid={`mine-fav-${f.target_id}`}>
              <span className="mine-thumb">{f.thumb ? <img src={f.thumb} alt="" /> : <span className="mine-ph">图片</span>}</span>
              <span className="mine-name">{f.title}</span>
            </div>
          ))}
          {favorites.length === 0 && <p className="mine-empty" data-testid="mine-empty">暂无收藏</p>}
        </div>
      )}
    </div>
  );
}

