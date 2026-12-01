# whitebg-prompt — 契约（模式 B）

目标：白底主图意图下显式约束模型输出纯白背景，非白底意图不篡改用户描述。

## 场景
- @s1 中文「白底/白色背景/纯白」或英文 `white background/white bg` → 传给 provider 的 prompt 追加「纯白 #FFFFFF、无渐变阴影、主体原像素不变」，并合并负面词。
- @s2 未填 prompt 时默认的「干净的白色摄影棚背景」同样走强约束。
- @s3 非白底描述（如「深夜霓虹城市背景」）原样透传，负面词保持用户原值。

## 边界
- @b1 用户显式 negative_prompt 必须保留，与白底负面词合并而非覆盖。
- @b2 仅影响 `background_replace` 的 prompt 模式；素材模式（`bg_asset_id`）不调模型，不受影响。

## 测试
`backend/tests/test_whitebg_prompt.py`（4 例）；provider 用 recording fake 断言真实 `FillRequest` 内容。
