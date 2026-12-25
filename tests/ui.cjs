const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const demo=process.argv.includes('--demo');
(async()=>{
const cache=path.join(require('os').homedir(),'Library/Caches/ms-playwright');
const shell=!demo&&fs.existsSync(cache)&&fs.readdirSync(cache).reverse()
 .map(dir=>path.join(cache,dir,'chrome-headless-shell-mac-arm64/chrome-headless-shell')).find(f=>fs.existsSync(f));
const browser=await chromium.launch({headless:!demo,executablePath:process.env.GM_CHROME||shell||undefined});
try{
 const preview=await browser.newPage();
 preview.setDefaultTimeout(3000);
 preview.on('pageerror',e=>console.log(e.message));
 await preview.goto(require('url').pathToFileURL(path.resolve('dist/GM演示.html')).href);
 await preview.click('#find-challenge');
 await preview.click('[data-challenge="trial_chambers"]');
 await preview.waitForSelector('#discoveries button');
 await preview.close();
 const p=await browser.newPage({viewport:{width:390,height:830}});
 const a='a'.repeat(32),b='b'.repeat(32),g='c'.repeat(32),ops=[];
 p.setDefaultTimeout(10000);
 p.on('pageerror',e=>console.log(e.message));
 await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.host!=='127.0.0.1:38543'||u.pathname!=='/guide.json'&&!/^\/players(?:-items)?\.(html|css|js|json)$/.test(u.pathname))return r.abort();
   const file=path.join(__dirname,'../web',u.pathname);
   if(u.pathname==='/players.js')return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8').replaceAll('__DAEMON__',a).replaceAll('__INSTANCE__',b)});
   return r.fulfill({path:file});
 });
 await p.route('**/api/**',async r=>{
  const u=new URL(r.request().url());
  let data={permission:10,token:'fixture'};
  if(u.pathname==='/api/instance')data={instanceUuid:b,status:3,config:{nickname:'19132 · 家庭世界',type:'minecraft/bedrock',cwd:'/srv/bedrock/data',basePort:19132}};
  if(u.pathname.includes('remote_service_instances'))data={data:[{instanceUuid:g,status:3,config:{nickname:'Bedrock GM Service',type:'universal'}}]};
  if(u.pathname.endsWith('stream_channel'))data={addr:u.host,prefix:'',password:'mock'};
  await r.fulfill({json:{status:200,data}});
 });
 await p.routeWebSocket('**/socket.io/**',ws=>{
  const reply=(key,data)=>ws.send('42'+JSON.stringify([key,{data}]));
  ws.onMessage(s=>{
   if(s==='40')return ws.send('40');
   if(!s.startsWith('42'))return;
   const [k,v]=JSON.parse(s.slice(2));
   if(k==='stream/auth')return reply(k,true);
   const cmd=v.data.command;
   if(cmd==='list')return reply('instance/stdout',{text:'There are 1/10 players online:\nMockPlayer\n'});
   if(!cmd.startsWith('GM1 '))return reply('instance/stdout',{text:'模拟环境不执行游戏指令'});
   const [,nonce,body]=cmd.split(' '),q=JSON.parse(Buffer.from(body,'base64'));
   ops.push(q);
   const data={scope:'main',port:19132,world:'DemoWorld',spots:[],point:{x:745,y:-23,z:1167,dim:'overworld'},landing:'interior'};
   if(q.op==='find')Object.assign(data,{structure:{x:745,z:1161,distance:"321"},discovery:1});
   if(q.op==='locate')data.location={dim:'overworld',x:12,z:34,distance:42};
   if(q.op==='family')data.receipt='模拟回执';
   if(ops.some(x=>x.op==='landing')){
     data.discovery=1;
     data.discoveries=[{id:1,key:'trial_chambers',point:data.point,landing:data.landing,visited:ops.some(x=>x.op==='visit')}];
   }
   reply('instance/stdout',{text:'GMR '+nonce+' '+Buffer.from(JSON.stringify({data})).toString('base64')+' END'});
  });
  setTimeout(()=>ws.send('0{}'),80);
 });
 await p.goto('http://127.0.0.1:38543/players.html#daemonId='+a+'&uuid='+b);
 await p.waitForSelector('#online');
 if(demo){
   await p.evaluate(()=>document.querySelector('h1').textContent='GM 演示 · 模拟数据');
   return await p.waitForEvent('close',{timeout:0});
 }
 await p.click('#find-challenge');
 assert.equal(await p.locator('[data-challenge]').count(),17);
 await p.getByRole('button',{name:'营地',exact:true}).click();
 assert.equal(await p.locator('[data-challenge]').count(),18);
 await p.getByRole('button',{name:'群系',exact:true}).click();
 assert.equal(await p.locator('[data-challenge]').count(),89);
 await p.fill('#hunt-query','樱花');
 await p.click('[data-challenge="cherry_grove"]');
 await p.waitForFunction(()=>document.querySelector('#loc-out').textContent.includes('X 12'));
 assert.equal(ops.at(-1).params.kind,'biome');
 await p.fill('#hunt-query','shipwreck');
 await p.click('[data-challenge="shipwreck"]');
 await p.waitForFunction(()=>document.querySelector('#loc-out').textContent.includes('沉船'));
 assert.equal(ops.at(-1).params.key,'shipwreck');
 assert(!ops.some(q=>['point','visit','scout'].includes(q.op)));
 await p.fill('#hunt-query','');
 await p.click('[data-page="family"]');
 p.once('dialog',d=>d.dismiss());
 await p.click('[data-family="night"]');
 assert(!ops.some(q=>q.op==='family'));
 p.once('dialog',d=>d.accept());
 await p.click('[data-family="water"]');
 await p.waitForFunction(()=>document.querySelector('#family-result').textContent.includes('模拟回执'));
 assert.equal(ops.at(-1).player,'MockPlayer');
 assert.equal(ops.at(-1).params.action,'water');
 await p.click('#find-challenge');
 await p.click('[data-challenge="trial_chambers"]');
 await p.waitForSelector('#tp-use');
 assert.equal(ops.at(-1).op,'find');
 assert.match(await p.innerText('#tp-location'),/Y 待检测.*321/);
 assert(!ops.some(q=>q.op==='landing'||q.op==='scout'));
 await p.click('#tp-use');
 await p.waitForFunction(()=>document.querySelector('#tp-location').textContent.includes('Y -23'));
 assert.equal(ops.at(-1).op,'landing');
 p.once('dialog',d=>d.dismiss());
 await p.click('#tp-use');
 assert(!ops.some(q=>['point','visit'].includes(q.op)));
 p.once('dialog',d=>d.accept());
 await p.click('#discoveries button');
 await p.click('#tp-use');
 await p.waitForFunction(()=>document.querySelector('#discoveries').textContent.includes('已传送'));
 assert.equal(ops.at(-1).id,1);
 await p.click('[data-page="home"]');
 await p.click('#tp-details summary');
 await p.fill('#tp-x','745');await p.fill('#tp-z','1161');
 await p.click('#tp-go');await p.waitForFunction(()=>document.querySelector('#tp-y').value==='-23');
 assert.deepEqual(ops.at(-1).key,{x:745,z:1161});
 console.log('PASS 主服页面模拟：自动读取负高度、取消不传送、留空高度时先查落点');
}finally{await browser.close()}
})();
