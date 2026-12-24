# Security / 安全反馈

Use GitHub private vulnerability reporting on this repository. Do not post credentials, console logs, player data, database files or worlds in issues. Include a minimal offline reproduction, affected tag and the expected permission boundary. Only the current release is maintained.

Treat panel administrators and the daemon account as trusted game operators. Restrict the helper instance, local configuration and console attachment. The extension is not a privilege boundary against a panel administrator. Never expose the SQLite database or the console as a public HTTP endpoint.

请使用仓库的私密漏洞报告渠道，只提供版本和最小离线复现。不要上传登录资料、日志、玩家数据、数据库或存档。仅维护当前发布版。面板管理员和守护进程账号具备游戏管理能力，限制辅助服务访问，禁止公开数据库或控制台接口。
