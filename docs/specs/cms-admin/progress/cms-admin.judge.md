## Judge: 素材后台 CMS Admin — 复核（模式 A，@s1..@s8）

> 本轮为复核评审：逐条验证上一轮 BLOCKED 的 blocker/serious 是否真正解除。
> 复核对象为工作区未提交的 cms-admin 相关文件（master 未动）；`master...HEAD` 的 252 文件为整条分支历史，非本次评审对象。

**Stats:** 核心 12 文件（改动未提交）/ 约 980+ 行新增（安全修复后）。
**复核实测:** 后端 `pytest tests/test_cms_admin.py` = **10 passed**；前端 `npm run lint`(tsc) = 0；前端 `npm test` = **16 failed / 0 test**（Node 20.16.0 与 Node 22.22.2 均同样全红）。

### 逐条核对作者声称的修复

| # | 声称 | 核对证据 | 结论 |
|---|---|---|---|
| 1 | 上传审计 + create 审计统一 diff | `routes_cms.py:104-106` `_create_diff`；`:172`/`:233` create 用它；`:344-347` upload 写 `{"content_type":{"from":None,...},"size":{...}}`；测试 `test_cms_admin.py:133`、`:178-182` | ✅ B3/S2 真解除 |
| 2 | @s6 两条真断言 | `HomePage.test.tsx:50-64` 成功路径（断言 `template-cms-remote-1` 卡片来自接口 + img src）；`:66-75` reject 路径断言 12 张静态 | ⚠️ 代码层面为真断言，但 **vitest 全红，测试从未执行**（见 B5）；回落断言打不中 catch 因果链（见 N1） |
| 3 | @s7 fake MinIO 真断言 | `test_cms_admin.py:117-133` `assert status==200` + 正则 `cms-[0-9a-f]{32}` + 审计记录；`:136-146` SVG 415 且 fake 写入即失败 | ✅ S1 真解除 |
| 4 | @s8 三断点真机证据 | `visual_check.mjs:23/48/97-107/125-130` `--mock-admin` CDP 拦截；`:178-181/213/229` admin 断言（adminTabs===3 等）；`cms-admin-{375,768,1440}.png` 实为管理页三 tab、无横向溢出 | ✅ B2 真解除（但缺实跑 PASS 的 stdout 报告，见 N2） |
| 5 | 安全 S1/M1/L1/L2 | `routes_cms.py:304` 白名单、`:325-327` SVG 415、`:330` Pillow verify、`:334` 类型一致、`:361` 正则、`:363-375` 发布态检查、`:319-321` 流式上限、`:388` nosniff；测试 `:136-146`/`:149-175`；`cms-admin.security.md` 结论 APPROVED 且与代码一致 | ✅ 真解除 |
| 6 | 权限改动过 security-reviewer | `cms-admin.security.md` 覆盖 A01/A03/A05/A07/A08/XSS，含 `/auth/me` 服务端判定（`routes_auth.py:76-80`）与 AdminGuard（`App.tsx:12-22`） | ✅ B1 真解除 |

**Scenario → test:** @s1 → `test_s1_auth_me_and_admin_gate` ✓ + `App.test.tsx`×3（前端不可运行）；@s2 → `test_s2_*`×2 ✓；@s3 → create/publish/update/delete ✓；@s4 → `test_s4_audit_records_field_diff` + `test_s4_create_audit_uses_diff_format` ✓；@s5 → `test_s5_delete_is_soft` + `test_s5_archived_asset_not_publicly_readable` ✓；@s6 → `HomePage.test.tsx:50/66`（前端不可运行）；@s7 → `test_s7_upload_asset_id_and_audit` + `test_s7_svg_upload_rejected` ✓；@s8 → 三断点 PNG + `--mock-admin` 断言 ✓。

### Blockers

