interface Props {
  zoom: number;
  onChange: (zoom: number) => void;
  onFit: () => void;
}

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 8;
const STEP = 1.25;

const clamp = (v: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(v * 1000) / 1000));

/** 画布右下角浮动缩放条：缩放/适应/百分比回显，作用于 Konva Stage scale。 */
export default function CanvasZoomBar({ zoom, onChange, onFit }: Props) {
  return (
    <div className="zoom-bar" role="group" aria-label="画布缩放">
      <button aria-label="缩小画布" disabled={zoom <= MIN_ZOOM}
              onClick={() => onChange(clamp(zoom / STEP))}>−</button>
      <span data-testid="zoom-value">{Math.round(zoom * 100)}%</span>
      <button aria-label="放大画布" disabled={zoom >= MAX_ZOOM}
              onClick={() => onChange(clamp(zoom * STEP))}>＋</button>
      <button aria-label="适应画布" onClick={onFit}>适应</button>
    </div>
  );
}

export { clamp as clampZoom };
