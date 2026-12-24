import importlib.util,sqlite3,tempfile,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('merge',Path(__file__).resolve().parents[1]/'ops/merge-places.py')
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
class Merge(unittest.TestCase):
 def test_merge(self):
  with tempfile.TemporaryDirectory() as tmp:
   new,old=[Path(tmp)/x for x in ('new','old')]
   for path in (new,old):
    with sqlite3.connect(path) as c:
     c.executescript('create table worlds(scope primary key,port,world);create table places(scope,owner,kind,label,point,updated,primary key(scope,owner,kind,label));')
   with sqlite3.connect(old) as c:
    c.executescript("insert into worlds values ('a',19132,'Test'),('b',1,'Other');insert into places values('a','Alex','back','','p',1),('b','Sam','home','','z',1);")
   for _ in range(2):mod.merge(new,old)
   with sqlite3.connect(new) as c:
    self.assertEqual(c.execute('select point from places').fetchall(),[('p',)])
    c.execute("update places set point='q'")
   with self.assertRaises(ValueError):mod.merge(new,old)
