#!/usr/bin/python3
import json, os, re, subprocess as sp, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
API = 'https://api.github.com/repos/Mojang/bedrock-samples'
FILES = {'items.json':'metadata/vanilladata_modules/mojang-items.json',
         'zh-full.lang':'resource_pack/texts/zh_CN.lang',
         'en_US.lang':'resource_pack/texts/en_US.lang'}

def number(v):
    if not re.fullmatch(r'\d+\.\d+\.\d+\.\d+', v):
        raise ValueError('invalid Bedrock version')
    return tuple(map(int, v.split('.')))

def fetch(url, path):
    status = sp.check_output(['curl','-sSL','--proto','=https','--max-time','45',
        '-H','Accept: application/vnd.github.raw+json','-o',str(path),
        '-w','%{http_code}',url], text=True)
    if status == '404':
        return False
    if status != '200':
        raise RuntimeError('Mojang metadata HTTP '+status)
    return True

def candidates(target, current, tmp):
    yield target
    # Only stable builds in the same Bedrock release family, e.g. 70–79.
    top, floor = number(target), number(current)
    tags = tmp/'tags.json'
    if not fetch(API+'/tags?per_page=100', tags):
        return
    versions = {t['name'][1:] for t in json.loads(tags.read_text())
                if re.fullmatch(r'v\d+\.\d+\.\d+\.\d+', t['name'])}
    for v in sorted(versions, key=number, reverse=True):
        n = number(v)
        if floor < n < top and n[:2] == top[:2] and n[2]//10 == top[2]//10:
            yield v

def main():
    target = os.environ['BEDROCK_VERSION']
    dest = ROOT.parent/'web/players-items.json'
    current = json.loads(dest.read_text())['version']
    if number(target) <= number(current):
        print('Keeping catalog', current)
        return
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        for v in candidates(target, current, t):
            if not all(fetch(API+'/contents/'+path+'?ref=v'+v,t/name)
                       for name,path in FILES.items()):
                print('No complete metadata for', v)
                continue
            out = t/'items-out.json'
            sp.run(['python3','-I',ROOT/'build-catalog.py',t,out],check=True)
            payload = json.loads(out.read_text())
            payload['version'] = v
            if len(payload['items']) < 1500:
                raise ValueError('incomplete catalog')
            from audit import audit
            report=audit(payload,t/'items.json',json.loads(dest.read_text()))
            print(json.dumps(report,ensure_ascii=False))
            if report['removed'] or report['missing_zh']:
                raise ValueError('物品减少或翻译缺失，请核对官方差异后再更新')
            with tempfile.NamedTemporaryFile('w',dir=dest.parent,delete=False) as f:
                json.dump(payload,f,ensure_ascii=False,separators=(',',':'))
                os.fchmod(f.fileno(),0o644)
            os.replace(f.name,dest)
            print('Installed catalog',v,'for',target)
            return
        print('Keeping catalog', current, 'until matching metadata is available')

if __name__ == '__main__':
    main()
