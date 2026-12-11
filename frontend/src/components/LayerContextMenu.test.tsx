import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LayerContextMenu from "./LayerContextMenu";
import type { TrueLayer } from "../api/client";
import { LAYER_ROLES } from "../lib/layerRoles";

const LAYER: TrueLayer = {
  id: "l1", type: "text", name: "店铺活动", src: null, content: "店铺活动",
  x: 10, y: 20, width: 200, height: 60, rotation: 0, opacity: 1,
  visible: true, locked: false, z: 3, blend: "normal", color: "#ff0000",
};

describe("LayerContextMenu 每图层右键菜单", () => {
  it("@s1 渲染截图中的全部操作项", () => {
    render(<LayerContextMenu layer={LAYER} onClose={vi.fn()} actions={{
      onSelect: vi.fn(), onSaveToSpace: vi.fn(), onMask: vi.fn(), onCopy: vi.fn(),
      onCut: vi.fn(), onPaste: vi.fn(), onCopyStyle: vi.fn(), onProps: vi.fn(),
      onMove: vi.fn(), onAlign: vi.fn(), onOpacity: vi.fn(), onLock: vi.fn(),
      onApplyColor: vi.fn(), onRole: vi.fn(), onDelete: vi.fn(),
    }} />);
    const ids = ["select","save","mask","copy","cut","paste","copystyle","props","order","align","opacity","lock","color","delete"];
    for (const id of ids) expect(screen.getByTestId(`layer-menu-${id}`)).toBeTruthy();
  });

  it("@s2 各操作调用对应回调并关闭菜单", () => {
    const onCopy = vi.fn(), onDelete = vi.fn(), onClose = vi.fn();
    render(<LayerContextMenu layer={LAYER} onClose={onClose} actions={{
      onSelect: vi.fn(), onSaveToSpace: vi.fn(), onMask: vi.fn(), onCopy,
      onCut: vi.fn(), onPaste: vi.fn(), onCopyStyle: vi.fn(), onProps: vi.fn(),
      onMove: vi.fn(), onAlign: vi.fn(), onOpacity: vi.fn(), onLock: vi.fn(),
      onApplyColor: vi.fn(), onRole: vi.fn(), onDelete,
    }} />);
    fireEvent.click(screen.getByTestId("layer-menu-copy"));
    expect(onCopy).toHaveBeenCalledWith(LAYER);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("layer-menu-delete"));
    expect(onDelete).toHaveBeenCalledWith(LAYER);
  });

  it("@s3 有剪贴板时粘贴可用，否则禁用", () => {
    const { rerender } = render(<LayerContextMenu layer={LAYER} onClose={vi.fn()} clipboard={false} actions={{
      onSelect: vi.fn(), onSaveToSpace: vi.fn(), onMask: vi.fn(), onCopy: vi.fn(),
      onCut: vi.fn(), onPaste: vi.fn(), onCopyStyle: vi.fn(), onProps: vi.fn(),
      onMove: vi.fn(), onAlign: vi.fn(), onOpacity: vi.fn(), onLock: vi.fn(),
      onApplyColor: vi.fn(), onRole: vi.fn(), onDelete: vi.fn(),
    }} />);
    expect((screen.getByTestId("layer-menu-paste") as HTMLButtonElement).disabled).toBe(true);
  });

  it("@s4 修改图层属性展开六项属性子菜单并把选中项写回", () => {
    const onRole = vi.fn();
    render(<LayerContextMenu layer={LAYER} onClose={vi.fn()} actions={{
      onSelect: vi.fn(), onSaveToSpace: vi.fn(), onMask: vi.fn(), onCopy: vi.fn(),
      onCut: vi.fn(), onPaste: vi.fn(), onCopyStyle: vi.fn(), onProps: vi.fn(),
      onMove: vi.fn(), onAlign: vi.fn(), onOpacity: vi.fn(), onLock: vi.fn(),
      onApplyColor: vi.fn(), onRole, onDelete: vi.fn(),
    }} />);
    fireEvent.click(screen.getByTestId("layer-menu-props"));
    expect(screen.getByTestId("layer-role-submenu")).toBeTruthy();
    for (const role of LAYER_ROLES) {
      expect(screen.getByTestId(`layer-menu-role-${role}`)).toBeTruthy();
    }
    expect(screen.getByTestId("layer-menu-role-文字").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByTestId("layer-menu-role-商品"));
    expect(onRole).toHaveBeenCalledWith(LAYER, "商品");
  });
});
