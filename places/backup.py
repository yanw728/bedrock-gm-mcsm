import sqlite3,datetime,os
from pathlib import Path
os.umask(0o077)
root=Path(os.environ.get('GM_DATA_DIR','/var/lib/bedrock-gm'))
dest=root/'backups'
dest.mkdir(mode=0o700,exist_ok=True)
snap=dest/(datetime.date.today().isoformat()+'.sqlite3')
source=sqlite3.connect((root/'places.sqlite3').resolve().as_uri()+'?mode=ro',uri=True)
tmp=snap.with_suffix('.partial')
db=sqlite3.connect(tmp)
source.backup(db)
assert db.execute('PRAGMA integrity_check').fetchone()==('ok',)
db.close();tmp.replace(snap)
for old in sorted(dest.glob('????-??-??.sqlite3'))[:-14]:old.unlink()
