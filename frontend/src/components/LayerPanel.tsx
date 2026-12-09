import { useEffect, useRef, useState } from "react";
import * as api from "../api/client";
import type { HistoryItem } from "../types";

const KEY = "retouch.layers";
const BASE = "base";
const TOOL_LABELS: Record<string, string> = {
  background_replace: "换背景",
  recolor: "局部改色",
  replace_region: "局部替换",
  erase: "去杂物",
  matting: "抠图",
  color_grade: "调色",
  multi_size: "多尺寸",
  text_to_image: "文生图",
};

interface LayerState {
  visible: boolean;
  locked: boolean;
  opacity: number;
}

interface Saved {
  order: string[];
  states: Record<string, LayerState>;
  activeId: string | null;
}

function readSaved(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { order: [], states: {}, activeId: null };
    const parsed = JSON.parse(raw) as Saved;
    return {
      order: Array.isArray(parsed.order) ? parsed.order : [],
      states: parsed.states && typeof parsed.states === "object" ? parsed.states : {},
      activeId: parsed.activeId ?? null,
    };
  } catch {
    return { order: [], states: {}, activeId: null };
  }
}

const defaults = (): LayerState => ({ visible: true, locked: false, opacity: 100 });

/**
 * 图层缩略图：结果端点需要 JWT，走 fetchResultUrl 转 blob URL。
 * 逐个失败只影响该行缩略图，不阻断图层树；卸载时释放 blob。
 */
