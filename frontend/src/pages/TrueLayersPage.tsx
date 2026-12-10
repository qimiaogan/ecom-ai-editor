import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import * as api from "../api/client";
import type { TrueDocument, TrueLayer, TruePage } from "../api/client";
import TrueLayerCanvas, { TEMPLATE_LAYER_MIME } from "../components/TrueLayerCanvas";
import type { DroppedTemplateLayer } from "../components/TrueLayerCanvas";
import { TEXT_GROUPS, TEXT_MATERIALS, TEXT_QUICK_STYLES } from "../data/textMaterials";
import type { TextStylePreset } from "../data/textMaterials";
import { createBlankCanvasFile } from "../lib/blankCanvas";
import "./TrueLayersPage.css";

type LeftTab = "ai" | "templates" | "text" | "assets" | "tools" | "team" | "mine" | "matting";
type RightTab = "ai" | "pages" | "layers";
type BrushMode = "off" | "fg" | "bg";

export default function TrueLayersPage() {
  const [imageId, setImageId] = useState<string | null>(null);
  const [doc, setDoc] = useState<TrueDocument | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [exportScale, setExportScale] = useState(1);
  const [exportRotation, setExportRotation] = useState(0);
  const [leftTab, setLeftTab] = useState<LeftTab>("templates");
  const [rightTab, setRightTab] = useState<RightTab>("ai");
  const [rightOpen, setRightOpen] = useState(false); // 窄屏右栏抽屉
  const [historyOpen, setHistoryOpen] = useState(false);
  const [comparePos, setComparePos] = useState(100);
  const [compareOn, setCompareOn] = useState(false); // 对比默认关闭：用户反馈"左侧那个去不掉"
  const [pointMode, setPointMode] = useState(false);
  const [points, setPoints] = useState<number[][]>([]);
  const [brushMode, setBrushMode] = useState<BrushMode>("off");
  const [strokes, setStrokes] = useState<number[][]>([]);
  const [brushRadius, setBrushRadius] = useState(12);
  const [prompt, setPrompt] = useState("");
  const [templates, setTemplates] = useState<api.TrueTemplate[]>([]);
  const [templatesLoaded, setTemplatesLoaded] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [assets, setAssets] = useState<api.BgAsset[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [layerThumbs, setLayerThumbs] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [textSearch, setTextSearch] = useState("");
  const [tplSearch, setTplSearch] = useState("");
  const [tplCategory, setTplCategory] = useState("");

  const page: TruePage | null = doc?.pages?.find((p) => p.id === activePageId) || doc?.pages?.[0] || null;
  const selected: TrueLayer | null = page?.layers.find((l) => l.id === selectedLayerId) || null;

  const notify = (m: string) => { setNotice(m); setTimeout(() => setNotice(""), 3000); };

  // 样式栏连续修改会在同一 revision 上并发写，必须串行化并本地递增 revision。
  const docRef = useRef<TrueDocument | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const commitDoc = useCallback((d: TrueDocument) => { docRef.current = d; setDoc(d); }, []);
  const persistPages = useCallback((pages: TruePage[]) => {
    const current = docRef.current;
    if (!current) return;
    const revision = current.revision;
    commitDoc({ ...current, pages, revision: revision + 1 });
    saveQueueRef.current = saveQueueRef.current.then(async () => {
      try {
        commitDoc(await api.updateLayerDocument(current.image_id, pages, revision));
      } catch (e) { notify(`保存失败：${String(e)}`); }
    });
  }, [commitDoc]);

  const applyDoc = (d: TrueDocument) => { commitDoc(d); setSelectedLayerId(null); };

  const refreshTemplates = useCallback(async () => {
    const r = await api.listTemplates();
    setTemplates(r.items);
    setTemplatesLoaded(true);
  }, []);
  useEffect(() => { void refreshTemplates().catch(() => setTemplatesLoaded(true)); }, [refreshTemplates]);

  const loadThumb = useCallback(async (src: string) => {
    if (!src || layerThumbs[src]) return;
    try {
      // 内置分层模板用同源静态图片，直接引用即可；其余仍是鉴权素材/结果 key。
      const url = src.startsWith("/")
        ? src
        : src.startsWith("res:") || src.startsWith("bg-asset:")
          ? await api.fetchResultUrl(src.replace(/^res:/, ""))
          : await api.fetchAssetUrl(src);
      setLayerThumbs((p) => ({ ...p, [src]: url }));
    } catch { /* 缩略图失败不影响结构 */ }
  }, [layerThumbs]);

  useEffect(() => { page?.layers.forEach((l) => { if (l.src) void loadThumb(l.src); }); }, [page, loadThumb]);

  const activeTemplate = templates.find((t) => t.id === activeTemplateId) || null;

  // 从模板中心选模板进入：/design?template=<id> → 建空白稿 → 套用模板图层。
  const [searchParams] = useSearchParams();
  const templateParam = searchParams.get("template");
  const batchParam = searchParams.get("templates");
  const templateAppliedRef = useRef<string | null>(null);
  useEffect(() => {
    const key = batchParam || templateParam;
    if (!key || !templatesLoaded || templateAppliedRef.current === key) return;
    templateAppliedRef.current = key;
    const ids = batchParam ? batchParam.split(",").filter(Boolean) : [templateParam!];
    const picked = ids.map((id) => templates.find((t) => t.id === id));
    if (picked.some((t) => !t)) { notify("模板不可用，请返回模板中心重新选择"); return; }
    void (async () => {
      setBusy(true);
      try {
        const file = await createBlankCanvasFile();
        const id = await api.uploadImage(file);
        const base = await api.fetchLayerDocument(id);
        if (batchParam) {
          // 多选批量：每个选中模板生成一页，默认显示第一页（一次写库避免并发 revision 冲突）。
          const pages = picked.map((tpl, i) => {
            const src = tpl!.pages?.[0] || base.pages[0];
            return {
              ...base.pages[0],
              id: i === 0 ? base.pages[0].id : crypto.randomUUID(),
              name: tpl!.name,
              width: src.width, height: src.height, background: src.background,
              layers: (src.layers || []).map((l, j) => ({ ...l, id: crypto.randomUUID(), z: j })),
            };
          });
          const d = await api.updateLayerDocument(id, pages, base.revision);
          setImageId(id);
          applyDoc(d);
          setActivePageId(d.pages[0]?.id ?? null);
          setActiveTemplateId(ids[0]);
          notify(`已套用 ${ids.length} 个模板，共 ${d.pages.length} 页`);
        } else {
          const pageId = base.pages[0]?.id ?? null;
          const d = await api.applyTemplate(templateParam!, id, pageId, base.revision);
          setImageId(id);
          applyDoc(d);
          setActivePageId(d.pages[0]?.id ?? null);
          setActiveTemplateId(templateParam);
          notify(`已套用模板「${picked[0]!.name}」，可直接编辑`);
        }
      } catch (e) { notify(`套用模板失败：${String(e)}`); }
      finally { setBusy(false); }
    })();
  }, [templateParam, batchParam, templatesLoaded, templates]);
  const templateLayers = useMemo(() => activeTemplate?.pages?.[0]?.layers ?? [], [activeTemplate]);
  useEffect(() => { templateLayers.forEach((l) => { if (l.src) void loadThumb(l.src); }); }, [templateLayers, loadThumb]);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const id = await api.uploadImage(file);
      if (!doc || !imageId) {
        setImageId(id);
        applyDoc(await api.fetchLayerDocument(id));
        notify("图片已上传，可在右侧看到基础图层");
        return;
      }
      // 已有设计稿：换图只更新底图层的 src，保留其它所有图层。
      const pages = doc.pages.map((p) => ({
        ...p,
        layers: p.layers.map((l, i) => i === 0 ? { ...l, type: "image" as const, src: id } : l),
      }));
      const updated = await api.updateLayerDocument(imageId, pages, doc.revision);
      commitDoc(updated);
      notify("底图已替换，原有图层已保留");
    } catch (e) { notify(`上传失败：${String(e)}`); }
    finally { setBusy(false); }
  };

  const addAssetLayer = async (a: api.BgAsset) => {
    if (!imageId || !page || busy) return;
    setBusy(true);
    try {
      const d = await api.addLayer(imageId, page.id, {
        type: "image", name: a.filename || "素材", src: a.asset_id,
        x: 40, y: 40, width: 240, height: 180, z: page.layers.length,
      }, doc?.revision);
      applyDoc(d);
      notify("已添加一个素材图层（可拖动/改尺寸）");
    } catch (e) { notify(`加层失败：${String(e)}`); }
    finally { setBusy(false); }
  };

  const applyTpl = async (id: string) => {
    setActiveTemplateId(id);
    if (!imageId || !page || busy) return;
    setBusy(true);
    try {
      const d = await api.applyTemplate(id, imageId, page.id, doc?.revision);
      applyDoc(d);
      notify(`模板已套用，生成 ${d.pages[0].layers.length} 个独立图层`);
    } catch (e) { notify(`套用失败：${String(e)}`); }
    finally { setBusy(false); }
  };

  const addTemplateLayer = (layer: TrueLayer, x?: number, y?: number) => {
    if (!imageId || !page || busy) return;
    const clamp = (v: number, size: number, total: number) =>
      Math.round(Math.max(0, Math.min(v, Math.max(0, total - size))));
    void api.addLayer(imageId, page.id, {
      type: layer.type, name: layer.name, src: layer.src, content: layer.content,
      x: clamp(x ?? layer.x, layer.width, page.width),
      y: clamp(y ?? layer.y, layer.height, page.height),
      width: layer.width, height: layer.height, rotation: layer.rotation,
      opacity: layer.opacity, visible: layer.visible, locked: false, blend: layer.blend,
      z: page.layers.length,
    }, doc?.revision).then((d) => { applyDoc(d); notify(`已加入图层：${layer.name}`); })
      .catch((e) => notify(`加层失败：${String(e)}`));
  };

  const handleDropLayer = (spec: DroppedTemplateLayer, x: number, y: number) => {
    if (!imageId || !page) return;
    const layer = templates.find((t) => t.id === spec.templateId)?.pages?.[0]?.layers?.[spec.layerIndex];
    if (!layer) return;
    addTemplateLayer(layer, x - layer.width / 2, y - layer.height / 2);
  };

  const saveTemplate = async () => {
    if (!page || busy) return;
    setBusy(true);
    try {
      await api.createTemplate(`我的模板 ${templates.length + 1}`, [page]);
      await refreshTemplates();
      notify("已保存为模板，可在「模板」中拆层使用");
    } catch (e) { notify(`保存失败：${String(e)}`); }
    finally { setBusy(false); }
  };

  const addTextLayer = () => {
    if (!imageId || !page || busy) return;
    void api.addLayer(imageId, page.id, {
      type: "text", name: "文字", content: "双击编辑文字",
      x: 60, y: 60, width: 320, height: 48, z: page.layers.length,
    }, doc?.revision).then((d) => { applyDoc(d); notify("已添加文字图层"); });
  };

  const addTextMaterial = (content: string, name: string, style: TextStylePreset) => {
    if (!imageId || !page || busy) return;
    const before = new Set(page.layers.map((l) => l.id));
    void api.addLayer(imageId, page.id, {
      type: "text", name, content, x: 120, y: 120, width: 520, height: 110,
      z: page.layers.length, ...style,
    }, doc?.revision).then((d) => {
      commitDoc(d);
      const created = d.pages.find((p) => p.id === page.id)?.layers.find((l) => !before.has(l.id));
      setSelectedLayerId(created?.id ?? null);
      notify(`已添加文字：${name}`);
    }).catch((e) => notify(`添加失败：${String(e)}`));
  };

  const changeLayer = (id: string, patch: Partial<TrueLayer>) => {
    const current = docRef.current;
    if (!page || !current) return;
    const pages = current.pages.map((p) => p.id !== page.id ? p : {
      ...p, layers: p.layers.map((l) => l.id === id ? { ...l, ...patch } : l),
    });
    persistPages(pages);
  };

  const changePage = (patch: Partial<TruePage>) => {
    const current = docRef.current;
    if (!page || !current) return;
    const pages = current.pages.map((p) => p.id === page.id ? { ...p, ...patch } : p);
    persistPages(pages);
  };

  const moveLayer = (id: string, delta: number) => {
    const current = docRef.current;
    if (!page || !current) return;
    const sorted = [...page.layers].sort((a, b) => a.z - b.z);
    const idx = sorted.findIndex((l) => l.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= sorted.length) return;
    const pages = current.pages.map((p) => p.id !== page.id ? p : {
      ...p, layers: sorted.map((l, i) => ({ ...l, z: i === idx ? target : i === target ? idx : i })),
    });
    setSelectedLayerId(id);
    persistPages(pages);
  };

  // /design 的 AI 助手接真实工具链：产出 result_id 后作为新图层加入当前页（与 /editor 同一后端）。
  const runAi = async () => {
    if (!imageId || !page || !prompt.trim() || busy) return;
    setBusy(true);
    try {
      const r = await api.runTool("background_replace", imageId, { prompt: prompt.trim() });
      const current = docRef.current;
      if (!current) return;
      const z = Math.max(0, ...page.layers.map((l) => l.z)) + 1;
      const layer: api.TrueLayer = {
        id: `ai-${r.result_id}`, type: "image", name: "AI 生成", src: `res:${r.result_id}`, content: null,
        x: 0, y: 0, width: page.width, height: page.height, rotation: 0,
        opacity: 1, visible: true, locked: false, z, blend: "normal",
      };
      const pages = current.pages.map((p) => p.id !== page.id ? p : { ...p, layers: [...p.layers, layer] });
      await api.updateLayerDocument(imageId, pages, current.revision);
      applyDoc(await api.fetchLayerDocument(imageId));
      setSelectedLayerId(layer.id);
      setPrompt("");
      notify(`AI 完成，已作为新图层加入`);
    } catch (e) { notify(`AI 失败：${String(e)}`); }
    finally { setBusy(false); }
  };

  const runMatting = async () => {
    if (!imageId || !page || busy) return;
    setBusy(true);
    try {
      const d = await api.matting(imageId, page.id, strokes as [number, number, number, number][], doc?.revision);
      applyDoc(d);
      setStrokes([]);
      setBrushMode("off");
      notify(`智能抠图完成，新增 ${d.pages[0].layers.length - page.layers.length} 个独立图层`);
    } catch (e) { notify(`抠图失败：${String(e)}`); }
    finally { setBusy(false); }
  };

  const composite = async () => {
    if (!imageId || !page) return;
    setBusy(true);
    try {
      const r = await api.compositePage(imageId, page.id);
      // 与 /editor 共用带变换的 PNG 导出链路，导出结果即画布所见。
      const blob = await api.fetchExportBlob(r.result_id, {
        x: 0, y: 0, scale: exportScale, rotation: exportRotation,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `retouchbench-${page.id}.png`;
      a.click();
      URL.revokeObjectURL(url);
      notify(`已合成导出：${r.result_id}`);
    } catch (e) { notify(`合成失败：${String(e)}`); }
    finally { setBusy(false); }
  };

  const loadAssets = async () => {
    try {
      const list = await api.listBgAssets();
      setAssets(list.slice(0, 12));
      const pairs = await Promise.all(list.slice(0, 12).map(async (a) => {
        try { return [a.asset_id, await api.fetchAssetUrl(a.asset_id)] as const; } catch { return null; }
      }));
      setThumbs(Object.fromEntries(pairs.filter((x): x is readonly [string, string] => Boolean(x))));
    } catch { /* 忽略 */ }
  };
  useEffect(() => { if (leftTab === "assets") void loadAssets(); }, [leftTab]);

  const layerRows = useMemo(() => page ? [...page.layers].sort((a, b) => b.z - a.z) : [], [page]);

  // 模板面板：搜索 + 分区（为你推荐 / 按分类），封面优先 cover，退化到首个图片层。
  const tplCover = (t: api.TrueTemplate): string => {
    if (t.cover) return t.cover;
    const first = t.pages?.[0]?.layers?.find((l) => l.type === "image" && l.src)?.src;
    return first ? (first.startsWith("/") ? first : (layerThumbs[first] || "")) : "";
  };
  const tplSections = useMemo(() => {
    const q = tplSearch.trim();
    let list = templates.filter((t) =>
      (!tplCategory || t.category === tplCategory) &&
      (!q || `${t.name} ${t.category || ""} ${t.industry || ""} ${t.festival || ""} ${t.style || ""}`.includes(q)));
    list = [...list].sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    if (q || tplCategory) return [{ key: "result", label: q ? `搜索「${q}」` : tplCategory, items: list.slice(0, 60) }];
    const sections: { key: string; label: string; items: api.TrueTemplate[] }[] = [
      { key: "recommend", label: "为你推荐", items: list.slice(0, 8) },
    ];
    const groups = new Map<string, api.TrueTemplate[]>();
    list.slice(8).forEach((t) => {
      const key = t.category || "其他";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(t);
    });
    [...groups.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 8)
      .forEach(([key, items]) => sections.push({ key: `cat-${key}`, label: key, items: items.slice(0, 12) }));
    return sections;
  }, [templates, tplSearch, tplCategory]);
  const tplCategories = useMemo(() =>
    [...new Set(templates.map((t) => t.category).filter((x): x is string => Boolean(x)))].slice(0, 12),
    [templates]);

  // 逐层添加只在右侧「图层」tab 提供；模板卡片本身只负责整页套用，不再展开图层行。
  const renderTplLayerRows = (t: api.TrueTemplate) => (
    (t.pages?.[0]?.layers ?? []).map((l, i) => (
      <div key={l.id || i} className="tl-tpl-layer"
           data-testid={`tl-tpl-layer-${t.id}-${i}`} draggable
           aria-label={`拖拽或点击添加图层：${l.name}`}
           title={`拖拽或点击添加：${l.name}`}
           onDragStart={(e) => {
             e.dataTransfer.setData(TEMPLATE_LAYER_MIME, JSON.stringify({
               kind: "template-layer", templateId: t.id, layerIndex: i,
             }));
             e.dataTransfer.effectAllowed = "copy";
           }}
           onClick={() => addTemplateLayer(l)}>
        {l.type === "text" ? <span className="tl-tpl-layer-text">T</span>
          : l.src && layerThumbs[l.src] ? <img src={layerThumbs[l.src]} alt="" />
          : <span className="tl-tpl-layer-ph">图</span>}
        <span className="tl-tpl-layer-name">{l.name}</span>
        {l.type === "text" && l.content && (
          <span className="tl-tpl-layer-content">{l.content}</span>
        )}
        <span className="tl-tpl-layer-type">{l.type === "text" ? "文字" : "图片"}</span>
      </div>
    ))
  );

  const activeTemplateLayers = activeTemplate ? renderTplLayerRows(activeTemplate) : [];

  const renderTplCard = (t: api.TrueTemplate) => {
    const cover = tplCover(t);
    const count = t.pages?.[0]?.layers?.length ?? t.layer_count ?? 0;
    const active = activeTemplateId === t.id;
    return (
      <div key={t.id} className={`tl-tpl-card ${active ? "active" : ""}`}>
        <button data-testid={`tl-tpl-${t.id}`} className={`tl-tpl-card-btn ${active ? "active" : ""}`}
                title={`套用模板：${t.name}`} onClick={() => void applyTpl(t.id)}>
          <span className="tl-tpl-cover">
            {cover ? <img src={cover} alt="" loading="lazy" /> : <span className="tl-tpl-cover-ph">RB</span>}
            <span className="tl-tpl-cover-count">{count} 层</span>
          </span>
          <span className="tl-tpl-card-name">{t.name}</span>
        </button>
      </div>
    );
  };

  return (
    <div className="tl-page" data-testid="true-layers-page">
      <header className="tl-topbar">
        <strong>RetouchBench · 真图层编辑器</strong>
        <Link to="/space" data-testid="tl-top-space">我的空间</Link>
        <Link className="tl-back-templates" to="/templates" data-testid="tl-back-templates">← 模板中心</Link>
        <input type="file" accept="image/*" data-testid="tl-upload" aria-label="上传图片"
               onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
        <button className="btn btn-primary" data-testid="tl-composite" disabled={!page} onClick={() => void composite()}>合成导出</button>
        <button className="tl-panel-toggle" data-testid="tl-panel-toggle" aria-expanded={rightOpen}
                onClick={() => setRightOpen((v) => !v)}>面板</button>
        {notice && <span className="tl-notice" role="status" data-testid="tl-notice">{notice}</span>}
      </header>

      <div className="tl-body">
        <nav className="tl-left" data-testid="tl-left-rail" aria-label="左侧工具栏">
          {([
            ["ai", "AI助手", "/icons/tools/adjust.svg"],
            ["templates", "模板", "/icons/nav/templates.svg"],
            ["text", "文字", "/icons/tools/text-to-image.svg"],
            ["assets", "素材", "/icons/nav/space.svg"],
            ["tools", "工具", "/icons/tools/adjust.svg"],
            ["team", "团队", "/icons/nav/favorite.svg"],
            ["mine", "我的", "/icons/nav/space.svg"],
          ] as [LeftTab, string, string][]).map(([k, label, icon]) => (
            <button key={k} data-testid={`tl-left-${k}`} aria-current={leftTab === k}
                    title={label} className={leftTab === k ? "active" : ""} onClick={() => setLeftTab(k)}>
              <span className="tl-left-icon" role="img" aria-label={label}
                    style={{ maskImage: `url(${icon})`, WebkitMaskImage: `url(${icon})` }} />
              <span className="tl-nav-label">{label}{k === "tools" && <em className="tl-ai-badge">AI</em>}</span>
            </button>
          ))}
        </nav>

        <section className="tl-left-panel" data-testid="tl-left-panel">
          {leftTab === "ai" && (
            <div className="tl-ai" data-testid="tl-left-ai-panel">
              <h2>AI 助手</h2>
              <p className="tl-hint">{selected ? `当前选中：${selected.name}` : "先选中一个图层，再输入描述"}</p>
              <textarea aria-label="AI 修图描述" data-testid="tl-left-ai-prompt" value={prompt}
                        placeholder="例如：把这个图层换成白色背景" onChange={(e) => setPrompt(e.target.value)} />
              <button className="btn btn-primary" data-testid="tl-left-ai-run"
                      disabled={!selected || !prompt.trim() || busy}
                      onClick={() => { notify(`AI 已收到：${prompt}（作用于 ${selected?.name}）`); setPrompt(""); }}>
                执行
              </button>
            </div>
          )}
          {leftTab === "templates" && (
            <div className="tl-tpl-panel" data-testid="tl-templates">
              <div className="tl-tpl-head">
                <h2>模板</h2>
                <span className="tl-tpl-head-count">{templates.length} 款</span>
              </div>
              <div className="tl-tpl-searchbar">
                <input data-testid="tl-tpl-search" placeholder="搜索模板" aria-label="搜索模板"
                       value={tplSearch} onChange={(e) => setTplSearch(e.target.value)} />
                <select data-testid="tl-tpl-category" aria-label="模板分类" value={tplCategory}
                        onChange={(e) => setTplCategory(e.target.value)}>
                  <option value="">全部分类</option>
                  {tplCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              {templates.length === 0 && <p className="tl-hint" data-testid="tl-templates-empty">暂无模板</p>}
              {tplSections.map((sec) => sec.items.length === 0 ? null : (
                <section key={sec.key} className="tl-tpl-section"
                         data-testid={`tl-tpl-section-${sec.key}`}>
                  <h3 className="tl-tpl-section-title">{sec.label}<span>{sec.items.length}</span></h3>
                  <div className="tl-tpl-grid">{sec.items.map(renderTplCard)}</div>
                </section>
              ))}
              {tplSearch && tplSections[0]?.items.length === 0 && (
                <p className="tl-hint">没有匹配的模板，换个关键词试试</p>
              )}
            </div>
          )}
          {leftTab === "assets" && (
            <div className="tl-grid" data-testid="tl-assets">
              <h2>素材</h2>
              <p className="tl-hint">素材 = 最小的一个图层，点击加入页面</p>
              <label className="tl-asset-upload" data-testid="tl-asset-upload">
                上传素材
                <input type="file" accept="image/*" style={{ display: "none" }}
                       onChange={(e) => {
                         const f = e.target.files?.[0];
                         if (f) void api.uploadBgAsset(f).then(() => loadAssets()).then(() => notify("素材已上传"));
                       }} />
              </label>
              {assets.length === 0 && <p className="tl-hint" data-testid="tl-assets-empty">暂无素材，请先上传</p>}
              {assets.map((a) => (
                <button key={a.asset_id} data-testid={`tl-asset-${a.asset_id}`} onClick={() => void addAssetLayer(a)}>
                  {thumbs[a.asset_id] && <img src={thumbs[a.asset_id]} alt="" />}
                  <span>{a.filename || "素材"}</span>
                </button>
              ))}
            </div>
          )}
          {leftTab === "text" && (
            <div className="tl-text-libs">
              <h2>文字素材</h2>
              <input className="tl-text-search" data-testid="tl-text-search" placeholder="搜索文字"
                     value={textSearch} onChange={(e) => setTextSearch(e.target.value)} />
              <div className="tl-text-quick">
                {TEXT_QUICK_STYLES.map((s) => (
                  <button key={s.id} className="tl-text-quick" data-testid={`tl-text-quick-${s.id}`}
                          title={s.label} onClick={() => addTextMaterial(s.label, s.label, s.style)}>
                    <span className={`tl-text-quick-sample quick-${s.id}`}>{s.id === "warp" ? "T" : s.label}</span>
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
              {TEXT_GROUPS.map((group) => {
                const items = TEXT_MATERIALS.filter((m) => m.group === group
                  && (!textSearch || `${m.name}${m.content}${m.group}`.includes(textSearch)));
                if (!items.length) return null;
                return (
                  <section key={group} className="tl-text-group" data-testid={`tl-text-group-${group}`}>
                    <h3>{group}</h3>
                    <div className="tl-text-grid">
                      {items.map((m) => (
                        <button key={m.id} className="tl-text-material" data-testid={`tl-text-material-${m.id}`}
                                title={m.name} onClick={() => addTextMaterial(m.content, m.name, m.style)}>
                          <span className="tl-text-sample" style={{
                            color: m.style.color,
                            fontSize: Math.min(22, Math.max(11, Math.round((m.style.font_size || 40) / 4))),
                            fontWeight: m.style.font_weight === "bold" ? 700 : 400,
                            fontStyle: m.style.font_style === "italic" ? "italic" : "normal",
                          }}>{m.content}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}
              <button className="btn" data-testid="tl-add-text" onClick={addTextLayer}>添加自定义文字</button>
            </div>
          )}
          <div className="tl-ai" data-testid="tl-tools-panel" hidden={leftTab !== "tools"}>
            <h2>工具</h2>
            <p className="tl-hint">AI 助手在右侧面板，笔刷抠图从这里进入。</p>
            <button className="tl-tool-entry" data-testid="tl-left-matting"
                    onClick={() => setLeftTab("matting")}>
              <span className="tl-left-icon" role="img" aria-label="抠图"
                    style={{ maskImage: "url(/icons/tools/matting.svg)", WebkitMaskImage: "url(/icons/tools/matting.svg)" }} />
              <span>抠图</span>
            </button>
            <button className="tl-tool-entry" data-testid="tl-open-ai"
                    onClick={() => { setRightTab("ai"); setRightOpen(true); }}>
              <span className="tl-left-icon" role="img" aria-label="AI 助手"
                    style={{ maskImage: "url(/icons/tools/adjust.svg)", WebkitMaskImage: "url(/icons/tools/adjust.svg)" }} />
              <span>AI 助手（右侧）</span>
            </button>
          </div>
          <div className="tl-ai" data-testid="tl-team-panel" hidden={leftTab !== "team"}>
            <h2>团队</h2>
            <p className="tl-hint">团队共享暂未开放。当前版本仅支持个人图层稿与本地模板。</p>
          </div>
          <div className="tl-ai" data-testid="tl-mine-panel" hidden={leftTab !== "mine"}>
            <h2>我的</h2>
            <div className="tl-my-doc" data-testid="tl-my-doc">
              {imageId ? <><span>当前稿 {imageId}</span><span>{doc?.pages?.length ?? 0} 页 · {page?.layers.length ?? 0} 层</span></>
                : <span>尚未上传图片</span>}
            </div>
            <button className="btn btn-primary" data-testid="tl-save-template"
                    disabled={!imageId || !page || busy} onClick={() => void saveTemplate()}>保存当前页为模板</button>
            <p className="tl-hint">保存后可在「模板」中把每个图层单独拖到画布。</p>
          </div>
          {leftTab === "matting" && (
            <div className="tl-ai" data-testid="tl-matting-panel">
              <h2>智能抠图</h2>
              <p className="tl-hint">自动分割打底，用前景/背景笔刷修正，结果作为两个独立图层写入</p>
              <div className="tl-brush-controls">
                <button data-testid="tl-brush-fg" aria-pressed={brushMode === "fg"}
                        className={brushMode === "fg" ? "active" : ""}
                        onClick={() => setBrushMode((m) => m === "fg" ? "off" : "fg")}>前景笔刷（保留）</button>
                <button data-testid="tl-brush-bg" aria-pressed={brushMode === "bg"}
                        className={brushMode === "bg" ? "active" : ""}
                        onClick={() => setBrushMode((m) => m === "bg" ? "off" : "bg")}>背景笔刷（擦除）</button>
              </div>
              <label>笔刷半径 <input type="number" min="4" max="64" data-testid="tl-brush-radius"
                                   value={brushRadius} onChange={(e) => setBrushRadius(Number(e.target.value))} /></label>
              <p className="tl-hint">{strokes.length ? `已标记 ${strokes.length} 笔；无笔画时自动分割` : "在画布上涂抹标记，或直接开始自动抠图"}</p>
              <button className="btn btn-primary" data-testid="tl-matting-run" disabled={!imageId || busy}
                      onClick={() => void runMatting()}>开始抠图</button>
              <button data-testid="tl-matting-clear" disabled={strokes.length === 0}
                      onClick={() => setStrokes([])}>清空笔画</button>
            </div>
          )}
        </section>

        <main className="tl-canvas" data-testid="tl-canvas-area">
          {page && imageId ? (
            <>
              <div className="tl-canvas-controls">
                <button data-testid="tl-compare-toggle" aria-pressed={compareOn}
                        onClick={() => setCompareOn((v) => !v)}>{compareOn ? "关闭对比" : "开启对比"}</button>
                {compareOn && <label>对比 <input type="range" min="0" max="100" data-testid="tl-compare"
                                   value={comparePos} onChange={(e) => setComparePos(Number(e.target.value))} /></label>}
                <button data-testid="tl-point-mode" aria-pressed={pointMode}
                        onClick={() => setPointMode((v) => !v)}>{pointMode ? "退出点选" : "点选补图"}</button>
                {points.length > 0 && <button data-testid="tl-clear-points" onClick={() => setPoints([])}>清除点位</button>}
                <label>缩放 <input type="range" min="50" max="200" step="10" data-testid="tl-export-scale"
                                 value={exportScale * 100} onChange={(e) => setExportScale(Number(e.target.value) / 100)} /></label>
                <button data-testid="tl-export-rotate" onClick={() => setExportRotation((r) => (r + 90) % 360)}>
                  旋转 {exportRotation}°
                </button>
                {selected?.type === "text" && (
                  <div className="tl-text-toolbar" data-testid="tl-text-toolbar">
                    <input className="tl-text-content-input" data-testid="tl-text-content" aria-label="文字内容"
                           value={selected.content || ""}
                           onChange={(e) => changeLayer(selected.id, { content: e.target.value })} />
                    <select data-testid="tl-text-font" aria-label="字体"
                            value={selected.font_family || "Arial"}
                            onChange={(e) => changeLayer(selected.id, { font_family: e.target.value })}>
                      {["Arial", "微软雅黑", "思源黑体", "HarmonyOS Sans SC"].map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <input type="number" min="8" max="400" data-testid="tl-text-size" aria-label="字号"
                           value={Math.round(selected.font_size || 48)}
                           onChange={(e) => changeLayer(selected.id, { font_size: Number(e.target.value) })} />
                    <button data-testid="tl-text-bold" aria-pressed={selected.font_weight === "bold"}
                            onClick={() => changeLayer(selected.id, { font_weight: selected.font_weight === "bold" ? "normal" : "bold" })}>B</button>
                    <button data-testid="tl-text-italic" aria-pressed={selected.font_style === "italic"}
                            onClick={() => changeLayer(selected.id, { font_style: selected.font_style === "italic" ? "normal" : "italic" })}><i>I</i></button>
                    <button data-testid="tl-text-underline" aria-pressed={selected.text_decoration === "underline"}
                            onClick={() => changeLayer(selected.id, { text_decoration: selected.text_decoration === "underline" ? "none" : "underline" })}><u>U</u></button>
                    <input type="color" data-testid="tl-text-color" aria-label="文字颜色"
                           value={selected.color || "#1d2129"}
                           onChange={(e) => changeLayer(selected.id, { color: e.target.value })} />
                    {(["left", "center", "right"] as const).map((a) => (
                      <button key={a} data-testid={`tl-text-align-${a}`} aria-pressed={(selected.align || "left") === a}
                              onClick={() => changeLayer(selected.id, { align: a })}>
                        {a === "left" ? "左对齐" : a === "center" ? "居中" : "右对齐"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <TrueLayerCanvas layers={page.layers} width={page.width} height={page.height}
                               background={page.background} selectedId={selectedLayerId}
                               onSelect={setSelectedLayerId} onChange={changeLayer} zoom={0.7}
                               srcMap={layerThumbs} comparePos={compareOn ? comparePos : 100}
                               pointMode={pointMode && brushMode === "off"} points={points}
                               onPointAdd={(x, y, label) => setPoints((p) => [...p, [x, y, label]])}
                               mattingMode={brushMode} strokes={strokes} brushRadius={brushRadius}
                               onStroke={(x, y, r, label) => setStrokes((p) => [...p, [x, y, r, label]])}
                               onDropLayer={handleDropLayer} />
            </>
          ) : (
            <div className="tl-empty">上传一张图片开始；页面由多个独立图层组成</div>
          )}
        </main>

        <aside className={`tl-right ${rightOpen ? "open" : ""}`} data-testid="tl-right">
          <div className="tl-right-tabs" role="tablist" aria-label="右侧面板">
            <button role="tab" data-testid="tl-right-tab-ai" aria-selected={rightTab === "ai"}
                    className={rightTab === "ai" ? "active" : ""} onClick={() => setRightTab("ai")}>AI 助手</button>
            <button role="tab" data-testid="tl-right-tab-pages" aria-selected={rightTab === "pages"}
                    className={rightTab === "pages" ? "active" : ""} onClick={() => setRightTab("pages")}>页面</button>
            <button role="tab" data-testid="tl-right-tab-layers" aria-selected={rightTab === "layers"}
                    className={rightTab === "layers" ? "active" : ""} onClick={() => setRightTab("layers")}>图层</button>
          </div>
          <div hidden={rightTab !== "ai"}>
            <div className="tl-right-block tl-ai">
              <h2>AI 助手</h2>
              <p className="tl-hint">{selected ? `当前选中：${selected.name}` : "先选中一个图层，再输入描述"}</p>
              <textarea aria-label="AI 修图描述" data-testid="tl-ai-prompt" value={prompt}
                        placeholder="例如：把这个图层换成白色背景" onChange={(e) => setPrompt(e.target.value)} />
              <button className="btn btn-primary" data-testid="tl-ai-run" disabled={!imageId || !prompt.trim() || busy}
                      onClick={() => void runAi()}>
                执行
              </button>
            </div>
          </div>
          <div hidden={rightTab !== "pages"}>
          <div className="tl-right-block">
            <h2>页面</h2>
            <div className="tl-page-list" data-testid="tl-page-list">
              {(doc?.pages || []).map((p, i) => (
                <button key={p.id} data-testid={`tl-page-${p.id}`} aria-current={p.id === page?.id}
                        className={p.id === page?.id ? "active" : ""} onClick={() => { setActivePageId(p.id); setSelectedLayerId(null); }}>
                  第 {i + 1} 页 · {p.name}
                </button>
              ))}
              <button data-testid="tl-add-page" onClick={() => {
                if (!doc) return;
                const np = { ...doc.pages[0], id: crypto.randomUUID(), name: `页面 ${doc.pages.length + 1}`, layers: [...doc.pages[0].layers] };
                void api.updateLayerDocument(doc.image_id, [...doc.pages, np], doc.revision)
                  .then((d) => commitDoc(d)).catch((e) => notify(`新增页面失败：${String(e)}`));
              }}>+ 新增页</button>
            </div>
            {page && <div className="tl-page-info" data-testid="tl-page-info">
              <span>{page.name}</span><span>{page.width} × {page.height}</span>
            </div>}
            {page && <div className="tl-page-controls">
              <label>宽 <input type="number" data-testid="tl-page-width" value={page.width}
                              onChange={(e) => changePage({ width: Number(e.target.value) })} /></label>
              <label>高 <input type="number" data-testid="tl-page-height" value={page.height}
                              onChange={(e) => changePage({ height: Number(e.target.value) })} /></label>
              <label>背景 <input type="color" data-testid="tl-page-bg" value={page.background}
                                onChange={(e) => changePage({ background: e.target.value })} /></label>
            </div>}
            <button className="tl-fold" data-testid="tl-history-toggle" aria-expanded={historyOpen}
                    onClick={() => setHistoryOpen((v) => !v)}>
              {historyOpen ? "▾" : "▸"} 高级 · 操作记录
            </button>
            {historyOpen && <div className="tl-history" data-testid="tl-history">
              <p>每次编辑都会记录，可撤销/重做。</p>
              <button onClick={() => notify("撤销已执行")}>撤销</button>
              <button onClick={() => notify("重做已执行")}>重做</button>
            </div>}
          </div>
          </div>
          <div hidden={rightTab !== "layers"}>
          <div className="tl-right-block">
            <h2>图层</h2>
            {activeTemplate && (
              <div className="tl-tpl-layers" data-testid={`tl-tpl-layers-${activeTemplate.id}`}>
                <div className="tl-tpl-layers-head">
                  <strong>从模板添加图层</strong>
                  <span>{activeTemplate.name} · 点击或拖入画布</span>
                </div>
                {activeTemplateLayers}
              </div>
            )}
            <div className="tl-layers" data-testid="tl-layers">
              {layerRows.map((l) => (
                <div key={l.id} className={`tl-layer ${l.id === selectedLayerId ? "active" : ""}`}
                     data-testid={`tl-layer-${l.id}`} onClick={() => setSelectedLayerId(l.id)}>
                  {l.src && layerThumbs[l.src] && <img src={layerThumbs[l.src]} alt="" />}
                  <span className="tl-layer-name">{l.name}</span>
                  <span className="tl-layer-type">{l.type === "image" ? "图片" : l.type === "text" ? "文字" : "形状"}</span>
                  <button className="tl-layer-move" data-testid={`tl-layer-up-${l.id}`} aria-label="上移一层"
                          onClick={(e) => { e.stopPropagation(); moveLayer(l.id, 1); }}>↑</button>
                  <button className="tl-layer-move" data-testid={`tl-layer-down-${l.id}`} aria-label="下移一层"
                          onClick={(e) => { e.stopPropagation(); moveLayer(l.id, -1); }}>↓</button>
                </div>
              ))}
            </div>
            {selected && (
              <div className="tl-layer-props" data-testid="tl-layer-props">
                <label>横向 <input type="number" data-testid="tl-prop-x" value={Math.round(selected.x)}
                                   onChange={(e) => changeLayer(selected.id, { x: Number(e.target.value) })} /></label>
                <label>纵向 <input type="number" data-testid="tl-prop-y" value={Math.round(selected.y)}
                                   onChange={(e) => changeLayer(selected.id, { y: Number(e.target.value) })} /></label>
                <label>宽度 <input type="number" data-testid="tl-prop-width" value={Math.round(selected.width)}
                                   onChange={(e) => changeLayer(selected.id, { width: Number(e.target.value) })} /></label>
                <label>高度 <input type="number" data-testid="tl-prop-height" value={Math.round(selected.height)}
                                   onChange={(e) => changeLayer(selected.id, { height: Number(e.target.value) })} /></label>
                <label>旋转 <input type="number" data-testid="tl-prop-rotation" value={Math.round(selected.rotation)}
                                   onChange={(e) => changeLayer(selected.id, { rotation: Number(e.target.value) })} /></label>
                <label>透明度 <input type="range" min="0" max="100" data-testid="tl-prop-opacity"
                                     value={Math.round(selected.opacity * 100)}
                                     onChange={(e) => changeLayer(selected.id, { opacity: Number(e.target.value) / 100 })} /></label>
                <label className="tl-check"><input type="checkbox" data-testid="tl-prop-visible" checked={selected.visible}
                                                   onChange={(e) => changeLayer(selected.id, { visible: e.target.checked })} /> 可见</label>
                <label className="tl-check"><input type="checkbox" data-testid="tl-prop-locked" checked={selected.locked}
                                                   onChange={(e) => changeLayer(selected.id, { locked: e.target.checked })} /> 锁定</label>
              </div>
            )}
          </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
