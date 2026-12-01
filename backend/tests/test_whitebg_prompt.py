"""白底主图 prompt 增强回归：白底意图走强约束，非白底不篡改用户描述。"""
from __future__ import annotations

from PIL import Image

from app.providers.base import FillResult
from app.tools import builtin


class _RecordingProvider:
    name = "recording"

    def __init__(self) -> None:
        self.request = None

    def fill(self, req):
        self.request = req
        return FillResult(image=req.image.copy(), provider=self.name)


def _run(prompt: str, negative: str = "") -> tuple[str, str]:
    provider = _RecordingProvider()
    original_resolve, original_deai = builtin.resolve_provider, builtin.deai
    builtin.resolve_provider = lambda *a, **k: provider
    builtin.deai = lambda img, bg, m, **k: bg
    try:
        builtin._background_replace(
            Image.new("RGB", (40, 30), (10, 20, 30)),
            {"prompt": prompt, "negative_prompt": negative},
        )
    finally:
        builtin.resolve_provider, builtin.deai = original_resolve, original_deai
    assert provider.request is not None
    return provider.request.prompt, provider.request.negative_prompt


def test_white_intent_adds_explicit_constraint() -> None:
    """@s1：中文白底 → 明确纯白色值与「不变主体」约束 + 负面词。"""
    prompt, negative = _run("白底商品主图", "logo")
    assert "#FFFFFF" in prompt
    assert "主体" in prompt and "保持" in prompt
    assert "阴影" in negative and "logo" in negative


def test_english_white_intent_adds_explicit_constraint() -> None:
    """@s1：英文 white background 同样识别。"""
    prompt, negative = _run("product photo, white background")
    assert "#FFFFFF" in prompt and "阴影" in negative


def test_default_white_studio_prompt_is_enhanced() -> None:
    """@s2：未填 prompt 时默认「白色摄影棚背景」也必须走强约束。"""
    prompt, negative = _run("")
    assert "#FFFFFF" in prompt and "阴影" in negative


def test_non_white_intent_is_untouched() -> None:
    """@b1：非白底描述原样透传，不强行套白底模板。"""
    prompt, negative = _run("深夜霓虹城市背景")
    assert prompt == "深夜霓虹城市背景"
    assert negative == ""
