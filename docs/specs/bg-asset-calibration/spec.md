# bg-asset-calibration — Spec
2026-09-21

## Problem
素材库已建（bg-asset-library），但：(1) 素材元信息（文件名/类型）未持久化，前端选卡缺上下文；(2) 素材模式换背景的去痕强度不可调，AI 伪影无法按素材校准。

## Goal
素材元信息持久化 + 素材模式暴露 `blend` 去痕校准参数（回混素材底降低伪影），并固化 cover 比例逻辑。

## Success criteria (verifiable)
- 上传后列举返回 filename / content_type
- 素材模式 blend 参数被记录且不同 blend 产生不同结果
- 异比例素材自动 cover，输出尺寸 = 画布
- blend 越界（<0 或 >1）被 clamp，不报错
- 不传 blend 默认 1.0（行为不变）

## Decisions
- 元信息存内存（`_ASSET_META`），复用 store，无新依赖
- blend 通过 `pixels`/numpy 在 mask 区域把素材底按 (1-blend) 回混，纯图操作无模型调用
- blend 越界 clamp 而非 400（容错，符合「不报错」契约）

## Out of scope
- 真实真图效果调优（需真素材 + Key，后续校准任务）
- 按素材持久化默认 blend（当前每次请求传参）

## Design notes
- 无新 Pattern：纯图操作复用 `edits.fusion.deai` + numpy 混合；Repository（store 元信息）
