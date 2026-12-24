"""Generate the English client from the same control flow and catalog IDs."""
import json,re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
strings=json.loads((ROOT/'web/en.json').read_text())
def translate(text,kind):
    return re.sub(r'[\u4e00-\u9fff，。！？、（）：「」…]+',lambda m:strings[kind][m[0]],text)

def english(files):
    html=translate(files['web/players.html'].decode(),'html').replace('zh-Hans','en').replace('GM Center','Bedrock GM').replace('>English<','>中文<').replace('players.js?', 'players-en.js?')
    js=translate(files['web/players.js'].decode(),'js')
    js=js.replace('players-items.json','items-en.json').replace('guide.json','guide-en.json')
    js=js.replace('result.error?new Error(result.error)','result.error?new Error(/[一-龥]/.test(result.error)?"Server could not confirm the action. Check the target and game state.":result.error)')
    js=js.replace('data.receipt;', '(({"已收到游戏确认":"Confirmed"})[data.receipt]||data.receipt.replace("已广播","Broadcast").replace("开启","on").replace("关闭","off"));')
    items=json.loads(files['web/players-items.json'])
    for row in items['items']:
        row[1]=row[2] or row[0].replace('_',' ').title()
        row[3]=strings['js'][row[3]]
    guide=json.loads(files['web/guide.json'])
    for group in ('structure','biome','enchant'):
        for key,row in guide[group].items():
            row[0]=key.replace('_',' ').title()
            if group=='enchant':row[2]=f'Max level {row[1]}'
    potions='Water|Mundane|Long Mundane|Thick|Awkward|Night Vision|Long Night Vision|Invisibility|Long Invisibility|Leaping|Long Leaping|Leaping II|Fire Resistance|Long Fire Resistance|Swiftness|Long Swiftness|Swiftness II|Slowness|Long Slowness|Water Breathing|Long Water Breathing|Healing|Healing II|Harming|Harming II|Poison|Long Poison|Poison II|Regeneration|Long Regeneration|Regeneration II|Strength|Long Strength|Strength II|Weakness|Long Weakness|Decay|Turtle Master|Long Turtle Master|Turtle Master II|Slow Falling|Long Slow Falling|Slowness IV|Wind Charging|Weaving|Oozing|Infestation'.split('|')
    for k,row in guide['potion'].items():row[1]=potions[int(k)]
    names='Iron gear|Diamond gear|Starter pack|Diamond expedition|Netherite gear|Flight kit|Caving|Trial Chambers|Ancient City|Ocean Monument|Nether|Ender Dragon|Wither|Wood cabin|Stone walls|Furnishings|Smithing'.split('|')
    labels={r[0]:r[1] for r in items['items']}
    for i,kit in enumerate(k for group in guide['kits'].values() for k in group):
        first=kit['items'][0]
        kit['label']=names[i] if i<len(names) else labels[first[0]]+' ×'+str(first[1])
        kit['desc']=', '.join(labels[item[0]] for item in kit['items'][:2])+(' …' if len(kit['items'])>2 else '')
    return {'web/players-en.html':html.encode(),'web/players-en.js':js.encode(),'web/items-en.json':json.dumps(items).encode(),'web/guide-en.json':json.dumps(guide).encode()}
