import sys, json, re, subprocess as sp, os, time, stat, select, uuid, hashlib, math, struct
from pathlib import Path
class Problem(Exception):pass
def need(ok,msg):
 if not ok:raise Problem(msg)
dims=['overworld','nether','the_end']
safe=set('stone dirt grass_block packed_ice blue_ice cobblestone sandstone sand red_sand gravel granite andesite diorite deepslate tuff moss_block snow_block netherrack end_stone bricks stone_bricks terracotta calcite basalt planks smooth_stone blackstone'.split())
chamber={'tuff_bricks','polished_tuff','chiseled_tuff','chiseled_tuff_bricks'}
chamber.update(a+b+c for a in ('','waxed_') for b in ('','exposed_','weathered_','oxidized_') for c in ('copper','cut_copper','copper_block'))
city={'sculk','gray_wool','grey_wool','cyan_wool','deepslate_bricks','cracked_deepslate_bricks','deepslate_tiles','cracked_deepslate_tiles','polished_deepslate','chiseled_deepslate','cobbled_deepslate'}
safe.update(chamber|city)
def solid(b):
 return b in safe or b.endswith(('_planks','_concrete','_terracotta','_stone_bricks','_wool','_ore','_bricks','_log','_sandstone'))
def checkpoint(p):
 need(isinstance(p,dict) and p.get('dim') in dims,'维度无效')
 x,y,z=[p.get(k) for k in 'xyz']
 need(all(type(k)==int for k in (x,y,z)) and abs(x)<29999984 and abs(z)<29999984,'坐标无效')
 lo,hi=[(-63,318),(1,126),(1,254)][dims.index(p['dim'])]
 need(lo<=y<=hi,'该高度不适合站立')
 return p['dim'],x,y,z
def marker(root,instance):
 props=dict(l.split('=',1) for l in (root/'server.properties').read_text().splitlines() if '=' in l and not l.startswith('#'))
 name=props['level-name'].strip()
 need(name and name not in ('.','..') and '/' not in name,'地图名称无效')
 world=root/'worlds'/name
 need(world.resolve().parent==(root/'worlds').resolve() and (world/'db').is_dir(),'世界没有加载')
 b=(world/'level.dat').read_bytes()
 sig=b'\x04\x0a\x00RandomSeed'
 seed=b.split(sig,1)[1][:8].hex() if sig in b else ''
 birth=sp.check_output(['stat','-c','%w',world/'db'],text=True).strip()
 need(birth!='-','无法核实地图身份')
 return dict(world=name,scope=hashlib.sha256(json.dumps([instance,name,birth,seed]).encode()).hexdigest(),port=int(props['server-port']))
def player(s):
 need(isinstance(s,str) and re.fullmatch(r'[\w. -]{1,32}',s) and s.strip()==s,'请选择在线玩家')
 return s
web=Path(__file__).resolve().parents[1]/'web'
guide=json.loads((web/'guide.json').read_text())
items={r[0] for r in json.loads((web/'players-items.json').read_text())['items']}
def prepare(op,n,args):
 player(n)
 need(isinstance(args,dict),'参数无效')
 key=args.get('key')
 if op=='locate' and args.get('kind')=='poi':
  need(isinstance(key,str) and re.fullmatch(r'#?[a-z0-9_]{1,32}:[a-z0-9_./-]{1,64}',key) and args.get('fresh',False) is False,'请输入已注册的兴趣点类型或标签')
  return f'execute at "{n}" run locate poi {key}'
 need(isinstance(key,str) and re.fullmatch('[a-z0-9_]+',key),'标识无效')
 if op=='locate':
  kind=args.get('kind');fresh=args.get('fresh',False)
  need(kind in ('structure','biome') and key in guide[kind],'未知地点')
  need(type(fresh)==bool and (kind=='structure' or not fresh),'仅建筑可限定新区块')
  return f'execute at "{n}" run locate {kind} minecraft:{key}'+(' true' if fresh else '')
 if op=='enchant':
  level=args.get('level')
  need(key in guide['enchant'] and type(level)==int and 1<=level<=guide['enchant'][key][1],'附魔或等级无效')
  return f'enchant "{n}" {key} {level}'
 amount=args.get('amount');variant=args.get('variant')
 custom=args.get('custom',False)
 need(type(custom)==bool and (key in items or (custom and 2<=len(key)<=48 and variant is None)),'未知物品')
 need(op=='supply' and type(amount)==int and 1<=amount<=64,'物品或数量无效')
 suffix=''
 if variant is not None:
  need(key in ('potion','splash_potion','lingering_potion') and isinstance(variant,str) and variant in guide['potion'],'药水类型无效')
  suffix=' '+str(guide['potion'][variant][0])
 return f'give "{n}" minecraft:{key} {amount}'+suffix

