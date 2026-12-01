"""Agent 计划端点：plan → verify，显式确认后执行。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.agent.graph import Step, plan, verify_plan
from app.core.security import get_current_user

router = APIRouter(prefix="/api/agent", tags=["agent"])


class PlanIn(BaseModel):
    intent: str = Field(min_length=1, max_length=1000)
    overrides: dict = Field(default_factory=dict)


class RunIn(BaseModel):
    intent: str | None = None
    steps: list[Step] = Field(default_factory=list)
    confirmed: bool = False


def _serialize(steps: list[Step]) -> list[dict]:
    return [{"tool": s.tool, "params": s.params, "depends_on": s.depends_on} for s in steps]


@router.post("/plan")
def create_plan(body: PlanIn, user: str = Depends(get_current_user)):
    steps = plan(body.intent, body.overrides)
    needs_confirmation = len(steps) > 1
    verify_plan(steps, confirmed=True)  # 规划端校验，执行仍需显式确认
    return {"steps": _serialize(steps), "requires_confirmation": needs_confirmation}


@router.post("/run")
def run_plan(body: RunIn, user: str = Depends(get_current_user)):
    steps = body.steps or plan(body.intent or "")
    try:
        verify_plan(steps, confirmed=body.confirmed)
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    return {"steps": _serialize(steps), "verified": True}
