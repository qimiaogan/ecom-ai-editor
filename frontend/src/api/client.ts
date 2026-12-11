import type { BatchIn, BatchOut, HistoryItem, RunToolResp, SseProgressEvent, Tool, Usage } from "../types";

const BASE = "/api";

let _token = localStorage.getItem("token") || "";
let _providerName = sessionStorage.getItem("rb_provider_name") || "";
let _apiKey = sessionStorage.getItem("rb_provider_key") || "";

// ---- 真图层模型 ----
export interface TrueLayer {
  id: string; type: "image" | "text" | "shape"; name: string;
  role?: "商品" | "图片" | "文字" | "背景" | "LOGO" | "参与智能配色";
  src: string | null; content: string | null;
  x: number; y: number; width: number; height: number; rotation: number;
  flip_h?: boolean; flip_v?: boolean;
  opacity: number; visible: boolean; locked: boolean; z: number; blend: string;
  font_family?: string; font_size?: number; font_weight?: "normal" | "bold";
  font_style?: "normal" | "italic"; text_decoration?: "none" | "underline";
  color?: string; align?: "left" | "center" | "right";
}
export interface TruePage {
  id: string; name: string; width: number; height: number; background: string;
  layers: TrueLayer[];
}
export interface TrueDocument {
  image_id: string; revision: number; history_seq: number; pages: TruePage[];
}
export interface TrueTemplate {
  id: string; name: string; owner: string; pages: TruePage[];
  cover?: string | null;
  category?: string | null;
  industry?: string | null;
  festival?: string | null;
  promotion?: string | null;
  style?: string | null;
  color?: string | null;
  layout?: string | null;
  ratio?: string | null;
  source?: string | null;
  source_url?: string | null;
  layer_count?: number;
  created_at?: number;
}

export function fetchLayerDocument(imageId: string): Promise<TrueDocument> {
  return req(`/layers/document?image_id=${encodeURIComponent(imageId)}`);
}
const JSON_HEADER = { "Content-Type": "application/json" };

export function addLayer(imageId: string, pageId: string | null, layer: Partial<TrueLayer>, revision?: number): Promise<TrueDocument> {
  return req("/layers/add", { method: "POST", headers: JSON_HEADER, body: JSON.stringify({ image_id: imageId, page_id: pageId, layer, revision }) });
}
export function updateLayerDocument(imageId: string, pages: TruePage[], revision?: number): Promise<TrueDocument> {
  return req("/layers/document", { method: "PUT", headers: JSON_HEADER, body: JSON.stringify({ image_id: imageId, pages, revision }) });
}
export function listTemplates(): Promise<{ items: TrueTemplate[] }> {
  return req("/templates");
}
export function createTemplate(name: string, pages: TruePage[]): Promise<TrueTemplate> {
  return req("/templates", {
    method: "POST", headers: JSON_HEADER, body: JSON.stringify({ name, pages }),
  });
}
export function applyTemplate(
  templateId: string, imageId: string, pageId: string | null, revision?: number,
  mode: "replace_page" | "add_page" | "replace_all" = "replace_page",
): Promise<TrueDocument> {
  return req(`/templates/${encodeURIComponent(templateId)}/apply`, {
    method: "POST", headers: JSON_HEADER,
    body: JSON.stringify({ image_id: imageId, page_id: pageId, revision, mode }),
  });
}
export function compositePage(imageId: string, pageId: string | null): Promise<{ result_id: string; url: string }> {
  return req("/layers/composite", { method: "POST", headers: JSON_HEADER, body: JSON.stringify({ image_id: imageId, page_id: pageId }) });
}
/** 整图模式预览：合成当前页直接拿 PNG blob，不落库、不扣配额。 */
export async function previewLayerDocument(imageId: string, pageId: string | null): Promise<string> {
  const res = await fetch(`${BASE}/layers/preview`, {
    method: "POST",
    headers: baseHeaders(JSON_HEADER),
    body: JSON.stringify({ image_id: imageId, page_id: pageId }),
  });
  if (!res.ok) throw new Error(`图层预览失败：${res.status}`);
  return URL.createObjectURL(await res.blob());
}
/** 导出当前页 PNG：与预览走同一渲染端点，保证成品与预览字节一比一。 */
export async function exportLayerPreviewBlob(imageId: string, pageId: string | null): Promise<Blob> {
  const res = await fetch(`${BASE}/layers/preview`, {
    method: "POST",
    headers: baseHeaders(JSON_HEADER),
    body: JSON.stringify({ image_id: imageId, page_id: pageId }),
  });
  if (!res.ok) throw new Error(`导出预览失败：${res.status}`);
  return res.blob();
}
export function matting(
  imageId: string, pageId: string | null,
  strokes: [number, number, number, number][], revision?: number,
): Promise<TrueDocument> {
  return req("/layers/matting", {
    method: "POST", headers: JSON_HEADER,
    body: JSON.stringify({ image_id: imageId, page_id: pageId, strokes, revision }),
  });
}

