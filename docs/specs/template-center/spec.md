# 模板中心（列表 → 选模板 → 进编辑）规格

## 背景

参考羚珑 `https://ling.jd.com/zones/LING_IMAGE/image`（专区模板中心）：左侧是内容管理导航，页面主体是**模板列表**（搜索 + 多维筛选 + 排序 + 卡片网格），点某个模板才进入该模板的编辑态。上一版把「模板中心」做成直接跳 `/design` 画布，流程错位，用户看不到模板列表。

同时模板数据的运行时存储必须是**数据库**（`template` 表），JSON 只作为一次性导入载荷。

## 目标

1. 新增 `/templates` 模板中心列表页：搜索 + 8 组筛选（模板分类 / 使用行业 / 电商节日 / 促销方式 / 创意形式 / 颜色 / 版式 / 尺寸）+ 排序 + 卡片网格。
2. 模板元数据（分类/行业/节日/促销/风格/颜色/版式/尺寸/封面/来源）落库到 `template` 表；运行时列表只读 DB，JSON 仅作导入载荷。
3. 点模板卡片 → 进入该模板的编辑态（`/design?template=<id>`）：自动建空白稿 → 套用模板图层 → 画布可直接编辑。
4. 三处「模板中心」导航（我的空间 / 首页 / 素材页）统一指向 `/templates`。

## 非目标

- 不做登录态爬取、不抓私有模板数据。
- 不改 `/design` 的图层编辑能力（选中/拖动/缩放/合成导出）本身。
- 不做团队模板、模板收藏计数等参考站的后台能力。

## 页面结构（对标参考站）

```
顶栏：Logo | 搜索框（搜索模板） | 账号
左侧导航：热门推荐 / 模板中心 / 最近使用 / 我的空间 / 收藏夹 / 回收站
筛选行：模板分类 | 使用行业 | 电商节日 | 促销方式 | 创意形式 | 颜色 | 版式 | 尺寸 | 排序
主体：模板卡片网格（封面图 + 名称 + 层数 + 标签），点击进入编辑
```

## 数据与接口

- `template` 表新增列：`category / industry / festival / promotion / style / color / layout / ratio / cover / source_url / source`（均 nullable，幂等补列）。
- `GET /api/templates` 返回：`id / name / owner / cover / category / industry / festival / promotion / style / color / layout / ratio / layer_count / source_url / pages`。
- `POST /api/templates/{id}/apply` 语义不变。

## 风险

- 已有 SQLite/PG 的 `template` 表缺列 → 用 `db._ensure_column` 幂等补列。
- 列表页要展示真实封面 → 用模板首个图片层（`cover` 列），不下载外部图片。
