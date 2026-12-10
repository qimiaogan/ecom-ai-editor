import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TextToolbar, { type RichText } from "./TextToolbar";

const TEXT: RichText = {
  id: "t1", content: "标题", name: "标题", x: 10, y: 20, width: 320, height: 80,
  font_family: "Arial", font_size: 48, font_weight: "normal", font_style: "normal",
  text_decoration: "none", color: "#000000", align: "left", valign: "top",
  direction: "horizontal", letter_spacing: 0, line_height: 1.2, opacity: 1,
  flip_h: false, flip_v: false, locked: false, effect: "none",
};

describe("TextToolbar 富文本工具栏", () => {
  it("@s1 水平/垂直对齐与文本方向", () => {
    const onChange = vi.fn();
    render(<TextToolbar text={TEXT} onChange={onChange} onDelete={vi.fn()} onMove={vi.fn()}
                        clipboard={null} onCopyStyle={vi.fn()} onPasteStyle={vi.fn()} />);
    fireEvent.click(screen.getByTestId("ed-text-align-center"));
    expect(onChange).toHaveBeenCalledWith({ align: "center" });
    fireEvent.click(screen.getByTestId("ed-text-valign-middle"));
    expect(onChange).toHaveBeenCalledWith({ valign: "middle" });
    fireEvent.click(screen.getByTestId("ed-text-direction"));
    expect(onChange).toHaveBeenCalledWith({ direction: "vertical" });
  });

  it("@s2 间距/透明度/翻转/锁定", () => {
    const onChange = vi.fn();
    render(<TextToolbar text={TEXT} onChange={onChange} onDelete={vi.fn()} onMove={vi.fn()}
                        clipboard={null} onCopyStyle={vi.fn()} onPasteStyle={vi.fn()} />);
    fireEvent.change(screen.getByTestId("ed-text-letter-spacing"), { target: { value: "5" } });
    expect(onChange).toHaveBeenCalledWith({ letter_spacing: 5 });
    fireEvent.change(screen.getByTestId("ed-text-opacity"), { target: { value: "70" } });
    expect(onChange).toHaveBeenCalledWith({ opacity: 0.7 });
    fireEvent.click(screen.getByTestId("ed-text-flip-h"));
    expect(onChange).toHaveBeenCalledWith({ flip_h: true });
    fireEvent.click(screen.getByTestId("ed-text-lock"));
    expect(onChange).toHaveBeenCalledWith({ locked: true });
  });

  it("@s3 尺寸比例锁定：开后改宽联动高", () => {
    const onChange = vi.fn();
    render(<TextToolbar text={TEXT} onChange={onChange} onDelete={vi.fn()} onMove={vi.fn()}
                        clipboard={null} onCopyStyle={vi.fn()} onPasteStyle={vi.fn()} />);
    fireEvent.click(screen.getByTestId("ed-text-ratio-lock"));
    expect(screen.getByTestId("ed-text-ratio-lock").getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByTestId("ed-text-width"), { target: { value: "640" } });
    expect(onChange).toHaveBeenCalledWith({ width: 640, height: 160 });
  });

  it("@s4 图层顺序/格式刷/删除回调", () => {
    const onMove = vi.fn(), onDelete = vi.fn(), onCopy = vi.fn(), onPaste = vi.fn();
    render(<TextToolbar text={TEXT} onChange={vi.fn()} onDelete={onDelete} onMove={onMove}
                        clipboard={{ color: "#f00" }} onCopyStyle={onCopy} onPasteStyle={onPaste} />);
    fireEvent.click(screen.getByTestId("ed-text-up"));
    expect(onMove).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByTestId("ed-text-copy-style"));
    expect(onCopy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("ed-text-paste-style"));
    expect(onPaste).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("ed-text-delete"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("@s5 划重点与波浪特效", () => {
    const onChange = vi.fn();
    render(<TextToolbar text={TEXT} onChange={onChange} onDelete={vi.fn()} onMove={vi.fn()}
                        clipboard={null} onCopyStyle={vi.fn()} onPasteStyle={vi.fn()} />);
    fireEvent.click(screen.getByTestId("ed-text-highlight"));
    expect(onChange).toHaveBeenCalledWith({ effect: "highlight" });
    fireEvent.click(screen.getByTestId("ed-text-wave"));
    expect(onChange).toHaveBeenCalledWith({ effect: "underline-wave" });
  });
});
