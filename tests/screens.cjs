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
    await p.evaluate(()=>window.scrollTo(0,document.querySelector('#tp-explore').getBoundingClientRect().top+window.scrollY-80));
    await p.screenshot({path:'dist/screens/'+lang+'-explore.png'});
    await p.click('[data-page="kits"]');
    await p.waitForSelector('#quick-grid button');
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.screenshot({path:'dist/screens/'+lang+'-gear.png'});
    await p.setViewportSize({width:390,height:844});
    for(const tab of ['world','family','teleport','kits']){
     await p.click('[data-page="'+tab+'"]');
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),lang+tab);
    }
    await p.setViewportSize({width:960,height:960});
    if(lang==='en')await Promise.all([p.waitForURL(/.*%E6%BC%94.*html/),p.click('#language')]);
  }
  assert.deepEqual(errors,[]);console.log('PASS bilingual demo, mobile widths and screenshots');
 }finally{await browser.close()}
})();
