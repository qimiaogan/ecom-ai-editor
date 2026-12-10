import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TemplateFavorite, TemplateShare } from "./TemplateActions";
import * as api from "../api/client";

vi.mock("../api/client", () => ({
  listFavorites: vi.fn(async () => ({ items: [{ target_type: "template", target_id: "t1", title: "黑金", thumb: "", created_at: 1 }] })),
  addFavorite: vi.fn(async () => ({ ok: true })),
  removeFavorite: vi.fn(async () => ({ ok: true })),
}));

describe("模板收藏/分享 @f1..", () => {
  it("@f1 收藏按钮从 API 读初始状态，点击可取消收藏", async () => {
    render(<TemplateFavorite templateId="t1" />);
    await waitFor(() => expect(screen.getByTestId("tf-fav-t1").getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(screen.getByTestId("tf-fav-t1"));
    await waitFor(() => expect(api.removeFavorite).toHaveBeenCalledWith("template", "t1"));
    await waitFor(() => expect(screen.getByTestId("tf-fav-t1").getAttribute("aria-pressed")).toBe("false"));
  });

  it("@f2 未收藏的模板点击后收藏", async () => {
    render(<TemplateFavorite templateId="t2" />);
    await waitFor(() => expect(screen.getByTestId("tf-fav-t2").getAttribute("aria-pressed")).toBe("false"));
    fireEvent.click(screen.getByTestId("tf-fav-t2"));
    await waitFor(() => expect(api.addFavorite).toHaveBeenCalledWith("template", "t2"));
  });

  it("@f3 分享按钮打开弹窗，复制链接带详情页地址", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<TemplateShare templateId="t1" />);
    fireEvent.click(screen.getByTestId("tf-share-t1"));
    await waitFor(() => expect(screen.getByTestId("tf-share-dialog")).toBeTruthy());
    expect(screen.getByTestId("tf-share-link").getAttribute("value") || "")
      .toContain("/template/t1");
    fireEvent.click(screen.getByTestId("tf-share-copy"));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId("tf-share-close"));
    expect(screen.queryByTestId("tf-share-dialog")).toBeNull();
  });
});
