import { useEffect, useRef, useState } from "react";
import { Circle, Group, Image as KonvaImage, Layer, Stage } from "react-konva";
import type Konva from "konva";
import type { Transform } from "./BeforeAfterSlider";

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
export default function KonvaDocumentCanvas({
  beforeUrl, afterUrl, comparePos, transform, afterOpacity,
  pointMode, points, zoom, onPointAdd,
}: Props) {
  const before = useLoadedImage(beforeUrl);
  const after = useLoadedImage(afterUrl);
  const hostRef = useRef<HTMLDivElement>(null);
  const source = before || after;
  const [natural, setNatural] = useState({ w: 1, h: 1 });

  useEffect(() => {
    if (!source) { setNatural({ w: 1, h: 1 }); return; }
    setNatural({ w: source.naturalWidth || 1, h: source.naturalHeight || 1 });
  }, [source]);

  const handleClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!pointMode) return;
    const stage = e.target.getStage();
    const p = stage?.getPointerPosition();
    if (!p) return;
    const x = Math.round(p.x / zoom);
    const y = Math.round(p.y / zoom);
    const label = e.evt.button === 2 ? 0 : 1;
    onPointAdd(x, y, label);
  };

  return (
    <div ref={hostRef} className="konva-host" data-testid="konva-stage-host">
      <Stage width={natural.w * zoom} height={natural.h * zoom}
             scaleX={zoom} scaleY={zoom}
             onMouseDown={handleClick} onContextMenu={(e) => { e.evt.preventDefault(); handleClick(e); }}>
        {before && (
          <Layer listening={false}>
            <KonvaImage image={before} width={natural.w} height={natural.h} />
          </Layer>
        )}
        {after && (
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
