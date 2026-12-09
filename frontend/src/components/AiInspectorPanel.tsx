import { useEffect, useState } from "react";
import * as api from "../api/client";
import { HOME_TEMPLATES } from "../data/home";
import "./AiInspectorPanel.css";

type Tab = "chat" | "assets" | "templates";

interface Props {
  imageId: string | null;
  onRun: (name: string, params: Record<string, unknown>) => Promise<void>;
  onExample: (text: string) => void;
}

const AI_TOOLS = [
  { name: "background_replace", label: "换背景" },
  { name: "recolor", label: "局部改色" },
  { name: "erase", label: "去杂物" },
  { name: "replace_region", label: "局部替换" },
];

export default function AiInspectorPanel({ imageId, onRun, onExample }: Props) {
  const [tab, setTab] = useState<Tab>("chat");
  const [text, setText] = useState("");
  const [tool, setTool] = useState(AI_TOOLS[0].name);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [assets, setAssets] = useState<api.BgAsset[]>([]);
  const [assetThumbs, setAssetThumbs] = useState<Record<string, string>>({});
  const [assetError, setAssetError] = useState("");

  useEffect(() => {
    if (tab !== "assets") return;
    api.listBgAssets().then(async (list) => {
      setAssets(list);
      // 素材端点需 JWT，<img src> 直连会 401；逐个转 blob URL，失败仅影响该缩略图。
      const entries = await Promise.all(list.map(async (a) => {
        try { return [a.asset_id, await api.fetchAssetUrl(a.asset_id)] as const; }
        catch { return null; }
      }));
      setAssetThumbs(Object.fromEntries(entries.filter((e): e is readonly [string, string] => Boolean(e))));
    }).catch((e) => setAssetError(String(e?.message || e)));
  }, [tab]);

  const submit = async () => {
    if (!text.trim() || !imageId || busy) return;
    setBusy(true);
    const prompt = text.trim();
    setLog((l) => [`我：${prompt}`, ...l]);
    setText("");
    try {
      if (tool === "background_replace") {
        await onRun(tool, { prompt, solid_color: "#ffffff" });
      } else {
        await onRun(tool, { prompt });
      }
      setLog((l) => [`AI：已执行「${AI_TOOLS.find((t) => t.name === tool)?.label}」，结果已作为新图层叠加到画布`, ...l]);
    } catch (e) {
      setLog((l) => [`AI：执行失败 ${e instanceof Error ? e.message : String(e)}`, ...l]);
    } finally {
      setBusy(false);
    }
  };

  // 素材 = 最小的一个图层：用 background_replace + bg_asset_id 把素材换成当前页面背景层，
  // 服务端图层文档会新增一条独立图层记录。
  const addAsset = async (a: api.BgAsset) => {
    if (!imageId || busy) return;
    setBusy(true);
    try {
      await onRun("background_replace", { bg_asset_id: a.asset_id, prompt: "" });
      setLog((l) => [`素材图层：${a.filename || a.asset_id} 已加入当前页面`, ...l]);
      setTab("chat");
    } catch (e) {
      setAssetError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // 模板 = 多图层叠加：按顺序跑「换背景 + 局部改色 + 去杂物」产生多条图层，
  // 每条结果都由 snapshotLayers 写入服务端 LayerDocument，形成独立图层行。
  const applyTemplate = async (prompt: string, title: string) => {
    if (!imageId || busy) return;
    setBusy(true);
    onExample(prompt);
    try {
      await onRun("background_replace", { prompt, solid_color: "#ffffff" });
      await onRun("recolor", { target_color: "#C8102E", strength: 0.6 });
      await onRun("erase", { prompt: "清除画面中多余杂物" });
      setLog((l) => [`模板：${title} 已套用，画布生成 3 个独立图层`, ...l]);
      setTab("chat");
    } catch (e) {
      setLog((l) => [`模板套用失败：${e instanceof Error ? e.message : String(e)}`, ...l]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ai-panel" data-testid="ai-inspector">
      <div className="ai-tabs" role="tablist" aria-label="AI 面板">
        <button role="tab" aria-selected={tab === "chat"} data-testid="ai-tab-chat"
                onClick={() => setTab("chat")}>AI 对话</button>
        <button role="tab" aria-selected={tab === "assets"} data-testid="ai-tab-assets"
                onClick={() => setTab("assets")}>素材</button>
        <button role="tab" aria-selected={tab === "templates"} data-testid="ai-tab-templates"
                onClick={() => setTab("templates")}>模板</button>
      </div>

      {tab === "chat" && (
        <div className="ai-chat" data-testid="ai-chat">
          {log.length === 0 && (
            <div className="ai-empty">输入描述，直接修当前画布的图层。</div>
          )}
          <div className="ai-log" aria-live="polite">
            {log.map((line, i) => <div key={i} className="ai-line">{line}</div>)}
          </div>
          <div className="ai-compose">
            <select aria-label="AI 工具" value={tool} onChange={(e) => setTool(e.target.value)}>
              {AI_TOOLS.map((t) => <option key={t.name} value={t.name}>{t.label}</option>)}
            </select>
            <textarea data-testid="ai-prompt" aria-label="AI 修图描述" value={text}
                      placeholder="例如：换成白色影棚背景" onChange={(e) => setText(e.target.value)} />
            <button className="btn btn-primary" data-testid="ai-run" disabled={!imageId || busy || !text.trim()}
                    onClick={() => void submit()}>{busy ? "执行中…" : "执行"}</button>
          </div>
        </div>
      )}

      {tab === "assets" && (
        <div className="ai-grid" data-testid="ai-assets">
          <p className="ai-hint">素材 = 最小的一个图层，点击加入当前页面</p>
          {assetError && <p className="ai-error" data-testid="ai-assets-error">{assetError}</p>}
          {assets.length === 0 && !assetError && <p className="ai-hint">暂无素材，请先在左侧「素材」面板上传</p>}
          {assets.map((a) => (
            <button key={a.asset_id} className="ai-item" data-testid={`ai-asset-${a.asset_id}`}
                    onClick={() => void addAsset(a)} title={a.filename || a.asset_id}>
              <img src={assetThumbs[a.asset_id] || ""} alt="" loading="lazy" />
              <span>{a.filename || a.asset_id}</span>
            </button>
          ))}
        </div>
      )}

      {tab === "templates" && (
        <div className="ai-grid" data-testid="ai-templates">
          <p className="ai-hint">模板 = 多个图层叠加，点击套用到当前页面</p>
          {HOME_TEMPLATES.map((t) => (
            <button key={t.id} className="ai-item" data-testid={`ai-template-${t.id}`}
                    onClick={() => void applyTemplate(t.prompt, t.title)} title={t.title}>
              <img src={t.thumb} alt="" loading="lazy" />
              <span>{t.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
