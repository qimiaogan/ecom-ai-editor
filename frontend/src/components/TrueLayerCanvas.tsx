import { useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";
import { Circle, Group, Image as KonvaImage, Layer, Rect, Stage, Text, Transformer } from "react-konva";
import type Konva from "konva";
import type { TrueLayer } from "../api/client";
import "./TrueLayerCanvas.css";

export const TEMPLATE_LAYER_MIME = "application/x-rb-template-layer";
export interface DroppedTemplateLayer {
  kind: "template-layer";
  templateId: string;
  layerIndex: number;
}

interface Props {
  layers: TrueLayer[];
  width: number;
  height: number;
  background?: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<TrueLayer>) => void;
  zoom: number;
  srcMap?: Record<string, string>;
  comparePos?: number;
  pointMode?: boolean;
  points?: number[][];
  onPointAdd?: (x: number, y: number, label: number) => void;
  mattingMode?: "off" | "fg" | "bg";
  strokes?: number[][];
  onStroke?: (x: number, y: number, r: number, label: number) => void;
  brushRadius?: number;
  onDropLayer?: (spec: DroppedTemplateLayer, x: number, y: number) => void;
}

function useImage(src: string | null) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) { setImage(null); return; }
    let alive = true;
    const im = new Image();
    // 远程 CDN 图片（如京东 img14）不返回 CORS 头，设 crossOrigin=anonymous 会直接
    // 触发 onerror → 画布显示灰框。展示用图片不必读像素（导出走后端合成），
    // 因此远程图不设 crossOrigin；仅同源/blob 资源可安全保留（此处也无需设置）。
    if (!/^https?:\/\//i.test(src)) im.crossOrigin = "anonymous";
    im.onload = () => { if (alive) setImage(im); };
    im.onerror = () => { if (alive) setImage(null); };
    im.src = src;
    return () => { alive = false; };
  }, [src]);
  return image;
}

export default function TrueLayerCanvas({
  layers, width, height, background = "#ffffff", selectedId, onSelect, onChange,
  zoom, srcMap = {}, comparePos = 100, pointMode, points = [], onPointAdd,
  mattingMode = "off", strokes = [], onStroke, brushRadius = 12, onDropLayer,
}: Props) {
  const nodes = useRef<Record<string, Konva.Group | null>>({});
  const trRef = useRef<Konva.Transformer | null>(null);
  const drawingRef = useRef(false);
  const lastStrokeRef = useRef<[number, number] | null>(null);
  const strokeCountRef = useRef(0);
  const ordered = useMemo(() => [...layers].sort((a, b) => a.z - b.z), [layers]);

  useEffect(() => {
    const tr = trRef.current;
    const node = selectedId ? nodes.current[selectedId] : null;
    if (!tr) return;
    tr.nodes(node && !node.getAttr("locked") ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedId, ordered]);

  // 父组件清空笔画 / 关闭笔刷后允许重新计数，否则封顶后无法再画。
  useEffect(() => {
    if (strokes.length === 0 || mattingMode === "off") strokeCountRef.current = 0;
  }, [strokes.length, mattingMode]);

  // 后端 MattingIn.strokes max_length=200；一次拖拽最多采样 200 笔，避免 422。
  const MAX_STROKES = 200;
  const emitStroke = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const p = e.target.getStage()?.getPointerPosition?.() || { x: 0, y: 0 };
    const x = Math.round(p.x / zoom), y = Math.round(p.y / zoom);
    onStroke?.(x, y, brushRadius, mattingMode === "fg" ? 1 : 0);
    lastStrokeRef.current = [x, y];
    strokeCountRef.current += 1;
  };

  const handleStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (mattingMode !== "off") {
      if (strokeCountRef.current >= MAX_STROKES) return;
      drawingRef.current = true;
      emitStroke(e);
      return;
    }
    if (e.target === e.target.getStage()) { if (!pointMode) onSelect(null); return; }
    if (!pointMode) return;
    const p = e.target.getStage()?.getPointerPosition();
    if (p) onPointAdd?.(Math.round(p.x / zoom), Math.round(p.y / zoom), e.evt.button === 2 ? 0 : 1);
  };

  const handleStageMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!drawingRef.current || mattingMode === "off") return;
    if (strokeCountRef.current >= MAX_STROKES) return;
    const p = e.target.getStage()?.getPointerPosition?.();
    if (!p) return;
    const x = p.x / zoom, y = p.y / zoom;
    const last = lastStrokeRef.current;
    if (last && Math.hypot(x - last[0], y - last[1]) < brushRadius) return;
    emitStroke(e);
  };

  const stopDrawing = () => { drawingRef.current = false; lastStrokeRef.current = null; };

  const acceptsDrop = (e: DragEvent<HTMLDivElement>) =>
    Boolean(onDropLayer) && Array.from(e.dataTransfer?.types ?? []).includes(TEMPLATE_LAYER_MIME);
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!acceptsDrop(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!acceptsDrop(e)) return;
    e.preventDefault();
    const raw = e.dataTransfer.getData(TEMPLATE_LAYER_MIME);
    if (!raw) return;
    let spec: DroppedTemplateLayer;
    try { spec = JSON.parse(raw) as DroppedTemplateLayer; } catch { return; }
    if (!spec || spec.kind !== "template-layer" || typeof spec.templateId !== "string"
      || !Number.isInteger(spec.layerIndex)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    onDropLayer?.(
      spec,
      Math.round((e.clientX - rect.left) / zoom),
      Math.round((e.clientY - rect.top) / zoom),
    );
  };

  return (
    <div className="true-canvas-host" data-testid="true-canvas" data-layer-count={layers.length}
         data-drop-ready={Boolean(onDropLayer)} onDragOver={handleDragOver} onDrop={handleDrop}>
      <Stage width={width * zoom} height={height * zoom} scaleX={zoom} scaleY={zoom}
             onMouseDown={handleStageMouseDown} onMouseMove={handleStageMouseMove}
             onMouseUp={stopDrawing} onMouseLeave={stopDrawing}>
        <Layer listening={false}>
          <Rect width={width} height={height} fill={background} />
        </Layer>
        <Layer>
          {ordered.map((layer) => (
            <LayerNode key={layer.id} layer={layer}
                       src={layer.src ? (srcMap[layer.src] || layer.src) : undefined}
                       nodes={nodes} onSelect={() => { if (mattingMode === "off") onSelect(layer.id); }}
                       onChange={(p) => onChange(layer.id, p)}
                       interactive={mattingMode === "off"} />
          ))}
        </Layer>
        {selectedId && !ordered.find((l) => l.id === selectedId)?.locked && (
          <Layer>
            <Transformer ref={trRef} rotateEnabled anchorSize={8}
                         onTransformEnd={() => {
                           const node = nodes.current[selectedId] || null;
                           if (!node) return;
                           const sx = node.scaleX(), sy = node.scaleY();
                           const layer = ordered.find((l) => l.id === selectedId);
                           if (!layer) return;
                           onChange(selectedId, {
                             x: node.x(), y: node.y(), rotation: node.rotation(),
                             width: Math.max(8, layer.width * sx), height: Math.max(8, layer.height * sy),
                           });
                           node.scaleX(1); node.scaleY(1);
                         }} />
          </Layer>
        )}
        {pointMode && points.length > 0 && (
          <Layer listening={false}>
            {points.map((p, i) => <Circle key={i} x={p[0]} y={p[1]} radius={5}
              fill={p[2] === 0 ? "#e5484d" : "#30a46c"} stroke="#fff" strokeWidth={2} />)}
          </Layer>
        )}
        {mattingMode !== "off" && strokes.length > 0 && (
          <Layer listening={false}>
            {strokes.map((s, i) => <Circle key={`s${i}`} x={s[0]} y={s[1]} radius={Math.max(4, s[2] / 2)}
              fill={s[3] === 0 ? "rgba(229,72,77,0.35)" : "rgba(48,164,108,0.35)"}
              stroke={s[3] === 0 ? "#e5484d" : "#30a46c"} strokeWidth={1.5} />)}
          </Layer>
        )}
      </Stage>
      {comparePos < 100 && (
        <div className="true-canvas-compare" style={{ width: `${Math.min(100, Math.max(0, comparePos))}%` }}
             data-testid="true-canvas-compare" aria-hidden="true" />
      )}
    </div>
  );
}

