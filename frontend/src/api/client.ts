import type { RunToolResp, Tool } from "../types";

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
