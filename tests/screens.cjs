const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
(async()=>{
 const cache=path.join(require('node:os').homedir(),'Library/Caches/ms-playwright');
 const exe=process.env.GM_CHROME||(fs.existsSync(cache)&&fs.readdirSync(cache).reverse().map(x=>path.join(cache,x,'chrome-headless-shell-mac-arm64/chrome-headless-shell')).find(fs.existsSync))||undefined;
 const browser=await chromium.launch({executablePath:exe});
 try{
  fs.mkdirSync('dist/screens',{recursive:true});
  const p=await browser.newPage({viewport:{width:960,height:960}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(require('node:url').pathToFileURL(path.resolve('dist/demo.html')).href);
  for(const lang of ['en','zh']){
    await p.waitForSelector('#online');
    assert.equal(await p.locator('html').getAttribute('lang'),lang==='en'?'en':'zh-Hans');
    await p.evaluate(()=>document.fonts.ready);
    await p.screenshot({path:'dist/screens/'+lang+'-home.png'});
    await p.click('#find-challenge');
    assert.equal(await p.locator('[data-challenge]').count(),17);
    for(const width of [390,960]){
      await p.setViewportSize({width,height:844});
      assert(await p.locator('#tp-choices').evaluate(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1 && [...el.children].every(b=>b.offsetHeight>=44)));
    }
    await p.setViewportSize({width:960,height:960});
    await p.evaluate(()=>window.scrollTo(0,document.querySelector('#tp-explore').getBoundingClientRect().top+window.scrollY-80));
    await p.screenshot({path:'dist/screens/'+lang+'-explore.png'});
    await p.click('[data-page="kits"]');
    await p.waitForSelector('#quick-grid button');
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.screenshot({path:'dist/screens/'+lang+'-gear.png'});
    await p.setViewportSize({width:390,height:844});
    assert.deepEqual(await p.locator(".dock button").allTextContents(),lang==="en"?["Quick","Friends","Challenges","Places","Gear","Manage"]:["常用","朋友","挑战","地点","装备","管理"]);
    await p.click('[data-page="family"]');
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.screenshot({path:"dist/screens/"+lang+"-mobile.png"});
    for(const tab of ['world','family','friend','explore','home','kits']){
     await p.click('[data-page="'+tab+'"]');
     assert.equal(await p.locator('.dock button[aria-pressed=true]').count(),1);
     if(['friend','explore','home'].includes(tab))assert(await p.locator('#tp-'+tab).isVisible());
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),lang+tab);
    }
    await p.setViewportSize({width:960,height:960});
    if(lang==='en')await Promise.all([p.waitForURL(/.*%E6%BC%94.*html/),p.click('#language')]);
  }
  assert.deepEqual(errors,[]);console.log('PASS bilingual demo, mobile widths and screenshots');
 }finally{await browser.close()}
})();
