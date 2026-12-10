import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api/client";
import type { TrueTemplate } from "../api/client";
import AppShell from "../components/AppShell";
import { TemplateFavorite, TemplateShare } from "../components/TemplateActions";
import "./TemplateCenterPage.css";

type FilterKey =
  | "category" | "industry" | "festival" | "promotion"
  | "style" | "color" | "layout" | "ratio";

const FILTER_GROUPS: Array<{ key: FilterKey; label: string }> = [
  { key: "category", label: "模板分类" },
  { key: "industry", label: "使用行业" },
  { key: "festival", label: "电商节日" },
  { key: "promotion", label: "促销方式" },
  { key: "style", label: "创意形式" },
  { key: "color", label: "颜色" },
  { key: "layout", label: "版式" },
  { key: "ratio", label: "尺寸" },
];

const VALUE_LABELS: Record<string, string> = {
  SQUARE: "方形", VERTICAL: "竖版", HORIZONTAL: "横版",
};

const SORTS = [
  { id: "RECOMMEND", name: "综合排序" },
  { id: "UPLOAD", name: "最新上传" },
  { id: "LAYERS", name: "最多图层" },
];

const EMPTY_FILTERS: Record<FilterKey, string> = {
  category: "", industry: "", festival: "", promotion: "",
  style: "", color: "", layout: "", ratio: "",
};

// 真实模板库可能上千条：首屏只渲染一页，滚动到底再点「加载更多」。
const PAGE_SIZE = 24;

