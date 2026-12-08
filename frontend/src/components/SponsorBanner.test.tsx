import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SponsorBanner from "./SponsorBanner";

describe("SponsorBanner 静态赞助位", () => {
  it("@s6 明确标注赞助且只引用本地静态资源", () => {
    const { container } = render(<SponsorBanner placement="home" />);
    const banner = screen.getByTestId("sponsor-banner");
    expect(banner.textContent).toContain("赞助");
    const img = banner.querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toContain("/ads/");
    expect(container.querySelector("script")).toBeNull();
  });

  it("@s6 不含外链追踪参数", () => {
    render(<SponsorBanner placement="editor" />);
    expect(document.body.innerHTML).not.toMatch(/utm_|https?:\/\//);
  });
});
