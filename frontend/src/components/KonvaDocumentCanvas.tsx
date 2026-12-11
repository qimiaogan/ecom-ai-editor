import { useEffect, useRef, useState } from "react";
import { Circle, Group, Image as KonvaImage, Layer, Stage } from "react-konva";
import type Konva from "konva";
import type { Transform } from "./BeforeAfterSlider";

export interface StackLayer {
  id: string;
  url: string;
  opacity: number;   // 0–100
  visible: boolean;
}

interface Props {
  beforeUrl: string | null;
  afterUrl: string | null;
  comparePos: number;
  transform: Transform;
  afterOpacity: number;
  pointMode: boolean;
  points: number[][];
  zoom: number;
  onPointAdd: (x: number, y: number, label: number) => void;
  stack?: StackLayer[];  // 传入则按 z 顺序叠所有层；未传保持单图兼容
  stackOrder?: string[];
}

function useLoadedImage(url: string | null) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!url) { setImage(null); return; }
    let alive = true;
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => { if (alive) setImage(im); };
    im.src = url;
    return () => { alive = false; };
  }, [url]);
  return image;
}

/**
 * 真正 react-konva 文档画布：底图不可变，结果层独立变换，点选/对比作为覆盖层。
 * 所有坐标以原图像素为权威；Stage 的 scale 只负责视图缩放（导出仍走服务端烘焙）。
 */
function StackLayerView({ layer, w, h }: { layer: StackLayer; w: number; h: number }) {
  const image = useLoadedImage(layer.url);
  if (!image || !layer.visible) return null;
  return (
    <Layer listening={false} opacity={layer.opacity / 100}>
      <KonvaImage image={image} width={w} height={h} />
    </Layer>
  );
}

export default function KonvaDocumentCanvas({
  beforeUrl, afterUrl, comparePos, transform, afterOpacity,
  pointMode, points, zoom, onPointAdd, stack, stackOrder = [],
}: Props) {
  const before = useLoadedImage(beforeUrl);
  const after = useLoadedImage(afterUrl);
  const hostRef = useRef<HTMLDivElement>(null);
  const source = before || after;
  const [natural, setNatural] = useState({ w: 1, h: 1 });
  const [hostSize, setHostSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    if (!source) { setNatural({ w: 1, h: 1 }); return; }
    setNatural({ w: source.naturalWidth || 1, h: source.naturalHeight || 1 });
  }, [source]);

  // 画布必须适配工作区：大图不再按原始像素撑出内层滚动条。
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const update = () => setHostSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = hostSize.w > 0 && hostSize.h > 0
    ? Math.min(hostSize.w / natural.w, hostSize.h / natural.h, 1)
    : 1;
  const viewZoom = zoom * fit;

  const handleClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!pointMode) return;
    const stage = e.target.getStage();
    const p = stage?.getPointerPosition();
    if (!p) return;
    const x = Math.round(p.x / viewZoom);
    const y = Math.round(p.y / viewZoom);
    const label = e.evt.button === 2 ? 0 : 1;
    onPointAdd(x, y, label);
  };

  return (
    <div ref={hostRef} className="konva-host" data-testid="konva-stage-host"
         data-stack-order={stackOrder.join(",")}>
      <Stage width={natural.w * viewZoom} height={natural.h * viewZoom}
             scaleX={viewZoom} scaleY={viewZoom}
             onMouseDown={handleClick} onContextMenu={(e) => { e.evt.preventDefault(); handleClick(e); }}>
        {before && (
          <Layer listening={false}>
            <KonvaImage image={before} width={natural.w} height={natural.h} />
          </Layer>
        )}
        {stack ? (
          stack.map((layer) => (
            <StackLayerView key={layer.id} layer={layer} w={natural.w} h={natural.h} />
          ))
        ) : after && (
          <Layer listening={false} opacity={afterOpacity}>
            <Group x={natural.w / 2 + transform.x} y={natural.h / 2 + transform.y}
                   rotation={transform.rotation}
                   scaleX={transform.scale} scaleY={transform.scale}
                   offsetX={natural.w / 2} offsetY={natural.h / 2}>
              <KonvaImage image={after} width={natural.w} height={natural.h} />
            </Group>
          </Layer>
        )}
        {before && after && (
          <Layer listening={false}>
            <Group clipX={0} clipY={0} clipWidth={(natural.w * comparePos) / 100} clipHeight={natural.h}>
              <KonvaImage image={before} width={natural.w} height={natural.h} />
            </Group>
          </Layer>
        )}
        {pointMode && points.length > 0 && (
          <Layer listening={false}>
            {points.map((p, i) => (
              <Circle key={i} x={p[0]} y={p[1]} radius={5}
                      fill={p[2] === 0 ? "#e5484d" : "#30a46c"} stroke="#fff" strokeWidth={2} />
            ))}
          </Layer>
        )}
      </Stage>
    </div>
  );
}
