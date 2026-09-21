import type { BatchIn, BatchOut, RunToolResp, Tool } from "../types";

const BASE = "/api";

let _token = localStorage.getItem("token") || "";

export function setToken(t: string) {
  _token = t;
  localStorage.setItem("token", t);
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (_token) headers.Authorization = `Bearer ${_token}`;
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

/** 对单图执行某个工具（@s3：POST /api/tools/{name}/run）。 */
export async function runTool(name: string, imageId: string, params: Record<string, unknown>) {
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
  const headers: Record<string, string> = {};
  if (_token) headers.Authorization = `Bearer ${_token}`;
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
