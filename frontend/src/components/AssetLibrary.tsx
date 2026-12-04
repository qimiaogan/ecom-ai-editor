import { useEffect, useState } from "react";
import * as api from "../api/client";

interface Props {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange?: () => void;  // 素材增删后通知父组件，让工具下拉等其它面板同步刷新
}

/** 设计稿「背景素材库」：上传/选择/删除本人素材，缩略图走 JWT blob URL。 */
export default function AssetLibrary({ selectedId, onSelect, onChange }: Props) {
  const [assets, setAssets] = useState<api.BgAsset[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listBgAssets().then(setAssets).catch((e) => setError(String(e?.message || e)));
  }, []);

  useEffect(() => {
    let alive = true;
    const created: string[] = [];
    setUrls({});
    void (async () => {
      const entries: Array<[string, string]> = [];
      for (const a of assets) {
        try {
          const url = await api.fetchAssetUrl(a.asset_id);
          created.push(url);
          if (!alive) return;
          entries.push([a.asset_id, url]);
        } catch {
          // 单张失败不影响其它素材，也不回退到无鉴权 URL。
        }
      }
      if (alive) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      alive = false;
      if (typeof URL.revokeObjectURL === "function") created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [assets]);

  const remove = async (id: string) => {
    try {
      await api.deleteBgAsset(id);
      if (selectedId === id) onSelect(null);
      setAssets(await api.listBgAssets());
      onChange?.();
    } catch (e: any) {
      setError(e?.message || String(e));
    }
  };

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      await api.uploadBgAsset(file);
      setAssets(await api.listBgAssets());
      onChange?.();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="al">
      <div className="al-head">
        <span>背景素材库</span>
        <label className="al-upload">
          {busy ? "上传中…" : "上传素材"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {error && <div className="tc-error">{error}</div>}
      <div className="al-grid">
        {assets.length === 0 && <div className="tc-empty">暂无素材，上传 PNG/JPG/WEBP（≤10MB）</div>}
        {assets.map((a) => (
          <div
            key={a.asset_id}
            className={`al-asset ${selectedId === a.asset_id ? "active" : ""}`}
            onClick={() => onSelect(a.asset_id)}
            title={a.filename || a.asset_id}
          >
            <img src={urls[a.asset_id]} alt={a.filename || a.asset_id} />
            <span className="al-asset-name">{a.filename || a.asset_id}</span>
            <button
              className="al-asset-del"
              onClick={(e) => { e.stopPropagation(); void remove(a.asset_id); }}
              aria-label="删除素材"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
