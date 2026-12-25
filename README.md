# Bedrock GM for MCSManager

[简体中文](README.zh-CN.md) · [Download](https://github.com/yanw728/bedrock-gm-mcsm/releases/latest) · [Installation](docs/INSTALL.md) · [Catalog](docs/CATALOG.md) · [Changelog](CHANGELOG.md)

One admin entry for a Minecraft Bedrock Dedicated Server. Pick a player, find a challenge, check the landing, and decide whether to teleport. Save a way home before a trip or send supplies to someone already exploring.

![Quick actions with a simulated player](docs/images/en-home.png)

## Try it offline

Download **bedrock-gm-demo.zip** from [Releases](https://github.com/yanw728/bedrock-gm-mcsm/releases/latest), extract both files together and open **demo.html**. No account or server required. Try **Challenges → Trial Chambers**, check the landing, then cancel the teleport, then check the discovery history. Alex and Sam are simulated. The demo does not issue game commands. Reload to reset.

## Six main tabs

| Section | What you can do |
| --- | --- |
| Quick | Rescue players, give kits or items inline and broadcast messages |
| Friends | Visit, bring or gather players |
| Challenges | Find coordinates, check a landing, then confirm travel |
| Places | Return home, bookmark a destination or set a respawn point |
| Gear | Search 1,640 item IDs, preview 29 kits, choose potion variants and enchant held items |
| Manage | Manage admission, change modes, review operator permissions and query or adjust world rules |

![Exploration cards and landing modes](docs/images/en-explore.png)

History shows **Check landing** for unverified destinations and **Teleport** for saved safe landings. After confirmation the server checks the saved spot again. A visit badge only tracks travel.

The 17 cards scroll with the page. Nine land challenges save coordinates first and check a landing only on request. Known destinations reuse saved coordinates and recheck existing landings locally. Use advanced search to locate again. Two also look for interior floors. Eight more structures, 18 camp variants and 89 biomes use coordinate search. Version-dependent entries may be unavailable in your world. A landing check cannot rule out mobs or later terrain changes.

## Support and limits

| Component | v1.0.0 scope |
| --- | --- |
| Panel | MCSManager Web + Daemon, same-origin API and WebSocket proxy, administrator session |
| Game | One local Bedrock Dedicated Server, port 19132, English console receipts, required commands enabled |
| Host | Linux, systemd, rootful Podman example, Python 3.10+, SQLite, restricted attach-only helper |
| Interface | English and Simplified Chinese. The entry follows an English browser or defaults to Chinese. The manual choice is saved on that origin. |
| Excluded | Java Edition, Realms, NetEase-specific integrations, cross-node management and unattended game startup |

This is a self-hosted extension for administrators. The release needs local configuration. It depends on panel API and game console formats, and does not claim compatibility with every version. The public build uses a new instance binding and an external command reference. Its tests use simulated responses. Validate your deployment before using it with players.

## Build from source

Use Node.js 22+, npm and Python 3.10+. On Linux, install the Chromium system libraries as needed.

```sh
npm ci
npx playwright-core install chromium --only-shell
npm test
npm run build
```

The test suite uses a temporary database and a mock panel. It generates bilingual demos and browser screenshots. The default archive has no active target. Follow [installation and rollback](docs/INSTALL.md) to bind your copy.

| Path | Purpose |
| --- | --- |
| web/ | UI, English strings, normalized item index and exploration guide |
| places/ | World identity, SQLite records, validated actions and backup |
| ops/ | Build, localization, metadata updates, audit and deployment examples |
| tests/ | Offline tests, browser fixtures and screenshots |
| docs/ | Setup, maintenance and support notes |

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT](LICENSE) · [Third-party notices](NOTICE.md)

Independent community project. Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
