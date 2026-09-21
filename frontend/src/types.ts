/** 工具元信息（来自后端 GET /api/tools，前端据此自动生成表单，不硬编码任何工具专属 UI）。 */

export type ParamType = "str" | "int" | "float" | "bool" | "enum" | "strokes" | "ratios";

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
  params: ToolParam[];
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
