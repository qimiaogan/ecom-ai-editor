import { useCallback, useEffect, useRef, useState } from "react";
import BeforeAfterSlider from "./components/BeforeAfterSlider";
import ToolConsole from "./components/ToolConsole";
import BatchConsole from "./components/BatchConsole";
import HistoryPanel from "./components/HistoryPanel";
import LayerPanel, { type LayerView } from "./components/LayerPanel";
import * as api from "./api/client";
import type { HistoryItem, UploadedImage, Usage } from "./types";
import "./app.css";

export default function App() {
  // 图库：上传追加，缩略图条选 active（单图工具 + 画布用）
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  // 结果图统一走带 JWT 的 fetch → blob URL（img src 不能带 Authorization）。
  const [pickedResultUrl, setPickedResultUrl] = useState<string | null>(null);
  const [toolResultUrl, setToolResultUrl] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [usageVersion, setUsageVersion] = useState(0);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [layerDocVersion, setLayerDocVersion] = useState(0);
  const [layers, setLayers] = useState<LayerView[]>([]);
  const onLayersChange = useCallback((next: LayerView[]) => setLayers(next), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const renderedResultUrlRef = useRef<string | null>(null);

  const notify = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2500);
  }, []);

  // 启动时用演示账号自动登录（本地开发；生产改为正式登录页）。
  // 本地残留的 token 必须先验活：否则子面板会带着失效 token 请求，工具清单直接 401。
  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      if (localStorage.getItem("token")) {
        try {
          await api.fetchMyPlan();  // 套餐变更的旧 token 仍可读状态，失效 token 会 401
          if (!cancelled) setAuthReady(true);
          return;
        } catch (e) {
          const unauthorized = String((e as Error)?.message || e).includes("401");
          if (!unauthorized) {
            if (!cancelled) notify("套餐状态读取失败，请检查后端");
            if (!cancelled) setAuthReady(true);
            return;
          }
          api.clearToken();
        }
      }
      try {
        await api.login("demo", "demo1234");
      } catch {
        if (!cancelled) notify("自动登录失败，请检查后端");
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    };
    void bootstrap();
    return () => { cancelled = true; };
  }, [notify]);

  // 编辑历史作为图层/撤销重做的数据源；工具产出后通过 historyVersion 刷新。
  useEffect(() => {
    if (!authReady) return;
    api.listHistory().then(setHistory).catch(() => setHistory([]));
  }, [authReady, historyVersion]);

  // 套餐与剩余额度：登录就绪后再请求，失败不阻断工作台（仅不展示）。
  useEffect(() => {
    if (!authReady) return;
    api.fetchUsage().then(setUsage).catch(() => setUsage(null));
  }, [authReady, usageVersion]);

  useEffect(() => {
    api.fetchHealth().then((h) => setProvider(h.provider)).catch(() => setProvider(null));
  }, []);

  // 订阅版本变化：套餐被管理员调整后旧 token 作废，提示重新登录。
  useEffect(() => {
    if (!authReady) return;
    api.fetchMyPlan().then((next) => {
      const key = "retouch.plan";
      const prev = localStorage.getItem(key);
      const current = `${next.plan}:${next.version}`;
      if (prev && prev !== current) notify(`套餐已更新为 ${next.plan}，请重新登录`);
      localStorage.setItem(key, current);
    }).catch(() => undefined);
  }, [authReady, notify]);

  const onUpload = useCallback(
    async (f: File) => {
      const url = URL.createObjectURL(f);
      const id = await api.uploadImage(f);
      setImages((prev) => [...prev, { id, url }]);
      setActiveId(id);
      setResultId(null);
      setPickedResultUrl(null);
      setToolResultUrl(null);
      notify("上传成功");
    },
    [notify]
  );

  const activeUrl = images.find((i) => i.id === activeId)?.url || null;

  // 替换或卸载时释放 blob URL，避免长会话内存泄漏。
  useEffect(() => () => {
    if (pickedResultUrl) URL.revokeObjectURL(pickedResultUrl);
  }, [pickedResultUrl]);

  // 工具结果按 result_id 用 JWT 拉取，避免 <img src> 无 Authorization 得到 401。
  useEffect(() => {
    if (!resultId) {
      setToolResultUrl(null);
      return;
    }
    let alive = true;
    api
      .fetchResultUrl(resultId)
      .then((url) => {
        if (!alive) {
          if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
          return;
        }
        setToolResultUrl(url);
      })
      .catch(() => {
        if (alive) notify("结果图加载失败，请检查登录状态");
      });
    // 不在此处 revoke：切换结果时画布仍引用旧 blob，提前释放会触发 ERR_FILE_NOT_FOUND。
    return () => { alive = false; };
  }, [resultId, notify]);

  // 新 URL 已提交到 DOM 后才释放上一张，避免浏览器读到已撤销的 blob。
  useEffect(() => {
    const previous = renderedResultUrlRef.current;
    renderedResultUrlRef.current = toolResultUrl;
    if (previous && previous !== toolResultUrl && typeof URL.revokeObjectURL === "function")
      URL.revokeObjectURL(previous);
  }, [toolResultUrl]);

  useEffect(() => () => {
    const last = renderedResultUrlRef.current;
    if (last && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(last);
  }, []);

  const onToolResult = useCallback((id: string | null) => {
    setResultId(id);
    setPickedResultUrl(null);
    if (id) {
      // 工具执行已扣额度，立即刷新顶部剩余额度显示。
      setUsageVersion((v) => v + 1);
      // 先拍快照（revision 递增），再同时刷新历史与图层版本；
      // 否则 LayerPanel 会用旧 revision 写回，触发 409。
      const done = activeId
        ? api.snapshotLayers(activeId, id).catch(() => undefined)
        : Promise.resolve();
      void done.then(() => {
        setLayerDocVersion((v) => v + 1);
        setHistoryVersion((v) => v + 1);
      });
    }
  }, [activeId]);

  const onBatchDone = useCallback(() => setUsageVersion((v) => v + 1), []);

  const onHistoryPick = useCallback((id: string, url: string) => {
    setResultId(id);
    setPickedResultUrl(url);
    setToolResultUrl(null);
  }, []);

  const onLayerPick = useCallback(async (id: string) => {
    try {
      const url = await api.fetchResultUrl(id);
      onHistoryPick(id, url);
    } catch {
      notify("图层结果加载失败，请检查登录状态");
    }
  }, [notify, onHistoryPick]);

  // 侧栏滚到底部后上传/工具仍在视野外；常驻导航直接定位到对应区块。
  const jumpTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="app">
      <header className="app-header">
        <span className="brand">电商 AI 修图工作台</span>
        <nav className="app-nav" aria-label="快捷导航">
          <button data-testid="nav-upload" onClick={() => jumpTo("upload-panel")}>上传</button>
          <button data-testid="nav-tools" onClick={() => jumpTo("tool-console")}>工具</button>
          <button data-testid="nav-batch" onClick={() => jumpTo("batch-panel")}>批量</button>
          <button data-testid="nav-layers" onClick={() => jumpTo("layer-panel")}>图层</button>
          <button data-testid="nav-history" onClick={() => jumpTo("history-panel")}>历史</button>
        </nav>
        {provider === "mock" && (
          <span className="provider-badge" title="当前后端使用 mock provider，出图为流程演示结果">
            演示模式
          </span>
        )}
        {usage && (
          <span className="usage">
            套餐 {usage.plan} · 剩余 {usage.remaining}/{usage.limit}
          </span>
        )}
      </header>

      <div className="app-body">
        <aside className="app-sider">
          <div className="panel" id="upload-panel">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => e.target.files && onUpload(e.target.files[0])}
            />
            <button className="btn" onClick={() => fileRef.current?.click()}>
              上传图片
            </button>
          </div>

          {/* 图库缩略图条：选 active（单图工具控制台 + 画布使用） */}
          <div className="gallery">
            {images.length === 0 && <div className="tc-empty">上传图片后出现在此，可多选批量</div>}
            {images.map((im) => (
              <button
                key={im.id}
                className={`thumb ${im.id === activeId ? "active" : ""}`}
                onClick={() => {
                  setActiveId(im.id);
                  setResultId(null);
                  setPickedResultUrl(null);
                  setToolResultUrl(null);
                }}
                title={im.id}
              >
                <img src={im.url} alt="" />
              </button>
            ))}
          </div>

          {authReady && (
            <>
              <div id="tool-console">
                <ToolConsole imageId={activeId} imageUrl={activeUrl} onResult={onToolResult} />
              </div>
              <div id="batch-panel">
                <BatchConsole images={images} onDone={onBatchDone} />
              </div>
              <div id="layer-panel">
                <LayerPanel history={history} activeId={resultId} onPick={onLayerPick}
                            onLayersChange={onLayersChange} imageId={activeId}
                            docVersion={layerDocVersion} />
              </div>
              <div id="history-panel">
                <HistoryPanel refreshKey={historyVersion} onPick={onHistoryPick} />
              </div>
            </>
          )}
        </aside>

        <main className="app-content">
          {/* @s3 画布显示结果图：修前/修后对比 */}
          <BeforeAfterSlider
            beforeUrl={activeUrl}
            afterUrl={pickedResultUrl || toolResultUrl}
            activeId={resultId}
            layers={layers}
          />
        </main>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
