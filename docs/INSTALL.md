# Installation and rollback / 安装与回退

## English

Use a test environment first. This version assumes a single trusted MCSManager daemon on Linux, a local Bedrock instance with port 19132 and a same-origin panel with working console proxy. Python must be available as python3 and /usr/bin/python3. The server must already be running for game operations. Administrative commands can change player inventory and world state.

1. Download the source for the release tag and build it following the README. The generic release zip is for inspection. The browser refuses its placeholder IDs. Use the source to produce a site-specific archive.
2. Copy config.example.json to config.json locally. Set hostname to the exact kernel node name, daemon and instance to the two lowercase 32-character IDs from the game console URL, game_dir to the absolute data directory in the game instance and instance_config to the daemon directory containing instance JSON files. Use no credentials. Run the following in the repository root.

```sh
npm run build -- --config config.json
mkdir -p dist/site
unzip -o dist/bedrock-gm-local.zip -d dist/site
(cd dist/site && sha256sum -c SHA256SUMS)
```

3. On the server, install config.json as /etc/bedrock-gm.json readable by the service account, writable only by root. Install the extracted web and places directories side by side under /opt/bedrock-gm, root-owned, readable by the service account. Keep only the web directory contents under the panel public/gm path. Never serve the backend, local config or database. Keep the configured archive private.
4. Create /var/lib/bedrock-gm owned by the daemon service account with mode 0700. It needs read access to the target instance config, server.properties, allowlist.json, level.dat and world metadata. Confirm the filesystem provides directory birth times. The map key includes world and generation information. A cloned world can retain the same key.
5. Review ops/console.example against the actual game unit and container. The example assumes minecraft-bedrock.service and a container named minecraft-bedrock. Install the reviewed file as /usr/local/libexec/bedrock-gm-console owned by root, mode 0755, with a root-only writable parent. The helper must only attach to a running game. Grant the daemon account only the no-argument helper through visudo. For a service account named mcsm, the sudoers line is below. This account can issue game commands, so keep the panel and service admin-only.

```text
mcsm ALL=(root) NOPASSWD: /usr/local/libexec/bedrock-gm-console ""
```

6. Create one universal instance named **Bedrock GM Service** on that daemon. Set its working directory to /opt/bedrock-gm/places, start command to /usr/bin/python3 -I central.py and stop command to exit. Restrict access to administrators and start only this helper. Enable automatic startup after verifying it.
7. Back up the panel index and current assets. Add this script once before the closing head tag. Preserve your panel prefix and session cookie path. Panel upgrades can replace the index.

```html
<script defer src="./gm/players-entry.js"></script>
```

8. Open the game console as an administrator. Check the entry, player list, map, item catalog and language switch. Check that unrelated instances and non-admin sessions do not see it. Cancel a proposed action. Treat missing receipts as unknown outcomes. Check in-game before retrying. Do not make a public proxy or expose a new port.
9. Run python3 -I /opt/bedrock-gm/places/backup.py as the service account. Review ops/backup.example for daily scheduling. Keep protected snapshots outside the web root. The script retains 14 daily database snapshots and verifies SQLite integrity. It does not back up game worlds.
10. To upgrade, stop only the helper, back up the database, replace matching front and back ends, then start the helper and repeat verification. To roll back, remove the entry, restore the previous assets and service directory, and retain both database snapshots. A UI rollback cannot undo game commands.

## 中文

先在测试环境试装。仅适用于一台 Linux 守护节点、一个 19132 游戏实例和同源控制台代理。管理员指令可改变玩家背包和世界。

1. 下载对应标签的源码并按 README 测试。通用压缩包只供核对，默认占位 ID 无法对接服务器。复制 config.example.json 为 config.json，填写实际主机名、游戏控制台 URL 中的 daemonId 和 instanceId、游戏数据绝对路径和实例 JSON 配置目录。不填密码或令牌。执行上方构建、解压及校验命令。
2. 配置文件安装到 /etc/bedrock-gm.json。将解压的 web 和 places 同级安装到 /opt/bedrock-gm。配置和程序由 root 控制，服务账号只读。仅将 web 内文件安装到面板 public/gm。不要公开本地构建包、后端或数据库。
3. 建立服务账号专用目录 /var/lib/bedrock-gm，权限 0700。账号须能读取实例配置、游戏属性、白名单和地图元数据。文件系统须支持目录创建时间。克隆地图后核实地图身份。
4. 对照实际 systemd 单元及 Podman 容器审查 ops/console.example。按英文第 5 步安装仅附加运行中游戏的脚本，通过 visudo 只授权无参数脚本。服务账号可执行游戏指令，严格限制管理员权限。
5. 同节点新建通用实例 **Bedrock GM Service**，仅管理员访问。工作目录 /opt/bedrock-gm/places，启动命令 /usr/bin/python3 -I central.py，停止指令 exit。只启动这个辅助服务。
6. 备份面板入口和资源，在 head 结束前加一次上面的 script。保持同源和管理路径。面板升级后复查入口。管理员从游戏控制台核对名单、地图、目录、语言和取消操作。其他实例和普通账号不应看到入口。回执不明先核实，不重复点击。
7. 以服务账号运行 python3 -I /opt/bedrock-gm/places/backup.py，按 ops/backup.example 配置每日备份。保留最近 14 个日期的地点快照，游戏存档另行备份。升级只停辅助服务，备份后配套更换前后端。回退恢复入口和旧目录并保留新旧快照，已执行的游戏操作不会随网页撤销。
