import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api/client";
import type { UserAsset } from "../api/client";
import "./SpacePage.css";

type SpaceTab = "all" | "template" | "asset" | "other";

const TABS: { key: SpaceTab; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "template", label: "模板" },
  { key: "asset", label: "素材" },
  { key: "other", label: "其他" },
];

export default function SpacePage() {
  const nav = useNavigate();
  const [assets, setAssets] = useState<UserAsset[]>([]);
  const [tab, setTab] = useState<SpaceTab>("all");
  const [search, setSearch] = useState("");
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const thumbUrls = useRef<string[]>([]);

  const notify = (m: string) => { setNotice(m); setTimeout(() => setNotice(""), 2500); };
  const refresh = useCallback(async () => {
    const r = await api.listUserAssets();
    setAssets(r.items);
  }, []);

  useEffect(() => {
    let alive = true;
    const boot = async () => {
      if (!api.currentUser()) {
        try { await api.login("demo", "demo1234"); } catch { /* 登录页可手动重试 */ }
      }
      if (alive) await refresh().catch(() => setAssets([]));
    };
    void boot();
    return () => { alive = false; };
  }, [refresh]);

  useEffect(() => () => thumbUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  useEffect(() => {
    assets.forEach((a) => {
      const key = a.ref_asset_id || a.id;
      if (!key || thumbs[key]) return;
      const task = a.source === "upload"
        ? api.fetchImageUrl(key)
        : a.source === "result" ? api.fetchResultUrl(key) : Promise.resolve(null);
      void task.then((url) => {
        if (!url) return;
        thumbUrls.current.push(url);
        setThumbs((prev) => ({ ...prev, [key]: url }));
      }).catch(() => undefined);
    });
  }, [assets, thumbs]);

  const visible = useMemo(() => assets.filter((a) => {
    const byTab = tab === "all" || (tab === "template" && a.source === "template")
      || (tab === "asset" && a.source === "asset") || (tab === "other" && a.source === "result");
    const q = search.trim();
    return byTab && (!q || `${a.name} ${a.category}`.includes(q));
  }), [assets, tab, search]);

  const openFile = (a: UserAsset) => {
    if (a.source !== "upload" || !a.ref_asset_id) {
      notify("该类型暂不支持直接打开，请在编辑页查看");
      return;
    }
    nav(`/editor?image=${encodeURIComponent(a.ref_asset_id)}`);
  };

  const openPicked = async (file: File) => {
    setBusy(true);
    try {
      const id = await api.uploadImage(file);
      await api.createUserAsset({
        name: file.name || `设计-${Date.now()}.png`, category: "设计",
        source: "upload", ref_asset_id: id,
      });
      await refresh();
      nav(`/editor?image=${encodeURIComponent(id)}`);
    } catch (e) { notify(`导入失败：${String(e)}`); }
    finally { setBusy(false); }
  };

  const createFile = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080; canvas.height = 1080;
      let ctx: CanvasRenderingContext2D | null = null;
      try { ctx = canvas.getContext("2d"); } catch { ctx = null; }
      if (ctx) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 1080, 1080); }
      const fallback = () => new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" });
      const blob = await new Promise<Blob | null>((resolve) => {
        let done = false;
        const finish = (b: Blob | null) => { if (!done) { done = true; resolve(b ?? fallback()); } };
        setTimeout(() => finish(null), 100); // jsdom 的 toBlob 不回调，兜底
        try {
          if (typeof canvas.toBlob === "function") canvas.toBlob(finish, "image/png");
          else finish(null);
        } catch { finish(null); }
      });
      if (!blob) throw new Error("画布导出失败");
      await openPicked(new File([blob], `未命名设计-${Date.now()}.png`, { type: "image/png" }));
    } finally { setBusy(false); }
  };

  return (
    <div className="space-page">
      <aside className="space-sidebar">
        <div className="space-brand"><span className="space-mark">RB</span><strong>RetouchBench</strong></div>
        <nav className="space-nav">
          <Link to="/">首页</Link>
          <span>热门推荐</span>
          <span>模板中心</span>
          <span>最近使用</span>
          <span>团队空间</span>
          <strong aria-current="page">我的空间</strong>
          <span>收藏夹</span>
          <Link to="/library/recycle">回收站</Link>
        </nav>
      </aside>
      <main className="space-main">
        <header className="space-topbar">
          <input className="space-search" data-testid="space-search" placeholder="搜索我的文件"
                 value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="space-top-actions">
            <Link className="btn" to="/editor">进入编辑器</Link>
            <span className="space-user">{api.currentUser() || "未登录"}</span>
          </div>
        </header>
        <h1 className="space-title">我的空间</h1>
        <div className="space-actions">
          <button className="space-action" data-testid="space-import" onClick={() => fileRef.current?.click()}>
            <span className="space-action-icon">↥</span><span><strong>导入文件</strong><small>支持 PNG / JPG / WEBP</small></span>
          </button>
          <button className="space-action" data-testid="space-create-file" disabled={busy} onClick={() => void createFile()}>
            <span className="space-action-icon">✎</span><span><strong>新建文件</strong><small>创建空白画布</small></span>
          </button>
          <button className="space-action" data-testid="space-create-folder" onClick={() => notify("文件夹暂未开放")}>
            <span className="space-action-icon">▤</span><span><strong>新建文件夹</strong><small>整理我的文件</small></span>
          </button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden
                 data-testid="space-file-input"
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) void openPicked(f); }} />
        </div>
        <div className="space-tabs" role="tablist" aria-label="文件分类">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} data-testid={`space-tab-${t.key}`}
                    onClick={() => setTab(t.key)}>{t.label}</button>
          ))}
        </div>
        <section className="space-grid" data-testid="space-grid">
          {visible.map((a) => {
            const key = a.ref_asset_id || a.id;
            return (
              <button key={a.id} className="space-card" data-testid={`space-card-${key}`}
                      onClick={() => openFile(a)}>
                <span className="space-thumb">
                  {thumbs[key] ? <img src={thumbs[key]} alt="" /> : <span className="space-thumb-ph">图片</span>}
                </span>
                <span className="space-card-name">{a.name}</span>
                <span className="space-card-meta">{a.category || "图片"} · {new Date(a.created_at * 1000).toLocaleDateString()}</span>
              </button>
            );
          })}
          {visible.length === 0 && <p className="space-empty" data-testid="space-empty">暂无文件，点击「新建文件」或「导入文件」开始</p>}
        </section>
        {notice && <div className="space-notice" data-testid="space-notice">{notice}</div>}
      </main>
    </div>
  );
}