export function setToken(t: string) {
  _token = t;
  localStorage.setItem("token", t);
}

/** BYOK：Key 只存 sessionStorage，关闭标签页即失效；不写 localStorage。 */
export function setProviderConfig(provider: string, apiKey: string) {
  _providerName = provider.trim();
  _apiKey = _providerName === "mock" ? "" : apiKey.trim();
  if (_providerName) sessionStorage.setItem("rb_provider_name", _providerName);
  else sessionStorage.removeItem("rb_provider_name");
  if (_apiKey) sessionStorage.setItem("rb_provider_key", _apiKey);
  else sessionStorage.removeItem("rb_provider_key");
}

export function getProviderConfig(): { provider: string | null; apiKey: string | null } {
  return { provider: _providerName || null, apiKey: _apiKey || null };
}

export function clearProviderConfig() {
  _providerName = "";
  _apiKey = "";
  sessionStorage.removeItem("rb_provider_name");
  sessionStorage.removeItem("rb_provider_key");
}

/** 本地 token 失效时清掉内存与 localStorage，避免后续请求继续带旧凭证。 */
export function clearToken() {
  _token = "";
  localStorage.removeItem("token");
}

/** 从本地 JWT 读出当前账号（仅展示用，鉴权始终以服务端为准）。 */
export function currentUser(): string | null {
  const payload = _token.split(".")[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const json = JSON.parse(atob(padded)) as { sub?: unknown };
    return typeof json.sub === "string" && json.sub ? json.sub : null;
  } catch {
    return null;
  }
}

/** 所有请求共用的身份头；BYOK Key 只加到会真正调用模型的端点。 */
function baseHeaders(extra: Record<string, string> = {}, withProvider = false): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (_token) headers.Authorization = `Bearer ${_token}`;
  if (withProvider && _providerName) {
    headers["X-Provider-Name"] = _providerName;
    if (_apiKey) headers["X-Provider-Key"] = _apiKey;
  }
  return headers;
}

