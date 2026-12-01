# layer-document — 契约（模式 B）

目标：服务端权威图层文档替代前端 localStorage 作为真相源；revision 并发保护；快照撤销重做。

## 场景
- @s1 `GET /api/layers/doc?image_id=` 返回本人文档（不存在则创建 base 图层，revision=0）；跨用户 404。
- @s2 `PUT /api/layers/doc` 写图层，revision 单调 +1；带 `revision` 时的版本冲突返回 409。
- @s3 `POST /api/layers/snapshot` 拍照（seq 单调，redo 分支截断）；`undo`/`redo` 恢复 layers/revision。
- @s4 隐藏/锁定图层不产生可编辑区域（`layer_id × mask` 交集），前端读取服务端文档并写穿。

## 边界
- @b1 revision 的读-改-写用 DB 行锁（`with_for_update`）防丢失更新。
- @b2 默认快照 seq=0 保证首次 undo 有目标。
- @b3 图层文档归属校验 fail-closed（`assert_image_owner`）。
- @b4 前端服务端优先、localStorage 兜底；409 不静默吞（提示用户重试）。

## 测试
`backend/tests/test_layer_document.py` 6 例；`frontend/src/api/client.test.ts` 端点接线；CDP `docs/evidence/layers-final-*.png` 三断点 pass。
