import { useCallback, useEffect, useState } from "react";
import * as api from "../api/client";
import type { HistoryItem } from "../types";

interface Props {
  onPick: (resultId: string, url: string) => void;
  refreshKey?: number;  // 工具产出后父组件递增，触发重新拉取
}

/** 本人编辑历史：加载 / 空 / 错误 / 成功四态，点击条目取回结果图。 */
export default function HistoryPanel({ onPick, refreshKey = 0 }: Props) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await api.listHistory());
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const pick = async (item: HistoryItem) => {
    if (!item.result_id) return;
    setBusyId(item.result_id);
    setError(null);
    try {
      const url = await api.fetchResultUrl(item.result_id);
      onPick(item.result_id, url);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusyId(null);
    }
  };

  // 缺字段条目直接跳过，避免渲染不可点击的空壳。
  const valid = items.filter((it) => typeof it.tool === "string" && !!it.tool && typeof it.result_id === "string" && !!it.result_id);

  return (
    <div className="hp">
      <div className="bc-title">历史记录</div>
      {loading && <div className="tc-hint">历史加载中…</div>}
      {error && (
        <div className="tc-error">
          历史加载失败：{error}
          <button className="btn hp-retry" onClick={() => void load()}>
            重试
          </button>
        </div>
      )}
      {!loading && !error && valid.length === 0 && <div className="tc-empty">暂无历史记录</div>}
      <div className="hp-list">
        {valid.map((it) => {
          const id = it.result_id as string;
          const when =
            typeof it.ts === "number" && Number.isFinite(it.ts)
              ? new Date(it.ts * 1000).toLocaleString("zh-CN")
              : "";
          return (
            <button
              key={id}
              className="hp-item"
              disabled={busyId === id}
              onClick={() => void pick(it)}
              title={id}
            >
              <span className="hp-tool">{it.tool}</span>
              <span className="hp-id">{id.slice(0, 12)}</span>
              {when && <span className="hp-time">{when}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