/** 只给真正调用模型的端点带 BYOK Key：工具清单/上传/历史/素材/导出等端点不带。 */
function needsProvider(path: string): boolean {
  return /^\/tools\/[^/]+\/run(\/|$)/.test(path)
    || path === "/batches"
    || /^\/edit\//.test(path)
    || /^\/agent\//.test(path);
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = baseHeaders(init.headers as Record<string, string>, needsProvider(path));
  const res = await fetch(BASE + path, { ...init, headers });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export async function login(user: string, pwd: string) {
  const body = new URLSearchParams();
  body.append("username", user);
  body.append("password", pwd);
  const data = await req<{ access_token: string; token_type: string }>("/auth/login", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  setToken(data.access_token);
  return data;
}

/** 多用户注册：返回 JWT 并写入本地 token（白名单端点）。 */
export async function register(user: string, pwd: string) {
  const data = await req<{ username: string; access_token: string; token_type: string }>("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: user, password: pwd }),
  });
  setToken(data.access_token);
  return data;
}

/** 我的空间深链：带 JWT 取回本人原图，前端用 blob URL 渲染。 */
export async function fetchImageUrl(imageId: string): Promise<string> {
  const res = await fetch(`${BASE}/images/${encodeURIComponent(imageId)}`, { headers: baseHeaders() });
  if (!res.ok) throw new Error(`图片读取失败：${res.status}`);
  return URL.createObjectURL(await res.blob());
}

export async function uploadImage(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const data = await req<{ image_id: string; size: number }>("/images/upload", { method: "POST", body: fd });
  return data.image_id;
}

/** 拉取后端已注册工具及参数元信息（@s1：清单来自后端）。 */
export async function listTools(): Promise<Tool[]> {
  const data = await req<{ tools: Tool[] }>("/tools");
  return data.tools;
}

/** 当前套餐与版本（GET /api/billing/plan）；版本变化需重新登录。 */
export async function fetchMyPlan(): Promise<{ plan: string; version: number }> {
  // status 允许旧 token（套餐变更后 pv 失配）读取套餐状态，供前端提示重新登录
  return req<{ plan: string; version: number }>("/billing/status");
}

/** 当前套餐与今日剩余额度（GET /api/usage）。 */
export async function fetchUsage(): Promise<Usage> {
  return req<Usage>("/usage");
}

/** 服务健康与 provider：用于画布标注 mock 演示结果。 */
export function fetchHealth(): Promise<{ status: string; provider: string }> {
  return req<{ status: string; provider: string }>("/health");  // /api/health，走 Vite/Nginx 代理
}

// ---- CMS 素材后台（docs/specs/cms-admin）----

export interface CmsCampaign {
  id: string; title: string; subtitle: string; cover_asset_id: string;
  category: string; status: string; start_at: number; end_at: number; sort_order: number;
  updated_at: number;
}
export interface CmsMaterial {
  id: string; title: string; category: string; prompt: string; ratio: string; tag: string;
  cover_asset_id: string; thumb_asset_id: string; status: string; sort_order: number;
  updated_at: number;
}
export interface CmsAudit {
  id: number; actor: string; action: string; target_type: string; target_id: string;
  detail: Record<string, { from: unknown; to: unknown }>; ts: number;
}

export async function fetchMe(): Promise<{ username: string; is_admin: boolean }> {
  // 未登录不发请求：避免匿名首页产生 401 console error 与无谓往返。
  if (!_token) return { username: "", is_admin: false };
  return req("/auth/me");
}

export function fetchActiveCampaigns(): Promise<{ items: CmsCampaign[] }> {
  return req("/campaigns/active");
}

export function fetchCmsMaterials(category?: string): Promise<{ items: CmsMaterial[] }> {
  return req(`/materials${category ? `?category=${encodeURIComponent(category)}` : ""}`);
}

export function adminCampaigns(): Promise<{ items: CmsCampaign[] }> {
  return req("/admin/campaigns");
}

export function adminMaterials(): Promise<{ items: CmsMaterial[] }> {
  return req("/admin/materials");
}

export function adminAudit(): Promise<{ items: CmsAudit[] }> {
  return req("/admin/audit");
}

function adminJson(path: string, method: string, body: unknown): Promise<{ id?: string; changed?: boolean }> {
  return req(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export function createCampaign(body: Omit<CmsCampaign, "id" | "status" | "updated_at">) {
  return adminJson("/admin/campaigns", "POST", body);
}
export function updateCampaign(id: string, patch: Partial<CmsCampaign>) {
  return adminJson(`/admin/campaigns/${encodeURIComponent(id)}`, "PUT", patch);
}
export function setCampaignStatus(id: string, action: "publish" | "archive" | "delete") {
  return req(`/admin/campaigns/${encodeURIComponent(id)}/${action}`,
             action === "delete" ? { method: "DELETE" } : { method: "POST" });
}
export function createMaterial(body: Omit<CmsMaterial, "id" | "status" | "updated_at">) {
  return adminJson("/admin/materials", "POST", body);
}
export function updateMaterial(id: string, patch: Partial<CmsMaterial>) {
  return adminJson(`/admin/materials/${encodeURIComponent(id)}`, "PUT", patch);
}
export function setMaterialStatus(id: string, action: "publish" | "archive" | "delete") {
  return req(`/admin/materials/${encodeURIComponent(id)}/${action}`,
             action === "delete" ? { method: "DELETE" } : { method: "POST" });
}

export function uploadCmsAsset(file: File): Promise<{ asset_id: string }> {
  const fd = new FormData();
  fd.append("file", file);
  return req("/admin/assets", { method: "POST", body: fd });
}

/** 素材图公开读地址（img src 不能带 JWT；asset_id 已校验为 cms-uuid）。 */
export function cmsAssetUrl(assetId: string): string {
  return `/api/cms/assets/${encodeURIComponent(assetId)}`;
}

// ---- 素材中心（我的空间/收藏夹/回收站）----

export interface UserAsset {
  id: string; name: string; category: string; source: string;
  ref_asset_id: string; created_at: number;
}
export interface FavoriteItem {
  target_type: string; target_id: string; title: string; thumb: string; created_at: number;
}
export interface RecycleItem {
  id: string; target_type: string; target_id: string; deleted_at: number; name: string;
}

export function listUserAssets(): Promise<{ items: UserAsset[] }> {
  return req("/library/assets");
}
export function createUserAsset(body: Omit<UserAsset, "id" | "created_at">): Promise<{ id: string }> {
  return req("/library/assets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
export function deleteUserAsset(id: string): Promise<{ id: string }> {
  return req(`/library/assets/${encodeURIComponent(id)}`, { method: "DELETE" });
}
export function listFavorites(): Promise<{ items: FavoriteItem[] }> {
  return req("/library/favorites");
}
export function addFavorite(target_type: "material" | "asset" | "template", target_id: string): Promise<{ ok: boolean }> {
  return req("/library/favorites", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_type, target_id }) });
}
export function removeFavorite(target_type: string, target_id: string): Promise<{ ok: boolean }> {
  return req(`/library/favorites/${encodeURIComponent(target_type)}/${encodeURIComponent(target_id)}`, { method: "DELETE" });
}
export function listRecycle(): Promise<{ items: RecycleItem[] }> {
  return req("/library/recycle");
}
export function restoreRecycle(id: string): Promise<{ ok: boolean }> {
  return req(`/library/recycle/${encodeURIComponent(id)}/restore`, { method: "POST" });
}
export function purgeRecycle(id: string): Promise<{ ok: boolean }> {
  return req(`/library/recycle/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** 服务端权威图层文档（08）。 */
export interface LayerDoc {
  image_id: string;
  revision: number;
  history_seq: number;
  layers: Array<{ id: string; visible: boolean; locked: boolean; opacity: number }>;
}

export function fetchLayerDoc(imageId: string): Promise<LayerDoc> {
  return req<LayerDoc>(`/layers/doc?image_id=${encodeURIComponent(imageId)}`);
}

export function putLayerDoc(imageId: string, revision: number | null,
                            layers: LayerDoc["layers"]): Promise<LayerDoc> {
  return req<LayerDoc>("/layers/doc", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_id: imageId, revision, layers }),
  });
}

/** 工具产出后拍快照：图层由服务端权威文档派生，客户端只报结果 id。 */
export function snapshotLayers(imageId: string, resultId: string | null): Promise<LayerDoc> {
  return req<LayerDoc>("/layers/snapshot", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_id: imageId, result_id: resultId }),
  });
}

export function layerUpdate(imageId: string, revision: number,
                            layers: LayerDoc["layers"]): Promise<LayerDoc> {
  return putLayerDoc(imageId, revision, layers);
}

export function layerUndo(imageId: string): Promise<LayerDoc> {
  return req<LayerDoc>("/layers/undo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_id: imageId }),
  });
}

export function layerRedo(imageId: string): Promise<LayerDoc> {
  return req<LayerDoc>("/layers/redo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_id: imageId }),
  });
}

/** 对单图执行某个工具（@s3：POST /api/tools/{name}/run）。 */
export async function runTool(name: string, imageId: string | null, params: Record<string, unknown>) {
  return req<RunToolResp>(`/tools/${encodeURIComponent(name)}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_id: imageId, params }),
  });
}

