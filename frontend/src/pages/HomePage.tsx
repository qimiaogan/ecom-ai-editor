import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../api/client";
import SponsorBanner from "../components/SponsorBanner";
import { CATEGORIES, HOME_TEMPLATES, templateSearchText, type HomeTemplate } from "../data/home";
import "./HomePage.css";

const NAV_ITEMS = [
  { label: "素材首页", to: "/" },
  { label: "修图工作台", to: "/editor" },
  { label: "我的素材", to: "/editor?view=assets" },
  { label: "最近使用", to: "/editor?view=history" },
];

export default function HomePage() {
  const [category, setCategory] = useState("全部");
  const [query, setQuery] = useState("");
  const [user] = useState(() => api.currentUser());
  const [isAdmin, setIsAdmin] = useState(false);
  const [source, setSource] = useState<"static" | "cms">("static");
  const [remoteTemplates, setRemoteTemplates] = useState<HomeTemplate[]>([]);

  // 首页数据接口驱动；失败回落静态（contract @s6），管理入口以服务端为准（@s1）
  useEffect(() => {
    let alive = true;
    api.fetchMe().then((me) => { if (alive) setIsAdmin(me.is_admin); }).catch(() => {});
    api.fetchCmsMaterials().then(({ items }) => {
      if (!alive || !items.length) return;
      setRemoteTemplates(items.map((m) => ({
        id: m.id, title: m.title, category: m.category, prompt: m.prompt,
        ratio: m.ratio, tag: m.tag, cover: api.cmsAssetUrl(m.cover_asset_id),
        thumb: api.cmsAssetUrl(m.thumb_asset_id),
      })));
      setSource("cms");
    }).catch(() => { if (alive) setSource("static"); });
    return () => { alive = false; };
  }, []);

  const templates = useMemo(() => {
    const q = query.trim();
    const data = source === "cms" ? remoteTemplates : HOME_TEMPLATES;
    return data.filter((t) =>
      (category === "全部" || t.category === category) &&
      (!q || templateSearchText(t).includes(q))
    );
  }, [category, query, source, remoteTemplates]);

  return (
    <div className="home-page">
      <header className="home-topbar">
        <div className="home-brand"><span className="brand-mark">RB</span><strong>RetouchBench</strong></div>
        <div className="home-search-wrap">
          <span className="home-search-icon" aria-hidden="true">⌕</span>
          <input
            data-testid="home-search"
            aria-label="搜索素材"
            placeholder="搜索效果图、模板、灵感"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="home-top-actions">
          {isAdmin && <Link className="btn" to="/admin" data-testid="home-admin-entry">管理后台</Link>}
          {user ? <span className="home-user" data-testid="home-user">{user}</span> : null}
          <Link className="btn" to="/auth" data-testid="home-login">{user ? "切换账号" : "登录"}</Link>
        </div>
      </header>

      <div className="home-layout">
        <aside className="home-sidebar" data-testid="home-sidebar" aria-label="首页导航">
          {NAV_ITEMS.map((item, index) => (
            <Link key={item.label} to={item.to} className={index === 0 ? "active" : ""}>{item.label}</Link>
          ))}
        </aside>

        <main className="home-main">
          <section className="hp-quickstart" data-testid="home-upload-zone">
            <div className="hp-quickstart-copy">
              <h1>从一张商品图开始</h1>
              <p>上传图片，或选一张效果图套用描述。</p>
            </div>
            <Link className="btn btn-primary" to="/editor" data-testid="home-start-retouch">上传商品图</Link>
            <div className="hp-recent" data-testid="home-recent">
              <span>最近编辑</span>
              <Link to="/editor?view=history">查看全部 →</Link>
            </div>
          </section>

          <section className="home-section">
            <div className="section-heading">
              <div><h2>效果图库</h2><p>{templates.length} 张可直接套用的素材</p></div>
              <span className="section-hint">点击素材进入修图</span>
            </div>
            <div className="hp-category-tabs" aria-label="效果图分类">
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            {templates.length ? (
              <div className="hp-template-grid">
                {templates.map((t) => (
                  <Link
                    key={t.id}
                    to={`/editor?prompt=${encodeURIComponent(t.prompt)}&template=${t.id}`}
                    className="hp-template-card"
                    data-testid={`template-${t.id}`}
                  >
                    <img src={t.thumb} alt={t.title} loading="lazy" />
                    <div className="hp-template-meta">
                      <strong>{t.title}</strong>
                      <span>{t.tag} · {t.ratio}</span>
                      <span className="hp-card-action">用这个修图 →</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="hp-empty">没有匹配的效果图，换个关键词试试。</div>
            )}
          </section>
        </main>
      </div>

      <footer className="home-footer">
        <SponsorBanner placement="home" />
      </footer>
    </div>
  );
}
