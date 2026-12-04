import type { ToolParam } from "../types";

interface Props {
  param: ToolParam;
  value: unknown;
  onChange: (v: unknown) => void;
}

/** 按后端 param.type 渲染控件；前端不硬编码任何工具专属表单（@s2）。 */
export default function ParamField({ param, value, onChange }: Props) {
  const id = `p_${param.name}`;

  const label = (
    <label htmlFor={id} className="pf-label">
      <span className="pf-name">
        {param.name}
        {param.required && <span className="pf-req">*</span>}
      </span>
      {param.description && <span className="pf-desc">{param.description}</span>}
    </label>
  );

  switch (param.type) {
    case "bool":
      return (
        <div className="pf">
          <label className="pf-check" htmlFor={id}>
            <input
              id={id}
              type="checkbox"
              checked={Boolean(value)}
              onChange={(e) => onChange(e.target.checked)}
            />
            <span>{param.description || param.name}</span>
          </label>
        </div>
      );

    case "int":
      return (
        <div className="pf">
          {label}
          <input
            id={id}
            type="number"
            step="1"
            className="pf-input"
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
          />
        </div>
      );

    case "float":
      return (
        <div className="pf">
          {label}
          <div className="pf-slider">
            <input
              id={id}
              type="range"
              min={0}
              max={2}
              step={0.01}
              className="pf-range"
              value={value === null || value === undefined || value === "" ? 1 : Number(value)}
              onChange={(e) => onChange(Number(e.target.value))}
            />
            <span className="pf-val">
              {value === "" || value === null || value === undefined ? "—" : Number(value).toFixed(2)}
            </span>
          </div>
        </div>
      );

    case "enum":
      return (
        <div className="pf">
          {label}
          <select
            id={id}
            className="pf-input"
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">（默认）</option>
            {param.options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>
      );

    case "strokes":
      return (
        <div className="pf">
          {label}
          <textarea
            id={id}
            className="pf-area"
            rows={3}
            placeholder="[[x,y,r,255]]"
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) => onChange(e.target.value)}
          />
          <span className="pf-hint">JSON 数组，如 [[120,80,20,255]]（255=重绘，0=保留）</span>
        </div>
      );

    case "ratios":
      return (
        <div className="pf">
          {label}
          <input
            id={id}
            type="text"
            className="pf-input"
            placeholder="1:1,4:5"
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );

    case "color":
      return (
        <div className="pf">
          {label}
          <div className="pf-color">
            <input
              id={id}
              type="color"
              className="pf-color-pick"
              value={/^#[\da-f]{6}$/i.test(String(value ?? "")) ? String(value) : "#ffffff"}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
            />
            <input
              aria-label="HEX 值"
              type="text"
              className="pf-input"
              placeholder="#FFFFFF"
              value={value === null || value === undefined ? "" : String(value)}
              onChange={(e) => onChange(e.target.value)}
            />
          </div>
        </div>
      );

    case "str":
    default:
      return (
        <div className="pf">
          {label}
          <input
            id={id}
            type="text"
            className="pf-input"
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );
  }
}
