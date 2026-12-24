"""Offline catalog and guide cross-check. Pass --source to compare Mojang data."""
import argparse,json,re
from pathlib import Path
root=Path(__file__).resolve().parents[1]

def audit(catalog,source=None,previous=None):
    guide=json.loads((root/'web/guide.json').read_text())
    rows=catalog['items']
    ids={r[0] for r in rows}
    if len(ids)!=len(rows) or not all(re.fullmatch('[a-z0-9_]+',i) for i in ids):
        raise ValueError('目录存在重复或无效标识')
    missing_zh=[i for i,label,_,_ in rows if not re.search('[一-鿿]',label)]
    uncategorized=[i for i,_,_,category in rows if category=='其他']
    kits=[kit for group in guide['kits'].values() for kit in group]
    for kit in kits:
        if not kit['items']:raise ValueError(kit['label'])
        for key,amount,*extra in kit['items']:
            if key not in ids or type(amount)!=int or not 1<=amount<=64:
                raise ValueError((kit['label'],key,amount))
            if extra and (len(extra)!=1 or key not in ('potion','splash_potion','lingering_potion') or extra[0] not in guide['potion']):
                raise ValueError((kit['label'],extra))
    report=dict(version=catalog['version'],items=len(ids),kits=len(kits),missing_zh=missing_zh,
                other=uncategorized,icons='按分类显示，无逐物品原版贴图',delivery='需另行验证游戏回执')
    if source:
        official={r['command_name'] for r in json.loads(source.read_text())['data_items']}
        selected={'minecraft:'+i for i in ids}
        report.update(excluded=sorted(official-selected),unknown=sorted(selected-official))
        if report['unknown']:raise ValueError(report['unknown'])
    if previous:
        old={r[0] for r in previous['items']}
        report.update(added=sorted(ids-old),removed=sorted(old-ids))
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=Path)
    parser.add_argument('--previous',type=Path)
    args=parser.parse_args()
    print(json.dumps(audit(json.loads((root/'web/players-items.json').read_text()),args.source,
                           json.loads(args.previous.read_text()) if args.previous else None),ensure_ascii=False,indent=2))
