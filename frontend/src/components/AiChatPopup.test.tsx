import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AiChatPopup from "./AiChatPopup";

describe("AiChatPopup 弹出式 AI 对话", () => {
  it("@s1 渲染说明、输入框、发送按钮", () => {
    render(<AiChatPopup onSend={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByTestId("ai-popup-hint").textContent).toContain("一句话");
    expect(screen.getByTestId("ai-popup-input")).toBeTruthy();
    expect(screen.getByTestId("ai-popup-send").textContent).toBe("发送");
  });

  it("@s2 点击发送调用 onSend 并清空输入", () => {
    const onSend = vi.fn();
    render(<AiChatPopup onSend={onSend} onClose={vi.fn()} />);
    const input = screen.getByTestId("ai-popup-input") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "去背景再水平翻转" } });
    fireEvent.click(screen.getByTestId("ai-popup-send"));
    expect(onSend).toHaveBeenCalledWith("去背景再水平翻转");
    expect(input.value).toBe("");
  });

  it("@s3 回车发送（Shift+Enter 换行）", () => {
    const onSend = vi.fn();
    render(<AiChatPopup onSend={onSend} onClose={vi.fn()} />);
    const input = screen.getByTestId("ai-popup-input") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "换白底" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("换白底");
  });

  it("@s4 空内容不发送；关闭按钮调用 onClose", () => {
    const onSend = vi.fn(), onClose = vi.fn();
    render(<AiChatPopup onSend={onSend} onClose={onClose} />);
    fireEvent.click(screen.getByTestId("ai-popup-send"));
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("ai-popup-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
