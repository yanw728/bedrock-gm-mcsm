# Bedrock GM for MCSManager · 基岩版 GM 管理中心

[English](README.md) · [下载发布版](https://github.com/yanw728/bedrock-gm-mcsm/releases/latest) · [安装与回退](docs/INSTALL.md) · [物品目录维护](docs/CATALOG.md) · [更新记录](CHANGELOG.md)

从 MCSManager 实例控制台进入，选好玩家就能救援、挑战、发装备或调整世界规则。先查坐标和落点，确认后再传送。

![模拟玩家与常用操作](docs/images/zh-home.png)

## 先试用

下载并解压 **bedrock-gm-demo.zip**，保留两个文件在同一目录。打开 **GM演示.html**，点「挑战 → 试炼密室」，检查安全落点后取消传送，再查看探索记录。Alex 和 Sam 是模拟玩家，刷新后重置。演示不会连接游戏，也不会真的发物品。

| 分区 | 常用操作 |
| --- | --- |
| 常用 | 夜视、抗火、水下呼吸、恢复生命饱食、快速发放和全员提醒 |
| 朋友 | 去朋友、带来或集合 |
| 挑战 | 先查坐标，按需检查安全落点，确认后传送 |
| 地点 | 回家、返回、共享收藏、手动坐标和重生点 |
| 装备 | 1,640 项物品、29 个礼包、药水和主手附魔 |
| 管理 | 玩家模式、白名单、管理员权限、时间天气、世界规则和命令参考 |

![挑战与定位](docs/images/zh-explore.png)

探索记录中，未验证的地点显示「检查落点」，已保存安全落点的显示「传送」。确认后服务器自动复核原落点。到访标记只记录行程。

17 张挑战卡随页面滚动。优先复用同地图、同维度的记录，已有落点只复核附近方块。需要重新搜索时用高级定位。17 种建筑中有 9 种会查主世界落点，试炼密室和远古城市还会尝试检查内部。另 8 种建筑、18 种营地、89 种群系先查坐标。具体支持取决于游戏版本。落点检查无法排除怪物和后续地形变化。

## 适用范围

- 适用于海外发行的基岩版专用服务端，单节点、单实例、19132 端口，控制台使用英文回执。示例环境为 Linux、systemd、Podman、Python 3.10+ 和 SQLite。
- 要求 MCSManager 管理员会话、同源 API 和 WebSocket 代理。没有针对网易版、Java 版、Realms 或跨节点部署做适配。
- 英文浏览器默认英文，其余默认简体中文。手动切换后同一站点记住选择。管理端语言和游戏客户端语言互相独立。
- 公开版需要自行绑定实例，使用外部命令参考。离线测试覆盖模拟面板和数据库，安装后请先做只读验收。

## 本地构建

准备 Node.js 22+、npm 和 Python 3.10+。首次运行安装 Chromium 及系统依赖。

```sh
npm ci
npx playwright-core install chromium --only-shell
npm test
npm run build
```

web 放界面、翻译和目录，places 放地点服务和备份，ops 放构建和目录更新工具，tests 放模拟测试与截图，docs 放安装维护说明。默认构建包不绑定任何服务器。

[参与贡献](CONTRIBUTING.md) · [安全反馈](SECURITY.md) · [MIT 许可](LICENSE) · [来源声明](NOTICE.md)

独立社区项目，非 Minecraft 官方产品，与 Mojang 或 Microsoft 无隶属关系。
