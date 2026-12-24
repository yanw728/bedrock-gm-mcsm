"""Build the picker from Mojang Bedrock Samples v1.26.70.3."""
import argparse
import json
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("source", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()

aliases = {
    "oak_log": "tile.log.oak.name", "birch_log": "tile.log.birch.name",
    "spruce_log": "tile.log.spruce.name", "jungle_log": "tile.log.jungle.name",
    "acacia_log": "tile.log.acacia.name", "dark_oak_log": "tile.log.big_oak.name",
    "grass_block": "tile.grass.name", "stone": "tile.stone.stone.name",
    "oak_planks": "tile.planks.oak.name", "cobblestone_wall": "tile.cobblestone_wall.normal.name",
}
labels = {"potion": "药水", "splash_potion": "喷溅药水", "lingering_potion": "滞留药水"}
labels.update({
    "bamboo_chest_raft":"竹运输筏","disc_fragment_5":"唱片残片 5","filled_map":"已绘制的地图",
    "mutton":"生羊肉","normal_stone_slab":"石台阶","petrified_oak_slab":"石化橡木台阶",
    "silver_glazed_terracotta":"淡灰色带釉陶瓦","smooth_quartz":"平滑石英块",
    "tnt":"炸药 TNT","undyed_shulker_box":"未染色潜影盒",
    "infested_chiseled_stone_bricks":"被虫蚀的錾制石砖","infested_cracked_stone_bricks":"被虫蚀的裂纹石砖",
    "infested_mossy_stone_bricks":"被虫蚀的苔石砖",
})
for mob, key in zip("axolotl cod salmon pufferfish tadpole tropical_fish sulfur_cube".split(),
                    "Axolotl Fish Salmon Puffer Tadpole Tropical SulfurCube".split()):
    aliases[mob+"_bucket"] = "item.bucket"+key+".name"
technical = {
    "command_block", "chain_command_block", "repeating_command_block",
    "command_block_minecart", "structure_block", "structure_void",
    "jigsaw", "barrier", "allow", "deny", "border_block", "debug_stick",
    "unknown", "info_update", "info_update2", "reserved6", "invisible_bedrock",
}
patterns = [
    ("探险工具", r"^(compass|recovery_compass|spyglass|clock|map|empty_map|lodestone_compass|flint_and_steel|brush)$"),
    ("特殊装备", r"^(totem_of_undying|elytra|shield)$"),
    ("附魔", r"^(enchanted_book|enchanting_table|experience_bottle)$"),
    ("锻造材料", r"_smithing_template$"),
    ("动物装备", r"_(horse|wolf|nautilus)_armor$|^wolf_armor$|^saddle$"),
    ("生活用品", r"^(bowl|armor_stand)$"),
    ("装备工具", r"sword|pickaxe|shovel|_axe$|hoe$|helmet|chestplate|leggings|boots|shield|^bow$|^crossbow$|arrow|trident|mace|shears|fishing_rod|brush|elytra|spear|armor"),
    ("食物药水", r"apple|bread|meat|beef|pork|mutton|chicken|rabbit|potato|carrot|melon|berries|cookie|cake|stew|soup|salmon|cod|potion|^milk_bucket$|cooked|golden_carrot|pie|honey_bottle"),
    ("红石交通", r"redstone|repeater|comparator|rail|minecart|piston|observer|dispenser|dropper|hopper|^lever$|button|pressure_plate|_boat$|_raft$|target|tripwire|daylight_detector"),
    ("材料矿物", r"_ingot$|_nugget$|ore$|raw_|diamond|emerald|coal|lapis|quartz|amethyst|copper|netherite|_dye$|_shard$|_dust$|_powder$"),
    ("建材装饰", r"plank|_log$|_wood$|stairs|slab|glass|concrete|terracotta|wool|_wall$|fence|gate|door|brick|stone|sand|gravel|dirt|torch|lantern|leaves|_block$|bed$|sign|banner|carpet|candle|coral"),
    ("农牧生物", r"spawn_egg|_seeds$|sapling|_tulip$|bucket$|bone_meal|lead$|wheat|cactus|sugar_cane|beetroot|bamboo"),
]

def translations(path):
    result = {}
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        if line and not line.startswith("##") and "=" in line:
            key, value = line.split("=", 1)
            result[key] = value.split("\t#", 1)[0].strip()
    return result

zh = translations(args.source / "zh-full.lang")
en = translations(args.source / "en_US.lang")
data = json.loads((args.source / "items.json").read_text())["data_items"]
def normalized(name):
    return re.sub("[^a-z0-9]", "", name.lower())
by_name = {}
for k, value in en.items():
    if k.startswith(("tile.", "item.", "entity.")) and k in zh and re.search("[一-鿿]", zh[k]):
        by_name.setdefault(normalized(value), set()).add(zh[k])
def translated(name):
    options = by_name.get(normalized(name), set())
    return next(iter(options)) if len(options) == 1 else ""
records = []
for row in data:
    namespace, item = row["command_name"].split(":", 1)
    if namespace != "minecraft" or item in technical or re.fullmatch(r"[a-z0-9_]+", item) is None:
        continue
    if item.endswith("_chest_boat"):
        aliases[item] = "item.chest_boat."+item[:-11].replace("dark_oak","big_oak")+".name"
    if item.startswith("music_disc_"):
        labels[item] = "音乐唱片 · "+item[11:].replace("_"," ")
    if item.startswith("light_block_"):
        labels[item] = "光源方块 · "+item[12:]
    keys = [aliases.get(item, ""), f"item.{item}.name", f"tile.{item}.name", f"tile.{item}"]
    localized = labels.get(item) or next((zh[k] for k in keys if zh.get(k)), "")
    english = next((en[k] for k in keys if en.get(k)), item.replace("_", " ").title())
    if not localized:
        localized = translated(english)
    if not localized and item.endswith("_spawn_egg"):
        mob = item[:-10]
        entity = zh.get("entity."+mob+".name") or translated(mob)
        if entity:
            localized = entity+"刷怪蛋"
    category = next((cat for cat, pattern in patterns if re.search(pattern, item)), "其他")
    records.append([item, localized or english, english, category])
ids = {row[0] for row in records}
if len(ids) != len(records) or len(ids) < 1500:
    raise ValueError("物品目录重复或不完整")
for material in ("iron","golden","diamond","netherite","copper"):
    for part in "helmet chestplate leggings boots sword axe pickaxe shovel hoe".split():
        if material+"_"+part not in ids:
            raise ValueError("基础装备缺失 "+material+"_"+part)
assert {r[0]: r[1] for r in records}["diamond_sword"] == "钻石剑"
args.destination.write_text(json.dumps({"version": "1.26.70.3", "items": records}, ensure_ascii=False, separators=(",", ":")) + "\n")
print(f"{len(records)} catalog entries")