export default function TemplateCenterPage() {
  const nav = useNavigate();
  const [templates, setTemplates] = useState<TrueTemplate[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("RECOMMEND");
  const [active, setActive] = useState<Record<FilterKey, string>>(EMPTY_FILTERS);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  // 首屏直接展示模板列表：筛选收起，避免加载前先撑开 372px 筛选面板再跳变。
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    api.listTemplates()
      .then((r) => { setTemplates(r.items ?? []); setLoading(false); })
      .catch(() => { setError("模板列表加载失败，请稍后重试"); setLoading(false); });
  }, []);

  const options = useMemo(() => {
    const map = {} as Record<FilterKey, string[]>;
    for (const group of FILTER_GROUPS) {
      const values = new Set<string>();
      for (const t of templates) {
        const value = t[group.key];
        if (value) values.add(value);
      }
      map[group.key] = [...values].sort();
    }
    return map;
  }, [templates]);

  const filtered = useMemo(() => {
    const q = query.trim();
    let list = templates.filter((t) =>
      FILTER_GROUPS.every((g) => !active[g.key] || t[g.key] === active[g.key]));
    if (q) {
      list = list.filter((t) =>
        `${t.name} ${t.category ?? ""} ${t.industry ?? ""} ${t.festival ?? ""} ${t.promotion ?? ""} ${t.style ?? ""}`.includes(q));
    }
    if (sort === "UPLOAD") list = [...list].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
    if (sort === "LAYERS") list = [...list].sort((a, b) => (b.layer_count ?? 0) - (a.layer_count ?? 0));
    return list;
  }, [templates, query, active, sort]);

  const pick = (key: FilterKey, value: string) =>
    setActive((prev) => ({ ...prev, [key]: prev[key] === value ? "" : value }));

  const useOne = (id: string) => nav(`/editor?template=${encodeURIComponent(id)}`);
  const useSelected = () => {
    if (!selected.length) return;
    nav(`/editor?templates=${encodeURIComponent(selected.join(","))}`);
  };
  const toggleSelected = (id: string) =>
    setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  // 搜索/筛选/排序变化后回到第一页，避免停留在后面的空页。
  useEffect(() => setVisible(PAGE_SIZE), [query, active, sort]);

  return (
    <AppShell
      rootClassName="tc-page"
      rootTestId="template-center-page"
      brandTestId="tc-brand-mark"
      topbarClassName="tc-topbar home-topbar"
      sidebarClassName="tc-nav"
      mainClassName="tc-main"
      actions={
        <>
          <input className="tc-search" data-testid="tc-search" placeholder="搜索模板，如 广告banner"
                 value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="tc-user home-top-actions">
            <Link to="/auth" data-testid="tc-login">{api.currentUser() ? "切换账号" : "登录"}</Link>
          </div>
        </>
      }
    >
          {error ? (
            <p className="tc-error" data-testid="tc-error">{error}</p>
          ) : (
            <>
              <div className={`tc-filters${filtersOpen ? " open" : " collapsed"}`} data-testid="tc-filters">
                <button className="tc-filter-toggle" data-testid="tc-filter-toggle"
                        aria-expanded={filtersOpen}
                        onClick={() => setFiltersOpen((v) => !v)}>
                  {filtersOpen ? "收起筛选" : "展开筛选"}
                </button>
                {FILTER_GROUPS.map((group) => (
                  <div className="tc-filter-row" key={group.key} data-testid={`tc-filter-${group.label}`}>
                    <span className="tc-filter-label">{group.label}：</span>
                    <button className={`tc-chip${active[group.key] ? " active" : ""}`}
                            data-testid={`tc-filter-${group.label}-全部`}
                            onClick={() => setActive((p) => ({ ...p, [group.key]: "" }))}>全部</button>
                    {options[group.key].map((value) => (
                      <button key={value}
                              className={`tc-chip${active[group.key] === value ? " active" : ""}`}
                              data-testid={`tc-filter-${group.label}-${VALUE_LABELS[value] ?? value}`}
                              onClick={() => pick(group.key, value)}>
                        {VALUE_LABELS[value] ?? value}
                      </button>
                    ))}
                  </div>
                ))}
                <div className="tc-filter-row tc-sort-row">
                  <span className="tc-filter-label">排序：</span>
                  <select data-testid="tc-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                    {SORTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              {loading && (
                <div className="tc-grid tc-loading" data-testid="tc-loading" aria-label="模板加载中">
                  {Array.from({ length: PAGE_SIZE }, (_, i) => <div key={i} className="tc-skeleton" />)}
                </div>
              )}
              <div className="tc-list-head" hidden={loading}>
                <p className="tc-count" data-testid="tc-count">共 {filtered.length} 个模板</p>
                <button className="tc-batch-use" data-testid="tc-batch-use" disabled={selected.length === 0}
                        onClick={useSelected}>
                  立即使用{selected.length ? `（${selected.length}）` : ""}
                </button>
              </div>
              <div className="tc-grid" data-testid="tc-grid" hidden={loading}>
                {filtered.slice(0, visible).map((t) => (
                  <div key={t.id} className={`tc-card${selected.includes(t.id) ? " selected" : ""}`}
                       data-testid={`tc-card-${t.id}`}
                       onClick={() => nav(`/template/${encodeURIComponent(t.id)}`)}>
                    <button className="tc-card-open" data-testid={`tc-detail-${t.id}`}
                            title="查看详情" onClick={() => nav(`/template/${encodeURIComponent(t.id)}`)}>
                      <span className="tc-cover" data-testid={`tc-cover-${t.id}`}>
                        {t.cover ? <img src={t.cover} alt="" loading="lazy" /> : <em>无封面</em>}
                      </span>
                    </button>
                    <button className="tc-select" data-testid={`tc-select-${t.id}`}
                            aria-pressed={selected.includes(t.id)} aria-label={`选择模板 ${t.name}`}
                            onClick={(e) => { e.stopPropagation(); toggleSelected(t.id); }}>
                      {selected.includes(t.id) ? "✓" : ""}
                    </button>
                    <button className="tc-use" data-testid={`tc-use-${t.id}`}
                            onClick={(e) => { e.stopPropagation(); useOne(t.id); }}>立即使用</button>
                    <div className="tc-card-actions" onClick={(e) => e.stopPropagation()}>
                      <TemplateFavorite templateId={t.id} />
                      <TemplateShare templateId={t.id} />
                    </div>
                    <button className="tc-card-info">
                      <span className="tc-card-name">{t.name}</span>
                      <span className="tc-card-meta">{t.layer_count ?? 0} 层 · {t.ratio ?? "1:1"}</span>
                      <span className="tc-card-tags">
                        {t.festival && t.festival !== "日常" && (
                          <em className="tc-tag-festival" data-testid={`tc-tag-festival-${t.id}`}>{t.festival}</em>
                        )}
                        {[t.category, t.industry].filter(Boolean).map((tag) => (
                          <em key={tag as string}>{tag}</em>
                        ))}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
              {filtered.length === 0 && (
                <p className="tc-empty" data-testid="tc-empty">没有匹配的模板，换个筛选条件试试</p>
              )}
              {visible < filtered.length && (
                <button className="tc-load-more" data-testid="tc-load-more"
                        onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  加载更多（还有 {filtered.length - visible} 个）
                </button>
              )}
            </>
          )}
    </AppShell>
  );
}
