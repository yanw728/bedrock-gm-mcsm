"""Run in place with both GM processes stopped. Never export player rows."""
import sqlite3,sys
from pathlib import Path

def merge(new,old,port=19132):
    with sqlite3.connect(Path(new).resolve().as_uri()+'?mode=rw',uri=True) as db:
        db.execute('ATTACH DATABASE ? AS legacy',(Path(old).resolve().as_uri()+'?mode=ro',))
        for schema in ('main','legacy'):
            if db.execute(f'pragma {schema}.integrity_check').fetchone()!=('ok',):
                raise ValueError('integrity check failed')
        db.execute('BEGIN IMMEDIATE')
        db.execute('INSERT OR IGNORE INTO main.worlds SELECT * FROM legacy.worlds WHERE port=?',(port,))
        db.execute('INSERT OR IGNORE INTO main.places SELECT p.* FROM legacy.places p JOIN legacy.worlds w USING(scope) WHERE port=?',(port,))
        count=db.execute('SELECT changes()').fetchone()[0]
        missing=db.execute('SELECT p.scope,p.owner,p.kind,p.label,p.point FROM legacy.places p JOIN legacy.worlds w USING(scope) WHERE port=? EXCEPT SELECT scope,owner,kind,label,point FROM main.places',(port,)).fetchone()
        if missing:raise ValueError('Conflicting saved places. No changes committed.')
        print('Imported',count,'verified all target places')
if __name__=='__main__': merge(*sys.argv[1:])