function useThumbnails(ids: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = ids.join("|");
  useEffect(() => {
    let alive = true;
    const created: string[] = [];
    void Promise.all(ids.map(async (id) => {
      try {
        const url = await api.fetchResultUrl(id);
        created.push(url);
        if (alive) setUrls((prev) => ({ ...prev, [id]: url }));
      } catch {
        // 缩略图失败不阻断图层列表
      }
    }));
    return () => {
      alive = false;
      if (typeof URL.revokeObjectURL === "function") created.forEach((u) => URL.revokeObjectURL(u));
      setUrls({});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return urls;
}

export interface LayerView {
  id: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

interface Props {
  history: HistoryItem[];
  activeId: string | null;
  onPick: (resultId: string) => void;
  onLayersChange?: (layers: LayerView[]) => void;
  imageId?: string | null; // 有值则读写服务端权威文档（08），否则 localStorage 兜底
  docVersion?: number;     // 工具产出拍快照后递增，重新拉取服务端 revision
  hasImage?: boolean;      // 无当前图片时不展示历史残留图层（C1）
}

/** 图层面板：图层树（可见/锁定/顺序/透明度）+ 撤销重做。
 *  imageId 存在时以服务端 LayerDocument 为准；缺图/离线回退 localStorage。 */
export default function LayerPanel({ history, activeId, onPick, onLayersChange, imageId, docVersion = 0, hasImage = true }: Props) {
  const ids = Array.from(new Set(history.map((h) => h.result_id).filter(Boolean))) as string[];
  const thumbs = useThumbnails(ids);
  const [saved] = useState(readSaved);
  const revisionRef = useRef<number | null>(null);
  const readyRef = useRef(false);   // 服务端文档拉到之前不写回
  const generationRef = useRef(0);  // 文档代数：快照刷新后旧写回任务自动作废
  const docQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  // 所有图层文档读写串行化：revision 单调，禁止并发读旧 revision 再写回
  const enqueueDoc = (task: () => Promise<void>) => {
    const next = docQueueRef.current.then(task).catch(() => undefined);
    docQueueRef.current = next;
    return next;
  };
  const [order, setOrder] = useState<string[]>(() => {
    const known = [BASE, ...ids];
    const kept = saved.order.filter((id) => known.includes(id));
    return [...kept, ...known.filter((id) => !kept.includes(id))];
  });
  const [states, setStates] = useState<Record<string, LayerState>>(() => {
    const out = { [BASE]: defaults() } as Record<string, LayerState>;
    for (const id of ids) out[id] = { ...defaults(), ...(saved.states[id] || {}) };
    return out;
  });

  // 新结果入历史后补齐图层行（否则 useState 初始值不会随 props 更新）
  useEffect(() => {
    setOrder((prev) => {
      const known = [BASE, ...ids];
      const kept = prev.filter((id) => known.includes(id));
      const merged = [...kept, ...known.filter((id) => !kept.includes(id))];
      return merged.length === prev.length && merged.every((id, i) => id === prev[i]) ? prev : merged;
    });
    setStates((prev) => {
      const next = { [BASE]: defaults(), ...prev } as Record<string, LayerState>;
      let changed = false;
      for (const id of ids) if (!next[id]) { next[id] = defaults(); changed = true; }
      return changed ? next : prev;
    });
  }, [history]);

  // 服务端权威文档：加载后写本地镜像；任何图层变更写穿服务端（revision 乐观并发）。
  useEffect(() => {
    if (!imageId) {
      generationRef.current += 1;
      readyRef.current = false;
      revisionRef.current = null;
      return;
    }
    const gen = ++generationRef.current;
    readyRef.current = false;  // 同步失效：本轮 docVersion 的 fetch 完成前禁止旧 revision 写回
    void enqueueDoc(async () => {
      const doc = await api.fetchLayerDoc(imageId);
      if (gen !== generationRef.current) return;  // 已被更新一轮快照取代
      revisionRef.current = doc.revision;
      readyRef.current = true;
      const docOrder = doc.layers.map((x) => x.id);
      if (docOrder.length) {
        setOrder(docOrder);
        setStates(Object.fromEntries(doc.layers.map((x) => [x.id, {
          visible: x.visible, locked: x.locked, opacity: Math.round(x.opacity * 100),
        }])));
      }
    });
  }, [imageId, docVersion]);

  // 本地镜像：activeId 变化也要持久化，但不触发服务端写（选图层不改文档）
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ order, states, activeId } satisfies Saved));
    onLayersChange?.(order.map((id) => ({ id, ...(states[id] || defaults()) })));
  }, [order, states, activeId, onLayersChange]);

  // 服务端写回：只在图层属性/顺序实际变化时执行，避免快照 revision 竞态
  useEffect(() => {
    if (!imageId || revisionRef.current === null || !readyRef.current) return;
    const gen = generationRef.current;
    const payload = order.map((id) => {
      const st = states[id] || defaults();
      return { id, visible: st.visible, locked: st.locked, opacity: st.opacity / 100 };
    });
    void enqueueDoc(async () => {
      if (gen !== generationRef.current || !readyRef.current) return;  // 快照后旧 revision 不再写回
      const doc = await api.putLayerDoc(imageId, revisionRef.current!, payload);
      if (gen !== generationRef.current) return;
      revisionRef.current = doc.revision;
    });
  }, [order, states, imageId]);

  const change = (id: string, patch: Partial<LayerState>) =>
    setStates((prev) => ({ ...prev, [id]: { ...defaults(), ...prev[id], ...patch } }));

  const moveUp = (id: string) =>
    setOrder((prev) => {
      const i = prev.indexOf(id);
      if (i <= 1) return prev;  // 背景图层始终在最底
      const next = [...prev];
      [next[i - 1], next[i]] = [next[i], next[i - 1]];
      return next;
    });

  // /api/history 最新在前：index 0 = 最新结果。撤销到更旧（index+1），重做到更新（index-1）。
  const valid = Array.from(new Set(history.map((h) => h.result_id).filter(Boolean))) as string[];
  const currentIndex = valid.indexOf(activeId || "");
  const undoDisabled = currentIndex < 0 || currentIndex >= valid.length - 1;
  const redoDisabled = currentIndex <= 0;

  const jump = async (delta: -1 | 1) => {
    // delta=-1（撤销）→ 更旧 = index+1；delta=+1（重做）→ 更新 = index-1
    const fallback = valid[currentIndex - delta];
    if (!imageId) { if (fallback) onPick(fallback); return; }
    const gen = generationRef.current;
    const result: { doc: Awaited<ReturnType<typeof api.layerUndo>> | null } = { doc: null };
    // 撤销/重做也走同一队列：否则会插到未完成的写回前面，用旧 revision 撞 409。
    await enqueueDoc(async () => {
      const doc = delta < 0 ? await api.layerUndo(imageId) : await api.layerRedo(imageId);
      if (gen !== generationRef.current) return;
      result.doc = doc;
      revisionRef.current = doc.revision;
      readyRef.current = true;
      setOrder(doc.layers.map((x) => x.id));
      setStates(Object.fromEntries(doc.layers.map((x) => [x.id, {
        visible: x.visible, locked: x.locked, opacity: Math.round(x.opacity * 100),
      }])));
    });
    const doc = result.doc;
    if (!doc) return;
    const top = [...doc.layers].reverse().find((x) => x.id !== "base")?.id;
    if (top) onPick(top);
    else if (fallback) onPick(fallback);
  };

  return (
    <div className="lp">
      <div className="bc-title">页面图层</div>
      <div className="lp-actions">
        <button data-testid="layer-undo" disabled={undoDisabled}
                onClick={() => void jump(-1)}>撤销</button>
        <button data-testid="layer-redo" disabled={redoDisabled}
                onClick={() => void jump(1)}>重做</button>
      </div>
      <div className="lp-list">
        {!hasImage && (
          <div className="lp-empty" data-testid="layer-panel-empty">上传图片后显示图层</div>
        )}
        {hasImage && order.map((id) => {
          const item = history.find((h) => h.result_id === id);
          const st = states[id] || defaults();
          return (
            <div key={id} className={`lp-row ${id === activeId ? "active" : ""}`}
                 data-testid={`layer-${id}`} onClick={() => id !== BASE && onPick(id)}>
              {thumbs[id] && (
                <img className="lp-thumb" data-testid={`thumb-${id}`} src={thumbs[id]}
                     alt="" aria-hidden="true" />
              )}
              <span className="lp-name">
                {id === BASE ? "背景图层" : (TOOL_LABELS[item?.tool || ""] || item?.tool || "编辑结果")}
                <small>{id === BASE ? "原图" : `${Math.max(1, order.length - order.indexOf(id))} 层`}</small>
              </span>
              <input type="checkbox" data-testid={`visible-${id}`} checked={st.visible}
                     onClick={(e) => e.stopPropagation()}
                     onChange={(e) => change(id, { visible: e.target.checked })}
                     aria-label="可见" title="显示/隐藏图层" />
              <button data-testid={`lock-${id}`} aria-label={st.locked ? "解锁图层" : "锁定图层"}
                      title={st.locked ? "解锁图层" : "锁定图层"} onClick={(e) => {
                e.stopPropagation();
                change(id, { locked: !st.locked });
              }}>{st.locked ? "🔒" : "🔓"}</button>
              <label className="lp-opacity" title="调整图层透明度" onClick={(e) => e.stopPropagation()}>
                <span className="lp-opacity-label">透明度 {st.opacity}%</span>
                <input type="range" min={0} max={100} data-testid={`opacity-${id}`} value={st.opacity}
                       disabled={st.locked} aria-label="透明度"
                       onChange={(e) => change(id, { opacity: Number(e.target.value) })} />
              </label>
              <button data-testid={`up-${id}`} disabled={id === BASE || order.indexOf(id) <= 1}
                      aria-label="上移一层" title="上移一层"
                      onClick={(e) => { e.stopPropagation(); moveUp(id); }}>↑</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
