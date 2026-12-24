import os, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'places'))
tmp=tempfile.TemporaryDirectory()
os.environ['GM_DATA_DIR']=tmp.name
import central as c

point=dict(dim='overworld',x=745,y=-23,z=1167)

def fake(q):
    if q['op']=='meta':
        return dict(scope=q['instance'],port=19132,world='Test')
    if q['op']=='scout':
        return dict(structure=dict(x=745,z=1161),point=point,landing='interior')
    if q['op']=='move':
        if q['player']=='Failed':raise c.Problem('unsafe')
        return dict(previous=dict(point,x=1),point=q['point'])
    raise AssertionError(q)

class Places(unittest.TestCase):
    @patch.object(c,'worker',fake)
    def test_journey(self):
        def run(op,player='Test',scope='A',**kw):
            return c.process(dict(host='local',instance=scope,scope=scope,player=player,op=op,**kw))
        for _ in range(2):
            found=run('scout',key='trial_chambers')
        self.assertEqual(len(found['discoveries']),1)
        self.assertFalse(found['discoveries'][0]['visited'])
        args=dict(point=point,id=found['discovery'])
        with self.assertRaises(c.Problem):run('visit',scope='B',**args)
        with self.assertRaises(c.Problem):run('visit',player='Failed',**args)
        with self.assertRaises(c.Problem):run('visit',id=args['id'],point=dict(point,y=55))
        self.assertFalse(run('info',player='Failed')['discoveries'][0]['visited'])
        self.assertTrue(run('visit',**args)['discoveries'][0]['visited'])
        self.assertFalse(run('info',player='Other')['discoveries'][0]['visited'])
        self.assertEqual(run('info')['back']['x'],1)
        self.assertFalse(run('info',scope='B')['discoveries'])
    def test_other_host(self):
        with self.assertRaises(c.Problem):c.process(dict(host='remote'))
