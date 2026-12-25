# Changelog / 更新记录

## Unreleased / 主分支更新

- History shows **Check landing** for unverified destinations and **Teleport** for saved safe landings. After confirmation the server checks the saved spot again. A visit badge only tracks travel.
- 探索记录中，未验证的地点显示「检查落点」，已保存安全落点的显示「传送」。确认后服务器自动复核原落点。到访标记只记录行程。

- Quick give combines kit and item search. Access and operator controls stay visible at the bottom of Manage.
- 常用区直接搜索发放套装和物品。白名单与管理员权限放在管理页底部，保留执行确认。

- Six top-level tabs with direct access to Friends, Challenges and Places. Compact cards scroll with the page.
- Cache discoveries per world and dimension. Separate coordinate search, landing checks and confirmed travel. Recheck saved landings before travel.
- 朋友、挑战、地点升为一级菜单。挑战卡取消内部滚动，分步定位并复用坐标，已存落点先复核再传送。

## 1.0.0

First public release of Bedrock GM for MCSManager.

- One admin entry with Quick, Explore, Gear and Manage sections.
- English and Simplified Chinese clients with saved preference.
- 17 structure challenges, 18 additional camp variants and 89 biomes.
- 1,640 searchable items, 29 kits, 42 enchantments and 47 potion values.
- World-scoped SQLite records, per-player returns, daily backup and offline demos.
- Single-instance binding. Console receipts and terrain checks depend on the server version. No Java, Realms or multi-node support.

首个公开版本。四个分区、双语切换、挑战定位、装备目录、按地图隔离的地点数据和离线演示。仅支持单节点单实例。控制台回执和地形检查受实际服务端版本影响。
