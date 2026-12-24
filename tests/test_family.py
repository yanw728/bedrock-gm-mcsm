import re, sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'places'))
from worker import Game, family, Problem

class Console:
    def __init__(self,*lines):
        self.lines=iter(lines)
        self.commands=[]
    def ask(self,cmd,pattern,*args):
        self.commands.append(cmd)
        m=re.search(pattern,next(self.lines),re.I)
        if not m:raise Problem('未确认')
        return m
    def load(self,*args): pass
    def inspect(self,*args):return True

class Family(unittest.TestCase):
    def test_rescue(self):
        g=Console('Gave Night Vision * 1 to Alex Name for 180 seconds')
        family(g,'Alex Name',dict(action='night'))
        self.assertEqual(g.commands,['effect "Alex Name" night_vision 180'])
        with self.assertRaises(Problem):
            family(Console('Gave Night Vision to Alex2'),'Alex',dict(action='night'))
    def test_rule_readback(self):
        for value in ('true','false'):
            g=Console('Game rule pvp has been updated','pvp = '+value)
            if value=='true':
                with self.assertRaises(Problem):family(g,'',dict(action='pvp-off'))
            else:self.assertIn('关闭',family(g,'',dict(action='pvp-off'))['receipt'])
            self.assertEqual(g.commands,['gamerule pvp false','gamerule pvp'])
    def test_spawn(self):
        g=Console('Set world spawn point to (1, 65, -2)')
        family(g,'',dict(action='world-spawn',point=dict(dim='overworld',x=1,y=65,z=-2)))
        self.assertEqual(g.commands,['setworldspawn 1 65 -2'])
    def test_reject(self):
        g=Console()
        for args in [dict(action='allow-off'),dict(action='allow-add',name='A\nstop'),dict(action='stop'),dict(action='say',message='hi\nstop'),dict(action='say',message='@a'),
                     dict(action='spawn',point=dict(dim='nether',x=0,y=10,z=0)),
                     dict(action='world-spawn',point=dict(dim='overworld',x=False,y=70,z=0))]:
            with self.assertRaises(Problem):family(g,'Alex',args)
        with self.assertRaises(Problem):family(g,'Alex"\nstop',dict(action='fire'))
        self.assertFalse(g.commands)
    def test_land(self):
        for key in ['mansion','temple','stronghold','mineshaft','trail_ruins']:
            g=Console('The nearest minecraft:'+key+' is at block [100, (y?), -50] (250 blocks away)')
            self.assertEqual(Game.locate(g,key,'Alex')['z'],-50)
        for key in ['shipwreck','fortress','end_city','village\nstop']:
            with self.assertRaises(Problem):Game.locate(Console(),key,'Alex')
