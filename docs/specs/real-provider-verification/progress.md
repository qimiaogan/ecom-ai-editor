# real-provider-verification — 验证记录

更新时间：2026-11-30

| 场景 | 验证方式 | 结果 |
|---|---|---|
| @s1 | `python scripts/verify_provider.py` | 输出脱敏状态，Key 仅 true/false |
| @s2 | `curl /health` + `pytest backend/tests/test_provider_flux.py` | provider=mock；12 passed |
| @s3 | `test_b4_force_mock_rejects_explicit_real_provider` | 通过，不降级 |
| @s4 | 实跑 FLUX / DashScope | **NOT RUN**：无 Key；命令已写在 `verify_provider.py --live` 输出中 |
| @b1 | `scripts/test_verify_provider.py::test_main_live_without_keys_exits_nonzero` | 退出码 2，不联网 |

judge：契约仅验证脚本 + 文档，无业务代码改动，0 blocker。
security：脚本不打印、不落盘密钥；0 issue。
