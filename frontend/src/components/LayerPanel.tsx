import { useEffect, useRef, useState } from "react";
import * as api from "../api/client";
import type { HistoryItem } from "../types";

const KEY = "retouch.layers";
const BASE = "base";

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
}

/** 图层面板：图层树（可见/锁定/顺序/透明度）+ 撤销重做。
 *  imageId 存在时以服务端 LayerDocument 为准；缺图/离线回退 localStorage。 */
export default function LayerPanel({ history, activeId, onPick, onLayersChange, imageId }: Props) {
  const ids = Array.from(new Set(history.map((h) => h.result_id).filter(Boolean))) as string[];
  const [saved] = useState(readSaved);
  const revisionRef = useRef<number | null>(null);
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
    if (!imageId) return;
    api.fetchLayerDoc(imageId).then((doc) => {
      revisionRef.current = doc.revision;
      const docOrder = doc.layers.map((x) => x.id);
      if (docOrder.length) {
        setOrder(docOrder);
        setStates(Object.fromEntries(doc.layers.map((x) => [x.id, {
          visible: x.visible, locked: x.locked, opacity: Math.round(x.opacity * 100),
        }])));
      }
    }).catch(() => undefined);
  }, [imageId]);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ order, states, activeId } satisfies Saved));
    onLayersChange?.(order.map((id) => ({ id, ...(states[id] || defaults()) })));
    if (imageId && revisionRef.current !== null) {
      api.putLayerDoc(imageId, revisionRef.current,
        order.map((id) => {
          const st = states[id] || defaults();
          return { id, visible: st.visible, locked: st.locked, opacity: st.opacity / 100 };
        }),
      ).then((doc) => { revisionRef.current = doc.revision; }).catch(() => undefined);
    }
  }, [order, states, activeId, onLayersChange, imageId]);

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

  const valid = Array.from(new Set(history.map((h) => h.result_id).filter(Boolean))) as string[];
  const currentIndex = valid.indexOf(activeId || "");
  const undoDisabled = currentIndex <= 0;
  const redoDisabled = currentIndex < 0 || currentIndex >= valid.length - 1;

  const jump = async (delta: -1 | 1) => {
    const fallback = valid[currentIndex + delta];
    if (!imageId) { if (fallback) onPick(fallback); return; }
    const doc = delta < 0 ? await api.layerUndo(imageId) : await api.layerRedo(imageId);
    revisionRef.current = doc.revision;
    setOrder(doc.layers.map((x) => x.id));
    setStates(Object.fromEntries(doc.layers.map((x) => [x.id, {
      visible: x.visible, locked: x.locked, opacity: Math.round(x.opacity * 100),
    }])));
    const top = [...doc.layers].reverse().find((x) => x.id !== "base")?.id;
    if (top) onPick(top);
    else if (fallback) onPick(fallback);
  };

  return (
    <div className="lp">
      <div className="bc-title">图层</div>
      <div className="lp-actions">
        <button data-testid="layer-undo" disabled={undoDisabled}
                onClick={() => void jump(-1)}>撤销</button>
        <button data-testid="layer-redo" disabled={redoDisabled}
                onClick={() => void jump(1)}>重做</button>
      </div>
      <div className="lp-list">
        {order.map((id) => {
          const item = history.find((h) => h.result_id === id);
          const st = states[id] || defaults();
          return (
            <div key={id} className={`lp-row ${id === activeId ? "active" : ""}`}
                 data-testid={`layer-${id}`} onClick={() => id !== BASE && onPick(id)}>
              <span className="lp-name">{id === BASE ? "背景图层" : (item?.tool || "编辑结果")}</span>
              <input type="checkbox" data-testid={`visible-${id}`} checked={st.visible}
                     onClick={(e) => e.stopPropagation()}
                     onChange={(e) => change(id, { visible: e.target.checked })} aria-label="可见" />
              <button data-testid={`lock-${id}`} onClick={(e) => {
                e.stopPropagation();
                change(id, { locked: !st.locked });
              }}>{st.locked ? "🔒" : "🔓"}</button>
              <input type="range" min={0} max={100} data-testid={`opacity-${id}`} value={st.opacity}
                     disabled={st.locked} onClick={(e) => e.stopPropagation()}
                     onChange={(e) => change(id, { opacity: Number(e.target.value) })} aria-label="透明度" />
              <button data-testid={`up-${id}`} disabled={id === BASE || order.indexOf(id) <= 1}
                      onClick={(e) => { e.stopPropagation(); moveUp(id); }}>↑</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
