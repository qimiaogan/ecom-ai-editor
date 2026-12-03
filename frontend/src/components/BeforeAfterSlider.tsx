import { useState } from "react";

import type { LayerView } from "./LayerPanel";

interface Props {
  beforeUrl: string | null;
  afterUrl: string | null;
  activeId?: string | null;
  layers?: LayerView[];
  onUpload?: () => void;
  onExample?: (text: string) => void;
}

const EXAMPLES = ["把背景换成纯白影棚", "去掉画面多余物和镜头", "把沙发改成燕麦白"];


/** 前后对比滑杆（MF3 @s2）：拖动查看修前/修后差异；图层面板的可见/透明度作用于结果层。 */
export default function BeforeAfterSlider({
  beforeUrl, afterUrl, activeId, layers = [], onUpload, onExample,
}: Props) {
  const [pos, setPos] = useState(50);
  const active = layers.find((l) => l.id === activeId);
  const hidden = active?.visible === false;
  const hasBefore = Boolean(beforeUrl);
  const hasAfter = Boolean(afterUrl);
  if (!hasBefore && !hasAfter) return (
    <div className="canvas-empty">
      <div className="canvas-empty-icon" aria-hidden="true">▣</div>
      <div className="canvas-empty-title">先上传一张商品图，再选工具</div>
      <div className="canvas-empty-desc">支持 JPG / PNG / WEBP，上传后在左侧选择工具开始修图</div>
      <button className="btn btn-primary" onClick={onUpload}>上传商品图</button>
      <div className="canvas-empty-examples">
        <span>或试试这些示例：</span>
        {EXAMPLES.map((text) => (
          <button key={text} className="canvas-chip" onClick={() => onExample?.(text)}>{text}</button>
        ))}
      </div>
    </div>
  );
  const compare = hasBefore && hasAfter;
  return (
    <div className="canvas-compare">
      {hasAfter && !hidden && (
        <img data-testid="canvas-after" src={afterUrl as string} className="canvas-img"
             style={{ opacity: (active?.opacity ?? 100) / 100 }} alt="after" />
      )}
      {hasBefore && (
        <div className="canvas-before-clip" style={{ width: compare ? `${pos}%` : "100%" }}>
          <img data-testid="canvas-before" src={beforeUrl as string} className="canvas-img" alt="before" />
        </div>
      )}
      {compare && (
        <input
          type="range" min={0} max={100} value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          className="canvas-range" aria-label="修前修后对比"
        />
      )}
    </div>
  );
}
