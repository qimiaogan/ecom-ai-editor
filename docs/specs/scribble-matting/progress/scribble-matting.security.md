# Security review: 笔画智能抠图接入真图层

## 首轮 — 0 critical / 1 serious / 3 low / 1 nit
- **Serious A04**：配额门禁在重计算之后，429 前仍跑完 u2net+GrabCut（~3.5s），可并发打满 CPU。
- Low A03：NaN 坐标（后确认标准 JSON 客户端不可达，PoC 前提不成立）。
- Low A04：无明确像素上限（4096² 算力放大）。
- Nit：409 泄露 revision 具体值。

## 修复后复审 — APPROVED（安全维度）
逐项复验：
1. **429 前零昂贵计算** ✅：`_guard` → revision 前置 → `consume_quota` → 解码 → 降采样 → `scribble_mask`，`test_sc3_quota_exhausted_before_expensive_compute` spy 断言 `scribble_mask` 零调用。
2. **revision 冲突/并发失败不扣配额不留孤儿** ✅：前置校验在扣费前；except 内 `delete_object`+`refund_quota` 成对补偿；测试断言 `consume_quota` 零调用、`_MEM` keys 不变。
3. **裸 id composite 逐候选鉴权** ✅：`[src, res:src, bg-asset:src]` 每项单独 `owner_allowed`，`test_t3_composite_rejects_foreign_layer_src` mutation 去掉鉴权→FAIL（bite）；无 A01。
4. NaN / 像素上限 / 409 泄露 ✅ 全部关闭。
5. **F1 功能性（非安全）**：降采样后笔画坐标未映射 → 已修（页面系→原图系映射 + 2048 降采样同比缩放 + 半径 `min(sx,sy)*ds`），`test_sc3_strokes_mapped_from_page_to_image_coords` 锁定。

## 安全结论
**APPROVED** — 0 critical / 0 serious / 0 moderate。
Nits（non-blocking）：`refund_quota` DB 失败仅调内存镜像（多进程重启后少退，对计费不利非安全）；`owner_strict=False` 默认宽松为既有约定（生产建议 true）。

依赖 CVE 未纳入（未跑 pip-audit/npm audit；requirements 固定且非本次改动）。
