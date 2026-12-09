import { useEffect, useMemo, useState } from "react";
import * as api from "../api/client";
import type { Tool } from "../types";
import ParamField from "./ParamField";

interface Props {
  imageId: string | null;
  imageUrl: string | null;
  onResult: (resultId: string | null) => void;
  initialTool?: string | null;
  examplePrompt?: { text: string; seq: number } | null;
  selectedAssetId?: string | null;
  onSelectAsset?: (id: string | null) => void;
  assetsVersion?: number;  // 素材库增删后递增，触发本面板重拉列表
  points?: number[][];     // P0-3 画布点选补主体
}

const CATEGORY_LABEL: Record<string, string> = {
  region: "选取 REGION",
  retouch: "精修 RETOUCH",
  deliver: "交付 DELIVER",
  generate: "生成 GENERATE",
};

// @e1/@e2 非 AI 本地像素工具由画布上方工具条承接，左侧工具栈永不展示。
const CANVAS_ONLY = new Set(["crop", "flip_horizontal", "flip_vertical", "rotate_90", "upscale"]);

/** @s7 默认值来自后端：按 param.default 初始化每个控件。 */
function initialParams(tool: Tool): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of tool.params) {
    out[p.name] = p.default === null || p.default === undefined ? (p.type === "bool" ? false : "") : p.default;
  }
  return out;
}

/** 把表单值转成后端可接受的 payload（strokes 解析 JSON，空值跳过）。 */
function buildPayload(tool: Tool, raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of tool.params) {
    let v = raw[p.name];
    if (p.type === "strokes") {
      if (!v || v === "") continue;
      try {
        v = JSON.parse(String(v));
      } catch {
        continue;
      }
    } else if (p.type === "bool") {
      v = Boolean(v);
    } else if (p.type === "int" || p.type === "float") {
      if (v === "" || v === null || v === undefined) continue;
      v = Number(v);
    }
    if (v === "" || v === undefined || v === null) continue;
    out[p.name] = v;
  }
  return out;
}

/**
 * SSE 端点只接受 image_id / prompt / provider。
 * 一旦用户用到素材、笔刷、点选、种子或非默认融合参数，就显式回退标准执行，
 * 避免「界面显示进度、参数却被悄悄忽略」。
 */
function canUseSse(tool: Tool, params: Record<string, unknown>): boolean {
  if (tool.name !== "background_replace") return false;
  const prompt = params.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) return false;
  const atDefault = (key: string, fallback: number) =>
    params[key] === undefined || params[key] === "" || Number(params[key]) === fallback;
  return (
    !params.bg_asset_id &&
    !params.strokes &&
    !params.points &&
    !params.seed &&
    atDefault("lighting", 1) &&
    atDefault("grain", 0.6) &&
    atDefault("blend", 1)
  );
}

