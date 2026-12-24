"""Create a local archive. No service calls and no live configuration."""
import hashlib,json,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
dist.mkdir(exist_ok=True)
files={}
for name in ('web/guide.json','web/players.html','web/players.css','web/players.js','web/players-entry.js','web/players-items.json',
             'places/central.py','places/worker.py','places/backup.py','docs/INSTALL.md','config.example.json','LICENSE','NOTICE.md','ops/console.example','ops/backup.example'):
    files[name]=(root/name).read_bytes()
    if name.endswith('.py'):
        compile(files[name],name,'exec')
if len(json.loads(files['web/players-items.json'])['items'])<1500:
    raise ValueError('物品目录不完整')
from audit import audit
report=audit(json.loads(files['web/players-items.json']))
(dist/'catalog-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(report['items'],'项物品',report['kits'],'个礼包，缺少中文',len(report['missing_zh']))
def digest(data):
    return hashlib.sha256(data).hexdigest()
import re
from localize import english
files.update(english(files))
import argparse
parser=argparse.ArgumentParser()
parser.add_argument('--config',type=Path)
args=parser.parse_args()
if args.config:
    config=json.loads(args.config.read_text())
    for field in ['daemon','instance']:
        if not re.fullmatch('[a-f0-9]{32}',config[field]) or len(set(config[field]))==1:
            raise ValueError('Set real daemon and instance IDs')
    if not re.fullmatch(r'/[A-Za-z0-9_./-]+',config['game_dir']) or '..' in config['game_dir']:
        raise ValueError('Invalid game directory')
    for f in ['web/players.js','web/players-en.js','web/players-entry.js']:
        files[f]=files[f].replace(b'__DAEMON__',config['daemon'].encode()).replace(b'__INSTANCE__',config['instance'].encode()).replace(b'/srv/bedrock/data',config['game_dir'].encode())

for name in ('players.css','players-en.js'):
    files['web/players-en.html']=re.sub(re.escape(name.encode())+rb'\?v=[\w-]+',
        (name+'?v='+digest(files['web/'+name])[:16]).encode(),files['web/players-en.html'])
files['web/players-entry.js']=files['web/players-entry.js'].replace(b'new URL("players-en.html",',
    ('new URL("players-en.html?v='+digest(files['web/players-en.html'])[:16]+'",').encode())
for name in ('players.css','players.js'):
    files['web/players.html']=re.sub(re.escape(name.encode())+rb'\?v=[\w-]+',
        (name+'?v='+digest(files['web/'+name])[:16]).encode(),files['web/players.html'])
files['web/players-entry.js']=files['web/players-entry.js'].replace(b'new URL("players.html",',
    ('new URL("players.html?v='+digest(files['web/players.html'])[:16]+'",').encode())
files['SHA256SUMS']=''.join(f'{digest(data)}  {name}\n' for name,data in files.items()).encode()
with zipfile.ZipFile(dist/('bedrock-gm-local.zip' if args.config else 'bedrock-gm.zip'),'w',zipfile.ZIP_DEFLATED) as archive:
    for name,data in files.items():
        archive.writestr(name,data)