function LayerNode({ layer, src, nodes, onSelect, onChange, interactive = true }: {
  layer: TrueLayer; src?: string;
  nodes: React.MutableRefObject<Record<string, Konva.Group | null>>;
  onSelect: () => void; onChange: (p: Partial<TrueLayer>) => void;
  interactive?: boolean;
}) {
  const image = useImage(layer.type === "image" ? src || null : null);
  if (!layer.visible) return null;
  const text = layer.content || layer.name;
  // 文字必须完整显示：估算单行宽度，超出图层宽度时等比缩小字号，
  // 不用 ellipsis 截成"店铺…"（用户反馈）。超长仍由 wrap 兜底换行。
  const baseSize = layer.font_size || Math.max(12, layer.height * 0.6);
  const estWidth = [...text].reduce(
    (sum, ch) => sum + (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.55), 0) * baseSize;
  // 0.92 安全系数：Konva 中文字实际字宽略大于估算，防止末字被裁（如"沸腾"/"20元"）。
  const fitSize = estWidth > layer.width && estWidth > 0
    ? Math.max(8, baseSize * (layer.width / estWidth) * 0.92)
    : baseSize;
  return (
    <Group
      ref={(n) => { nodes.current[layer.id] = n; }}
      x={layer.x} y={layer.y} rotation={layer.rotation} opacity={layer.opacity}
      draggable={interactive && !layer.locked}
      onClick={onSelect} onTap={onSelect}
      onDragEnd={(e) => onChange({ x: e.target.x(), y: e.target.y() })}
      locked={layer.locked}
      clipX={0} clipY={0} clipWidth={layer.width} clipHeight={layer.height}
    >
      <Group x={layer.flip_h ? layer.width : 0} y={layer.flip_v ? layer.height : 0}
             scaleX={layer.flip_h ? -1 : 1} scaleY={layer.flip_v ? -1 : 1}>
        {layer.type === "text" ? (
          <Text text={text} width={layer.width} height={layer.height}
                wrap="word" lineHeight={1.2}
                fontFamily={layer.font_family || "Arial"}
                fontSize={fitSize}
                fontStyle={`${layer.font_weight === "bold" ? "bold" : "normal"} ${layer.font_style === "italic" ? "italic" : "normal"}`}
                textDecoration={layer.text_decoration === "underline" ? "underline" : ""}
                fill={layer.color || "#1d2129"} align={layer.align || "left"} />
        ) : image ? (
          <KonvaImage image={image} width={layer.width} height={layer.height} />
        ) : (
          <Rect width={layer.width} height={layer.height} fill="#d9d9d9" stroke="#8c8c8c" strokeDasharray={[4, 4]} />
        )}
      </Group>
    </Group>
  );
}