- **B5（沿用上轮，未解除且升级）— DoD 前端测试全红，vitest 从未执行任何用例。** `frontend/npm test`（`package.json:10` `vitest run`）在 Node 20.16.0 下 16 个测试文件全部 import 阶段失败：`Vitest failed to find the runner` / `Cannot read properties of undefined (reading 'config')`，`Tests: no tests`。用本机 Node 22.22.2 直接跑 `node_modules/vitest/vitest.mjs run` **同样 16 failed / 0 test**，故并非上轮判断的"Node 版本兼容问题"，而是 `vitest.config.ts:1-13` / `src/test-setup.ts:1` 与 vitest 4.1.12 组合下的真实配置缺陷（`ci.yml:29` 用 Node 22 + `npm test -- --run`，CI 同样会红）。**影响**：作者声称已重写为"真断言"的 `@s6`（`HomePage.test.tsx:50-75`）与 `@s1`（`App.test.tsx:114-137`）前端测试实际从未运行，其有效性无法验证；契约 C7 + DoD「vitest 绿」硬性不满足。这是唯一残留的 merge 阻断项。

### Nits

- **N1** `HomePage.test.tsx:66-75` 回落断言打不中因果链：`HomePage.tsx:20` 初始 `source="static"`，删掉 `:35` 的 `.catch` 回落逻辑，reject 后仍渲染 12 张静态卡片，测试照样通过。结果态被断言、成功路径测试（`:50-64`）是真断言，故降为 nit 而非 blocker。
- **N2** @s8 只有 3 张 PNG 证据，缺 `visual_check.mjs` 实跑 PASS 的 stdout（pass/errors/scrollWidth）落盘报告；脚本断言严格且 PNG 与 `--mock-admin` 的空表一致，推定通过，但证据链少了可复核的运行输出。
- **N3** `client.ts:155-157` `fetchActiveCampaigns` 无调用方（沿用上轮 N1，YAGNI）。
- **N4** `App.test.tsx:132-136`、`HomePage.test.tsx:63/74` 用 `mockResolvedValue` 并在用例末尾手动重置默认 mock，测试间状态耦合，脆弱。
- **N5** 未修的 moderate（相对 blocker 不影响本轮裁决）：M1 一次性合并 4 个 mini-feature；M2 PUT 无变化不写审计（`routes_cms.py:184-185/245-246`）；M3 campaign/material create+update 重复（rule-of-three）；N5 分支名 `feature/agent-layer-eval` 与 cms-admin 不符（工作区未提交，master 安全）。

### Adversarial findings（权限 + 安全改动，三审稿）

- **Skeptic** — 边界/错误路径总体扎实：SVG 415 + Pillow verify（`routes_cms.py:325-335`）、asset_id 严格正则（`:361`）、归档后公开读拒绝且不再读 MinIO（`test_cms_admin.py:171-175`）、超限 413（`:319-321`）均有回归。**残留**：upload 的 MinIO `put_object`（`:340`）与审计入库（`:344-347`）不在同一事务——若 DB 写失败会留孤儿对象且无审计；`security.md`「审计与业务同事务」仅对 CRUD 成立，对上传不成立。跨系统无法真正同事务，属固有风险，记录为 nit，不阻断。
- **Architect** — 分层合理，白名单 Pydantic + 公共 `_set_status`/`_write_audit` 抽象方向正确。C4 匿名读（`routes_cms.py:351`）与契约字面「带 JWT 后端代理」偏离，但 spec:57 允许匿名且 `security.md` 已 APPROVED 覆盖，接受。`fetchActiveCampaigns` 为无主死代码。
- **Minimalist** — 无 speculative 选项；`_no_html` 仅用于 CampaignIn（`:34-39`），MaterialIn 未用（XSS 防御不一致，沿用上轮 N2）；M1 一次性 4 mini-feature 违反 micro-PR 逐特性原则，仍在。

**契约结论（复核）：** C1 ✓ / C2 ✓ / C3 ✓（上传审计 + create diff 已修）/ C4 ✓（匿名读经 security-review 放行）/ C5 ✓（实现正确，测试不可运行见 B5）/ C6 ✓ / C7 ✗（**vitest 全红**，@s8 证据缺运行输出）。

### Verdict
- [ ] APPROVED
- [ ] APPROVED_WITH_NOTES
- [x] **BLOCKED** — 上轮 5 个 blocker 中 B1/B2/B3/B4 及 S1/S2 已真解除；唯一残留 B5（前端 vitest 16 failed / 0 test，Node 20/22 均失败）为硬性 DoD 失败且使 @s6/@s1 前端测试无法运行，阻断合并。修复 B5 后可直接放行。