LAND=frozenset(['trial_chambers','village','pillager_outpost','ancient_city','mansion','temple','mineshaft','stronghold','trail_ruins'])
class Game:
 def __init__(self,port):
  self.port=port;self.buf='';self.areas=[];self.started=time.monotonic()
  need(port==19132,'Unsupported port')
  self.unit='minecraft-bedrock'
  need(sp.call(['systemctl','is-active','--quiet',self.unit])==0,'此服未运行')
  if port==19132:
   self.p=sp.Popen(['sudo','-n','/usr/local/libexec/bedrock-gm-console'],stdin=sp.PIPE,stdout=sp.PIPE,stderr=sp.STDOUT)
   self.fd=self.p.stdin.fileno()
   time.sleep(.55)
 def ask(self,c,pattern,timeout=3):
  os.write(self.fd,(c+'\n').encode())
  end=time.monotonic()+timeout;out=''
  while time.monotonic()<end:
   if not select.select([self.p.stdout],[],[],max(.01,end-time.monotonic()))[0]:break
   b=os.read(self.p.stdout.fileno(),32768)
   need(b,'控制台断开')
   out=(out+b.decode(errors='replace').replace('\r',''))[-32000:]
   out=re.sub(r'\x1b\[[0-9;]*m|§.', '',out)
   match=re.search(pattern,out,re.I|re.S)
   if match:return match
   if re.search('No targets matched|No entity was found|No target matched',out,re.I):raise Problem('玩家不在线，或目标已改变')
   if re.search('Syntax error|Unknown command|commands.generic.permission',out,re.I):raise Problem('此服不支持该命令或未开启权限')
  raise Problem('未能确认游戏回执，请先核实游戏内状态')
 def unload(self):
  for dim,area in self.areas:
   try:self.ask(f'execute in {dim} run tickingarea remove {area}',r'Removed ticking area|No ticking area|does not exist|not found',3)
   except Exception:pass
  self.areas.clear()
 def close(self):
  self.unload()
  self.p.stdin.close()
  try:self.p.wait(timeout=2)
  except sp.TimeoutExpired:self.p.terminate()
 def position(self,n):
  n=player(n)
  m=self.ask(f'querytarget "{n}"',r'(\[\s*\{[^\[\]]*?"position"[^\[\]]*?\}\s*\])')
  data=json.loads(m[1]);need(len(data)==1,'未能唯一确定玩家')
  dim=data[0].get('dimension')
  if str(dim) in ('0','1','2'):dim=dims[int(dim)]
  dim=str(dim).replace('minecraft:','')
  need(dim in dims,'未识别玩家所在维度')
  # Querytarget may report eye height. Resolve the actual foot block at the player.
  m=self.ask(f'execute at "{n}" run testforblock ~ ~ ~ air',r'(?:found the block at |The block at )(-?\d+),\s*(-?\d+),\s*(-?\d+)(?:\.| is )')
  x,y,z=map(int,m.groups())
  v=data[0]['position']
  need(abs(x-math.floor(v['x']))<=1 and abs(z-math.floor(v['z']))<=1 and abs(y-v['y'])<4,'请站稳后重试')
  if self.block(dim,x,y,z)=='snow' and solid(self.block(dim,x,y-1,z)):y+=1
  return dict(dim=dim,x=x,y=y,z=z)
 def load(self,d,x,z):
  area='gmpos'+uuid.uuid4().hex[:10]
  self.unload()
  self.areas.append((d,area))
  ret=self.ask(f'execute in {d} run tickingarea add circle {x} 64 {z} 3 {area} true',r'Added ticking area|too many ticking|maximum number|already exists|cannot add',6)
  need(ret[0].lower().startswith('added'),'临时加载名额不足')
  time.sleep(1.3)
 def block(self,d,x,y,z):
  for i in range(12):
   m=self.ask(f'execute in {d} run testforblock {x} {y} {z} air',r'Successfully found the block at '+str(x)+r',\s*'+str(y)+r',\s*'+str(z)+r'\.|The block at '+str(x)+r',\s*'+str(y)+r',\s*'+str(z)+r' is ([^\n]+?) \(expected:|Cannot test for block outside')
   if not m[0].lower().startswith('cannot'):return (m[1] or 'air').strip().lower().replace(' ','_')
   time.sleep(.5)
  raise Problem('该区域暂时无法读取，未传送')
 def support(self,d,x,y,z):
  b=self.block(d,x,y,z)
  return solid(b) or (b=='snow' and solid(self.block(d,x,y-1,z)))
 def inspect(self,p,wide=False):
  d,x,y,z=checkpoint(p)
  if not self.support(d,x,y-1,z) or self.block(d,x,y,z)!='air' or self.block(d,x,y+1,z)!='air':return False
  for dx,dz in [(1,0),(-1,0),(0,1),(0,-1)]:
   if wide and not self.support(d,x+dx,y-1,z+dz):return False
   for h in [y,y+1]:
    b=self.block(d,x+dx,h,z+dz)
    if b not in ('air','snow','short_grass','tall_grass') and (wide or not solid(b)):return False
  return True
 def destination(self,key,x,z):
  if key in ('trial_chambers','ancient_city'):
   self.load('overworld',x,z)
   time.sleep(1.8)
   # Heights are only a search window. Accept only measured structure floors.
   top,bottom=(-7,-46) if key=='trial_chambers' else (-39,-56)
   offsets=[(0,0),(0,6),(0,-6),(6,0),(-6,0),(3,3),(-3,-3),(9,9),(-9,9)]
   if key=='ancient_city':offsets=[(0,0),(-5,0),(-6,0),(-5,4),(-6,-4),(3,0),(4,0),(3,3),(3,-3),(4,4),(4,-4),(-3,0),(-3,3),(-3,-3)]+offsets[1:]
   for dx,dz in offsets:
    if time.monotonic()-self.started>35:break
    a,b=x+dx,z+dz
    run=0
    for h in range(top,bottom-1,-1):
     block=self.block('overworld',a,h,b)
     if block=='air':
      run+=1
      continue
     floor=(block in chamber if key=='trial_chambers' else block in city)
     if floor and run>=3:
      p=dict(dim='overworld',x=a,y=h+1,z=b)
      if self.inspect(p,True) and self.corners(p):return p,'interior'
     run=0
  return self.surface(x,z),'surface'
 def corners(self,p):
  d,x,y,z=checkpoint(p)
  for dx,dz in [(-1,-1),(-1,1),(1,-1),(1,1)]:
   if not self.support(d,x+dx,y-1,z+dz):return False
   for h in [y,y+1]:
    b=self.block(d,x+dx,h,z+dz)
    if b!='air' and not solid(b):return False
  return True
 def surface(self,x,z):
  for dx,dz in [(0,0),(96,0),(-96,0),(0,96),(0,-96)]:
   result=self.search(x+dx,z+dz,dx==dz==0)
   if result:return result
  raise Problem('附近没有确认到开阔的实心落点，保留定位结果，不传送')
 def search(self,x,z,near):
  self.load('overworld',x,z)
  candidates=([(0,0),(12,0),(-12,0),(0,12),(0,-12),(24,16),(-24,-16)] if near else [(0,0),(22,0),(-22,0),(0,22),(0,-22)])
  extended=False
  for dx,dz in candidates:
   need(time.monotonic()-self.started<63,'本次搜索用时较长，未传送，请换一个地点')
   a,b=x+dx,z+dz
   if self.block('overworld',a,62,b) in ('water','lava'):continue
   lo,hi=58,319
   while lo+1<hi:
    mid=(lo+hi)//2
    if self.block('overworld',a,mid,b)=='air':hi=mid
    else:lo=mid
   p=dict(dim='overworld',x=a,y=hi,z=b)
   if hi<=318 and self.inspect(p,True) and all(self.block('overworld',a,j,b)=='air' for j in range(hi+2,min(hi+9,320))):return p
   if not extended and self.support('overworld',a,hi-1,b):
    extended=True
    candidates.extend([(dx+4,dz),(dx-4,dz),(dx,dz+4),(dx,dz-4),(dx+6,dz+6),(dx-6,dz-6)])
  return None
 def guided(self,op,n,args):
  cmd=prepare(op,n,args)
  if op=='locate':
   dim=self.position(n)['dim']
   if args['kind']=='poi':
    pattern=r'nearest [^\r\n]+? is at (-?\d+) (-?\d+) (-?\d+) \(([\d,.]+) blocks? away\)|could not find'
   else:
    need(dim in guide[args['kind']][args['key']][1].split(' / '),'请在此地点所属维度查询')
    pattern=r'nearest (?:minecraft:)?'+args['key']+r' is at block\s*\[?(-?\d+),\s*(\(y\?\)|-?\d+|~),\s*(-?\d+)\]?\s*\(([\d,.]+) blocks? away\)|could not find|no valid structure'
   match=self.ask(cmd,pattern,15)
   need(match[1],'当前范围未找到目标')
   need(self.position(n)['dim']==dim,'玩家维度改变，请重查')
   return dict(location=dict(dim=dim,x=int(match[1]),y=int(match[2]) if match[2].lstrip('-').isdigit() else None,z=int(match[3]),distance=match[4]))
  success=(r'Enchanting succeeded for ' if op=='enchant' else r'Gave [^\r\n]+ \* '+str(args['amount'])+' to ')+re.escape(n)+r'(?=\r?\n|$)'
  m=self.ask(cmd,success+r"|can't be combined|can't be added|doesn't hold|does not support level|no such item|Could not give",6)
  need(re.fullmatch(success,m[0],re.I),'游戏拒绝操作，请核对主手物品、附魔冲突或物品类型')
  return dict(confirmed=True)
 def locate(self,key,n):
  need(key in LAND,'地点不支持')
  start='at "'+player(n)+'" in overworld' if n else 'in overworld positioned 0 64 0'
  m=self.ask('execute '+start+' run locate structure minecraft:'+key,r'nearest (?:minecraft:)?'+key+r' is at block\s*\[?(-?\d+),\s*(\(y\?\)|-?\d+|~),\s*(-?\d+)\]?\s*\(([\d,.]+) blocks? away\)|could not find|no valid structure|not found',12)
  need(m[1],'没有找到该建筑')
  return dict(x=int(m[1]),y=int(m[2]) if m[2].lstrip('-').isdigit() else None,z=int(m[3]),distance=m[4])
 def move(self,n,p):
  d,x,y,z=checkpoint(p);n=player(n)
  need(self.inspect(p),'落点没有实心地面、空间不足或旁边有危险方块，未传送')
  cmd=f'execute in {d} unless block {x} {y-1} {z} air if block {x} {y} {z} air if block {x} {y+1} {z} air run tp "{n}" {x+.5} {y} {z+.5} true'
  m=self.ask(cmd,r'Teleported [^\n]+|Failed to execute|Unable to teleport|Could not teleport|conditional check failed',5)
  need(m[0].lower().startswith('teleported'),'落点发生变化，传送未确认')
  return True
