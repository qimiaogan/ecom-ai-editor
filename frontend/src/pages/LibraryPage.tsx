import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import * as api from "../api/client";
import type { FavoriteItem, RecycleItem, UserAsset } from "../api/client";
import "./LibraryPage.css";

type Tab = "assets" | "favorites" | "recycle";

const TABS: Array<{ key: Tab; label: string; to: string }> = [
  { key: "assets", label: "我的空间", to: "/library/assets" },
  { key: "favorites", label: "收藏夹", to: "/library/favorites" },
  { key: "recycle", label: "回收站", to: "/library/recycle" },
];

export default function LibraryPage() {
  const location = useLocation();
  const tab = (TABS.find((t) => location.pathname === t.to)?.key || "assets") as Tab;
  const [assets, setAssets] = useState<UserAsset[]>([]);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [recycle, setRecycle] = useState<RecycleItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      if (tab === "assets") setAssets((await api.listUserAssets()).items);
      else if (tab === "favorites") setFavorites((await api.listFavorites()).items);
      else setRecycle((await api.listRecycle()).items);
    } catch (e) { setError(String((e as Error)?.message || e)); }
  }, [tab]);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await fn(); await refresh(); }
    catch (e) { setError(String((e as Error)?.message || e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="library-page">
      <header className="lib-topbar">
        <div className="brand"><span className="brand-mark">RB</span><strong>RetouchBench</strong></div>
        <div className="lib-actions">
          <Link className="btn" to="/">素材首页</Link>
          <Link className="btn btn-primary" to="/editor">上传商品图</Link>
        </div>
      </header>
      <div className="lib-body">
        <aside className="lib-nav">
          {TABS.map((t) => (
            <Link key={t.key} to={t.to} className={t.key === tab ? "active" : ""}>{t.label}</Link>
          ))}
          <div className="lib-nav-spacer" />
          <Link to="/?view=hot">热门推荐</Link>
          <Link to="/?view=templates">模板中心</Link>
        </aside>
        <main className="lib-main" data-testid="library-page">
          {error && <div className="lib-error" data-testid="library-error">{error}</div>}
          {busy && <div className="lib-busy">处理中…</div>}
          <div className="lib-section-head"><h2>{TABS.find((t) => t.key === tab)?.label}</h2></div>

          {tab === "assets" && (
            <section data-testid="lib-assets">
              {assets.length === 0 ? <div className="lib-empty">还没有素材。上传商品图或套用模板后会自动出现在这里。</div> : (
                <div className="lib-grid">
                  {assets.map((a) => (
                    <article className="lib-card" key={a.id}>
                      <div className="lib-thumb">{a.name.slice(0, 1)}</div>
                      <div className="lib-meta"><strong>{a.name}</strong><small>{a.source} · {a.category}</small></div>
                      <div className="lib-ops">
                        <button onClick={() => void run(() => api.addFavorite("asset", a.id))}>收藏</button>
                        <button onClick={() => void run(() => api.deleteUserAsset(a.id))}>删除</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === "favorites" && (
            <section data-testid="lib-favorites">
              {favorites.length === 0 ? <div className="lib-empty">还没有收藏。在效果图库点素材卡的「收藏」即可加入。</div> : (
                <div className="lib-grid">
                  {favorites.map((f) => (
                    <article className="lib-card" key={`${f.target_type}-${f.target_id}`}>
                      <div className="lib-thumb">{f.thumb ? <img src={f.thumb} alt={f.title} /> : f.title.slice(0, 1)}</div>
                      <div className="lib-meta"><strong>{f.title}</strong><small>{f.target_type}</small></div>
                      <div className="lib-ops">
                        <button onClick={() => void run(() => api.removeFavorite(f.target_type, f.target_id))}>取消收藏</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === "recycle" && (
            <section data-testid="lib-recycle">
              {recycle.length === 0 ? <div className="lib-empty">回收站是空的。</div> : (
                <table className="lib-table">
                  <thead><tr><th>名称</th><th>删除时间</th><th>操作</th></tr></thead>
                  <tbody>
                    {recycle.map((r) => (
                      <tr key={r.id}>
                        <td>{r.name || r.target_id.slice(0, 8)}</td>
                        <td>{new Date(r.deleted_at * 1000).toLocaleString("zh-CN", { hour12: false })}</td>
                        <td>
                          <button onClick={() => void run(() => api.restoreRecycle(r.id))}>恢复</button>
                          <button className="danger" onClick={() => {
                            if (window.confirm("永久删除不可恢复，确认继续？")) void run(() => api.purgeRecycle(r.id));
                          }}>永久删除</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
