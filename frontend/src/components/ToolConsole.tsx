import { useEffect, useMemo, useState } from "react";
import * as api from "../api/client";
import type { Tool } from "../types";
import ParamField from "./ParamField";

interface Props {
  imageId: string | null;
  imageUrl: string | null;
  onResult: (resultId: string | null) => void;
}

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

export default function ToolConsole({ imageId, imageUrl, onResult }: Props) {
  const [tools, setTools] = useState<Tool[]>([]);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>("");
  const [params, setParams] = useState<Record<string, unknown>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [assets, setAssets] = useState<api.BgAsset[]>([]);
  const [assetBusy, setAssetBusy] = useState(false);

  const current = useMemo(() => tools.find((t) => t.name === selected) || null, [tools, selected]);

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
  }, [current?.name]);

  // @s7 切换工具时按后端 default 重建表单初值
  useEffect(() => {
    if (current) setParams(initialParams(current));
  }, [current]);

  // @s1 按 category 分栏展示
  const grouped = useMemo(() => {
    const m = new Map<string, Tool[]>();
    for (const t of tools) {
      const arr = m.get(t.category) || [];
      arr.push(t);
      m.set(t.category, arr);
    }
    return [...m.entries()];
  }, [tools]);

  const onSelect = (name: string) => {
    setSelected(name);
    setError(null);
    setResultId(null);
    onResult(null);
  };

  const setParam = (name: string, v: unknown) => setParams((p) => ({ ...p, [name]: v }));

  const run = async () => {
    if (!imageId) {
      setError("请先上传图片");
      return;
    }
    if (!current) {
      setError("请选择工具");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const resp = await api.runTool(current.name, imageId, buildPayload(current, params));
      setResultId(resp.result_id);
      onResult(resp.result_id);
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
            <div className="tc-group-title">{cat}</div>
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
              <input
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
                    onClick={() => setParam("bg_asset_id", a.asset_id)}
                    title={a.asset_id}
                  >
                    <img src={a.url} alt={a.asset_id} width={64} height={64} />
                    <button
                      className="tc-asset-del"
                      onClick={async (ev) => {
                        ev.stopPropagation();
                        await api.deleteBgAsset(a.asset_id);
                        setAssets(await api.listBgAssets());
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              {assets.length === 0 && <div className="tc-hint">暂无素材，可上传 PNG/JPG/WEBP（≤10MB）</div>}
              {params.bg_asset_id && (
                <div className="tc-hint">已选素材：{String(params.bg_asset_id)}（留空则用 prompt 生成）</div>
              )}
            </div>
          )}

          {current.params.map((p) =>
            current.name === "background_replace" && p.name === "bg_asset_id" ? null : (
              <ParamField key={p.name} param={p} value={params[p.name]} onChange={(v) => setParam(p.name, v)} />
            )
          )}

          {/* @s4 queued 工具：执行期间按钮禁用 + 显示处理中 */}
          <button className="btn tc-run" disabled={running || !imageId} onClick={run}>
            {running ? "处理中…" : "执行"}
          </button>
          {!imageId && <div className="tc-hint">需先上传图片</div>}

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
