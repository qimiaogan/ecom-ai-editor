import { useEffect, useState } from "react";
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
}

/** 图层面板：图层树（可见/锁定/顺序/透明度）+ 基于编辑历史的撤销重做。
 *  状态写 localStorage（按 result_id 匹配），刷新后自动恢复。 */
export default function LayerPanel({ history, activeId, onPick, onLayersChange }: Props) {
  const ids = Array.from(new Set(history.map((h) => h.result_id).filter(Boolean))) as string[];
  const [saved] = useState(readSaved);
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

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ order, states, activeId } satisfies Saved));
    onLayersChange?.(order.map((id) => ({ id, ...(states[id] || defaults()) })));
  }, [order, states, activeId, onLayersChange]);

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

  return (
    <div className="lp">
      <div className="bc-title">图层</div>
      <div className="lp-actions">
        <button data-testid="layer-undo" disabled={undoDisabled}
                onClick={() => valid[currentIndex - 1] && onPick(valid[currentIndex - 1])}>撤销</button>
        <button data-testid="layer-redo" disabled={redoDisabled}
                onClick={() => valid[currentIndex + 1] && onPick(valid[currentIndex + 1])}>重做</button>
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
