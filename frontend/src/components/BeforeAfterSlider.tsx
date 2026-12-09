import { useRef, useState } from "react";

import CanvasZoomBar from "./CanvasZoomBar";
import KonvaDocumentCanvas, { type StackLayer } from "./KonvaDocumentCanvas";
import type { LayerView } from "./LayerPanel";

export interface Transform {
  x: number; y: number; scale: number; rotation: number;
}

export const IDENTITY_TRANSFORM: Transform = { x: 0, y: 0, scale: 1, rotation: 0 };

interface Props {
  beforeUrl: string | null;
  afterUrl: string | null;
  activeId?: string | null;
  layers?: LayerView[];
  layerUrls?: Record<string, string>;
  onUpload?: () => void;
  onExample?: (text: string) => void;
  transform?: Transform;
  onTransformChange?: (t: Transform) => void;
  pointMode?: boolean;
  points?: number[][];
  onPointsChange?: (points: number[][]) => void;
  onPointModeToggle?: () => void;
}

const EXAMPLES = ["把背景换成纯白影棚", "去掉画面多余物和镜头", "把沙发改成燕麦白"];


/** 前后对比滑杆（MF3 @s2）：拖动查看修前/修后差异；图层面板的可见/透明度作用于结果层。 */
export default function BeforeAfterSlider({
  beforeUrl, afterUrl, activeId, layers = [], layerUrls = {}, onUpload, onExample,
  transform = IDENTITY_TRANSFORM, onTransformChange,
  pointMode = false, points = [], onPointsChange, onPointModeToggle,
}: Props) {
  const [pos, setPos] = useState(0);
  const [zoom, setZoom] = useState(1);
  const naturalRef = useRef({ w: 1, h: 1 });
  const active = layers.find((l) => l.id === activeId);
  const hidden = active?.visible === false;
  // LayerPanel 的 order 索引越小层级越高（顶部=新结果），绘制时从低到高：反转数组。
  const stack: StackLayer[] = layers
    .filter((l) => l.id !== "base" && layerUrls[l.id])
    .reverse()
    .map((l) => ({ id: l.id, url: layerUrls[l.id], opacity: l.opacity, visible: l.visible }));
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
  const apply = (patch: Partial<Transform>) =>
    onTransformChange?.({ ...transform, ...patch });
  const addPoint = (e: React.MouseEvent<HTMLImageElement>, label: number) => {
    if (!pointMode) return;
    e.preventDefault();
    const img = e.currentTarget;
    const rect = img.getBoundingClientRect();
    const nw = img.naturalWidth || rect.width;
    const nh = img.naturalHeight || rect.height;
    naturalRef.current = { w: nw, h: nh };
    const x = Math.round(((e.clientX - rect.left) / rect.width) * nw);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * nh);
    onPointsChange?.([...points, [x, y, label]]);
  };
  const transformStyle = {
    transform: `translate(${transform.x}px, ${transform.y}px) rotate(${transform.rotation}deg) scale(${transform.scale})`,
  };
  return (
    <div className="canvas-compare">
      {(hasBefore || hasAfter) && (
        <KonvaDocumentCanvas
          beforeUrl={beforeUrl}
          afterUrl={hasAfter && !hidden ? afterUrl : null}
          comparePos={pos}
          transform={transform}
          afterOpacity={(active?.opacity ?? 100) / 100}
          pointMode={pointMode}
          points={points}
          zoom={zoom}
          onPointAdd={(x, y, label) => onPointsChange?.([...points, [x, y, label]])}
          stack={stack.length ? stack : undefined}
          stackOrder={stack.map((l) => l.id)}
        />
      )}
      {/* DOM 图片保留为无 Canvas 环境降级与既有 data-testid 契约；Konva 层为其视觉呈现。 */}
      {hasAfter && !hidden && (
        <div className="canvas-transform" style={transformStyle}>
          <img data-testid="canvas-after" src={afterUrl as string} className="canvas-img"
               style={{ opacity: (active?.opacity ?? 100) / 100 }} alt="after" />
        </div>
      )}
      {hasBefore && (
        <div className="canvas-before-clip" style={{ width: compare ? `${pos}%` : "100%" }}>
          <img data-testid="canvas-before" src={beforeUrl as string} className="canvas-img"
               alt="before" onClick={(e) => addPoint(e, 1)}
               onContextMenu={(e) => addPoint(e, 0)}
               style={pointMode ? { cursor: "crosshair" } : undefined} />
        </div>
      )}
      {pointMode && points.map((p, i) => (
        <span key={i} className={`canvas-point ${p[2] === 0 ? "point-bg" : ""}`}
              style={{ left: `${(p[0] / naturalRef.current.w) * 100}%`,
                       top: `${(p[1] / naturalRef.current.h) * 100}%` }}
              title={p[2] === 1 ? "前景点" : "背景点"} />
      ))}
      {compare && (
        <input
          type="range" min={0} max={100} value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          className="canvas-range" aria-label="修前修后对比"
        />
      )}
      <div className="canvas-point-tools">
        <button className={pointMode ? "active" : ""} onClick={onPointModeToggle}
                aria-label="点选补主体">{pointMode ? "点选中·点击画面加主体" : "点选补主体"}</button>
        {points.length > 0 && (
          <button onClick={() => onPointsChange?.([])} aria-label="清空点选">清空({points.length})</button>
        )}
      </div>
      {(hasBefore || hasAfter) && (
        <CanvasZoomBar zoom={zoom} onChange={setZoom} onFit={() => setZoom(1)} />
      )}
      {hasAfter && (
        <div className="canvas-transform-controls">
          <button aria-label="向左移动" onClick={() => apply({ x: transform.x - 10 })}>←</button>
          <button aria-label="向右移动" onClick={() => apply({ x: transform.x + 10 })}>→</button>
          <button aria-label="向上移动" onClick={() => apply({ y: transform.y - 10 })}>↑</button>
          <button aria-label="向下移动" onClick={() => apply({ y: transform.y + 10 })}>↓</button>
          <button aria-label="缩小" onClick={() => apply({ scale: Math.max(0.2, transform.scale - 0.1) })}>−</button>
          <button aria-label="放大" onClick={() => apply({ scale: Math.min(3, transform.scale + 0.1) })}>＋</button>
          <button aria-label="逆时针旋转" onClick={() => apply({ rotation: transform.rotation - 5 })}>↺</button>
          <button aria-label="顺时针旋转" onClick={() => apply({ rotation: transform.rotation + 5 })}>↻</button>
          <button aria-label="重置变换" onClick={() => onTransformChange?.(IDENTITY_TRANSFORM)}>重置</button>
          <span className="canvas-transform-value">
            {Math.round(transform.x)},{Math.round(transform.y)} · {transform.scale.toFixed(1)}× · {Math.round(transform.rotation)}°
          </span>
        </div>
      )}
    </div>
  );
}
