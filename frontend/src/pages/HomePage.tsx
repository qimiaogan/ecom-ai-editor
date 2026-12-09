import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../api/client";
import SponsorBanner from "../components/SponsorBanner";
import { CATEGORIES, HOME_TEMPLATES, templateSearchText, type HomeTemplate } from "../data/home";
import "./HomePage.css";

const NAV_ITEMS = [
  { label: "热门推荐", to: "/?view=hot", icon: "/icons/nav/hot.svg" },
  { label: "模板中心", to: "/?view=templates", icon: "/icons/nav/templates.svg" },
  { label: "我的空间", to: "/library/assets", icon: "/icons/nav/space.svg" },
  { label: "收藏夹", to: "/library/favorites", icon: "/icons/nav/favorite.svg" },
  { label: "回收站", to: "/library/recycle", icon: "/icons/nav/recycle.svg" },
];

// 工具区：全部为后端已注册工具（builtin.py），图标为本地 SVG
const TOOL_CARDS = [
  { label: "一键抠图", tool: "matting", icon: "/icons/tools/matting.svg", tone: "violet", subtitle: "主体精准分离" },
  { label: "裁切改尺寸", tool: "deliver", icon: "/icons/tools/deliver.svg", tone: "cyan", subtitle: "多平台一键适配" },
  { label: "智能设计", tool: "text_to_image", icon: "/icons/tools/text-to-image.svg", tone: "amber", subtitle: "描述即出效果图" },
  { label: "去杂物", tool: "erase", icon: "/icons/tools/erase.svg", tone: "rose", subtitle: "擦除画面干扰" },
  { label: "智能调色", tool: "adjust", icon: "/icons/tools/adjust.svg", tone: "emerald", subtitle: "肤色与光线优化" },
  { label: "扩图延展", tool: "outpaint", icon: "/icons/tools/outpaint.svg", tone: "indigo", subtitle: "补全画面边缘" },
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
        <div className="home-brand"><img className="brand-mark" src="/icons/brand.svg" alt="" data-testid="brand-mark" /><strong>RetouchBench</strong></div>
        <div className="home-search-wrap">
          <span className="home-search-icon" aria-hidden="true">⌕</span>
          <input
            data-testid="home-search"
            aria-label="搜索素材"
            placeholder="搜索效果图、模板、素材"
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
            <Link key={item.label} to={item.to} className={index === 0 ? "active" : ""}>
              <span className="nav-icon" style={{ maskImage: `url(${item.icon})` }} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          ))}
        </aside>

        <main className="home-main">
          <section className="hp-quickstart" data-testid="home-upload-zone">
            <div className="hp-quickstart-copy">
              <h1>从一张商品图开始</h1>
              <p>上传图片，或选一张效果图套用描述。</p>
              <Link className="btn btn-primary" to="/editor" data-testid="home-start-retouch">上传商品图</Link>
              <Link className="btn" to="/design" data-testid="home-design-entry" style={{ marginLeft: 8 }}>图层设计器</Link>
              <Link className="btn" to="/space" data-testid="home-space-entry" style={{ marginLeft: 8 }}>我的空间</Link>
            </div>
            <div className="hp-hero-visual" data-testid="hero-visual" aria-hidden="true">
              <img src="/templates-real/thumbs/beauty-flatlay.webp" alt="" className="hp-hero-sample" />
              <div className="hp-hero-overlay">
                <span className="hp-hero-drop-icon">＋</span>
                <strong>拖拽图片到这里</strong>
                <span>支持 JPG / PNG / WebP</span>
              </div>
            </div>
            <div className="hp-recent" data-testid="home-recent">
              <span>最近编辑</span>
              <Link to="/editor?view=history">查看全部 →</Link>
            </div>
          </section>

          <section className="home-section hp-tools-section" data-testid="home-tools">
            <div className="section-heading">
              <div><h2>实用工具</h2><p>选一个工具，直接开始修图</p></div>
            </div>
            <div className="hp-tools-grid">
              {TOOL_CARDS.map((t) => (
                <Link key={t.tool} to={`/editor?tool=${t.tool}`} className="hp-tool-card" data-tone={t.tone} data-testid={`tool-card-${t.tool}`}>
                  <span className="hp-tool-icon"><img src={t.icon} alt="" aria-hidden="true" /></span>
                  <strong>{t.label}</strong>
                  <span className="hp-tool-subtitle">{t.subtitle}</span>
                </Link>
              ))}
            </div>
          </section>

          <section className="home-section" id="templates">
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
                    onClick={() => {
                      void api.createUserAsset({
                        name: t.title, category: t.category, source: "template", ref_asset_id: t.id,
                      }).catch(() => { });
                    }}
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