export function resultUrl(result_id: string) {
  return `${BASE}/export/${result_id}`;
}

/** 投放尺寸产品常量（非工具专属表单；仅后端支持的 ratio）。 */
export const DELIVERY_RATIOS = ["1:1", "3:4", "4:5", "9:16", "16:9"];

/** 批量执行：POST /api/batches（@s3 / @s4 / @b3 / @b5 / @b8）。 */
export async function createBatch(inp: BatchIn): Promise<BatchOut> {
  return req<BatchOut>("/batches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(inp),
  });
}

export function batchDownloadUrl(zip_id: string) {
  return `${BASE}/batches/${encodeURIComponent(zip_id)}/download`;
}

/** 下载 ZIP（fetch 以便捕获 404 过期，@b6 / @b9）。 */
export async function fetchBatchZip(zip_id: string): Promise<Blob> {
  const headers = baseHeaders();
  const res = await fetch(`${BASE}/batches/${encodeURIComponent(zip_id)}/download`, { headers });
  if (!res.ok) throw new Error(`下载失败：${res.status}`);
  return res.blob();
}

/** 背景素材库条目（来自后端 /api/assets/background）。 */
export interface BgAsset {
  asset_id: string;
  url: string;
  width: number;
  height: number;
  filename?: string | null;
  content_type?: string | null;
}

