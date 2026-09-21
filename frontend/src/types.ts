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
