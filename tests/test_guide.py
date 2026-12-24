import sys,unittest,json,re
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'places'))
from worker import guide,prepare,Problem,items

class Guide(unittest.TestCase):
    def test_locations(self):
        for kind,total,stable in [('structure',35,17),('biome',89,87)]:
            self.assertEqual(len(guide[kind]),total)
            self.assertEqual(sum(v[2] for v in guide[kind].values()),stable)
            for key in guide[kind]:
                cmd=prepare('locate','Alex',dict(kind=kind,key=key))
                self.assertEqual(cmd,f'execute at "Alex" run locate {kind} minecraft:{key}')
        self.assertTrue(prepare('locate','Alex',dict(kind='structure',key='village',fresh=True)).endswith(' true'))
        for key in ('example:board','#example:quest'):
            self.assertEqual(prepare('locate','Alex',dict(kind='poi',key=key)),f'execute at "Alex" run locate poi {key}')
    def test_variants(self):
        self.assertEqual(len(guide['enchant']),42)
        for key,(_,level,_) in guide['enchant'].items():
            self.assertEqual(prepare('enchant','Alex',dict(key=key,level=level)),f'enchant "Alex" {key} {level}')
            with self.assertRaises(Problem):prepare('enchant','Alex',dict(key=key,level=level+1))
        for key in ('potion','splash_potion','lingering_potion'):
            for data in range(47):
                self.assertEqual(prepare('supply','Alex',dict(key=key,amount=1,variant=str(data))),f'give "Alex" minecraft:{key} 1 {data}')
    def test_rejection(self):
        for op,args in [('locate',dict(kind='biome',key='plains',fresh=True)),
                        ('locate',dict(kind='poi',key='a:b\nstop')),
                        ('locate',dict(kind='structure',key='unknown')),
                        ('enchant',dict(key='fortune',level=True)),
                        ('supply',dict(key='diamond',amount=65)),
                        ('supply',dict(key='diamond',amount=1,variant='21')),
                        ('supply',dict(key='potion',amount=1,variant='47')),
                        ('supply',dict(key='a\nkill',amount=1,custom=True))]:
            with self.assertRaises(Problem): prepare(op,'Alex',args)
        with self.assertRaises(Problem):prepare('supply','@a',dict(key='diamond',amount=1))
    def test_assets(self):
        data=json.loads((root/'web/players-items.json').read_text())['items']
        self.assertEqual(len(items),len(data))
        self.assertTrue(all(re.search('[一-鿿]',r[1]) for r in data))
        cats={i:c for i,_,_,c in data}
        self.assertEqual(cats['bowl'],'生活用品')
        self.assertEqual(cats['spyglass'],'探险工具')
        self.assertEqual(cats['totem_of_undying'],'特殊装备')
