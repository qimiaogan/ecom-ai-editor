import { useCallback, useEffect, useRef, useState } from "react";
import type { DragEvent as ReactDragEvent, PointerEvent as ReactPointerEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import BeforeAfterSlider, { IDENTITY_TRANSFORM, type Transform } from "../components/BeforeAfterSlider";
import ToolConsole from "../components/ToolConsole";
import TemplateLibrary from "../components/TemplateLibrary";
import RealTemplateGallery from "../components/RealTemplateGallery";
import MinePanel from "../components/MinePanel";
import PagePanel from "../components/PagePanel";
import ExportDialog from "../components/ExportDialog";
import BatchReplaceProducts, { type BatchReplaceImage, type BatchReplaceMapping } from "../components/BatchReplaceProducts";
import TemplateApplyDialog, { type TemplateApplyMode } from "../components/TemplateApplyDialog";
import DesignImportDialog from "../components/DesignImportDialog";
import CompositionPreviewDialog from "../components/CompositionPreviewDialog";
import AssetLibrary from "../components/AssetLibrary";
import HistoryPanel from "../components/HistoryPanel";
import AiInspectorPanel from "../components/AiInspectorPanel";
import AiChatPopup from "../components/AiChatPopup";
import TextToolbar from "../components/TextToolbar";
import LayerContextMenu from "../components/LayerContextMenu";
import type { LayerActions } from "../components/LayerContextMenu";
import LayerPanel, { type LayerView } from "../components/LayerPanel";
import ProviderSettings from "../components/ProviderSettings";
import SponsorBanner from "../components/SponsorBanner";
import TrueLayerCanvas from "../components/TrueLayerCanvas";
import * as api from "../api/client";
import type { TrueDocument, TrueLayer, TruePage } from "../api/client";
import { HOME_TEMPLATES } from "../data/home";
import { TEXT_GROUPS, TEXT_MATERIALS, TEXT_QUICK_STYLES } from "../data/textMaterials";
import type { TextStylePreset } from "../data/textMaterials";
import type { HistoryItem, UploadedImage } from "../types";
import { createBlankCanvasFile } from "../lib/blankCanvas";
import { getLayerRole, layerDisplayName, LAYER_ROLES, type LayerRole } from "../lib/layerRoles";
import "../app.css";

type EditorLeftTab = "tools" | "templates" | "text" | "assets" | "ai" | "mine";
// 画布模式：整图（工具台/翻转/对比/批量）与图层稿（真图层拖动/模板套用）并存，两套能力都不丢。
type CanvasMode = "image" | "layers";
type QuickTransform = "crop" | "flip_horizontal" | "flip_vertical" | "rotate_90" | "upscale";
const BLANK_PAGE_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";

// 模板数据防御：
// 1) 抓取的模板自带一张完整成品图（"模板画面"，800×800），它就是原稿；
// 2) 同时抓取的散层（蒙版/文案/商品）坐标大量丢失（蒙版 y 多为 0），叠加后会盖住原稿造成错位；
// 成图就是成图，图层就是图层：
// "模板画面"是烘焙好的成品图（文字/装饰都已画进像素），不可编辑；
// 其余散层（商品/蒙版/文案）才是可独立拖动编辑的真图层。导入脚本已修正
// 组坐标与文字坐标，散层可正确拼出原稿，因此默认隐藏成品图、保留散层可见。
function sanitizeTemplateDoc(d: TrueDocument): TrueDocument {
  return {
    ...d,
    pages: d.pages.map((p) => {
      // 只有存在「可见的」可编辑散层时才隐藏成品图。若散层都是默认隐藏的
      // 占位层（如 ling-1584734599129378817 只有「商品位/文案位」占位），
      // 隐藏成品图会让画布全白——此时成品图是唯一画面，必须保留可见。
      const hasVisibleEditableLayers = p.layers.some(
        (l) => l.name !== "模板画面" && l.visible);
      return {
        ...p,
        layers: p.layers.map((l) => {
          if (hasVisibleEditableLayers && l.name === "模板画面") return { ...l, visible: false };
          return l;
        }),
      };
    }),
  };
}
type EditorTextOverlay = {
  id: string; content: string; name: string; x: number; y: number;
  width: number; height: number; layerOrder: number;
} & Required<TextStylePreset>;
const EDITOR_TEXT_MIME = "application/x-rb-editor-text";
const EDITOR_TEXT_DEFAULTS: Required<TextStylePreset> = {
  font_family: "Arial", font_size: 48, font_weight: "normal", font_style: "normal",
  text_decoration: "none", color: "#1d2129", align: "left",
  valign: "top", direction: "horizontal", letter_spacing: 0, line_height: 1.2,
  opacity: 1, flip_h: false, flip_v: false, locked: false, effect: "none",
};
const EDITOR_NAV: { key: EditorLeftTab; label: string; icon: string }[] = [
  { key: "templates", label: "模板", icon: "/icons/nav/templates.svg" },
  { key: "text", label: "文字", icon: "/icons/tools/text-to-image.svg" },
  { key: "assets", label: "素材", icon: "/icons/nav/space.svg" },
  { key: "tools", label: "工具", icon: "/icons/tools/adjust.svg" },
  { key: "ai", label: "AI 助手", icon: "/icons/tools/adjust.svg" },
  { key: "mine", label: "我的", icon: "/icons/nav/space.svg" },
];

export default function EditorPage() {
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const imageParam = searchParams.get("image");
  const templateId = searchParams.get("template");
  const template = HOME_TEMPLATES.find((t) => t.id === templateId) || null;
  const initialTool = searchParams.get("tool") || (template ? "background_replace" : null);
  const initialPrompt = searchParams.get("prompt") || template?.prompt || null;
  const [showTemplateRef, setShowTemplateRef] = useState(Boolean(template));
  // 图库：上传追加，缩略图条选 active（单图工具 + 画布用）
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null); // 图层选中态，不驱动结果图切换
  // P0-2：变换按 result_id 存 localStorage，刷新后恢复（不污染 LayerDocument）
  const [transform, setTransform] = useState<Transform>(() => {
    try {
      const saved = localStorage.getItem("retouch.transform");
      return saved ? { ...IDENTITY_TRANSFORM, ...JSON.parse(saved) } : IDENTITY_TRANSFORM;
    } catch { return IDENTITY_TRANSFORM; }
  });
  const transformRef = useRef(transform);
  transformRef.current = transform;
  // 结果图统一走带 JWT 的 fetch → blob URL（img src 不能带 Authorization）。
  const [pickedResultUrl, setPickedResultUrl] = useState<string | null>(null);
  const [toolResultUrl, setToolResultUrl] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [layerDocVersion, setLayerDocVersion] = useState(0);
  const [layers, setLayers] = useState<LayerView[]>([]);
  const [layerUrls, setLayerUrls] = useState<Record<string, string>>({});
  const [rightTab, setRightTab] = useState<"layers" | "pages" | "history">(
    searchParams.get("view") === "history" ? "history" : "layers");
  const [leftTab, setLeftTab] = useState<EditorLeftTab>("tools");
  const [textSearch, setTextSearch] = useState("");
  const [editorTexts, setEditorTexts] = useState<EditorTextOverlay[]>([]);
  const [selectedEditorTextId, setSelectedEditorTextId] = useState<string | null>(null);
  const [textStyleClipboard, setTextStyleClipboard] = useState<TextStylePreset | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  // 每个图层的右键菜单与剪贴板。
  const [layerMenuId, setLayerMenuId] = useState<string | null>(null);
  const [layerClipboard, setLayerClipboard] = useState<TrueLayer | null>(null);
  const [layerRoleFilter, setLayerRoleFilter] = useState<LayerRole | "全部">("全部");
  const replaceLayerRef = useRef<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [assetVersion, setAssetVersion] = useState(0);
  // 左侧「我的」面板数据：空间文件 + 收藏夹。
  const [mineAssets, setMineAssets] = useState<api.UserAsset[]>([]);
  const [mineFavorites, setMineFavorites] = useState<api.FavoriteItem[]>([]);
  const [mineThumbs, setMineThumbs] = useState<Record<string, string>>({});
  // P0-3：画布点选补主体（前景/背景点），传给换背景工具的 points 参数
  const [pointMode, setPointMode] = useState(false);
  const [points, setPoints] = useState<number[][]>([]);
  const [examplePrompt, setExamplePrompt] = useState<{ text: string; seq: number } | null>(
    initialPrompt ? { text: initialPrompt, seq: 1 } : null
  );
  const [batchReplaceOpen, setBatchReplaceOpen] = useState(false);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [compositionPreviewOpen, setCompositionPreviewOpen] = useState(false);
  const [compositionExporting, setCompositionExporting] = useState(false);
  const [pageThumbs, setPageThumbs] = useState<Record<string, string>>({});
  // 真图层稿：与整图模式并存，模板套用/拖动/z 序/多页都在这里。
  const [canvasMode, setCanvasMode] = useState<CanvasMode>("image");
  const [trueDoc, setTrueDoc] = useState<TrueDocument | null>(null);
  const [truePageId, setTruePageId] = useState<string | null>(null);
  const [trueSelectedId, setTrueSelectedId] = useState<string | null>(null);
  const [trueThumbs, setTrueThumbs] = useState<Record<string, string>>({});
  // 左侧真模板库（来自 /api/templates）：点击整页套用为可编辑图层稿。
  const [realTemplates, setRealTemplates] = useState<api.TrueTemplate[]>([]);
  const [activeRealTplId, setActiveRealTplId] = useState<string | null>(null);
  // 图层稿按容器宽度自适应缩放，避免大画布溢出被裁。
  const trueStageRef = useRef<HTMLDivElement>(null);
  const [trueZoom, setTrueZoom] = useState(1);
  const trueDocRef = useRef<TrueDocument | null>(null);
  const wholePreviewRef = useRef<{ key: string; url: string } | null>(null);
  const wholePreviewPendingRef = useRef<string | null>(null);
  const wholeModeChosenRef = useRef(false);
  const pagePreviewRef = useRef<Record<string, string>>({});
  const trueSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const truePage: TruePage | null =
    trueDoc?.pages.find((p) => p.id === truePageId) || trueDoc?.pages[0] || null;
  const trueSelected: TrueLayer | null =
    truePage?.layers.find((l) => l.id === trueSelectedId) || null;
  const quickDisabled = canvasMode === "layers"
    ? !trueSelected || Boolean(trueSelected.locked)
    : !activeId;
  const sortedTrueLayers = truePage ? [...truePage.layers].sort((a, b) => b.z - a.z) : [];
  const productLayers = sortedTrueLayers.filter((l) => getLayerRole(l) === "商品");
  const pendingTemplateName = realTemplates.find((t) => t.id === pendingTemplateId)?.name || "该模板";
  const shownTrueLayers = layerRoleFilter === "全部"
    ? sortedTrueLayers
    : sortedTrueLayers.filter((l) => getLayerRole(l) === layerRoleFilter);
  const onLayersChange = useCallback((next: LayerView[]) => setLayers(next), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const renderedResultUrlRef = useRef<string | null>(null);

  const notify = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2500);
  }, []);

  const exportComposition = useCallback(async () => {
    if (!trueDoc) return;
    setCompositionExporting(true);
    try {
      const blob = await api.exportLayerPreviewBlob(trueDoc.image_id, truePageId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const page = trueDoc.pages.find((p) => p.id === truePageId);
      a.download = `${page?.name || "page"}.png`;
      a.click();
      URL.revokeObjectURL(url);
      notify("已导出当前页 PNG（与预览一致）");
    } catch { notify("导出失败，请检查登录状态"); }
    finally { setCompositionExporting(false); }
  }, [trueDoc, truePageId, notify]);

  // 启动时用演示账号自动登录（本地开发；生产改为正式登录页）。
  // 本地残留的 token 必须先验活：否则子面板会带着失效 token 请求，工具清单直接 401。
  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      if (localStorage.getItem("token")) {
        try {
          // 必须用真正校验套餐版本的端点验活：/billing/status 特例允许旧 token，
          // 拿它验活会让旧 token 混入子面板，随后 /history 等返回 401。
          await api.fetchUsage();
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

  useEffect(() => {
    if (authReady) setUser(api.currentUser());
  }, [authReady]);

  // 编辑历史作为图层/撤销重做的数据源；工具产出后通过 historyVersion 刷新。
  useEffect(() => {
    if (!authReady) return;
    api.listHistory().then(setHistory).catch(() => setHistory([]));
  }, [authReady, historyVersion]);

  useEffect(() => {
    if (!authReady) return;
    api.listUserAssets().then((r) => setMineAssets(r.items)).catch(() => setMineAssets([]));
    api.listFavorites().then((r) => setMineFavorites(r.items)).catch(() => setMineFavorites([]));
  }, [authReady, assetVersion]);

  // 我的空间缩略图：鉴权素材需转 blob URL，逐个加载失败不影响其他项。
  useEffect(() => {
    if (!authReady || mineAssets.length === 0) return;
    let alive = true;
    void (async () => {
      const entries = await Promise.all(mineAssets.map(async (a) => {
        const key = a.ref_asset_id || a.id;
        try {
          const url = a.source === "upload" ? await api.fetchImageUrl(key)
            : a.source === "result" ? await api.fetchResultUrl(key)
            : await api.fetchAssetUrl(key);
          return [key, url] as const;
        } catch { return null; }
      }));
      if (alive) setMineThumbs(Object.fromEntries(entries.filter((e): e is readonly [string, string] => !!e)));
    })();
    return () => { alive = false; };
  }, [authReady, mineAssets]);

  // 我的空间深链：按 image id 取回本人原图，重新进入时继续该文件的画布。
  useEffect(() => {
    if (!imageParam || !authReady) return;
    let cancelled = false;
    let loaded = false;
    let objectUrl: string | null = null;
    if (images.some((i) => i.id === imageParam)) return;
    api.fetchImageUrl(imageParam).then((url) => {
      objectUrl = url;
      if (cancelled) { URL.revokeObjectURL(url); return; }
      loaded = true;
      setImages([{ id: imageParam, url }]);
      setActiveId(imageParam);
      setResultId(null);
      setSelectedLayerId(null);
      setPickedResultUrl(null);
      setToolResultUrl(null);
    }).catch(() => { if (!cancelled) notify("无法打开该文件，请从我的空间重新选择"); });
    return () => { cancelled = true; if (!loaded && objectUrl) URL.revokeObjectURL(objectUrl); };
    // images 只在初始化时检查，避免本 effect 在 setImages 后循环执行。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageParam, authReady]);

  const loadedTextsFor = useRef<string | null>(null);
  useEffect(() => {
    if (!activeId || loadedTextsFor.current === activeId) return;
    loadedTextsFor.current = activeId;
    try {
      const saved = localStorage.getItem(`retouch.texts.${activeId}`);
      // 旧存档可能缺新增字段，逐字段补齐（避免 TS2783：同名默认值被覆盖）。
      const restored: EditorTextOverlay[] = saved ? JSON.parse(saved).map((raw: Partial<EditorTextOverlay>) => {
        const merged = { ...EDITOR_TEXT_DEFAULTS, ...raw };
        return {
          ...merged,
          width: raw.width ?? 320, height: raw.height ?? 80, layerOrder: raw.layerOrder ?? 0,
        } as EditorTextOverlay;
      }) : [];
      setEditorTexts(restored);
      setSelectedEditorTextId(restored.length ? restored[restored.length - 1].id : null);
    } catch { setEditorTexts([]); }
  }, [activeId]);
  useEffect(() => {
    if (!activeId || loadedTextsFor.current !== activeId) return;
    try { localStorage.setItem(`retouch.texts.${activeId}`, JSON.stringify(editorTexts)); } catch { /* 存储不可用不阻断编辑 */ }
  }, [activeId, editorTexts]);

  useEffect(() => {
    api.fetchHealth().then((h) => setProvider(h.provider)).catch(() => setProvider(null));
  }, []);

  const onUpload = useCallback(
    async (f: File) => {
      const url = URL.createObjectURL(f);
      const id = await api.uploadImage(f);
      void api.createUserAsset({
        name: f.name, category: "上传", source: "upload", ref_asset_id: id,
      }).catch(() => { });
      const dims = await new Promise<{ width?: number; height?: number }>((resolve) => {
        let done = false;
        const finish = (v: { width?: number; height?: number }) => {
          if (!done) { done = true; resolve(v); }
        };
        const im = new Image();
        im.onload = () => finish({ width: im.naturalWidth, height: im.naturalHeight });
        im.onerror = () => finish({});
        setTimeout(() => finish({}), 300);  // jsdom 无 onload：不阻塞上传
        im.src = url;
      });
      setImages((prev) => [...prev, { id, url, ...dims }]);
      setActiveId(id);
      setResultId(null);
      setSelectedLayerId(null);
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

  const activeImage = images.find((im) => im.id === activeId) || null;

  const onTransformChange = useCallback((t: Transform) => {
    setTransform(t);
    localStorage.setItem("retouch.transform", JSON.stringify(t));
  }, []);

  const onToolResult = useCallback((id: string | null) => {
    setResultId(id);
    setSelectedLayerId(id);
    setPickedResultUrl(null);
    if (id) {
      void api.createUserAsset({
        name: `生成结果 ${id}`, category: "生成", source: "result", ref_asset_id: id,
      }).catch(() => { });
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

  // ---- 真图层稿操作（与整图工具链并存）----
  const commitTrueDoc = useCallback((d: TrueDocument) => { trueDocRef.current = d; setTrueDoc(d); }, []);

  const loadTrueThumb = useCallback(async (src: string) => {
    // 模板散层的 src 可能是京东公开 CDN URL，浏览器可直接显示；走素材接口反而 404。
    if (!src || /^https?:\/\//i.test(src)) return;
    setTrueThumbs((prev) => {
      if (prev[src]) return prev;
      void (async () => {
        try {
          const url = src.startsWith("/") ? src
            : src.startsWith("res:") || src.startsWith("bg-asset:")
              ? await api.fetchResultUrl(src.replace(/^res:/, ""))
              : await api.fetchAssetUrl(src);
          setTrueThumbs((p) => ({ ...p, [src]: url }));
        } catch { /* 缩略图失败不影响结构 */ }
      })();
      return prev;
    });
  }, []);

  useEffect(() => { truePage?.layers.forEach((l) => { if (l.src) void loadTrueThumb(l.src); }); }, [truePage, loadTrueThumb]);

  // 页面面板缩略图=整页合成图（不扣配额），随 revision 更新；同一版本只合成一次。
  useEffect(() => {
    if (!trueDoc) return;
    let cancelled = false;
    void (async () => {
      const next: Record<string, string> = {};
      await Promise.all(trueDoc.pages.map(async (p) => {
        const key = `${trueDoc.image_id}:${p.id}:${trueDoc.revision}`;
        const cached = pagePreviewRef.current[key];
        if (cached) { next[p.id] = cached; return; }
        try {
          const url = await api.previewLayerDocument(trueDoc.image_id, p.id);
          pagePreviewRef.current[key] = url;
          next[p.id] = url;
        } catch { /* 单页预览失败不影响页面列表 */ }
      }));
      if (!cancelled) setPageThumbs((prev) => ({ ...prev, ...next }));
    })();
    return () => { cancelled = true; };
  }, [trueDoc]);

  // 样式栏连续修改会并发写同一 revision，必须串行化。
  const persistTruePages = useCallback((pages: TruePage[]) => {
    const current = trueDocRef.current;
    if (!current) return;
    const revision = current.revision;
    commitTrueDoc({ ...current, pages, revision: revision + 1 });
    trueSaveQueue.current = trueSaveQueue.current.then(async () => {
      try { commitTrueDoc(await api.updateLayerDocument(current.image_id, pages, revision)); }
      catch (e) { notify(`图层稿保存失败：${String(e)}`); }
    });
  }, [commitTrueDoc, notify]);

  const patchTrueLayer = useCallback((id: string, patch: Partial<TrueLayer>) => {
    const current = trueDocRef.current;
    if (!current || !truePage) return;
    const pages = current.pages.map((p) => p.id !== truePage.id ? p : {
      ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
    persistTruePages(pages);
  }, [truePage, persistTruePages]);

  // 图层上移/下移：用户要能自己调层级（"我的上层呢"）。
  const moveTrueLayer = useCallback((id: string, delta: number) => {
    const current = trueDocRef.current;
    if (!current || !truePage) return;
    const sorted = [...truePage.layers].sort((a, b) => a.z - b.z);
    const idx = sorted.findIndex((l) => l.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= sorted.length) return;
    const pages = current.pages.map((p) => p.id !== truePage.id ? p : {
      ...p, layers: sorted.map((l, i) => ({ ...l, z: i === idx ? target : i === target ? idx : i })),
    });
    setTrueSelectedId(id);
    persistTruePages(pages);
  }, [truePage, persistTruePages]);

  const removeTrueLayer = useCallback((id: string) => {
    const current = trueDocRef.current;
    if (!current || !truePage) return;
    const pages = current.pages.map((p) => p.id !== truePage.id ? p : {
      ...p, layers: p.layers.filter((l) => l.id !== id).map((l, i) => ({ ...l, z: i })),
    });
    setTrueSelectedId((prev) => (prev === id ? null : prev));
    persistTruePages(pages);
  }, [truePage, persistTruePages]);

  // 图层剪贴板/对齐/颜色应用：全部走 persistTruePages 串行写回，不新增后端端点。
  const addTrueLayer = useCallback((src: TrueLayer, offset = 24) => {
    const current = trueDocRef.current;
    if (!current || !truePage) return;
    const clone: TrueLayer = { ...src, id: crypto.randomUUID(),
      x: src.x + offset, y: src.y + offset, z: Math.max(0, ...truePage.layers.map((l) => l.z)) + 1 };
    const pages = current.pages.map((p) => p.id !== truePage.id ? p
      : { ...p, layers: [...p.layers, clone] });
    persistTruePages(pages);
    setTrueSelectedId(clone.id);
  }, [truePage, persistTruePages]);

  // 按属性过滤商品后可直接替换：上传为本人素材，src 指向素材 id（画布/缩略图走 JWT blob）。
  const replaceLayerImage = async (file: File) => {
    const id = replaceLayerRef.current;
    if (!id) return;
    try {
      const asset = await api.uploadBgAsset(file);
      patchTrueLayer(id, { src: asset.asset_id });
      notify("图层图片已替换");
    } catch (e) { notify(`替换失败：${String(e)}`); }
    finally { replaceLayerRef.current = null; }
  };

  const layerActions: LayerActions = {
    onSelect: (l) => setTrueSelectedId(l.id),
    onSaveToSpace: (l) => {
      void api.createUserAsset({ name: l.name, category: "图层", source: "asset",
        ref_asset_id: l.src || l.id }).then(() => {
        setAssetVersion((v) => v + 1); notify("图层已保存到我的空间");
      }).catch((e) => notify(`保存失败：${String(e)}`));
    },
    onMask: (l) => {
      patchTrueLayer(l.id, { blend: l.blend === "multiply" ? "normal" : "multiply" });
      notify("已切换蒙版混合模式");
    },
    onCopy: (l) => { setLayerClipboard(l); notify("已复制图层"); },
    onCut: (l) => { setLayerClipboard(l); removeTrueLayer(l.id); notify("已剪切图层"); },
    onPaste: () => { if (layerClipboard) addTrueLayer(layerClipboard); notify("已粘贴图层"); },
    onCopyStyle: (l) => {
      setTextStyleClipboard({ font_family: l.font_family, font_size: l.font_size,
        font_weight: l.font_weight, font_style: l.font_style,
        text_decoration: l.text_decoration, color: l.color, align: l.align });
      notify("已复制图层样式");
    },
    onProps: (l) => { setTrueSelectedId(l.id); setRightTab("layers"); notify(`已选中「${l.name}」，可在右侧调整属性`); },
    onMove: (l, delta) => moveTrueLayer(l.id, delta),
    onAlign: (l, where) => {
      const current = trueDocRef.current;
      if (!current || !truePage) return;
      const w = truePage.width, h = truePage.height;
      const patch: Partial<TrueLayer> = {};
      if (where === "left") patch.x = 0;
      if (where === "center") patch.x = Math.round((w - l.width) / 2);
      if (where === "right") patch.x = Math.round(w - l.width);
      if (where === "top") patch.y = 0;
      if (where === "middle") patch.y = Math.round((h - l.height) / 2);
      if (where === "bottom") patch.y = Math.round(h - l.height);
      patchTrueLayer(l.id, patch);
    },
    onOpacity: (l, value) => patchTrueLayer(l.id, { opacity: value }),
    onLock: (l) => patchTrueLayer(l.id, { locked: !l.locked }),
    onApplyColor: (l) => {
      const current = trueDocRef.current;
      if (!current || !truePage || !l.color) { notify("该图层没有颜色"); return; }
      const pages = current.pages.map((p) => p.id !== truePage.id ? p
        : { ...p, background: l.color! });
      persistTruePages(pages);
      notify("已将图层颜色应用至画布背景");
    },
    onRole: (l, role) => {
      const others = (truePage?.layers || []).filter((x) => x.id !== l.id && getLayerRole(x) === role).length;
      patchTrueLayer(l.id, { role, name: `${role}${others + 1}` });
      notify(`图层属性已设为「${role}」`);
    },
    onDelete: (l) => removeTrueLayer(l.id),
  };

  // 多页操作：新增/删除/排序，均通过 persistTruePages 串行写回。
  const addTruePage = useCallback(() => {
    const current = trueDocRef.current;
    if (!current) return;
    const base = current.pages[0];
    const np: TruePage = {
      id: crypto.randomUUID(), name: `页面 ${current.pages.length + 1}`,
      width: base.width, height: base.height, background: base.background, layers: [],
    };
    persistTruePages([...current.pages, np]);
    setTruePageId(np.id);
    setCanvasMode("layers");
  }, [persistTruePages]);

  const deleteTruePage = useCallback((id: string) => {
    const current = trueDocRef.current;
    if (!current || current.pages.length <= 1) return;
    const pages = current.pages.filter((p) => p.id !== id);
    persistTruePages(pages);
    if (truePageId === id) setTruePageId(pages[0].id);
  }, [persistTruePages, truePageId]);

  const moveTruePage = useCallback((id: string, delta: number) => {
    const current = trueDocRef.current;
    if (!current) return;
    const pages = [...current.pages];
    const i = pages.findIndex((p) => p.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= pages.length) return;
    [pages[i], pages[j]] = [pages[j], pages[i]];
    persistTruePages(pages);
  }, [persistTruePages]);

  const renameTruePage = useCallback((id: string, name: string) => {
    const current = trueDocRef.current;
    if (!current) return;
    persistTruePages(current.pages.map((p) => p.id === id ? { ...p, name } : p));
    notify(`已重命名为「${name}」`);
  }, [persistTruePages, notify]);

  const cloneTruePage = useCallback((id: string) => {
    const current = trueDocRef.current;
    if (!current) return;
    const src = current.pages.find((p) => p.id === id);
    if (!src) return;
    const copy: TruePage = {
      ...structuredClone(src), id: crypto.randomUUID(), name: `${src.name} 副本`,
    };
    const idx = current.pages.findIndex((p) => p.id === id);
    const pages = [...current.pages];
    pages.splice(idx + 1, 0, copy);
    persistTruePages(pages);
    setTruePageId(copy.id);
    notify("已复制页面");
  }, [persistTruePages, notify]);

  const deleteOtherTruePages = useCallback((id: string) => {
    const current = trueDocRef.current;
    if (!current || current.pages.length <= 1) return;
    persistTruePages(current.pages.filter((p) => p.id === id));
    setTruePageId(id);
    notify("已删除其他页面");
  }, [persistTruePages, notify]);

  const deleteBelowTruePages = useCallback((id: string) => {
    const current = trueDocRef.current;
    if (!current) return;
    const idx = current.pages.findIndex((p) => p.id === id);
    if (idx < 0 || idx >= current.pages.length - 1) return;
    persistTruePages(current.pages.slice(0, idx + 1));
    notify("已删除下方页面");
  }, [persistTruePages, notify]);

  const previewPage = useCallback((id: string) => {
    setTruePageId(id);
    setCompositionPreviewOpen(true);
  }, []);

  // 多页分页导出：每页 composite → 带变换导出 PNG，逐个触发下载。
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [aiPopupOpen, setAiPopupOpen] = useState(false);
  const downloadPages = useCallback(async (opts: {
    format: "PNG" | "JPEG"; scale: number; quality: number; pageIds: string[];
  }) => {
    const current = trueDocRef.current;
    if (!current) return;
    setExporting(true);
    try {
      for (const pid of opts.pageIds) {
        const p = current.pages.find((x) => x.id === pid);
        if (!p) continue;
        const r = await api.compositePage(current.image_id, p.id);
        const blob = await api.fetchExportBlob(r.result_id, { x: 0, y: 0, scale: opts.scale, rotation: 0 });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${p.name || "page"}.${opts.format === "PNG" ? "png" : "jpg"}`;
        a.click();
        URL.revokeObjectURL(url);
      }
      setExportOpen(false);
      notify(`已开始下载 ${opts.pageIds.length} 张页面`);
    } catch (e) { notify(`导出失败：${String(e)}`); }
    finally { setExporting(false); }
  }, [notify]);

  useEffect(() => {
    const el = trueStageRef.current;
    if (!el || !truePage) return;
    const update = () => {
      const avail = el.clientWidth - 48;
      if (avail > 0 && truePage.width > 0) setTrueZoom(Math.min(1, avail / truePage.width));
    };
    update();
    // jsdom 无 ResizeObserver：测试环境只做一次测量，避免组件崩溃。
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [truePage?.width, canvasMode]);

  // 套用真模板为可编辑图层稿：URL 深链与左侧模板卡片共用同一条路径。
  const applyTemplateById = useCallback(async (
    templateId: string, mode: "replace_page" | "add_page" | "replace_all" = "replace_page",
  ) => {
    try {
      const current = trueDocRef.current;
      const reuse = current && mode !== "replace_page" ? current : null;
      const id = reuse?.image_id ?? await api.uploadImage(await createBlankCanvasFile());
      const base = reuse ?? await api.fetchLayerDocument(id);
      let next: TrueDocument = await api.applyTemplate(
        templateId, id, base.pages[0]?.id ?? null, base.revision, mode);
      const clean = sanitizeTemplateDoc(next);
      next = await api.updateLayerDocument(id, clean.pages, clean.revision);
      commitTrueDoc(next);
      setTruePageId(mode === "add_page" ? next.pages.at(-1)?.id ?? null : next.pages[0]?.id ?? null);
      setActiveRealTplId(templateId);
      // 用户可能在模板异步加载期间先点了「整图」：尊重选择，由整图补图 effect 接管。
      setCanvasMode(wholeModeChosenRef.current ? "image" : "layers");
      notify(mode === "add_page" ? "模板已添加为新页面" : "模板已覆盖所有页面，可直接编辑图层");
    } catch (e) { notify(`套用模板失败：${String(e)}`); }
  }, [commitTrueDoc, notify]);

  // 模板中心/详情页进入：?template=<id> 或 ?templates=<id1,id2> → 建空白稿并套用真图层。
  const tplAppliedRef = useRef<string | null>(null);
  useEffect(() => {
    const single = searchParams.get("template");
    const multi = searchParams.get("templates");
    const key = multi || single;
    // 必须等登录就绪：模板列表接口要 JWT，未登录时直接 401 会让套用静默失败。
    if (!key || !authReady || tplAppliedRef.current === key) return;
    tplAppliedRef.current = key;
    void (async () => {
      try {
        const list = await api.listTemplates();
        const ids = multi ? multi.split(",").filter(Boolean) : [single!];
        const picked = ids.map((id) => list.items.find((t) => t.id === id));
        if (picked.some((t) => !t)) { notify("模板不可用，请返回模板中心重新选择"); return; }
        const id = await api.uploadImage(await createBlankCanvasFile());
        const base = await api.fetchLayerDocument(id);
        let next: TrueDocument;
        if (multi) {
          const pages = picked.map((tpl, i) => {
            const src = tpl!.pages?.[0] || base.pages[0];
            return {
              ...base.pages[0], id: i === 0 ? base.pages[0].id : crypto.randomUUID(), name: tpl!.name,
              width: src.width, height: src.height, background: src.background,
              layers: (src.layers || []).map((l, j) => ({ ...l, id: crypto.randomUUID(), z: j })),
            };
          });
          next = { ...base, pages, revision: base.revision };
          notify(`已套用 ${ids.length} 个模板，共 ${pages.length} 页`);
        } else {
          next = await api.applyTemplate(single!, id, base.pages[0]?.id ?? null, base.revision);
          notify(`已套用模板「${picked[0]!.name}」，可直接编辑图层`);
        }
        const clean = sanitizeTemplateDoc(next);
        next = await api.updateLayerDocument(id, clean.pages, clean.revision);
        commitTrueDoc(next);
        setTruePageId(next.pages[0]?.id ?? null);
        setActiveRealTplId(key);
        setCanvasMode(wholeModeChosenRef.current ? "image" : "layers");
      } catch (e) { notify(`套用模板失败：${String(e)}`); }
    })();
  }, [searchParams, authReady, commitTrueDoc, notify]);

  // 左侧真模板库数据：登录后拉取（模板接口要 JWT）。
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    api.listTemplates().then((r) => {
      if (!cancelled) setRealTemplates(r.items);
    }).catch(() => { if (!cancelled) setRealTemplates([]); });
    return () => { cancelled = true; };
  }, [authReady]);

  const CANVAS_TOOL_LABELS: Record<string, string> = {
    crop: "裁剪", flip_horizontal: "水平翻转", flip_vertical: "垂直翻转",
    rotate_90: "旋转 90°", upscale: "放大",
  };

  const runCanvasTool = useCallback(async (name: string, params: Record<string, unknown>) => {
    if (!activeId) return;
    const label = CANVAS_TOOL_LABELS[name] || name;
    try {
      const r = await api.runTool(name, activeId, params);
      onToolResult(r.result_id);
      notify(`${label} 完成，已在画布显示结果`);
    } catch (e) {
      notify(`${label} 失败：${e instanceof Error ? e.message : String(e)}`);
    }
  }, [activeId, onToolResult, notify]);

  // 图层稿里工具条作用于「当前选中图层」：用户操作的是画布里的东西，不应要求先上传整图。
  const applyLayerTransform = (kind: QuickTransform) => {
    if (!trueSelected || trueSelected.locked) return;
    const l = trueSelected;
    switch (kind) {
      case "flip_horizontal":
        patchTrueLayer(l.id, { flip_h: !l.flip_h });
        notify(l.flip_h ? "已恢复水平方向" : "图层已水平翻转");
        break;
      case "flip_vertical":
        patchTrueLayer(l.id, { flip_v: !l.flip_v });
        notify(l.flip_v ? "已恢复垂直方向" : "图层已垂直翻转");
        break;
      case "rotate_90":
        patchTrueLayer(l.id, { rotation: (l.rotation + 90) % 360 });
        notify("图层已顺时针旋转 90°");
        break;
      case "crop": {
        const h = Math.max(1, Math.round(l.height * 0.8));
        patchTrueLayer(l.id, { y: Math.round(l.y + (l.height - h) / 2), height: h });
        notify("图层已居中裁剪至 80% 高度");
        break;
      }
      case "upscale": {
        const w = Math.min(4096, Math.round(l.width * 2));
        const h = Math.min(4096, Math.round(l.height * 2));
        patchTrueLayer(l.id, {
          x: Math.round(l.x - (w - l.width) / 2), y: Math.round(l.y - (h - l.height) / 2),
          width: w, height: h,
        });
        notify("图层已放大 2 倍");
        break;
      }
    }
  };

  const runQuickTransform = (kind: QuickTransform) => {
    if (canvasMode === "layers") { applyLayerTransform(kind); return; }
    const params: Record<string, unknown> =
      kind === "crop" ? { box: [0, 0, activeImage?.width || 800, Math.round((activeImage?.height || 600) * 0.8)] }
      : kind === "rotate_90" ? { direction: "cw" }
      : kind === "upscale" ? { scale: 2, sharpen: true }
      : {};
    void runCanvasTool(kind, params);
  };

  // 整图视图的当前页合成预览；模板异步加载完成或换页后也会自动补上，不会停留在空白棋盘格。
  const loadWholePreview = useCallback(async () => {
    if (activeId || !trueDoc) return;
    const key = `${trueDoc.image_id}:${truePage?.id ?? ""}:${trueDoc.revision}`;
    const cached = wholePreviewRef.current;
    // 整图始终以当前页为准：即使之前点过历史结果，也要把合成图顶回去，不能显示另一张图。
    if (cached?.key === key) { setPickedResultUrl(cached.url); return; }
    if (wholePreviewPendingRef.current === key) return;
    wholePreviewPendingRef.current = key;
    try {
      const url = await api.previewLayerDocument(trueDoc.image_id, truePage?.id ?? null);
      wholePreviewRef.current = { key, url };
      setPickedResultUrl(url);
    } catch (e) {
      wholePreviewRef.current = { key, url: BLANK_PAGE_DATA_URL };
      setPickedResultUrl(BLANK_PAGE_DATA_URL);
      notify(`整图预览失败，已显示空白画布：${String(e)}`);
    } finally {
      wholePreviewPendingRef.current = null;
    }
  }, [activeId, trueDoc, truePage?.id, notify]);

  useEffect(() => {
    if (activeId || !trueDoc) return;
    if (canvasMode !== "image" && !compositionPreviewOpen) return;
    void loadWholePreview();
  }, [canvasMode, compositionPreviewOpen, activeId, trueDoc, truePage?.id, loadWholePreview]);

  const switchToWholeImage = async () => {
    if (!activeId && trueDoc) {
      // 模板图层稿：整图是只读合成预览，弹窗展示即可；主画布始终是当前页图层稿，不被预览占据。
      setCompositionPreviewOpen(true);
      await loadWholePreview();
      return;
    }
    wholeModeChosenRef.current = true;
    await loadWholePreview();
    setCanvasMode("image");
  };

  const onHistoryPick = useCallback((id: string, url: string) => {
    setResultId(id);
    setSelectedLayerId(id);
    setPickedResultUrl(url);
    setToolResultUrl(null);
  }, []);

  // 叠加层：只在结果 id 集合变化时拉取；新一批 URL 提交后释放上一批，避免 blob 泄漏。
  const layerKey = layers.filter((l) => l.id !== "base").map((l) => l.id).join("|");
  const layerUrlsRef = useRef<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    const ids = layerKey ? layerKey.split("|") : [];
    void Promise.all(ids.map(async (id) => {
      try { return [id, await api.fetchResultUrl(id)] as const; } catch { return null; }
    })).then((pairs) => {
      const loaded = pairs.filter((p): p is readonly [string, string] => Boolean(p));
      if (!alive) {
        // 旧批次已失效：这批 blob 无人引用，立即释放（与 toolResultUrl 同策略）。
        loaded.forEach(([, url]) => URL.revokeObjectURL(url));
        return;
      }
      const next = Object.fromEntries(loaded);
      const previous = layerUrlsRef.current;
      layerUrlsRef.current = next;
      setLayerUrls(next);
      // 新 URL 已提交到 state：下一帧释放不再引用的旧 blob（与 toolResultUrl 同策略）。
      requestAnimationFrame(() => Object.values(previous).forEach((u) => URL.revokeObjectURL(u)));
    });
    return () => { alive = false; };
  }, [layerKey]);

  // 点击图层只选中（高亮 + 单层状态作用），画布保持所有层叠加，不切换成单张。
  const onLayerPick = useCallback((id: string) => setSelectedLayerId(id), []);

  const applyExample = (text: string) =>
    setExamplePrompt((p) => ({ text, seq: (p?.seq || 0) + 1 }));

  const openUpload = () => fileRef.current?.click();

  const openBatchReplace = () => {
    if (!trueDoc || productLayers.length === 0) { notify("当前页面没有商品图层"); return; }
    setBatchReplaceOpen(true);
  };

  const uploadBatchImages = async (files: File[]): Promise<BatchReplaceImage[]> => {
    const out: BatchReplaceImage[] = [];
    for (const file of files) {
      try {
        const asset = await api.uploadBgAsset(file);
        out.push({ key: `${asset.asset_id}-${out.length}-${Date.now()}`, src: asset.asset_id, name: file.name });
      } catch { notify(`${file.name} 上传失败`); }
    }
    if (out.length) setAssetVersion((v) => v + 1);
    return out;
  };

  const importDesignFiles = async (files: File[]) => {
    const current = trueDocRef.current;
    if (!current) { notify("请先进入图层稿页面"); return; }
    const base = current.pages[0];
    const pages = [...current.pages];
    try {
      for (const file of files) {
        const asset = await api.uploadBgAsset(file);
        const iw = asset.width || base.width;
        const ih = asset.height || base.height;
        const scale = Math.min(base.width / iw, base.height / ih, 1);
        const w = Math.max(1, Math.round(iw * scale));
        const h = Math.max(1, Math.round(ih * scale));
        const name = file.name.replace(/\.[^.]+$/, "");
        const layer: TrueLayer = {
          id: crypto.randomUUID(), type: "image", name, src: asset.asset_id, content: null,
          x: Math.round((base.width - w) / 2), y: Math.round((base.height - h) / 2),
          width: w, height: h, rotation: 0, opacity: 1, visible: true, locked: false, z: 0, blend: "normal",
        };
        pages.push({
          id: crypto.randomUUID(), name, width: base.width, height: base.height,
          background: "#ffffff", layers: [layer],
        });
      }
      persistTruePages(pages);
      setTruePageId(pages.at(-1)?.id ?? null);
      setImportDialogOpen(false);
      setCanvasMode("layers");
      notify(`已导入 ${files.length} 个页面`);
    } catch (e) { notify(`导入设计稿失败：${String(e)}`); }
  };

  const applyBatchReplace = async (mapping: BatchReplaceMapping[]) => {
    const current = trueDocRef.current;
    if (!current || !truePage) return;
    const pages = current.pages.map((p) => p.id !== truePage.id ? p : {
      ...p,
      layers: p.layers.map((l) => {
        const hit = mapping.find((m) => m.layerId === l.id);
        return hit ? { ...l, src: hit.src } : l;
      }),
    });
    await persistTruePages(pages);
    notify(`已替换 ${mapping.length} 个商品图层`);
  };

  const exportPng = async () => {
    if (!resultId) return;
    try {
      const blob = await api.fetchExportBlob(resultId, transformRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${resultId}.png`;
      a.click();
      if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
    } catch {
      notify("导出失败，请检查登录状态");
    }
  };

  const pickImage = (id: string) => {
    setActiveId(id);
    setResultId(null);
    setSelectedLayerId(null);
    setPickedResultUrl(null);
    setToolResultUrl(null);
  };

  const logout = () => {
    api.clearToken();
    setUser(null);
    nav("/auth");
  };

  const selectedText = editorTexts.find((t) => t.id === selectedEditorTextId) || null;
  const addEditorTextAt = (content: string, name: string, preset: TextStylePreset, x: number, y: number) => {
    const overlay: EditorTextOverlay = {
      id: `et-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      content, name, x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)),
      width: 320, height: 80, layerOrder: editorTexts.length,
      ...EDITOR_TEXT_DEFAULTS, ...preset,
    };
    setEditorTexts((prev) => [...prev, overlay]);
    setSelectedEditorTextId(overlay.id);
  };
  const addEditorText = (content: string, name: string, preset: TextStylePreset) =>
    addEditorTextAt(content, name, preset, 90 + editorTexts.length * 24, 90 + editorTexts.length * 24);
  const patchEditorText = (patch: Partial<EditorTextOverlay>) => {
    if (!selectedEditorTextId) return;
    setEditorTexts((prev) => prev.map((t) => {
      if (t.id !== selectedEditorTextId || t.locked) return t;
      return { ...t, ...patch };
    }));
  };
  const deleteEditorText = () => {
    if (!selectedEditorTextId) return;
    setEditorTexts((prev) => prev.filter((t) => t.id !== selectedEditorTextId));
    setSelectedEditorTextId(null);
    setEditingTextId(null);
  };
  const moveEditorText = (delta: number) => {
    if (!selectedEditorTextId) return;
    setEditorTexts((prev) => {
      const sorted = [...prev].sort((a, b) => a.layerOrder - b.layerOrder);
      const i = sorted.findIndex((t) => t.id === selectedEditorTextId);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= sorted.length) return prev;
      [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
      return sorted.map((t, k) => ({ ...t, layerOrder: k }));
    });
  };
  const copyTextStyle = () => {
    if (!selectedText) return;
    const { font_family, font_size, font_weight, font_style, text_decoration, color, align,
      valign, direction, letter_spacing, line_height, opacity, flip_h, flip_v, effect } = selectedText;
    setTextStyleClipboard({ font_family, font_size, font_weight, font_style, text_decoration,
      color, align, valign, direction, letter_spacing, line_height, opacity, flip_h, flip_v, effect });
    notify("格式已复制，选中另一段文字点「应用格式」");
  };
  const pasteTextStyle = () => {
    if (!selectedEditorTextId || !textStyleClipboard) return;
    setEditorTexts((prev) => prev.map((t) =>
      t.id === selectedEditorTextId && !t.locked ? { ...t, ...textStyleClipboard } : t));
  };

  const dragTextRef = useRef<{ id: string; startX: number; startY: number; x: number; y: number } | null>(null);
  const onTextPointerDown = (e: ReactPointerEvent<HTMLDivElement>, t: EditorTextOverlay) => {
    e.stopPropagation();
    setSelectedEditorTextId(t.id);
    dragTextRef.current = { id: t.id, startX: e.clientX, startY: e.clientY, x: t.x, y: t.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onTextPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragTextRef.current;
    if (!d) return;
    setEditorTexts((prev) => prev.map((t) => t.id === d.id ? {
      ...t, x: Math.max(0, Math.round(d.x + e.clientX - d.startX)),
      y: Math.max(0, Math.round(d.y + e.clientY - d.startY)),
    } : t));
  };
  const onTextPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragTextRef.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };
  const onCanvasDragOver = (e: ReactDragEvent<HTMLElement>) => {
    if (!Array.from(e.dataTransfer.types).includes(EDITOR_TEXT_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };
  const onCanvasDrop = (e: ReactDragEvent<HTMLElement>) => {
    const raw = e.dataTransfer.getData(EDITOR_TEXT_MIME);
    if (!raw) return;
    e.preventDefault();
    let spec: { content: string; name: string; style: TextStylePreset };
    try { spec = JSON.parse(raw) as typeof spec; } catch { return; }
    if (typeof spec?.content !== "string" || typeof spec?.name !== "string" || !spec.style) return;
    const rect = e.currentTarget.getBoundingClientRect();
    addEditorTextAt(spec.content, spec.name, spec.style, e.clientX - rect.left, e.clientY - rect.top);
  };

  return (
    <div className="app">
      <header className="app-topbar">
        <div className="brand"><span className="brand-mark">RB</span><strong>RetouchBench</strong></div>
        <div className="topbar-actions">
          <Link className="btn" to="/space" data-testid="back-to-space">我的空间</Link>
          <button className="btn" onClick={() => openUpload()}>上传图片</button>
          <button className="btn" data-testid="batch-replace-products" onClick={openBatchReplace}>批量替换商品</button>
          <button className="btn" disabled={!resultId} onClick={() => void exportPng()}>导出 PNG</button>
          <button className="btn" data-testid="batch-export" disabled={!trueDoc || exporting}
                  onClick={() => setExportOpen(true)}>批量导出</button>
          {provider === "mock" && <span className="provider-badge">演示模式</span>}
          <ProviderSettings />
          <span className="auth-user" data-testid="topbar-user" title="当前登录账号">
            {user ? `账号 ${user}` : "未登录"}
          </span>
          <Link className="btn" to="/auth" data-testid="topbar-login">登录 / 切换账号</Link>
          <button className="btn" data-testid="topbar-logout" onClick={logout}>退出</button>
        </div>
      </header>
      <div className="app-body design-shell">
        <nav className="rail-tabs editor-nav" data-testid="ed-left-rail" role="tablist" aria-label="左侧面板">
          {EDITOR_NAV.map(({ key, label, icon }) => (
            <button key={key} role="tab" data-testid={`ed-left-${key}`}
                    aria-selected={leftTab === key} title={label}
                    onClick={() => setLeftTab(key)}>
              <span className="ed-nav-icon" aria-hidden="true"
                    style={{ maskImage: `url(${icon})`, WebkitMaskImage: `url(${icon})` }} />
              <span className="ed-nav-label">{label}{key === "tools" && <em className="ed-ai-badge">AI</em>}</span>
            </button>
          ))}
          <button className="ed-nav-popup" data-testid="ed-left-ai-popup" title="弹出 AI 对话"
                  aria-label="弹出 AI 对话" onClick={() => setAiPopupOpen(true)}>
            <span className="ed-nav-icon" aria-hidden="true"
                  style={{ maskImage: "url(/icons/tools/adjust.svg)", WebkitMaskImage: "url(/icons/tools/adjust.svg)" }} />
            <span className="ed-nav-label">对话</span>
          </button>
        </nav>
        <aside className="tool-rail">
          <div className="rail-head">
            <strong data-testid="ed-panel-title">{EDITOR_NAV.find((n) => n.key === leftTab)?.label}</strong>
            <span>AI 工具</span>
          </div>
          <div className="editor-panels">
            <div data-testid="ed-panel-tools" hidden={leftTab !== "tools"}>
              {authReady && leftTab === "tools" && (
                <div id="tool-console">
                  <ToolConsole
                    imageId={activeId}
                    imageUrl={activeUrl}
                    onResult={onToolResult}
                    initialTool={initialTool}
                    examplePrompt={examplePrompt}
                    selectedAssetId={selectedAssetId}
                    onSelectAsset={setSelectedAssetId}
                    assetsVersion={assetVersion}
                    points={points}
                  />
                </div>
              )}
            </div>
            <div data-testid="ed-panel-templates" hidden={leftTab !== "templates"}>
              {leftTab === "templates" && (
                <>
                  <RealTemplateGallery templates={realTemplates}
                                       activeId={activeRealTplId}
                                       onPick={setPendingTemplateId} />
                  <div className="ed-real-tpl-quick">
                    <div className="tc-group-title">快捷背景 · 写入 AI 描述</div>
                    <TemplateLibrary onApply={(prompt) => {
                      // 点击快捷背景只把 prompt 写入工具表单，不自动跳走。
                      applyExample(prompt);
                    }} />
                  </div>
                </>
              )}
            </div>
            <div className="ed-text-libs" data-testid="ed-panel-text" hidden={leftTab !== "text"}>
              <h2>文字素材</h2>
              <input className="ed-text-search" data-testid="ed-text-search" placeholder="搜索文字"
                     value={textSearch} onChange={(e) => setTextSearch(e.target.value)} />
              <div className="ed-text-quick">
                {TEXT_QUICK_STYLES.map((s) => (
                  <button key={s.id} data-testid={`ed-text-quick-${s.id}`} title={s.label} draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(EDITOR_TEXT_MIME, JSON.stringify({ content: s.label, name: s.label, style: s.style }));
                            e.dataTransfer.effectAllowed = "copy";
                          }}
                          onClick={() => addEditorText(s.label, s.label, s.style)}>
                    <span className={`ed-text-quick-sample quick-${s.id}`}>{s.id === "warp" ? "T" : s.label}</span>
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
              {TEXT_GROUPS.map((group) => {
                const items = TEXT_MATERIALS.filter((m) => m.group === group
                  && (!textSearch || `${m.name}${m.content}${m.group}`.includes(textSearch)));
                if (!items.length) return null;
                return (
                  <section key={group} className="ed-text-group" data-testid={`ed-text-group-${group}`}>
                    <h3>{group}</h3>
                    <div className="ed-text-grid">
                      {items.map((m) => (
                        <button key={m.id} className="ed-text-material" data-testid={`ed-text-material-${m.id}`}
                                title={m.name} draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.setData(EDITOR_TEXT_MIME, JSON.stringify({ content: m.content, name: m.name, style: m.style }));
                                  e.dataTransfer.effectAllowed = "copy";
                                }}
                                onClick={() => addEditorText(m.content, m.name, m.style)}>
                          <span className="ed-text-sample" style={{
                            color: m.style.color,
                            fontSize: Math.min(21, Math.max(11, Math.round((m.style.font_size || 40) / 4))),
                            fontWeight: m.style.font_weight === "bold" ? 700 : 400,
                            fontStyle: m.style.font_style === "italic" ? "italic" : "normal",
                          }}>{m.content}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}
              <button className="btn" onClick={() => {
                addEditorText("双击编辑文字", "自定义文字", {});
              }}>自定义文字</button>
            </div>
            <div className="ed-simple-panel" data-testid="ed-panel-assets" hidden={leftTab !== "assets"}>
              <h2>素材</h2>
              {leftTab === "assets" && authReady && (
                <AssetLibrary selectedId={selectedAssetId} onSelect={setSelectedAssetId}
                              onChange={() => setAssetVersion((v) => v + 1)} />
              )}
            </div>
            <div className="ed-simple-panel" data-testid="ed-panel-ai" hidden={leftTab !== "ai"}>
              {leftTab === "ai" && (
                <AiInspectorPanel imageId={activeId} onRun={runCanvasTool} onExample={applyExample} />
              )}
            </div>
            <div className="ed-simple-panel" data-testid="ed-panel-mine" hidden={leftTab !== "mine"}>
              <MinePanel assets={mineAssets} favorites={mineFavorites} thumbs={mineThumbs}
                         onUpload={() => openUpload()}
                         onClose={() => setLeftTab("tools")}
                         onUrlUpload={(u) => {
                           void fetch(u).then((r) => r.blob()).then((blob) => {
                             const ext = (u.split("?")[0].match(/\.(png|jpe?g|webp)$/i) || [,"png"])[1];
                             return onUpload(new File([blob], `url-import-${Date.now()}.${ext}`, { type: blob.type }));
                           }).catch(() => notify("URL 图片加载失败"));
                         }}
                         onOpen={(a) => {
                           if (a.source === "upload" && a.ref_asset_id) {
                             nav(`/editor?image=${encodeURIComponent(a.ref_asset_id)}`);
                           } else notify("该类型请到对应页面查看");
                         }} />
            </div>
          </div>
        </aside>

        <main className="workspace">
          <div className="workspace-toolbar">
            <span className="toolbar-status">
              {canvasMode === "layers"
                ? (trueSelected ? `已选 ${layerDisplayName(trueSelected, truePage?.layers || [])}`
                  : `图层稿 · ${truePage?.layers.length ?? 0} 层`)
                : (images.length ? `${images.length} 张图片` : "暂无图片")}
            </span>
            {selectedText ? (
              <TextToolbar text={selectedText} onChange={patchEditorText}
                           onDelete={deleteEditorText} onMove={moveEditorText}
                           clipboard={textStyleClipboard} onCopyStyle={copyTextStyle}
                           onPasteStyle={pasteTextStyle} />
            ) : (
              <div className="canvas-actions">
                <button aria-label="裁剪" title="居中裁剪 80%" disabled={quickDisabled}
                        onClick={() => runQuickTransform("crop")}>裁剪</button>
                <button aria-label="水平翻转" disabled={quickDisabled}
                        onClick={() => runQuickTransform("flip_horizontal")}>水平翻转</button>
                <button aria-label="垂直翻转" disabled={quickDisabled}
                        onClick={() => runQuickTransform("flip_vertical")}>垂直翻转</button>
                <button aria-label="旋转 90 度" disabled={quickDisabled}
                        onClick={() => runQuickTransform("rotate_90")}>旋转 90°</button>
                <button aria-label="放大两倍" disabled={quickDisabled}
                        onClick={() => runQuickTransform("upscale")}>放大 2x</button>
              </div>
            )}
            <div className="ed-mode-switch" role="tablist" aria-label="画布模式">
              {/* 模板稿的成品预览走右侧「页面」右键菜单；整图 tab 仅上传图工具链保留。 */}
              {activeId && (
                <button role="tab" data-testid="ed-mode-image" aria-selected={canvasMode === "image"}
                        onClick={() => void switchToWholeImage()}>整图</button>
              )}
              <button role="tab" data-testid="ed-mode-layers" aria-selected={canvasMode === "layers"}
                      onClick={() => { wholeModeChosenRef.current = false; setCanvasMode("layers"); }}>图层稿</button>
            </div>
          </div>

          {images.length > 0 && (
            <div className="canvas-thumbs">
              {images.map((im) => (
                <button
                  key={im.id}
                  className={`thumb ${im.id === activeId ? "active" : ""}`}
                  onClick={() => pickImage(im.id)}
                  title={im.id}
                >
                  <img src={im.url} alt="" />
                </button>
              ))}
            </div>
          )}

          <section className="canvas-stage" data-testid="ed-canvas-stage"
                   onDragOver={onCanvasDragOver} onDrop={onCanvasDrop}>
            {canvasMode === "layers" ? (
              truePage ? (
                <div className="ed-true-canvas" data-testid="ed-true-canvas" ref={trueStageRef}>
                  <TrueLayerCanvas
                    layers={truePage.layers}
                    width={truePage.width}
                    height={truePage.height}
                    background={truePage.background}
                    selectedId={trueSelectedId}
                    onSelect={setTrueSelectedId}
                    onChange={patchTrueLayer}
                    zoom={trueZoom}
                    srcMap={trueThumbs}
                  />
                </div>
              ) : (
                <div className="ed-true-empty" data-testid="ed-true-empty">
                  图层稿为空：从模板中心选择模板进入，或上传图片后套用模板
                </div>
              )
            ) : (
            <>
            {template && showTemplateRef && (
              <div className="template-reference" data-testid="template-reference">
                <img src={template.cover} alt={`${template.title} 参考效果`} />
                <div className="template-reference-meta">
                  <strong>参考效果 · {template.title}</strong>
                  <button aria-label="关闭参考效果" onClick={() => setShowTemplateRef(false)}>×</button>
                </div>
              </div>
            )}
            <BeforeAfterSlider
              beforeUrl={activeUrl}
              afterUrl={pickedResultUrl || toolResultUrl}
              activeId={selectedLayerId}
              // 整图显示当前页合成图时，历史工具的叠加层必须排除：否则历史结果会盖住当前页（袋鼠盖水壶）。
              layers={activeId ? layers : []}
              layerUrls={activeId ? layerUrls : {}}
              // 当前页合成预览不是那张被手动变换的上传图：不能继承全局 retouch.transform 残留的旋转/缩放。
              transform={activeId ? transform : IDENTITY_TRANSFORM}
              onTransformChange={activeId ? onTransformChange : undefined}
              pointMode={pointMode}
              points={points}
              onPointsChange={setPoints}
              onPointModeToggle={() => setPointMode((v) => !v)}
              onUpload={() => openUpload()}
              onExample={applyExample}
            />
            {editorTexts.length > 0 && (
              <div className="ed-canvas-texts">
                {[...editorTexts].sort((a, b) => a.layerOrder - b.layerOrder).map((t) => (
                  <div key={t.id} data-testid="ed-canvas-text"
                       className={`ed-canvas-text${t.id === selectedEditorTextId ? " active" : ""}${t.effect === "highlight" ? " hl" : ""}`}
                       style={{
                         left: t.x, top: t.y, width: t.width, height: t.height,
                         fontFamily: t.font_family, fontSize: `${t.font_size}px`,
                         fontWeight: t.font_weight, fontStyle: t.font_style,
                         textDecoration: t.text_decoration === "underline" ? "underline"
                           : t.effect === "underline-wave" ? "underline wavy" : "none",
                         color: t.color, textAlign: t.align,
                         justifyContent: t.valign === "top" ? "flex-start" : t.valign === "middle" ? "center" : "flex-end",
                         flexDirection: t.direction === "vertical" ? "column" : "row",
                         letterSpacing: `${t.letter_spacing}px`, lineHeight: t.line_height,
                         opacity: t.opacity,
                         transform: `scaleX(${t.flip_h ? -1 : 1}) scaleY(${t.flip_v ? -1 : 1})`,
                       }}
                       onPointerDown={(e) => onTextPointerDown(e, t)}
                       onPointerMove={onTextPointerMove}
                       onPointerUp={onTextPointerUp}
                       onDoubleClick={(e) => { e.stopPropagation(); setSelectedEditorTextId(t.id); setEditingTextId(t.id); }}
                       onClick={() => setSelectedEditorTextId(t.id)}>
                    {editingTextId === t.id ? (
                      <textarea autoFocus data-testid="ed-canvas-text-input"
                                value={t.content}
                                onChange={(e) => patchEditorText({ content: e.target.value })}
                                onBlur={() => setEditingTextId(null)}
                                onKeyDown={(e) => { if (e.key === "Escape") setEditingTextId(null); }} />
                    ) : t.content}
                  </div>
                ))}
              </div>
            )}
            </>
            )}
          </section>

        </main>

        <aside className="inspector">
          <SponsorBanner placement="editor" />
          <div className="tab-bar" role="tablist" aria-label="右侧面板">
            <button role="tab" aria-selected={rightTab === "pages"} data-testid="inspector-pages-tab"
                    onClick={() => setRightTab("pages")}>页面</button>
            <button role="tab" aria-selected={rightTab === "layers"}
                    onClick={() => setRightTab("layers")}>图层</button>
            <button role="tab" aria-selected={rightTab === "history"}
                    onClick={() => setRightTab("history")}>历史</button>
          </div>
          <div id="page-panel" hidden={rightTab !== "pages"}>
            {rightTab === "pages" && (
              <PagePanel pages={trueDoc?.pages || []} activeId={truePageId}
                         srcMap={{ ...trueThumbs, ...pageThumbs }}
                         onSelect={(id) => { setTruePageId(id); setCanvasMode("layers"); }}
                         onAdd={addTruePage} onImport={() => setImportDialogOpen(true)}
                         onDelete={deleteTruePage} onMove={moveTruePage}
                         onPreview={previewPage} onRename={renameTruePage}
                         onDuplicate={cloneTruePage}
                         onDeleteOthers={deleteOtherTruePages}
                         onDeleteBelow={deleteBelowTruePages} />
            )}
          </div>
          <div id="layer-panel" hidden={rightTab !== "layers"}>
            {canvasMode === "layers" ? (
              <div className="ed-true-layers" data-testid="ed-true-layers">
                <h2>图层稿</h2>
                <div className="ed-layer-filter">
                  <label htmlFor="ed-layer-role-filter">属性</label>
                  <select id="ed-layer-role-filter" data-testid="ed-layer-role-filter"
                          value={layerRoleFilter}
                          onChange={(e) => setLayerRoleFilter(e.target.value as LayerRole | "全部")}>
                    <option value="全部">全部</option>
                    {LAYER_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                  </select>
                  <span>{shownTrueLayers.length} 层</span>
                </div>
                {shownTrueLayers.length ? shownTrueLayers.map((l) => {
                  const role = getLayerRole(l);
                  // 文字层显示实际文案（参照设计稿），其余层显示「属性+序号」。
                  const name = l.type === "text" && l.content
                    ? String(l.content) : layerDisplayName(l, truePage?.layers || []);
                  const thumb = !l.src ? undefined
                    : /^https?:\/\//i.test(l.src) || l.src.startsWith("/") ? l.src
                    : trueThumbs[l.src];
                  return (
                  <div key={l.id} className={`ed-true-layer-row${l.id === trueSelectedId ? " active" : ""}`}
                       onContextMenu={(e) => { e.preventDefault(); setTrueSelectedId(l.id); setLayerMenuId(l.id); }}>
                    {l.type === "text" ? (
                      <span className="ed-true-layer-thumb ed-true-layer-thumb-text"
                            data-testid={`ed-true-layer-thumb-${l.id}`}
                            title={String(l.content || "文字图层")}>T</span>
                    ) : (
                      <img className="ed-true-layer-thumb" data-testid={`ed-true-layer-thumb-${l.id}`}
                           src={thumb || undefined} alt="" />
                    )}
                    <button data-testid={`ed-true-layer-${l.id}`} className="ed-true-layer-name"
                            onClick={() => setTrueSelectedId(l.id)}>
                      {name}
                    </button>
                    <div className="ed-true-layer-actions">
                      {role === "商品" && (
                        <button data-testid={`ed-layer-replace-${l.id}`} title="替换商品图片"
                                aria-label={`${name} 替换`}
                                onClick={() => { replaceLayerRef.current = l.id; replaceInputRef.current?.click(); }}>替换</button>
                      )}
                      <button aria-label={`${name} 显隐`} data-testid={`ed-true-vis-${l.id}`}
                              title={l.visible ? "隐藏" : "显示"}
                              onClick={() => patchTrueLayer(l.id, { visible: !l.visible })}>
                        {l.visible ? "显" : "隐"}
                      </button>
                      <button aria-label={`${name} 上移`} data-testid={`ed-true-up-${l.id}`} title="上移一层"
                              onClick={() => moveTrueLayer(l.id, 1)}>↑</button>
                      <button aria-label={`${name} 下移`} data-testid={`ed-true-down-${l.id}`} title="下移一层"
                              onClick={() => moveTrueLayer(l.id, -1)}>↓</button>
                      <button aria-label={`${name} 更多操作`} data-testid={`ed-true-menu-${l.id}`} title="更多操作"
                              onClick={(e) => { e.stopPropagation(); setTrueSelectedId(l.id); setLayerMenuId(l.id); }}>···</button>
                      <button aria-label={`${name} 删除`} data-testid={`ed-true-del-${l.id}`} title="删除图层"
                              onClick={() => removeTrueLayer(l.id)}>✕</button>
                    </div>
                  </div>
                  );
                }) : <p className="ed-hint">暂无图层</p>}
              </div>
            ) : (
              <LayerPanel history={history} activeId={selectedLayerId} onPick={onLayerPick}
                          onLayersChange={onLayersChange} imageId={activeId}
                          docVersion={layerDocVersion} hasImage={Boolean(activeId && images.length)} />
            )}
          </div>
          <div id="history-panel" hidden={rightTab !== "history"}>
            {authReady && <HistoryPanel refreshKey={historyVersion} onPick={onHistoryPick} />}
          </div>
        </aside>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        aria-label="选择商品图片"
        data-testid="upload-input"
        onChange={(e) => e.target.files && void onUpload(e.target.files[0])}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*"
        hidden
        aria-label="替换商品图层图片"
        data-testid="ed-layer-replace-input"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void replaceLayerImage(f); e.target.value = ""; }}
      />
      {toast && <div className="toast">{toast}</div>}
      {layerMenuId && truePage && (() => {
        const l = truePage.layers.find((x) => x.id === layerMenuId);
        return l ? <LayerContextMenu layer={l} clipboard={!!layerClipboard}
                                     onClose={() => setLayerMenuId(null)} actions={layerActions} /> : null;
      })()}
      {exportOpen && trueDoc && (
        <ExportDialog pages={trueDoc.pages} onClose={() => setExportOpen(false)}
                      onDownload={(opts) => void downloadPages(opts)} />
      )}
      {batchReplaceOpen && truePage && (
        <BatchReplaceProducts productLayers={productLayers}
                              assets={mineAssets} favorites={mineFavorites} thumbs={mineThumbs}
                              onClose={() => setBatchReplaceOpen(false)}
                              onUpload={uploadBatchImages} onApply={applyBatchReplace} />
      )}
      {pendingTemplateId && (
        <TemplateApplyDialog templateName={pendingTemplateName}
                             onCancel={() => setPendingTemplateId(null)}
                             onConfirm={(mode: TemplateApplyMode) => {
                               const id = pendingTemplateId;
                               setPendingTemplateId(null);
                               void applyTemplateById(id, mode);
                             }} />
      )}
      {importDialogOpen && (
        <DesignImportDialog onImport={(files) => void importDesignFiles(files)}
                            onClose={() => setImportDialogOpen(false)} />
      )}
      {compositionPreviewOpen && (
        <CompositionPreviewDialog
          url={activeId ? (activeUrl || pickedResultUrl || toolResultUrl) : pickedResultUrl}
          loading={!activeId && !pickedResultUrl}
          exporting={compositionExporting}
          onExport={() => void exportComposition()}
          onClose={() => setCompositionPreviewOpen(false)}
        />
      )}
      {aiPopupOpen && (
        <AiChatPopup onClose={() => setAiPopupOpen(false)}
                     onSend={(text) => void runCanvasTool("background_replace", {
                       prompt: text, solid_color: "#ffffff",
                     })} />
      )}
    </div>
  );
}
