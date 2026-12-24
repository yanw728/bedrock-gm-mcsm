#!/usr/bin/python3
import os,sys,json,base64,re,sqlite3,subprocess as sp,time,hashlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from worker import Problem,need,player,checkpoint
R=Path(os.environ.get('GM_DATA_DIR','/var/lib/bedrock-gm'))
os.umask(0o077)
db=sqlite3.connect(R/'places.sqlite3')
db.execute('''create table if not exists places(scope text, owner text, kind text, label text, point text, updated integer,primary key(scope,owner,kind,label))''')
db.execute('''create table if not exists worlds(scope text primary key,port integer,world text)''')
db.executescript("""
CREATE TABLE IF NOT EXISTS discoveries (
 id INTEGER PRIMARY KEY, scope TEXT NOT NULL, category TEXT NOT NULL,
 x INTEGER NOT NULL, z INTEGER NOT NULL, landing TEXT NOT NULL, point TEXT NOT NULL,
 UNIQUE(scope, category, x, z));
CREATE TABLE IF NOT EXISTS visits (
 discovery INTEGER NOT NULL, player TEXT NOT NULL, visited INTEGER NOT NULL,
 PRIMARY KEY(discovery,player));
""")
def worker(q):
 need(q['host']=='local','试用期间仅支持主服')
 cmd=['python3','-I',str(Path(__file__).with_name('worker.py'))]
 r=sp.run(cmd,input=json.dumps(q)+'\n',text=True,capture_output=True,timeout=80)
 need(r.returncode==0 and r.stdout.strip(),'地图服务连接失败，未确认操作结果')
 data=json.loads(r.stdout);need('data' in data,data.get('error','请求失败'))
 return data['data']
def process(q):
 need(q['host'] =='local','未知机器')
 base=dict(host=q['host'],instance=q['instance'])
 w=worker(dict(**base,op='meta'));scope=w['scope']
 base['scope']=scope
 op=q['op'];n=q.get('player','')
 if n:player(n)
 if op!='info':need(q.get('scope')==scope,'地图已更新，请重新打开面板')
 def call(action,**kw):return worker(dict(**base,op=action,player=n,**kw))
 def save(kind,label,p):
  checkpoint(p)
  with db:db.execute('insert or replace into places values(?,?,?,?,?,?)',(scope,'' if kind=='spot' else n,kind,label,json.dumps(p),int(time.time())))
 def get(kind,label):
  row=db.execute('select point from places where scope=? and owner=? and kind=? and label=?',(scope,'' if kind=='spot' else n,kind,label)).fetchone()
  need(row,'此玩家或地图还没有这条记录')
  return json.loads(row[0])
 def label():
  s=q['name'].strip()
  need(0<len(s)<=24 and s.isprintable(),'请输入 1 到 24 个字的名称')
  return s
 with db:db.execute('insert or ignore into worlds values(?,?,?)',(scope,w['port'],w['world']))
 result={}
 if op=='info':pass
 elif op in ('locate','supply','enchant'):
  player(n)
  result=call(op,params=q.get('params'))
 elif op=='family':result=call(op,params=q.get('params'))
 elif op=='scout':
  result=call('scout',key=q['key'])
  if isinstance(q['key'],str):
   loc=result['structure']
   checkpoint(result['point'])
   values=(scope,q['key'],loc['x'],loc['z'])
   with db:
    db.execute("""INSERT INTO discoveries(scope,category,x,z,landing,point)
      VALUES(?,?,?,?,?,?) ON CONFLICT(scope,category,x,z) DO UPDATE SET
      landing=excluded.landing,point=excluded.point""",values+(result['landing'],json.dumps(result['point'])))
   result['discovery']=db.execute('SELECT id FROM discoveries WHERE scope=? AND category=? AND x=? AND z=?',values).fetchone()[0]
 elif op=='delete':
  with db:db.execute('delete from places where scope=? and kind="spot" and label=?',(scope,label()))
 elif op=='manual':save('spot',label(),q['point'])
 else:
  player(n)
  if op in ('position','sethome','save'):
   p=call('position');result['position']=p
   if op=='sethome':save('home','',p)
   if op=='save':save('spot',label(),p)
  elif op in ('home','back','go','friend','point','visit'):
   args={}
   if op=='friend':
    need(player(q['friend'])!=n,'请选择另一名玩家')
    args['friend']=q['friend']
   elif op=='visit':
    row=db.execute('SELECT point FROM discoveries WHERE scope=? AND id=?',(scope,q['id'])).fetchone()
    need(row and json.loads(row[0])==q['point'],'落点已变化，请重新确认')
    args['point']=json.loads(row[0])
   elif op=='point':
    checkpoint(q['point']);args['point']=q['point']
   else:args['point']=get('spot' if op=='go' else op,label() if op=='go' else '')
   need(db.execute('pragma quick_check').fetchone()[0]=='ok','地点库异常')
   result=call('move',**args)
   save('back','',result['previous'])
   if op=='visit':
    with db:db.execute('INSERT OR REPLACE INTO visits VALUES(?,?,?)',(q['id'],n,int(time.time())))
   result['position']=result['point']
  else:raise Problem('未知操作')
 rows=db.execute('select kind,label,point from places where scope=? and owner in (?,?) order by updated desc',(scope,n,'')).fetchall()
 result['discoveries']=[dict(id=i,key=k,landing=l,point=json.loads(p),visited=bool(v))
  for i,k,l,p,v in db.execute("""SELECT d.id,category,landing,point,visited FROM discoveries d
  LEFT JOIN visits ON discovery=d.id AND player=? WHERE scope=? ORDER BY d.id DESC LIMIT 30""",(n,scope))]
 result.update(w);result['spots']=[]
 for k,l,p in rows:
  if k=='spot':result['spots'].append(dict(name=l,**json.loads(p)))
  else:result[k]=json.loads(p)
 return result
if __name__=='__main__':
 print('地点服务已就绪',flush=True)
 for line in sys.stdin:
  if line.strip()=='exit':break
  m=re.fullmatch(r'GM1 ([0-9a-f]{24}) ([a-zA-Z0-9+/=]{1,4096})',line.strip())
  if not m:continue
  try:r=dict(data=process(json.loads(base64.b64decode(m[2]))))
  except Problem as e:r=dict(error=str(e))
  except Exception as e:r=dict(error='地点服务未能确认操作：'+type(e).__name__)
  print('GMR '+m[1]+' '+base64.b64encode(json.dumps(r,ensure_ascii=False).encode()).decode()+' END',flush=True)
