import type { TrueLayer } from "../api/client";
import "./LayerContextMenu.css";

export interface LayerActions {
  onSelect: (l: TrueLayer) => void;
  onSaveToSpace: (l: TrueLayer) => void;
  onMask: (l: TrueLayer) => void;
  onCopy: (l: TrueLayer) => void;
  onCut: (l: TrueLayer) => void;
  onPaste: (l: TrueLayer) => void;
  onCopyStyle: (l: TrueLayer) => void;
  onProps: (l: TrueLayer) => void;
  onMove: (l: TrueLayer, delta: number) => void;
  onAlign: (l: TrueLayer, where: "left" | "center" | "right" | "top" | "middle" | "bottom") => void;
  onOpacity: (l: TrueLayer, value: number) => void;
  onLock: (l: TrueLayer) => void;
  onApplyColor: (l: TrueLayer) => void;
  onDelete: (l: TrueLayer) => void;
}

interface Props {
  layer: TrueLayer;
  onClose: () => void;
  clipboard?: boolean;
  actions: LayerActions;
}

/** 每个图层的右键菜单：对齐用户参照图的完整操作集。 */
export default function LayerContextMenu({ layer, onClose, clipboard, actions }: Props) {
  const run = (fn: () => void) => { fn(); onClose(); };
  const item = (id: string, label: string, fn: () => void, extra?: { disabled?: boolean; shortcut?: string }) => (
    <button key={id} data-testid={`layer-menu-${id}`} disabled={extra?.disabled}
            onClick={() => run(fn)}>
      <span>{label}</span>{extra?.shortcut && <em>{extra.shortcut}</em>}
    </button>
  );
  return (
    <div className="layer-menu" data-testid="layer-context-menu" role="menu" onClick={(e) => e.stopPropagation()}>
      {item("select", "选择图层", () => actions.onSelect(layer))}
      {item("save", "保存至我的空间", () => actions.onSaveToSpace(layer))}
      <div className="layer-menu-sep" />
      {item("mask", "设为蒙版", () => actions.onMask(layer))}
      <div className="layer-menu-sep" />
      {item("copy", "复制", () => actions.onCopy(layer), { shortcut: "Ctrl C" })}
      {item("cut", "剪切", () => actions.onCut(layer), { shortcut: "Ctrl X" })}
      {item("paste", "复制并粘贴", () => actions.onPaste(layer), { disabled: !clipboard, shortcut: "Ctrl D" })}
      <div className="layer-menu-sep" />
      {item("copystyle", "复制样式", () => actions.onCopyStyle(layer))}
      <div className="layer-menu-sep" />
      {item("props", "修改图层属性", () => actions.onProps(layer))}
      {item("order", "图层顺序", () => actions.onMove(layer, 1))}
      {item("align", "对齐方式", () => actions.onAlign(layer, "center"))}
      {item("opacity", "透明度", () => actions.onOpacity(layer, 0.5))}
      <div className="layer-menu-sep" />
      {item("lock", layer.locked ? "解锁" : "锁定", () => actions.onLock(layer))}
      <div className="layer-menu-sep" />
      {item("color", "将颜色应用至画布", () => actions.onApplyColor(layer))}
      <div className="layer-menu-sep" />
      {item("delete", "删除", () => actions.onDelete(layer), { shortcut: "Del" })}
    </div>
  );
}
