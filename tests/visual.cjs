'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),{PNG}=require('pngjs'),pixelmatch=require('pixelmatch');
const root=path.resolve(__dirname,'..'),output=path.join(root,'visual-results');
const sizes=[[320,720],[390,844],[768,1024],[820,900],[1024,768],[1366,850]];
const views=[
  ['map','vision-zero.html?y=2025'],
  ['trends','vision-zero.html?mode=ped&y=2025&lt=1#trends'],
  ['rankings','vision-zero.html#rankings'],
  ['methods','vision-zero.html?lang=es#methods'],
  ['overview','overview.html']
];
async function preview(browser,folder){
  const page=await browser.newPage({reducedMotion:'reduce',deviceScaleFactor:1});
  const dir=path.join(root,folder,'docs');
  assert(fs.existsSync(path.join(dir,'vision-zero.html')),'Missing visual reference in '+folder);
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),file=path.basename(url.pathname);
    if(url.host==='unpkg.com'&&['leaflet.css','leaflet.js'].includes(file))return route.fulfill({path:require.resolve('leaflet/dist/'+file)});
    if(url.host!=='dashboard.test')return route.abort();
    // Both versions read the current data. Never use the network for map tiles or fonts.
    const source=file.endsWith('json')?path.join(root,'docs'):dir;
    const target=path.join(source,file);
    return fs.existsSync(target)?route.fulfill({path:target}):route.fulfill({status:404,body:''});
  });
  return page;
}
async function ready(page,url){
  await page.goto('https://dashboard.test/'+url);
  if(url.startsWith('vision-zero')){
    await page.waitForSelector('#export-btn:enabled',{state:'attached',timeout:60000});
    if(url.includes('lang=es'))await page.waitForSelector('#method-page h1:text("Cómo se cuentan")');
    if(url.includes('#rankings'))await page.waitForSelector('#rank-table .rank-name');
    if(url.includes('#trends'))await page.waitForSelector('#time-bars button');
  }
  await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
}
async function capture(page,width,height){
  await page.setViewportSize({width,height});
  await page.evaluate(async()=>{
    window.scrollTo(0,0);
    await document.fonts.ready;
    // Allow the app's debounced map sizing and canvas repaint to complete.
    await new Promise(resolve=>setTimeout(resolve,480));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  return page.screenshot({animations:'disabled',caret:'hide',scale:'css'});
}
async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const failures=[];
  try{
    const pages=await Promise.all(['visual-reference','.'].map(dir=>preview(browser,dir)));
    for(const [name,url] of views){
      await Promise.all(pages.map(p=>ready(p,url)));
      for(const [width,height] of sizes){
        const [original,actual]=await Promise.all(pages.map(p=>capture(p,width,height)));
        const diff=new PNG({width,height});
        const count=pixelmatch(PNG.sync.read(original).data,PNG.sync.read(actual).data,diff.data,width,height,{threshold:0.12});
        const ratio=count/(width*height),label=name+'-'+width;
        console.log(label,count,'pixels changed,',(ratio*100).toFixed(3)+'%');
        if(ratio>0.002){
          failures.push(label);
          fs.mkdirSync(output,{recursive:true});
          for(const [type,file] of [['reference',original],['candidate',actual],['diff',PNG.sync.write(diff)]]){
            fs.writeFileSync(path.join(output,label+'-'+type+'.png'),file);
          }
        }
      }
    }
    assert.deepEqual(failures,[],'Inspect visual changes in '+failures.join(', '));
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
