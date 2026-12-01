import { useEffect, useMemo, useState } from "react";
import * as api from "../api/client";
import type { Tool, UploadedImage } from "../types";
import ParamField from "./ParamField";

/** 单次批量上限（前端拦截，防超大 ZIP / 超时，@b2）。 */
const MAX_BATCH = 50;

interface Props {
  images: UploadedImage[];
  onDone?: () => void;  // 批量完成后通知父组件刷新剩余额度
  addRequest?: { ids: string[]; seq: number } | null;  // 工具栏/上传「加入批量」请求
  onAddImages?: () => void;  // 批量面板「添加图片」
  onAddCurrent?: () => void; // 批量面板「当前画布」
}

/** @s6 默认值来自后端：按 param.default 初始化每个控件（与 ToolConsole 同逻辑）。 */
function initialParams(tool: Tool): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of tool.params) {
    out[p.name] = p.default === null || p.default === undefined ? (p.type === "bool" ? false : "") : p.default;
  }
  return out;
}

/** 把表单值转成后端可接受的 payload（与 ToolConsole 同逻辑）。 */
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

export default function BatchConsole({ images, onDone, addRequest, onAddImages, onAddCurrent }: Props) {
  const [tools, setTools] = useState<Tool[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [tool, setTool] = useState<string>("");
  const [params, setParams] = useState<Record<string, unknown>>({});
  const [ratios, setRatios] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zipId, setZipId] = useState<string | null>(null);

  // @s1 工具清单来自后端
  useEffect(() => {
    api.listTools().then(setTools).catch(() => setError("工具清单加载失败"));
  }, []);

  // 工具栏/画布/批量上传的「加入批量」：seq 变化才追加，避免初次挂载误选。
  const addSeq = addRequest?.seq;
  const addIdsKey = addRequest?.ids.join(",") || "";
  useEffect(() => {
    if (!addSeq || !addIdsKey) return;
    const ids = addIdsKey.split(",");
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
  }, [addSeq, addIdsKey]);

  const current = useMemo(() => tools.find((t) => t.name === tool) || null, [tools, tool]);

  // @s6 切换工具时按后端 default 重建表单初值
  useEffect(() => {
    if (current) setParams(initialParams(current));
  }, [current]);

  // @s2 按 category 分栏展示工具
  const grouped = useMemo(() => {
    const m = new Map<string, Tool[]>();
    for (const t of tools) {
      const arr = m.get(t.category) || [];
      arr.push(t);
      m.set(t.category, arr);
    }
    return [...m.entries()];
  }, [tools]);

  const toggle = (id: string) =>
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const toggleRatio = (r: string) =>
    setRatios((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));

  const overLimit = selectedIds.size > MAX_BATCH;
  const canRun = selectedIds.size >= 1 && !overLimit && !!current && !running;

  const run = async () => {
    // @b1 空选拦截
    if (selectedIds.size === 0) {
      setError("请至少选择 1 张图片");
      return;
    }
    // @b2 超量拦截
    if (overLimit) {
      setError(`单次最多 ${MAX_BATCH} 张，已选 ${selectedIds.size}`);
      return;
    }
    // @b4 工具未选拦截
    if (!current) {
      setError("请选择工具");
      return;
    }
    setRunning(true);
    setError(null);
    setZipId(null);
    try {
      const resp = await api.createBatch({
        image_ids: [...selectedIds],
        tool: current.name,
        params: buildPayload(current, params),
        // @b5 仅发合法 ratio 常量；未勾选则 null（后端仅出单图）
        ratios: ratios.length ? ratios : null,
      });
      setZipId(resp.zip_id);
      onDone?.();
    } catch (e: any) {
      // @b3 非法 id（整批 404）/ @b8 部分失败（整批 502）/ @b9 网络错 —— 显式提示，不静默
      setError(e?.message || String(e));
    } finally {
      setRunning(false);
    }
  };

  // @b6 下载过期 / 缺失（404）显式提示；@b9 网络错
  const onDownload = async () => {
    if (!zipId) return;
    try {
      const blob = await api.fetchBatchZip(zipId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${zipId}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e?.message || String(e));
    }
  };

  return (
    <div className="bc">
      <div className="bc-head">
        <span className="bc-section">批量处理</span>
        <span className="bc-head-actions">
          <button className="btn bc-mini" onClick={() => onAddImages?.()}>添加图片</button>
          <button className="btn bc-mini" onClick={() => onAddCurrent?.()}>当前画布</button>
        </span>
      </div>

      {/* 图库多选 */}
      <div className="bc-section">图片（{selectedIds.size}）{overLimit && ` · 超限 ${MAX_BATCH}`}</div>
      <div className="bc-grid">
        {images.length === 0 && <div className="tc-empty">请先上传图片</div>}
        {images.map((im) => (
          <button
            key={im.id}
            className={`bc-cell ${selectedIds.has(im.id) ? "active" : ""}`}
            onClick={() => toggle(im.id)}
            title={im.id}
          >
            <img src={im.url} alt="" />
            {selectedIds.has(im.id) && <span className="bc-check">✓</span>}
          </button>
        ))}
      </div>

      {/* 工具选择（@s1 / @s2） */}
      <div className="bc-tools">
        {grouped.map(([cat, list]) => (
          <div key={cat} className="tc-group">
            <div className="tc-group-title">
              {{ region: "选取 REGION", retouch: "精修 RETOUCH", deliver: "交付 DELIVER", generate: "生成 GENERATE" }[cat] || cat}
            </div>
            {list.map((t) => (
              <button
                key={t.name}
                className={`tc-tool ${t.name === tool ? "active" : ""}`}
                onClick={() => {
                  setTool(t.name);
                  setError(null);
                  setZipId(null);
                }}
              >
                <span className="tc-tool-label">{t.label}</span>
                <span className="tc-tool-desc">{t.description}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      {/* 参数表单（复用 ParamField） */}
      {current && (
        <div className="tc-form">
          <div className="tc-form-title">{current.label}</div>
          {current.params.length === 0 && <div className="tc-empty">该工具无需参数</div>}
          {current.params.map((p) => (
            <ParamField key={p.name} param={p} value={params[p.name]} onChange={(v) => setParams((x) => ({ ...x, [p.name]: v }))} />
          ))}

          {/* 多尺寸交付（@s4 / @b5） */}
          <div className="bc-ratios">
            <div className="tc-form-title">投放尺寸（可选）</div>
            <div className="bc-ratio-row">
              {api.DELIVERY_RATIOS.map((r) => (
                <label key={r} className={`bc-ratio ${ratios.includes(r) ? "active" : ""}`}>
                  <input type="checkbox" checked={ratios.includes(r)} onChange={() => toggleRatio(r)} />
                  {r}
                </label>
              ))}
            </div>
          </div>

          {/* @s7 执行期间防重复提交；空选/超量/未选工具由 run() 内守卫显式拦截并提示（@b1/@b2/@b4） */}
          <button className="btn tc-run" disabled={running} onClick={run}>
            {running ? "批量处理中…" : "批量执行"}
          </button>
          {images.length > 0 && selectedIds.size === 0 && <div className="tc-hint">请在上方勾选要处理的图片</div>}

          {error && <div className="tc-error">批量失败：{error}</div>}

          {/* @s5 下载 ZIP（@b6 过期有明确提示） */}
          {zipId && (
            <div className="tc-result">
              <div className="tc-hint">批量完成，可下载 ZIP（含各图结果{ratios.length ? " + 多尺寸" : ""}）。</div>
              <button className="btn" onClick={onDownload}>
                下载 ZIP
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
