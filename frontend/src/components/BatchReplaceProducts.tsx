import { useMemo, useRef, useState } from "react";
import type { TrueLayer } from "../api/client";
import type { FavoriteItem, UserAsset } from "../api/client";
import "./BatchReplaceProducts.css";

export interface BatchReplaceImage {
  key: string;
  src: string;
  name: string;
  thumb?: string;
}

export interface BatchReplaceMapping {
  layerId: string;
  src: string;
}

interface Props {
  productLayers: TrueLayer[];
  assets: UserAsset[];
  favorites: FavoriteItem[];
  thumbs: Record<string, string>;
  onClose: () => void;
  onUpload: (files: File[]) => Promise<BatchReplaceImage[]>;
  onApply: (mapping: BatchReplaceMapping[]) => Promise<void>;
}

function thumbOf(src: string | null, thumbs: Record<string, string>): string | undefined {
  if (!src) return undefined;
  return /^https?:\/\//i.test(src) || src.startsWith("/") ? src : thumbs[src];
}

export default function BatchReplaceProducts({
  productLayers, assets, favorites, thumbs, onClose, onUpload, onApply,
}: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [layerIds, setLayerIds] = useState<string[]>(productLayers.map((l) => l.id));
  const [source, setSource] = useState<"assets" | "favorites">("assets");
  const [search, setSearch] = useState("");
  const [images, setImages] = useState<BatchReplaceImage[]>([]);
  const [busy, setBusy] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);

  const chosen = useMemo(() => productLayers.filter((l) => layerIds.includes(l.id)), [productLayers, layerIds]);
  const assetItems = useMemo(() => assets.filter((a) => a.name.toLowerCase().includes(search.toLowerCase())), [assets, search]);
  const favoriteItems = useMemo(() => favorites.filter(
    (f) => f.target_type === "asset" && f.title.toLowerCase().includes(search.toLowerCase())), [favorites, search]);

  const toggleLayer = (id: string) => setLayerIds((prev) =>
    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  const toggleImage = (item: BatchReplaceImage) => setImages((prev) =>
    prev.some((x) => x.key === item.key) ? prev.filter((x) => x.key !== item.key) : [...prev, item]);
  const move = (index: number, delta: number) => setImages((prev) => {
    const next = [...prev];
    const target = index + delta;
    if (target < 0 || target >= next.length) return prev;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const added = await onUpload(Array.from(files));
      setImages((prev) => [...prev, ...added]);
    } finally { setBusy(false); }
  };

  const finish = async () => {
    if (images.length !== chosen.length || busy) return;
    setBusy(true);
    try {
      await onApply(chosen.map((l, i) => ({ layerId: l.id, src: images[i].src })));
      onClose();
    } finally { setBusy(false); }
  };

  return (
    <div className="brp-mask" role="presentation">
      <div className="brp-dialog" role="dialog" aria-modal="true" aria-label="批量导入商品" data-testid="brp-dialog">
        <header className="brp-head">
          <h2>批量导入商品</h2>
          <button className="brp-close" aria-label="关闭" data-testid="brp-close" onClick={onClose}>✕</button>
        </header>
        <div className="brp-steps">
          <span className={step === 1 ? "active" : "done"}>① 指定要替换的商品</span>
          <span className="brp-step-line" />
          <span className={step === 2 ? "active" : ""}>② 批量选择商品图</span>
        </div>
        {step === 1 ? (
          <div className="brp-body">
            <p className="brp-warning">请确认修改好模板内容后再批量导入商品，避免延期后需要反复修改。</p>
            <h3>请确认当前画布中即将被替换的商品图</h3>
            <div className="brp-layer-list" data-testid="brp-layer-list">
              {productLayers.map((l, i) => {
                const checked = layerIds.includes(l.id);
                return (
                  <button key={l.id} data-testid={`brp-layer-${l.id}`}
                          aria-pressed={checked} className={`brp-layer${checked ? " checked" : ""}`}
                          onClick={() => toggleLayer(l.id)}>
                    <img src={thumbOf(l.src, thumbs)} alt="" data-testid={`brp-layer-thumb-${l.id}`} />
                    <span>{l.name || `商品${i + 1}`}</span>
                    {checked && <em>✓</em>}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="brp-body brp-picker">
            <aside className="brp-sources">
              <button className={source === "assets" ? "active" : ""} data-testid="brp-source-assets"
                      onClick={() => setSource("assets")}>我的空间</button>
              <button className={source === "favorites" ? "active" : ""} data-testid="brp-source-favorites"
                      onClick={() => setSource("favorites")}>收藏夹</button>
            </aside>
            <div className="brp-grid-wrap">
              <div className="brp-tools">
                <input data-testid="brp-search" placeholder="在素材中搜索"
                       value={search} onChange={(e) => setSearch(e.target.value)} />
                <button className="brp-upload" data-testid="brp-upload"
                        onClick={() => uploadRef.current?.click()}>文件上传</button>
                <input ref={uploadRef} type="file" accept="image/*" multiple hidden
                       data-testid="brp-upload-input"
                       onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
              </div>
              <div className="brp-grid" data-testid="brp-asset-grid">
                {source === "assets" ? assetItems.map((a) => {
                  const item: BatchReplaceImage = {
                    key: a.id, src: a.ref_asset_id, name: a.name, thumb: thumbs[a.ref_asset_id],
                  };
                  const at = images.findIndex((x) => x.key === item.key);
                  return (
                    <button key={a.id} data-testid={`brp-asset-${a.id}`}
                            className={at >= 0 ? "selected" : ""} onClick={() => toggleImage(item)}>
                      <img src={item.thumb} alt="" />
                      <span>{a.name}</span>
                      {at >= 0 && <em>{at + 1}</em>}
                    </button>
                  );
                }) : favoriteItems.map((f) => {
                  const item: BatchReplaceImage = { key: f.target_id, src: f.target_id, name: f.title, thumb: f.thumb };
                  const at = images.findIndex((x) => x.key === item.key);
                  return (
                    <button key={f.target_id} data-testid={`brp-fav-${f.target_id}`}
                            className={at >= 0 ? "selected" : ""} onClick={() => toggleImage(item)}>
                      <img src={f.thumb} alt="" />
                      <span>{f.title}</span>
                      {at >= 0 && <em>{at + 1}</em>}
                    </button>
                  );
                })}
              </div>
            </div>
            <aside className="brp-selected" data-testid="brp-selected">
              <strong>已选中 {images.length}/{chosen.length}</strong>
              {images.map((img, i) => (
                <div key={img.key} className="brp-selected-item" data-testid={`brp-selected-${i}`}>
                  <img src={img.thumb} alt="" />
                  <span>{img.name}</span>
                  <button aria-label="上移" data-testid={`brp-up-${i}`} onClick={() => move(i, -1)}>↑</button>
                  <button aria-label="下移" data-testid={`brp-down-${i}`} onClick={() => move(i, 1)}>↓</button>
                  <button aria-label="移除" data-testid={`brp-remove-${i}`} onClick={() => toggleImage(img)}>✕</button>
                </div>
              ))}
            </aside>
          </div>
        )}
        <footer className="brp-foot">
          {step === 1 ? (
            <>
              <button data-testid="brp-cancel" onClick={onClose}>取消</button>
              <button data-testid="brp-next" disabled={chosen.length === 0} onClick={() => setStep(2)}>下一步</button>
            </>
          ) : (
            <>
              <button data-testid="brp-prev" onClick={() => setStep(1)}>上一步</button>
              <button data-testid="brp-finish" disabled={busy || images.length !== chosen.length || chosen.length === 0}
                      onClick={() => void finish()}>完成选择</button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
