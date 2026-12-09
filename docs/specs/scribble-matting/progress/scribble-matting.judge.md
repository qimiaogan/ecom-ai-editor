# Judge: 笔画智能抠图接入真图层（三轮复审）

## 首轮 — CHANGES REQUESTED（2 blocker + nits）
- B1 合成导出 404：matting 写回的 background 层 src 是裸 image_id，但 composite 只认 `res:`/`bg-asset:` 前缀。
- B2 失败路径孤儿+吞配额：revision 校验在 put_bytes 之后，revision=999 可重复制造孤儿。
- nits：`page.__len__()` 退化断言、@sc5 弱断言、feather 越界未测、契约 C4 签名不一致。

## 第二轮 — CHANGES REQUESTED（1 blocker）
- B1 真闭合：composite 裸 id 候选 `[src, res:src, bg-asset:src]`，`test_sc2_matting_then_composite_succeeds` mutation 回退→404 FAIL（bite）。
- B2 前置闭合：revision 前置 + 配额前置 + 失败退款/删孤儿；`revision_conflict_no_orphan` / `quota_exhausted_before_expensive_compute` mutation 均 FAIL（bite）。
- 剩余 blocker：失败补偿分支（refund_quota / delete_object）**零测试覆盖**，mutation 删除全部补偿代码后 12 项测试仍全绿。
- security 首轮：1 Serious（配额门禁在重计算之后）+ F1（坐标错配）+ nits。Serious 已修（配额前置 + 2048 降采样 + 退款）；F1 已修（页面系→原图系→降采样坐标映射 + 半径同比缩放）。

## 第三轮最终 — APPROVED（0 blocker）
独立 mutation 验证（临时副本，工作区零改动）：
- A 删计算失败 refund → `test_sc3_compute_failure_refunds_and_leaves_no_object` **FAIL** ✓
- B 删冲突 delete_object+refund → `test_sc3_update_conflict_deletes_object_and_refunds` **FAIL** ✓
- C 半径去 `*k` → `test_sc3_strokes_mapped_from_page_to_image_coords` **FAIL** ✓
- 上轮前序 mutation（B1 回退 / revision 前置 / 配额前置 / 坐标映射 / A01 逐候选鉴权）均保持 bite。

Scenario → test：@sc1 三条 scribble / @sc2 三条 matting / @sc3 八条安全边界 / @sc4 前后端各一条 / @sc5 换图保留 / @sc6 全量证据，全部覆盖。

安全复核（judge 独立）：owner 隔离 fail-closed、输入校验（strokes≤200 / r≤256 / label Literal / feather≤16）、配额与 revision 前置于昂贵分割、2048 降采样防算力放大，均 non-blocking。

Nits（non-blocking）：micro-PR 约 10 代码文件 <3000 行（含 3 spec + 1 截图 + 1 新测试共 14 文件）；无 debug residue。

**DoD**：后端 298 passed / 1 skipped；前端 20 files / 152 passed、lint/build 绿；真机用户图前景 4 笔+背景 2 笔→三层图层、console 0 error、换图保留。

**Verdict：APPROVED，0 blocker。**
