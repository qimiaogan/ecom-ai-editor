/** 工具元信息（来自后端 GET /api/tools，前端据此自动生成表单，不硬编码任何工具专属 UI）。 */

export type ParamType = "str" | "int" | "float" | "bool" | "enum" | "strokes" | "ratios" | "color";

export interface ToolParam {
  name: string;
  type: ParamType;
  required: boolean;
  default: unknown;
  description: string;
  options: string[];
}

export interface Tool {
  name: string;
  label: string;
  description: string;
  category: string;
  queued: boolean;
  cost_tier?: string;
  params: ToolParam[];
}

/** 画布笔刷点（Konva 选区叠加层）。 */
export interface BrushStroke {
  x: number;
  y: number;
  radius: number;
  value: number;
}

export interface RunToolResp {
  result_id: string;
  tool: string;
  meta: Record<string, unknown>;
}

/** 已上传图片（前端图库条目；id 来自后端 /images/upload）。 */
export interface UploadedImage {
  id: string;
  url: string;
  width?: number;
  height?: number;
}

/** 批量请求体（对应后端 POST /api/batches）。 */
export interface BatchIn {
  image_ids: string[];
  tool: string;
  params: Record<string, unknown>;
  ratios: string[] | null;
}

export interface BatchSizeOut {
  result_id: string;
  size: [number, number];
}

export interface BatchImageOut {
  result_id: string;
  meta: Record<string, unknown>;
  sizes: Record<string, BatchSizeOut>;
}

/** 批量响应体。 */
export interface BatchOut {
  zip_id: string;
  tool: string;
  results: Record<string, BatchImageOut>;
  ratios: string[] | null;
}

/** 历史条目（GET /api/history；字段按后端实际返回做可选容错）。 */
export interface HistoryItem {
  ts?: number;
  tool?: string;
  image_id?: string | null;
  result_id?: string;
  meta?: Record<string, unknown>;
}

/** 当前套餐与今日剩余额度（GET /api/usage）。 */
export interface Usage {
  plan: string;
  limit: number;
  used: number;
  remaining: number;
}

/** SSE 进度事件（select/fill/fuse 带 msg，done 带 result_id）。 */
export interface SseProgressEvent {
  step: string;
  msg?: string;
  result_id?: string;
}
