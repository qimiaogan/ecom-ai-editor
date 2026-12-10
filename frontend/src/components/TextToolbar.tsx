import { useState } from "react";
import type { TextStylePreset } from "../data/textMaterials";
import "./TextToolbar.css";

export type RichText = {
  id: string; content: string; name: string; x: number; y: number;
  width?: number; height?: number;
} & Required<TextStylePreset>;

interface Props {
  text: RichText;
  onChange: (patch: Partial<RichText>) => void;
  onDelete: () => void;
  onMove: (delta: number) => void;
  clipboard: TextStylePreset | null;
  onCopyStyle: () => void;
  onPasteStyle: () => void;
}

const ALIGNS = [
  { v: "left", label: "左对齐" }, { v: "center", label: "居中" },
  { v: "right", label: "右对齐" }, { v: "justify", label: "两端对齐" },
] as const;
const VALIGNS = [
  { v: "top", label: "顶部" }, { v: "middle", label: "垂直居中" }, { v: "bottom", label: "底部" },
] as const;

/** 富文本工具栏：对齐/方向/间距/尺寸/透明度/翻转/层级/格式刷/锁定/特效。 */
export default function TextToolbar({ text, onChange, onDelete, onMove, clipboard, onCopyStyle, onPasteStyle }: Props) {
  const [ratioLock, setRatioLock] = useState(false);
  const num = (v: string, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

  return (
    <div className="txt-toolbar" data-testid="ed-text-toolbar">
      <div className="txt-row txt-row-main">
        <select data-testid="ed-text-font" aria-label="字体" value={text.font_family}
                onChange={(e) => onChange({ font_family: e.target.value })}>
          {["Arial", "微软雅黑", "思源黑体", "HarmonyOS Sans SC"].map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <select data-testid="ed-text-weight" aria-label="字重" value={text.font_weight}
                onChange={(e) => onChange({ font_weight: e.target.value as "normal" | "bold" })}>
          <option value="normal">Regular</option><option value="bold">Bold</option>
        </select>
        <input type="number" min={8} max={400} data-testid="ed-text-size" aria-label="字号"
               value={Math.round(text.font_size)} onChange={(e) => onChange({ font_size: num(e.target.value, 48) })} />
        <button data-testid="ed-text-bold" aria-pressed={text.font_weight === "bold"} onClick={() => onChange({ font_weight: text.font_weight === "bold" ? "normal" : "bold" })}>B</button>
        <button data-testid="ed-text-italic" aria-pressed={text.font_style === "italic"} onClick={() => onChange({ font_style: text.font_style === "italic" ? "normal" : "italic" })}><i>I</i></button>
        <button data-testid="ed-text-underline" aria-pressed={text.text_decoration === "underline"} onClick={() => onChange({ text_decoration: text.text_decoration === "underline" ? "none" : "underline" })}><u>U</u></button>
        <input type="color" data-testid="ed-text-color" aria-label="文字颜色" value={text.color}
               onChange={(e) => onChange({ color: e.target.value })} />
        <button data-testid="ed-text-highlight" aria-pressed={text.effect === "highlight"}
                title="划重点" onClick={() => onChange({ effect: text.effect === "highlight" ? "none" : "highlight" })}>划重点</button>
        <button data-testid="ed-text-wave" aria-pressed={text.effect === "underline-wave"}
                title="波浪线特效" onClick={() => onChange({ effect: text.effect === "underline-wave" ? "none" : "underline-wave" })}>ƒx</button>
      </div>
      <div className="txt-row">
        <span className="txt-label">水平</span>
        {ALIGNS.map((a) => <button key={a.v} data-testid={`ed-text-align-${a.v}`} aria-pressed={text.align === a.v}
                                   title={a.label} onClick={() => onChange({ align: a.v })}>{a.label.slice(0, 1)}</button>)}
        <span className="txt-label">垂直</span>
        {VALIGNS.map((a) => <button key={a.v} data-testid={`ed-text-valign-${a.v}`} aria-pressed={text.valign === a.v}
                                    title={a.label} onClick={() => onChange({ valign: a.v })}>{a.label.slice(0, 1)}</button>)}
        <button data-testid="ed-text-direction" aria-pressed={text.direction === "vertical"}
                title="文本方向" onClick={() => onChange({ direction: text.direction === "vertical" ? "horizontal" : "vertical" })}>竖排</button>
      </div>
      <div className="txt-row">
        <span className="txt-label">字距</span>
        <input type="number" data-testid="ed-text-letter-spacing" value={text.letter_spacing}
               onChange={(e) => onChange({ letter_spacing: num(e.target.value) })} />
        <span className="txt-label">行距</span>
        <input type="number" step="0.1" data-testid="ed-text-line-height" value={text.line_height}
               onChange={(e) => onChange({ line_height: num(e.target.value, 1.2) })} />
        <span className="txt-label">宽</span>
        <input type="number" data-testid="ed-text-width" value={text.width ?? 320}
               onChange={(e) => {
                 const w = num(e.target.value, 320);
                 onChange(ratioLock && text.width ? { width: w, height: Math.round(w * (text.height || 80) / text.width) } : { width: w });
               }} />
        <span className="txt-label">高</span>
        <input type="number" data-testid="ed-text-height" value={text.height ?? 80}
               onChange={(e) => {
                 const h = num(e.target.value, 80);
                 onChange(ratioLock && text.height ? { height: h, width: Math.round(h * (text.width || 320) / text.height) } : { height: h });
               }} />
        <button data-testid="ed-text-ratio-lock" aria-pressed={ratioLock} title="比例锁定"
                onClick={() => setRatioLock(!ratioLock)}>{ratioLock ? "🔒" : "🔓"}</button>
        <span className="txt-label">透明</span>
        <input type="range" min={10} max={100} data-testid="ed-text-opacity" value={Math.round(text.opacity * 100)}
               onChange={(e) => onChange({ opacity: num(e.target.value, 100) / 100 })} />
      </div>
      <div className="txt-row">
        <button data-testid="ed-text-flip-h" aria-pressed={text.flip_h} onClick={() => onChange({ flip_h: !text.flip_h })}>水平翻转</button>
        <button data-testid="ed-text-flip-v" aria-pressed={text.flip_v} onClick={() => onChange({ flip_v: !text.flip_v })}>垂直翻转</button>
        <button data-testid="ed-text-up" onClick={() => onMove(1)}>上移</button>
        <button data-testid="ed-text-down" onClick={() => onMove(-1)}>下移</button>
        <button data-testid="ed-text-copy-style" onClick={onCopyStyle}>格式刷</button>
        <button data-testid="ed-text-paste-style" disabled={!clipboard} onClick={onPasteStyle}>应用格式</button>
        <button data-testid="ed-text-lock" aria-pressed={text.locked} onClick={() => onChange({ locked: !text.locked })}>{text.locked ? "锁定" : "解锁"}</button>
        <button data-testid="ed-text-delete" className="danger" onClick={onDelete}>删除</button>
      </div>
    </div>
  );
}