export default function ToolConsole({
  imageId, imageUrl, onResult, initialTool, examplePrompt,
  selectedAssetId, onSelectAsset, assetsVersion = 0, points = [],
}: Props) {
  const [tools, setTools] = useState<Tool[]>([]);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>("background_replace");
  const [params, setParams] = useState<Record<string, unknown>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [assets, setAssets] = useState<api.BgAsset[]>([]);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [assetBusy, setAssetBusy] = useState(false);

  const current = useMemo(() => {
    if (selected && CANVAS_ONLY.has(selected)) return null;
    return tools.find((t) => t.name === selected) || null;
  }, [tools, selected]);
  const noImageRequired = current?.category === "generate";

  // @s1 工具清单来自后端
  useEffect(() => {
    api
      .listTools()
      .then((t) => {
        setTools(t);
        setLoadErr(null);
      })
      .catch((e) => setLoadErr(String(e?.message || e)));
  }, []);

  // 背景素材库（仅 background_replace 需要）：加载本人素材
  useEffect(() => {
    if (current?.name !== "background_replace") {
      setAssets([]);
      return;
    }
    api
      .listBgAssets()
      .then(setAssets)
      .catch(() => setAssets([]));
  }, [current?.name, assetsVersion]);

  // 缩略图端点需要 JWT：逐个取回并转 blob URL，避免 <img src> 直接请求导致 401。
  useEffect(() => {
    let alive = true;
    const created: string[] = [];
    setAssetUrls({});
    void (async () => {
      const entries: Array<[string, string]> = [];
      for (const a of assets) {
        try {
          const url = await api.fetchAssetUrl(a.asset_id);
          created.push(url);
          if (!alive) return;
          entries.push([a.asset_id, url]);
        } catch {
          // 单张缩略图失败不影响素材列表，也不回退到无鉴权 URL。
        }
      }
      if (alive) setAssetUrls(Object.fromEntries(entries));
    })();
    return () => {
      alive = false;
      if (typeof URL.revokeObjectURL === "function") created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [assets]);

  // @s7 切换工具时按后端 default 重建表单初值；直达链接的 prompt 只灌入目标工具。
  useEffect(() => {
    if (!current) return;
    const next: Record<string, unknown> = {
      ...initialParams(current),
      bg_asset_id: selectedAssetId || "",
    };
    if (initialTool && current.name === initialTool && examplePrompt?.text) {
      next.prompt = examplePrompt.text;
    }
    setParams(next);
  }, [current, selectedAssetId, initialTool, examplePrompt?.text]);

  // @s2 工具清单到达后按 URL 参数预选；无参数时保持默认换背景。
  useEffect(() => {
    if (!initialTool || CANVAS_ONLY.has(initialTool)) return;
    if (!tools.some((t) => t.name === initialTool)) return;
    setSelected(initialTool);
  }, [initialTool, tools]);

  // 设计稿/模板提示词：有 initialTool 时保留预选工具，否则切到换背景（只在 seq 变化时生效）。
  useEffect(() => {
    if (!examplePrompt?.text) return;
    if (!initialTool || !tools.some((t) => t.name === initialTool)) {
      setSelected("background_replace");
    }
    setParams((p) => ({ ...p, prompt: examplePrompt.text }));
  }, [examplePrompt?.seq]);

  // 素材库选中 id 与工具表单的 bg_asset_id 双向对齐。
  useEffect(() => {
    setParams((p) => ({ ...p, bg_asset_id: selectedAssetId || "" }));
  }, [selectedAssetId]);

  // @e1/@e2 非 AI 本地像素工具统一由画布上方工具条承接，左侧只列 AI 工具。
  const grouped = useMemo(() => {
    const m = new Map<string, Tool[]>();
    for (const t of tools) {
      if (CANVAS_ONLY.has(t.name)) continue;
      const arr = m.get(t.category) || [];
      arr.push(t);
      m.set(t.category, arr);
    }
    return [...m.entries()];
  }, [tools]);

  const onSelect = (name: string) => {
    setSelected(name);
    setError(null);
    setProgress(null);
    setResultId(null);
    onResult(null);
  };

  const setParam = (name: string, v: unknown) => setParams((p) => ({ ...p, [name]: v }));

  const run = async () => {
    if (!imageId && !noImageRequired) {
      setError("请先上传图片");
      return;
    }
    if (!current) {
      setError("请选择工具");
      return;
    }
    setRunning(true);
    setError(null);
    setProgress(null);
    try {
      const payload = buildPayload(current, params);
      // P0-3 画布点选优先于高级 textarea（有选中点时注入）
      if (current.name === "background_replace" && points.length) payload.points = points;
      let id: string;
      if (imageId && canUseSse(current, payload)) {
        setProgress("选区：准备中…");
        id = await api.streamBackgroundReplace(
          imageId,
          String(payload.prompt || ""),
          String(payload.provider || ""),
          (ev) => setProgress(ev.msg || (ev.step === "done" ? "处理完成" : ev.step))
        );
      } else {
        id = (await api.runTool(current.name, imageId, payload)).result_id;
      }
      setResultId(id);
      onResult(id);
    } catch (e: any) {
      // @s5 失败显式提示，保留原图（不更新 resultId / onResult）
      setError(e?.message || String(e));
    } finally {
      setRunning(false);
    }
  };

  if (loadErr) return <div className="panel tc-error">工具清单加载失败：{loadErr}</div>;

  return (
    <div className="tc">
      <div className="tc-tools">
        {grouped.length === 0 && <div className="tc-empty">加载中…</div>}
        {grouped.map(([cat, list]) => (
          <div key={cat} className="tc-group">
            <div className="tc-group-title">{CATEGORY_LABEL[cat] || cat}</div>
            {list.map((t) => (
              <button
                key={t.name}
                className={`tc-tool ${t.name === selected ? "active" : ""}`}
                onClick={() => onSelect(t.name)}
              >
                <span className="tc-tool-label">{t.label}</span>
                <span className="tc-tool-desc">{t.description}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      {current && (
        <div className="tc-form">
          <div className="tc-form-title">{current.label}</div>
          {current.params.length === 0 && <div className="tc-empty">该工具无需参数</div>}

          {/* 背景素材库选卡：background_replace 专用（@s1/@s2/@s3/@s6） */}
          {current.name === "background_replace" && (
            <div className="tc-assets">
              <div className="tc-group-title">背景素材库（不调模型，用素材图作背景）</div>
              <select
                className="pf-input tc-asset-select"
                aria-label="背景素材"
                value={selectedAssetId || ""}
                onChange={(e) => {
                  const id = e.target.value || null;
                  setParam("bg_asset_id", id || "");
                  onSelectAsset?.(id);
                }}
              >
                <option value="">不使用素材</option>
                {assets.map((a) => (
                  <option key={a.asset_id} value={a.asset_id}>{a.filename || a.asset_id}</option>
                ))}
              </select>
              <input
                className="tc-asset-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={assetBusy}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setAssetBusy(true);
                  try {
                    await api.uploadBgAsset(f);
                    setAssets(await api.listBgAssets());
                  } catch (err: any) {
                    setError(err?.message || String(err));
                  } finally {
                    setAssetBusy(false);
                  }
                }}
              />
              {assetBusy && <div className="tc-hint">上传中…</div>}
              <div className="tc-asset-list">
                {assets.map((a) => (
                  <div
                    key={a.asset_id}
                    className={`tc-asset ${params.bg_asset_id === a.asset_id ? "active" : ""}`}
                    onClick={() => { setParam("bg_asset_id", a.asset_id); onSelectAsset?.(a.asset_id); }}
                    title={a.filename || a.asset_id}
                  >
                    <img src={assetUrls[a.asset_id]} alt={a.filename || a.asset_id} width={64} height={64} />
                    <div className="tc-asset-name">{a.filename || a.asset_id}</div>
                    <div className="tc-asset-size">{a.width}×{a.height}</div>
                    {a.content_type && <div className="tc-asset-type">{a.content_type}</div>}
                    <button
                      className="tc-asset-del"
                      onClick={async (ev) => {
                        ev.stopPropagation();
                        await api.deleteBgAsset(a.asset_id);
                        if (params.bg_asset_id === a.asset_id) {
                          setParams((p) => ({ ...p, bg_asset_id: "" }));
                          onSelectAsset?.(null);
                        }
                        setAssets(await api.listBgAssets());
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              {assets.length === 0 && <div className="tc-hint">暂无素材，可上传 PNG/JPG/WEBP（≤10MB）</div>}
              {Boolean(params.bg_asset_id) && (() => {
                const chosen = assets.find((a) => a.asset_id === params.bg_asset_id);
                return (
                  <div className="tc-asset-preview" data-testid="asset-preview">
                    <img src={assetUrls[String(params.bg_asset_id)]} alt={chosen?.filename || "已选背景素材"} />
                    <div className="tc-asset-preview-info">
                      <strong>{chosen?.filename || String(params.bg_asset_id)}</strong>
                      <span>{chosen ? `${chosen.width}×${chosen.height}` : "背景素材"} · 不调模型，直接融合</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {current.params
            .filter((p) => !(current.name === "background_replace" && p.name === "bg_asset_id"))
            .filter((p) => current.name !== "background_replace" || ["prompt", "solid_color", "provider", "blend", "seed"].includes(p.name))
            .map((p) => (
              <ParamField key={p.name} param={p} value={params[p.name]} onChange={(v) => setParam(p.name, v)} />
            ))}
          {current.name === "background_replace" && (
            <details className="tc-advanced">
              <summary>高级选区与融合参数</summary>
              {current.params
                .filter((p) => !["prompt", "solid_color", "provider", "blend", "seed", "bg_asset_id", "layers"].includes(p.name))
                .map((p) => (
                  <ParamField key={p.name} param={p} value={params[p.name]} onChange={(v) => setParam(p.name, v)} />
                ))}
            </details>
          )}

          {/* @s4 queued 工具：执行期间按钮禁用 + 显示处理中 */}
          <button className="btn tc-run" disabled={running || (!imageId && !noImageRequired)} onClick={run}>
            {running ? "处理中…" : "执行"}
          </button>
          {noImageRequired && <div className="tc-hint">无需源图：仅凭描述生成商品图</div>}
          {!imageId && !noImageRequired && <div className="tc-hint">需先上传图片</div>}
          {progress && <div className="tc-progress">进度：{progress}</div>}

          {error && <div className="tc-error">执行失败：{error}</div>}

          {/* @s6 结果可导出（结果图由工作区 BeforeAfterSlider 显示） */}
          {resultId && (
            <div className="tc-result">
              <div className="tc-hint">结果已在工作区显示，可对比 / 导出。</div>
              <a className="btn" href={api.resultUrl(resultId)} target="_blank" rel="noreferrer">
                导出 PNG
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
