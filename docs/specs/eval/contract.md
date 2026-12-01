# eval — 像素评测契约（模式 B）

目标：给编辑结果提供可复现的像素级回归指标，防止分割/融合质量静默退化。

## 场景
- @s1 `evaluate_case(actual, expected)` 返回 `alpha_iou / mae / psnr / size_match / size`。
- @s2 `run_dataset()` 从 `backend/app/eval/dataset/cases.json` 读 case，按阈值判定 pass。
- @s3 CI 通过 pytest `test_s4_eval_dataset_is_not_degenerate` + `test_s3_pixel_eval_metrics` 覆盖（无需额外命令）。

## 边界
- @b1 数据集不得退化为全白同图：必须含主体像素（test_s4 锁定）。
- @b2 不同尺寸直接判失败（iou=0/mae=1），不抛异常。
- @b3 阈值方向：除 mae 外越大越好；mae 越小越好。

## 测试
`backend/tests/test_replace_region.py::test_s3/s4`。
