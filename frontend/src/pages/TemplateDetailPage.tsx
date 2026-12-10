import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import * as api from "../api/client";
import type { TrueTemplate } from "../api/client";
import { TemplateFavorite, TemplateShare } from "../components/TemplateActions";
import "./TemplateDetailPage.css";

const INFO_FIELDS: Array<[keyof TrueTemplate, string]> = [
  ["category", "类型"], ["ratio", "尺寸"], ["layout", "版式"], ["source_url", "来源"],
];

export default function TemplateDetailPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [templates, setTemplates] = useState<TrueTemplate[]>([]);
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    api.listTemplates().then((r) => setTemplates(r.items ?? [])).catch(() => setTemplates([]));
  }, []);

  const tpl = templates.find((t) => t.id === id) || null;
  const cover = tpl?.cover || tpl?.pages?.[0]?.layers?.find((l) => l.type === "image" && l.src)?.src || "";
  const similar = useMemo(() => templates.filter((t) => t.id !== id &&
    (t.category === tpl?.category || t.industry === tpl?.industry)).slice(0, 6), [templates, id, tpl]);

  const zoomIn = () => setZoom((z) => Math.min(300, z + 20));
  const zoomOut = () => setZoom((z) => Math.max(40, z - 20));
  const useTpl = () => nav(`/editor?template=${encodeURIComponent(id)}`);

  return (
    <div className="td-page" data-testid="template-detail-page">
      <header className="td-topbar">
        <Link to="/templates" data-testid="td-back" className="td-back">← 返回</Link>
        <span className="td-title">{tpl?.name || "模板详情"}</span>
        <TemplateFavorite templateId={id} className="td-fav" />
        <TemplateShare templateId={id} />
        <button className="btn btn-primary" data-testid="td-use" onClick={useTpl}>立即使用</button>
      </header>
      <div className="td-body">
        <main className={`td-stage${fullscreen ? " fullscreen" : ""}`} data-testid="td-stage"
              data-fullscreen={fullscreen ? "true" : "false"}>
          <div className="td-preview" data-testid="td-preview" style={{ transform: `scale(${zoom / 100})` }}>
            {cover ? <img src={cover} alt={tpl?.name || ""} /> : <span className="td-no-cover">暂无预览图</span>}
          </div>
          <div className="td-zoombar">
            <button data-testid="td-zoom-out" onClick={zoomOut}>−</button>
            <span data-testid="td-zoom-value">{zoom}%</span>
            <button data-testid="td-zoom-in" onClick={zoomIn}>＋</button>
            <button data-testid="td-fullscreen" onClick={() => setFullscreen((v) => !v)}>
              {fullscreen ? "退出全屏" : "全屏"}
            </button>
          </div>
        </main>
        <aside className="td-side">
          <section className="td-block" data-testid="td-info">
            <h3>信息</h3>
            {tpl ? INFO_FIELDS.filter(([key]) => tpl[key]).map(([key, label]) => (
              <p key={key}><span>{label}：</span>{String(tpl[key])}</p>
            )) : <p className="td-muted">模板不存在或已下架</p>}
          </section>
          <section className="td-block" data-testid="td-tags">
            <h3>标签</h3>
            <div className="td-tag-list">
              {[tpl?.festival, tpl?.category, tpl?.industry, tpl?.style, tpl?.promotion]
                .filter((v): v is string => Boolean(v && v !== "日常"))
                .map((tag) => <span key={tag}>{tag}</span>)}
            </div>
          </section>
          <section className="td-block" data-testid="td-similar">
            <h3>相似设计</h3>
            <div className="td-similar-grid">
              {similar.map((t) => (
                <button key={t.id} data-testid={`td-similar-${t.id}`}
                        onClick={() => { setZoom(100); nav(`/template/${encodeURIComponent(t.id)}`); }}>
                  {t.cover ? <img src={t.cover} alt="" loading="lazy" /> : <span className="td-no-cover">无封面</span>}
                  <em>{t.name}</em>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
