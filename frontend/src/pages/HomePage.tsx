import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api/client";
import SponsorBanner from "../components/SponsorBanner";
import {
  CAMPAIGNS,
  CATEGORIES,
  HOME_TEMPLATES,
  TOOL_GROUPS,
  templateSearchText,
} from "../data/home";
import "./HomePage.css";

const NAV_ITEMS = [
  "热门推荐", "模板中心", "最近使用", "我的内容",
  "团队空间", "我的空间", "收藏夹", "回收站",
];

export default function HomePage() {
  const nav = useNavigate();
  const [category, setCategory] = useState("全部");
  const [query, setQuery] = useState("");
  const [user] = useState(() => api.currentUser());

  const templates = useMemo(() => {
    const q = query.trim();
    return HOME_TEMPLATES.filter((t) =>
      (category === "全部" || t.category === category) &&
      (!q || templateSearchText(t).includes(q))
    );
  }, [category, query]);

  const logout = () => {
    api.clearToken();
    nav("/auth");
  };

  return (
    <div className="home-page">
      <header className="home-topbar">
        <div className="home-brand"><span className="brand-mark">RB</span><strong>RetouchBench</strong></div>
        <div className="home-search-wrap">
          <span className="home-search-icon" aria-hidden="true">⌕</span>
          <input
            data-testid="home-search"
            aria-label="搜索模板和工具"
            placeholder="搜索模板、工具和灵感"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="home-top-actions">
          <span className="home-guide">指南</span>
          <span className="home-bell" aria-label="通知">♢</span>
          {user ? <span className="home-user" data-testid="home-user">{user}</span> : null}
          <Link className="btn" to="/auth" data-testid="home-login">{user ? "切换账号" : "登录"}</Link>
          {user && <button className="btn" onClick={logout} data-testid="home-logout">退出</button>}
        </div>
      </header>

      <div className="home-layout">
        <aside className="home-sidebar" aria-label="首页导航">
          {NAV_ITEMS.map((item, index) => (
            <button key={item} className={index === 0 ? "active" : ""} type="button">{item}</button>
          ))}
        </aside>

        <main className="home-main">
          <section className="hp-hero" data-testid="home-hero">
            <div>
              <h1>上传商品图，开始修图</h1>
              <p>保留原像素，只改你说的地方。选工具、写描述、进画布精修。</p>
              <div className="hp-hero-actions">
                <Link className="btn btn-primary" to="/editor" data-testid="home-start-retouch">开始修图</Link>
                <Link className="btn" to="/create" data-testid="home-upload-image">上传图片</Link>
              </div>
            </div>
          </section>

          <SponsorBanner placement="home" />

          <section className="home-section">
            <div className="section-heading">
              <div><h2>营销日历</h2><p>紧跟节点，快速套用节日视觉</p></div>
              <Link to="/create">全部活动 →</Link>
            </div>
            <div className="hp-campaign-grid">
              {CAMPAIGNS.map((c) => (
                <Link
                  key={c.id}
                  to={`/create?prompt=${encodeURIComponent(`${c.title} ${c.subtitle}，电商营销主图`)}`}
                  className="hp-campaign"
                  style={{ backgroundImage: `linear-gradient(90deg, rgba(20,24,32,.88), rgba(20,24,32,.18)), url(${c.cover})` }}
                >
                  <span className="hp-campaign-status">{c.status}</span>
                  <strong>{c.title}</strong>
                  <small>{c.subtitle}</small>
                </Link>
              ))}
            </div>
          </section>

          <section className="home-section">
            <div className="section-heading">
              <div><h2>常用工具</h2><p>选一个能力，直接从素材开始</p></div>
            </div>
            <div className="hp-tool-grid">
              {TOOL_GROUPS.map((group) => (
                <div className="hp-tool-group" key={group.title}>
                  <h3>{group.title}</h3>
                  <div className="hp-tool-list">
                    {group.tools.map((tool) => (
                      <Link
                        key={tool.tool}
                        to={`/editor?tool=${encodeURIComponent(tool.tool)}&prompt=${encodeURIComponent(tool.prompt)}`}
                        className="hp-tool"
                      >
                        <span className="hp-tool-dot" aria-hidden="true" />
                        {tool.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="home-section">
            <div className="section-heading">
              <div><h2>全品类效果图</h2><p>{templates.length} 张可直接套用的灵感模板</p></div>
              <span className="section-hint">点击卡片进入创作</span>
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
                    <img src={t.cover} alt={t.title} loading="lazy" />
                    <div className="hp-template-meta">
                      <strong>{t.title}</strong>
                      <span>{t.tag} · {t.ratio}</span>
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
    </div>
  );
}