# Fixed actions only. The browser supplies IDs, never command strings.
rules={'coords':'showcoordinates','pvp':'pvp','grief':'mobgriefing','keep':'keepinventory'}
def family(game,n,args):
 need(isinstance(args,dict),'缺少家庭操作参数')
 action=args.get('action')
 need(isinstance(action,str),'操作无效')
 if action=='allow-list':
  # Read names only. Do not send account identifiers or raw console output.
  path=Path(json.loads(Path('/etc/bedrock-gm.json').read_text())['game_dir'])/'allowlist.json'
  rows=json.loads(path.read_text())
  need(isinstance(rows,list),'无法读取白名单')
  names=[player(row['name']) for row in rows]
  return {'receipt':', '.join(names) or '∅'}
 if action=='allow-on':
  game.ask('allowlist on',r'(?:allow-?list|white-?list)(?: is)? (?:now )?(?:turned on|enabled|on)\b')
  return {'receipt':'已收到游戏确认'}
 if action in ('allow-add','allow-remove'):
  name=player(args.get('name'))
  verb='add' if action=='allow-add' else 'remove'
  response='added to' if verb=='add' else 'removed from'
  game.ask(f'allowlist {verb} "{name}"',r'(?:Player|'+re.escape(name)+r') (?:was )?'+response+r' (?:the )?(?:allow-?list|white-?list)')
  return {'receipt':'已收到游戏确认'}
 if action=='kick':
  name=player(n)
  game.ask(f'kick "{name}"',r'Kicked "?'+re.escape(name)+r'"?(?=\s|[.,!]|$)')
  return {'receipt':'已收到游戏确认'}
 if action in rules or action in ('coords-on','pvp-off','grief-off'):
  rule=rules[action.split('-')[0]]
  if '-' in action:
   value='true' if action=='coords-on' else 'false'
   game.ask('gamerule '+rule+' '+value,r'Game rule '+rule+r' has been updated|'+rule+r' (?:=|is now) '+value)
  m=game.ask('gamerule '+rule,rule+r'\s*(?:=|:|is(?: currently set to)?)\s*(true|false)\b')
  if '-' in action:need(m[1].lower()==value,'规则读回不一致，请刷新')
  return {'receipt':rule+' · '+('开启' if m[1].lower()=='true' else '关闭')}
 if action=='say':
  message=args.get('message')
  need(isinstance(message,str) and re.fullmatch(r'[\w ，。！？、,.!?:：-]{1,40}',message) and message.strip(),'请填写简短提醒')
  game.ask('say '+message,r'\[Server\]\s*'+re.escape(message))
  return {'receipt':'已广播 · '+message}
 world={
  'daylock-on':('daylock true',r'Day-Night cycle (?:is )?(?:locked|disabled|stopped)'),
  'daylock-off':('daylock false',r'Day-Night cycle (?:is )?(?:unlocked|enabled|running)'),
  'time':('time query daytime',r'(?:Daytime|The time is|Time)\s*[:= ]\s*\d+'),
  'weather':('weather query',r'(?:current weather|weather is)[: ]+(?:clear|rain\w*|thunder\w*)'),
  'thunder':('weather thunder',r'Changing to (?:rain and )?thunder\w*'),
 }
 for level in ('peaceful','easy','normal'):
  world[level]=('difficulty '+level,'Set game difficulty to '+level)
 if action in world:
  return {'receipt':game.ask(*world[action])[0]}
 if action!='world-spawn':
  n=player(n)
  target='"'+n+'"'
  who=re.escape(n)+r'(?=\s|[.,!]|$)'
 effects={'night':'night_vision','fire':'fire_resistance','water':'water_breathing'}
 if action in effects:
  effect=effects[action]
  game.ask('effect '+target+' '+effect+' 180',r'Gave [^\n]*'+effect.replace('_','[ _]?')+r'[^\n]* to '+who)
 elif action=='clear':
  game.ask('effect '+target+' clear',r'Took all effects from '+who)
 elif action in ('spectator','survival'):
  game.ask('gamemode '+action+' '+target,'Set '+who+r"[^\n]*game mode to "+action)
 elif action=='clear-spawn':
  game.ask('clearspawnpoint '+target,r'(?:Cleared|Reset) [^\n]*spawn point (?:of|for) '+who)
 elif action in ('spawn','world-spawn','here'):
  p=game.position(n) if action=='here' else args.get('point')
  d,x,y,z=checkpoint(p)
  need(d=='overworld','仅允许主世界重生点')
  game.load(d,x,z)
  need(game.inspect(p,True),'重生点不适合站立，已取消')
  pos=f'{x} {y} {z}'
  coords=fr'{x},?\s+{y},?\s+{z}\b'
  if action=='world-spawn':
   game.ask('setworldspawn '+pos,r'Set (?:the )?world spawn point to \(?'+coords)
  else:
   game.ask('spawnpoint '+target+' '+pos,'Set '+re.escape(n)+r".?s? spawn point to \(?"+coords)
 else:raise Problem('未知家庭操作')
 return {'receipt':'已收到游戏确认'}

