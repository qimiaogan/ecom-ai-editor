import { useEffect, useState } from "react";
import { Layer, Stage, Image as KonvaImage } from "react-konva";
import type Konva from "konva";
import type { BrushStroke } from "../types";
import SelectionOverlay from "./SelectionOverlay";

interface Props {
  imageUrl: string | null;
  strokes: BrushStroke[];
  brushRadius: number;
  onAddStroke: (s: BrushStroke) => void;
}

/** 加载图片（极简实现，避免额外依赖）。 */
function useImage(url: string | null) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!url) {
      setImg(null);
      return;
    }
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.src = url;
    im.onload = () => setImg(im);
  }, [url]);
  return img;
}

/** 中央画布：原图 + 选区叠加 + 笔刷涂抹（@s2 指哪打哪）。 */
export default function CanvasStage({ imageUrl, strokes, brushRadius, onAddStroke }: Props) {
  const img = useImage(imageUrl);
  const [mode, setMode] = useState<"select" | "protect">("select");

  function handleClick(e: Konva.KonvaEventObject<MouseEvent>) {
    const p = e.target.getStage()?.getPointerPosition();
    if (!p) return;
    onAddStroke({
      x: Math.round(p.x),
      y: Math.round(p.y),
      radius: brushRadius,
      value: mode === "select" ? 255 : 0,
    });
  }

  if (!imageUrl) {
    return <div style={{ padding: 40, color: "#999" }}>请先上传图片</div>;
  }

  return (
    <div>
      <div style={{ marginBottom: 8 }}>
        <button onClick={() => setMode("select")} style={{ fontWeight: mode === "select" ? 700 : 400 }}>
          涂抹 = 重绘
        </button>
        <button onClick={() => setMode("protect")} style={{ fontWeight: mode === "protect" ? 700 : 400, marginLeft: 8 }}>
          涂抹 = 保留
        </button>
        <span style={{ marginLeft: 12, color: "#666" }}>笔刷半径：{brushRadius}px</span>
      </div>
      <Stage width={640} height={480} onMouseDown={handleClick} style={{ background: "#f5f5f5" }}>
        <Layer>
          {img && <KonvaImage image={img} />}
        </Layer>
        <Layer>
          <SelectionOverlay strokes={strokes} />
        </Layer>
      </Stage>
    </div>
  );
}
