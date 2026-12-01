import { useState } from "react";

import type { LayerView } from "./LayerPanel";

interface Props {
  beforeUrl: string | null;
  afterUrl: string | null;
  activeId?: string | null;
  layers?: LayerView[];
}

/** 前后对比滑杆（MF3 @s2）：拖动查看修前/修后差异；图层面板的可见/透明度作用于结果层。 */
export default function BeforeAfterSlider({ beforeUrl, afterUrl, activeId, layers = [] }: Props) {
  const [pos, setPos] = useState(50);
  const active = layers.find((l) => l.id === activeId);
  const hidden = active?.visible === false;
  if (!beforeUrl || !afterUrl) return <div style={{ color: "#999", padding: 20 }}>对比区：生成后可拖动比较</div>;
  return (
    <div style={{ position: "relative", width: 640, height: 480, overflow: "hidden", border: "1px solid #ddd" }}>
      {!hidden && (
        <img data-testid="canvas-after" src={afterUrl}
             style={{ position: "absolute", inset: 0, width: 640, height: 480,
                      opacity: (active?.opacity ?? 100) / 100 }} alt="after" />
      )}
      <div style={{ position: "absolute", inset: 0, width: `${pos}%`, overflow: "hidden" }}>
        <img src={beforeUrl} style={{ width: 640, height: 480 }} alt="before" />
      </div>
      <input
        type="range" min={0} max={100} value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        style={{ position: "absolute", bottom: 8, left: "50%", transform: "translateX(-50%)", width: 400 }}
      />
    </div>
  );
}