def run(q):
 ident=q['instance']
 need(re.fullmatch('[a-f0-9]{32}',ident),'实例标识无效')
 site=json.loads(Path('/etc/bedrock-gm.json').read_text())
 need(ident==site['instance'] and os.uname().nodename==site['hostname'],'Host or instance mismatch')
 cfg=json.loads((Path(site['instance_config'])/(ident+'.json')).read_text())
 need(cfg['type']=='minecraft/bedrock' and int(cfg.get('basePort',0))==19132,'仅支持基岩服')
 root=Path(cfg['cwd'])

 need(str(root)==site['game_dir'] and root.is_absolute(),'Game directory mismatch')
 port=19132
 w=marker(root,ident)
 need(w['port']==port,'配置端口不匹配')
 op=q['op']
 if op=='meta':return w
 need(q.get('scope')==w['scope'],'地图已更换，请刷新后重试')
 g=Game(port)
 try:
  n=q.get('player')
  if op=='family':return family(g,n,q.get('params'))
  if op in ('locate','supply','enchant'):return g.guided(op,n,q['params'])
  if op=='position':return g.position(n)
  if op=='find':return dict(structure=g.locate(q['key'],n))
  if op=='dimension':return dict(dim=g.position(n)['dim'])
  if op=='scout':
   key=q['key']
   if isinstance(key,dict):
    x,z=key.get('x'),key.get('z')
    need(type(x)==int and type(z)==int and max(abs(x),abs(z))<29999800,'请检查水平坐标')
    loc=dict(x=x,z=z)
    key=q.get('category','ground')
    need(key=='ground' or key in LAND,'地点不支持')
   else:raise Problem('请重新查找')
   p,kind=g.destination(key,loc['x'],loc['z'])
   return dict(point=p,structure=loc,landing=kind)
  if op=='check':
   p=q['point'];d,x,y,z=checkpoint(p);g.load(d,x,z)
   return {'safe':g.inspect(p,True) and (p['y']>=0 or g.corners(p))}
  need(op=='move','操作无效')
  if q.get('friend'):
   friend=player(q['friend'])
   p=g.position(friend)
  else:
   p=q['point'];d,x,y,z=checkpoint(p);g.load(d,x,z)
  need(g.inspect(p),'没有确认到安全站位，未传送')
  if p['dim']=='overworld' and p['y']<0 and op=='move' and not q.get('friend') and g.block(p['dim'],p['x'],p['y']-1,p['z']) in (chamber|city):
   need(g.inspect(p,True) and g.corners(p),'附近地形有变化，请重新查找落点')
  prior=g.position(n)
  need(g.inspect(prior),'请先在稳固地面站好，确保可以原路返回')
  need(marker(root,ident)==w,'地图已变更')
  g.move(n,p)
  return dict(previous=prior,point=p)
 finally:g.close()
if __name__=='__main__':
 try: print(json.dumps(dict(data=run(json.loads(sys.stdin.readline(8192)))),ensure_ascii=False))
 except Problem as e:print(json.dumps(dict(error=str(e)),ensure_ascii=False))
 except Exception as e:print(json.dumps(dict(error='读取世界失败 '+type(e).__name__)))
