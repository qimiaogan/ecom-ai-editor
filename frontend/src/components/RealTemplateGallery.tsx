import { useMemo, useState } from "react";
import type { TrueTemplate } from "../api/client";
import "./RealTemplateGallery.css";

interface Props {
  templates: TrueTemplate[];
  onPick: (id: string) => void;
  activeId?: string | null;
}

const PER_CATEGORY = 4;

/** 左侧真模板库：按分类展示，首页每类 4 个，点箭头进入分类看全部。 */
export default function RealTemplateGallery({ templates, onPick, activeId }: Props) {
  const [q, setQ] = useState("");
  const [openCat, setOpenCat] = useState<string | null>(null);
  const sorted = useMemo(
    () => [...templates].sort((a, b) => (b.created_at || 0) - (a.created_at || 0)),
    [templates],
  );
  const groups = useMemo(() => {
    const map = new Map<string, TrueTemplate[]>();
    sorted.forEach((t) => {
      const key = t.category || "未分类";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    });
    return [...map.entries()].map(([name, items]) => ({ name, items }));
  }, [sorted]);
  const matches = useMemo(() => {
    const key = q.trim();
    if (!key) return null;
    return sorted.filter((t) =>
      `${t.name} ${t.category || ""} ${t.industry || ""} ${t.festival || ""} ${t.style || ""}`.includes(key),
    ).slice(0, 60);
  }, [sorted, q]);

  const renderCard = (t: TrueTemplate) => {
    const cover = t.cover
      || t.pages?.[0]?.layers?.find((l) => l.type === "image" && l.src)?.src
      || "";
    const count = t.pages?.[0]?.layers?.length ?? t.layer_count ?? 0;
    const active = activeId === t.id;
    return (
      <button key={t.id} data-testid={`ed-real-tpl-${t.id}`}
              className={`ed-real-tpl-card${active ? " active" : ""}`}
              title={`套用模板：${t.name}`}
              onClick={() => onPick(t.id)}>
        <span className="ed-real-tpl-thumb">
          {cover ? <img src={cover} alt="" loading="lazy" /> : <span>RB</span>}
          <span className="ed-real-tpl-count">{count} 层</span>
        </span>
        <span className="ed-real-tpl-name">{t.name}</span>
      </button>
    );
  };

  const searching = matches !== null;
  const detail = !searching && openCat !== null
    ? groups.find((g) => g.name === openCat) || null
    : null;

  return (
    <div className="ed-real-tpl" data-testid="ed-real-tpl-gallery">
      {detail ? (
        <div className="ed-real-tpl-detail-head">
          <button data-testid="ed-real-tpl-back" aria-label="返回分类列表"
                  onClick={() => setOpenCat(null)}>‹</button>
          <strong>{detail.name}</strong>
          <span>{detail.items.length} 款</span>
        </div>
      ) : (
        <>
          <div className="tc-group-title">模板库 · 点击套用图层</div>
          <input className="ed-real-tpl-search" data-testid="ed-real-tpl-search"
                 placeholder="搜索模板" aria-label="搜索模板"
                 value={q} onChange={(e) => setQ(e.target.value)} />
        </>
      )}
      {!detail && !searching && groups.length === 0 && (
        <p className="ed-real-tpl-empty" data-testid="ed-real-tpl-empty">暂无模板</p>
      )}
      {!detail && searching && matches.length === 0 && (
        <p className="ed-real-tpl-empty" data-testid="ed-real-tpl-empty">没有匹配的模板</p>
      )}
      {detail ? (
        <div className="ed-real-tpl-grid">{detail.items.map(renderCard)}</div>
      ) : searching ? (
        <div className="ed-real-tpl-grid">{matches!.map(renderCard)}</div>
      ) : (
        groups.map((g) => (
          <section key={g.name} className="ed-real-tpl-section" data-testid={`ed-real-tpl-section-${g.name}`}>
            <div className="ed-real-tpl-section-head">
              <span>{g.name}<em>{g.items.length}</em></span>
              <button data-testid={`ed-real-tpl-more-${g.name}`}
                      aria-label={`查看${g.name}全部模板`}
                      onClick={() => setOpenCat(g.name)}>›</button>
            </div>
            <div className="ed-real-tpl-grid">{g.items.slice(0, PER_CATEGORY).map(renderCard)}</div>
          </section>
        ))
      )}
    </div>
  );
}