/** 背景素材库：上传（@s1；格式 / 大小校验在服务端）。 */
export async function uploadBgAsset(file: File): Promise<BgAsset> {
  const fd = new FormData();
  fd.append("file", file);
  return req<BgAsset>("/assets/background", { method: "POST", body: fd });
}

/** 背景素材库：列举本人素材（@s2）。 */
export async function listBgAssets(): Promise<BgAsset[]> {
  const data = await req<{ assets: BgAsset[] }>("/assets/background");
  return data.assets;
}

/** 背景素材库：删除本人素材（@s6）。 */
export async function deleteBgAsset(asset_id: string): Promise<void> {
  await req<void>(`/assets/background/${encodeURIComponent(asset_id)}`, { method: "DELETE" });
}

/** 本人编辑历史（最新在前）；后端异常形状时回退空数组。 */
export async function listHistory(): Promise<HistoryItem[]> {
  const data = await req<{ history: HistoryItem[] }>("/history");
  return Array.isArray(data?.history) ? data.history : [];
}

/**
 * 取回结果图并生成可渲染 URL。
 * 结果端点需 JWT，<img src> 无法携带 Authorization，故走 fetch + blob URL。
 */
export async function fetchResultUrl(result_id: string): Promise<string> {
  const headers = baseHeaders();
  const res = await fetch(`${BASE}/results/${encodeURIComponent(result_id)}`, { headers });
  if (!res.ok) throw new Error(`结果图获取失败：${res.status}`);
  return URL.createObjectURL(await res.blob());
}

/** P0-2：导出 PNG 带变换参数，服务端烘焙进图片，保证下载与画布一致。 */
export async function fetchExportBlob(result_id: string, t: {
  x: number; y: number; scale: number; rotation: number;
}): Promise<Blob> {
  const headers = baseHeaders();
  const q = new URLSearchParams({
    x: String(t.x), y: String(t.y), scale: String(t.scale), rotation: String(t.rotation),
  });
  const res = await fetch(`${BASE}/export/${encodeURIComponent(result_id)}?${q}`, { headers });
  if (!res.ok) throw new Error(`导出失败：${res.status}`);
  return res.blob();
}

/** 素材缩略图同样需要 JWT：走 fetch + blob URL，避免 <img src> 无 Authorization 得到 401。 */
export async function fetchAssetUrl(asset_id: string): Promise<string> {
  const headers = baseHeaders();
  const res = await fetch(`${BASE}/assets/background/${encodeURIComponent(asset_id)}`, { headers });
  if (!res.ok) throw new Error(`素材图获取失败：${res.status}`);
  return URL.createObjectURL(await res.blob());
}

/**
 * 换背景 SSE：用 fetch + ReadableStream（EventSource 无法带 Authorization）。
 * 返回 done 事件的 result_id；流异常结束则显式报错，不伪装成功。
 */
export async function streamBackgroundReplace(
  image_id: string,
  prompt: string,
  provider: string,
  onEvent: (event: SseProgressEvent) => void
): Promise<string> {
  const qs = new URLSearchParams({ image_id, prompt });
  if (provider) qs.set("provider", provider);
  const headers = baseHeaders({ Accept: "text/event-stream" }, true);
  const res = await fetch(`${BASE}/edit/background-replace/stream?${qs.toString()}`, { headers });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  if (!res.body) throw new Error("浏览器不支持流式响应");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let resultId: string | null = null;

  const handleEvent = (line: string) => {
    if (!line.startsWith("data:")) return;
    const raw = line.slice(5).trim();
    if (!raw) return;
    const event = JSON.parse(raw) as SseProgressEvent;
    onEvent(event);
    if (event.step === "done" && event.result_id) resultId = event.result_id;
  };
  const handleBlock = (block: string) => {
    for (const line of block.split("\n")) handleEvent(line);
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) handleBlock(block);
  }
  buffer += decoder.decode();
  if (buffer.trim()) handleBlock(buffer);
  if (!resultId) throw new Error("流式执行未返回结果");
  return resultId;
}
