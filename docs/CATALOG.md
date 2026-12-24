# Catalog policy / 目录维护

Use identifiers as keys and localized names as labels. The checked-in v1.26.70.3 index contains 1,640 searchable items. It draws on [Mojang Bedrock Samples](https://github.com/Mojang/bedrock-samples), with local aliases, exclusions and display categories. It does not promise every identifier is obtainable in every game build. The game decides. The extension version, sample tag and running game version are independent.

- ops/catalog.py requests a four-part target version. It tries the exact stable tag first, then newer-than-current tags below the target within the same release family. It keeps the current catalog when no complete match is available.
- ops/build-catalog.py reads mojang-items.json and zh_CN / en_US language metadata. Missing translations can use local aliases. Technical entries are filtered. No game textures ship with the extension.
- ops/audit.py rejects duplicate or invalid IDs and invalid kit references or amounts. Inspect additions, exclusions, renamed keys, missing translations and potion variants. Updates stop on removals or missing Chinese labels.
- web/guide.json is a separate curated guide. Review its recipes, dimensions, landing choices, enchantment limits and potion values for each release. The [official locate reference](https://learn.microsoft.com/en-us/minecraft/creator/commands/commands/locate) is the structure baseline. Listed extra camps and biomes need version checks.
- Build and tests run offline after dependency installation. Only the explicit update below fetches metadata. Check the upstream terms in NOTICE.md before use.

```sh
python3 ops/audit.py
# Replace the illustrative version with the game release you are reviewing.
BEDROCK_VERSION=1.26.71.1 python3 ops/catalog.py
git diff --stat -- web/
npm test
npm run build
```

## 中文

用官方标识关联数据，中文名、英文名和分类用于显示。当前索引来自 Mojang Bedrock Samples v1.26.70.3，经别名、筛选和分类后共 1,640 项。扩展版本、目录版本和实际游戏版本分别管理。是否可以发放，以游戏回执为准。

只有显式执行目录更新才访问上游。优先取完整四段版本，再在同一发布系列中寻找比当前新且不超过目标的稳定版本。数据不全保留旧版。审核新增、删除、未翻译项目、别名和礼包引用。减少物品或缺失中文时暂停更新。结构、维度、药水、附魔和挑战补给在 guide.json 单独复核。目录只提供检索信息，不打包原版贴图。上游条款见 NOTICE.md。
