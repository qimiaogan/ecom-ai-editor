"""10 @s1–@s4：plan→verify 计划校验。"""
from __future__ import annotations

import pytest

from app.agent.graph import PipelineResult, Step, plan_by_llm, run, verify_plan


def test_s1_verify_rejects_unknown_tool_and_bad_params() -> None:
    with pytest.raises(ValueError, match="未知工具"):
        verify_plan([Step("no_such_tool", {})])
    with pytest.raises(ValueError, match="类型"):
        verify_plan([Step("adjust", {"brightness": "not-a-number"})])


def test_s2_verify_rejects_cycles_and_too_many_steps() -> None:
    with pytest.raises(ValueError, match="环|依赖"):
        verify_plan([
            Step("adjust", {"brightness": 1.1}, depends_on=[1]),
            Step("recolor", {"target_color": "#FF0000"}, depends_on=[0]),
        ])
    with pytest.raises(ValueError, match="步数"):
        verify_plan([Step("adjust", {"brightness": 1.0})] * 9)


def test_s3_multi_step_requires_confirmation() -> None:
    with pytest.raises(ValueError, match="确认"):
        verify_plan([Step("adjust", {"brightness": 1.1}),
                     Step("recolor", {"target_color": "#FF0000"})])
    assert verify_plan([Step("adjust", {"brightness": 1.1})], confirmed=True)


def test_s4_plan_by_llm_not_implemented() -> None:
    with pytest.raises(NotImplementedError):
        plan_by_llm("把背景换成海边")


def test_s5_run_executes_verified_steps(monkeypatch) -> None:
    """run 必须经 verify_plan：非法计划不得执行。"""
    called: list[str] = []
    monkeypatch.setattr("app.agent.graph.get_tool", lambda name: type(
        "S", (), {"handler": staticmethod(lambda img, p: called.append(name) or
                                          __import__("app.tools.base", fromlist=["ToolResult"]).ToolResult(img, {}))}
    )())
    from PIL import Image

    result = run(Image.new("RGB", (8, 8)), steps=[Step("adjust", {"brightness": 1.0})])
    assert isinstance(result, PipelineResult)
    assert called == ["adjust"]
