"""文字渲染字体与样式契约测试 @font1..@font6。"""
from __future__ import annotations

from PIL import Image

from app.edits import text_font


def test_font1_chinese_uses_real_glyphs_not_boxes() -> None:
    """中文必须用真字体渲染：36px 下「中文测试」宽度应远大于方块字。"""
    font = text_font.resolve_font("Arial", "normal", 36)
    w = font.getbbox("中文测试")[2]
    assert w > 60, f"中文疑似方块字：36px 四字宽仅 {w}px（方块字约 24px）"


def test_font2_font_size_changes_glyph_width() -> None:
    """字号越大字形越宽，证明 font_size 真正作用到渲染。"""
    small = text_font.resolve_font("Arial", "normal", 16).getbbox("促销")[2]
    large = text_font.resolve_font("Arial", "normal", 64).getbbox("促销")[2]
    assert large > small * 2, f"font_size 未生效：16px={small}, 64px={large}"


def test_font3_bold_font_is_distinct_or_fallback_safe() -> None:
    """粗体请求优先选粗字体；无粗体时安全回退，不得抛错。"""
    normal = text_font.resolve_font("Arial", "normal", 36)
    bold = text_font.resolve_font("Arial", "bold", 36)
    assert bold is not None and normal is not None
    assert bold.getbbox("爆款")[2] >= normal.getbbox("爆款")[2]


def test_font4_unknown_family_falls_back_to_cjk() -> None:
    """模板里的 md5 字体名/HarmonyOS 等未知 family 必须回退到可显示中文的字体。"""
    for family in ["ea7ec757fb05bbe660930c2d3ca52c8f", "HarmonyOS_Sans_SC", ""]:
        font = text_font.resolve_font(family, "normal", 36)
        assert font.getbbox("中文")[2] > 40, f"{family} 回退后仍是方块字"


def test_font5_align_center_shifts_text_right() -> None:
    """center 对齐时文字起点 x 应在 left 之后，且不超过 tile 宽度。"""
    text = "SALE"
    tile_w = 300
    left = text_font.text_origin(text, tile_w, 120, 48, "left", text_font.resolve_font("Arial", "normal", 48))
    center = text_font.text_origin(text, tile_w, 120, 48, "center", text_font.resolve_font("Arial", "normal", 48))
    right = text_font.text_origin(text, tile_w, 120, 48, "right", text_font.resolve_font("Arial", "normal", 48))
    assert left[0] < center[0] < right[0], f"align 未生效：{left} {center} {right}"


def test_font6_render_applies_color_and_underline() -> None:
    """渲染必须按 color 上色；underline 时在字形下方出现同色像素。"""
    font = text_font.resolve_font("Arial", "normal", 36)
    plain = text_font.render_text_tile("促销", 200, 90, font, (255, 0, 0, 255), "left", False)
    underlined = text_font.render_text_tile("促销", 200, 90, font, (255, 0, 0, 255), "left", True)
    def pixels(img: Image.Image):
        return img.get_flattened_data() if hasattr(img, "get_flattened_data") else img.getdata()

    red = [px for px in pixels(plain.convert("RGBA")) if px[3] > 200 and px[0] > 200 and px[1] < 60]
    assert len(red) > 50, f"color 未生效：红色像素仅 {len(red)}"
    diff = sum(1 for a, b in zip(pixels(plain), pixels(underlined)) if a != b)
    assert diff > 20, f"underline 未生效：差异像素仅 {diff}"


def test_font7_small_tile_does_not_clip_glyph_bottom() -> None:
    """48px 字放进 45px tile（模板真实数据）时不得裁掉字形下缘。"""
    font = text_font.resolve_font("HarmonyOS_Sans_SC", "normal", 48)
    text = "领店铺券减20元"
    # 足够高的参考 tile：完整保留字形。
    roomy = text_font.render_text_tile(text, 340, 90, font, (255, 255, 255, 255), "center", False)
    tight = text_font.render_text_tile(text, 340, 45, font, (255, 255, 255, 255), "center", False)

    def ink_height(img: Image.Image) -> int:
        px = img.convert("RGBA").load()
        rows = [yy for yy in range(img.height)
                if any(px[xx, yy][3] > 16 for xx in range(img.width))]
        return (max(rows) - min(rows) + 1) if rows else 0

    roomy_h, tight_h = ink_height(roomy), ink_height(tight)
    assert roomy_h > 30, f"参考字形高度异常：{roomy_h}"
    assert tight_h >= roomy_h - 2, (
        f"字形被裁：45px tile 墨迹高 {tight_h}，完整参考 {roomy_h}"
    )
