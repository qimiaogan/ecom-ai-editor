import { Circle } from "react-konva";
import type { BrushStroke } from "../types";

interface Props {
  strokes: BrushStroke[];
}

/**
 * 选区叠加层（MF1 @s2 指哪打哪）：把笔刷涂抹点画成半透明圆。
 * value=255 表示「要重绘」，value=0 表示「要保留」。
 */
export default function SelectionOverlay({ strokes }: Props) {
  return (
    <>
      {strokes.map((s, i) => (
        <Circle
          key={i}
          x={s.x}
          y={s.y}
          radius={s.radius}
          fill={s.value === 255 ? "rgba(255,0,0,0.35)" : "rgba(0,120,255,0.35)"}
          stroke={s.value === 255 ? "red" : "blue"}
          strokeWidth={1}
          listening={false}
        />
      ))}
    </>
  );
}
