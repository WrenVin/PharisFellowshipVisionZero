// Browser checks use the files under test. No live analytics, tiles or external data.
'use strict';
const engines=require('playwright-core');
const engine=process.argv[2]||'browser';
if(!['browser','firefox','webkit'].includes(engine))throw Error('Unexpected browser argument');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const docs=path.resolve(__dirname,'../docs');
const http=require('node:http');
async function main(){
  const browser=engine==='browser'?await engines.chromium.launch({channel:'chrome',headless:true}):await engines[engine].launch({headless:true});
  console.log('Browser engine',engine,browser.version());
  // WebKit may load a worker script outside the page's request interceptor.
  // Serve just that script on loopback. Both paths can simulate a blocked worker.
  let blockWorker=false;
  const local=http.createServer((req,res)=>{
    if(req.url.split('?')[0]!=='/dashboard-worker.js'||blockWorker){res.writeHead(404);res.end();return;}
    console.log('Serving crash worker');
    res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});
    res.end(fs.readFileSync(path.join(docs,'dashboard-worker.js')));
  });
  try{
    await new Promise((resolve,reject)=>local.once('error',reject).listen(0,'127.0.0.1',resolve));
    const app='http://127.0.0.1:'+local.address().port+'/vision-zero.html';
    const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
    page.on('console',message=>{if(message.text().startsWith('Crash worker fallback'))console.log(message.text());});
    const errors=[],issues=[];
    page.on('pageerror',error=>errors.push(error.message));
    let unavailable=false;
    const optional={'hin.geojson':0,'blockgroups.json':0};
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const name=path.basename(url.pathname);
      if(url.host==='unpkg.com'&&['leaflet.css','leaflet.js'].includes(name))
        return route.fulfill({path:require.resolve('leaflet/dist/'+name)});
      if(url.origin!==new URL(app).origin)return route.abort();
      if(name==='dashboard-worker.js')return route.continue();
      if(unavailable&&name==='intersections.packed.json')return route.fulfill({status:503,body:''});
      if(Object.hasOwn(optional,name))optional[name]++;
      const file=path.join(docs,name);
      return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''});
    });
    async function load(query){
      await page.goto(app+query);
      await page.waitForSelector('#export-btn:enabled',{state:'attached',timeout:60000});
      await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
      const elapsed=await page.evaluate(()=>Math.round(performance.now()));
      console.log('Local dashboard ready in',elapsed,'ms',query);
      assert(elapsed<30000,'Excessive dashboard load time');
    }
    async function audit(view){
      const failures=await page.evaluate(async()=>{
        const a=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},resultTypes:['violations']});
        return a.violations.map(v=>[v.id,v.impact,v.nodes.length,v.nodes[0].target,v.nodes[0].failureSummary]);
      });
      console.log(view,'WCAG violations',JSON.stringify(failures));
      issues.push(...failures.filter(x=>['critical','serious'].includes(x[1])));
    }
    async function sizes(view){
      for(const width of [320,390,768,820,1024,1366]){
        await page.setViewportSize({width,height:850});
        // WebKit can deliver the viewport dimensions before recalculating media queries.
        await page.evaluate(async()=>{
          await document.fonts.ready;
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        });
        const bad=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.topline,#fields,#ranking-board,#rank-table,.section-heading')]
          .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>[el.id||el.className||el.tagName,el.clientWidth,el.scrollWidth]));
        if(bad.length)errors.push([view,width,bad]);
      }
    }
    await page.addInitScript(()=>{
      if(!PerformanceObserver.supportedEntryTypes.includes('longtask'))return;
      window.dashboardLongTasks=[];
      new PerformanceObserver(group=>{
        for(const e of group.getEntries())window.dashboardLongTasks.push([e.startTime,e.duration]);
      }).observe({type:'longtask'});
    });
    async function logDecode(){
      const stats=await page.evaluate(()=>{
        const span=performance.getEntriesByName('crash-decoding')[0];
        const long=window.dashboardLongTasks?.filter(([start,duration])=>start<span.startTime+span.duration&&start+duration>span.startTime);
        return {elapsed:Math.round(span.duration),maxOverlappingLongTask:long?Math.round(Math.max(0,...long.map(t=>t[1]))):null};
      });
      console.log('Crash decode timing (ms)',stats);
    }
    await load('?street=Westheimer%20Road&view=corridor&map=29.74,-95.46,13');
    await logDecode();
    const workerUsed=await page.evaluate(()=>performance.getEntriesByName('crash-worker-ready').length);
    console.log('Worker completed',workerUsed);
    assert.equal(workerUsed,1);
    assert.match(await page.locator('#summary').innerText(),/Westheimer Road/);
    assert.match(page.url(),/map=29.74,-95.46,13/);
    assert.match(page.url(),/street=Westheimer[+]Road/);
    const profile=await page.locator('#summary').innerText();
    blockWorker=true;
    await load('?street=westheimer-road&view=corridor&map=29.74,-95.46,13');
    await logDecode();
    blockWorker=false;
    assert.equal(await page.evaluate(()=>performance.getEntriesByName('crash-local-decode').length),1);
    assert.equal(await page.locator('#summary').innerText(),profile);
    assert.match(await page.locator('#timing-ready').textContent(),/^[0-9,]+ ms$/);
    await sizes('profile');await audit('profile');
    const types=page.locator('.location-types button'),places=page.locator('.location-row');
    const totals=await types.locator('b').allTextContents();
    const number=s=>Number(s.replace(/,/g,''));
    const streetTotal=number(await page.locator('#summary .number strong').first().textContent());
    assert.equal(number(totals[0])+number(totals[1]),streetTotal);
    for(const chart of (await page.locator('#crossing-data dl').all()).slice(0,3)){
      assert.equal((await chart.locator('b').allTextContents()).reduce((sum,s)=>sum+number(s),0),streetTotal);
    }
    assert(await page.evaluate(()=>{
      const locations=Downloads.aggregate(chartRows());
      const d=Dashboard.measurement(),rows=[...d.intersections,...d.blocks];
      return locations.size===rows.length && rows.every(([id,n])=>locations.get(id)?.total===n);
    }));
    await places.first().click();
    assert.equal(await places.first().getAttribute('aria-pressed'),'true');
    await types.nth(1).click();
    await page.locator('.location-nav button').last().click();
    assert.equal(await places.first().locator('span').first().textContent(),'6');
    await places.first().click();
    assert.equal(await page.locator('#summary').innerText(),profile);
    assert.match(page.url(),/street=Westheimer[+]Road/);
    assert(await page.evaluate(()=>map.getZoom()>13));
    await page.locator('#recenter').click();
    assert.equal(await places.first().getAttribute('aria-pressed'),'false');
    await page.locator('#back-area').click();
    const scaleButtons=page.locator('#street-scale button');
    await scaleButtons.last().click();
    assert.equal(new URL(page.url()).searchParams.get('scale'),'mile');
    assert.equal(await page.locator('#legend .swatches span').count(),5);
    await sizes('whole streets');await audit('whole streets');
    await page.evaluate(()=>{
      const layer=streetIndex['westheimer road'].filter(l=>!l.feature.properties._ix)
        .sort((a,b)=>b.feature.properties.length_ft-a.feature.properties.length_ft)[0];
      const a=layer.getLatLngs()[0],b=layer.getLatLngs()[1];
      const latlng=L.latLng((a.lat+b.lat)/2,(a.lng+b.lng)/2);
      map.setView(latlng,16,{animate:false});
      map.fire('click',{latlng});
    });
    assert.match(page.url(),/street=Westheimer[+]Road/);
    assert.match(await page.locator('.street-rank').innerText(),/per mile/);
    assert.equal(number(await page.locator('#summary .number strong').first().textContent()),streetTotal);
    // Repeat the critical path on Gecko and WebKit with the complete Houston files.
    // Chrome additionally exercises every export format, comparison and editing tool.
    if(engine!=='browser'){
      await page.locator('#reset-views').click();
      await page.locator('#refine').click();
      await page.keyboard.press('Escape');
      await load('?mode=ped&y=2025&lt=1#trends');
      const headline=page.locator('#trend-stats b').first();
      assert.equal(await headline.innerText(),'88');
      await sizes('trends');await audit('trends');
      await page.locator('#hour-grid .tile').first().focus();
      await page.keyboard.press('ArrowRight');
      await page.locator('#hour-grid .tile').nth(1).waitFor({state:'visible'});
      assert(await page.locator('#hour-grid .tile').nth(1).evaluate(el=>el===document.activeElement));
      await page.locator('#export-btn').click();
      const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format=geojson]').click()]);
      const features=JSON.parse(fs.readFileSync(await file.path(),'utf8')).features;
      assert.equal(features.reduce((n,f)=>n+f.properties.total,0),88);
      await page.keyboard.press('Escape');
      await page.locator('nav a[data-page=rankings]').click();
      await page.waitForSelector('#rank-table .rank-name');
      assert.equal(await headline.innerText(),'88');
      await sizes('rankings');await audit('rankings');
      await page.locator('#language-link').click();
      await page.waitForSelector('html[lang=es] #section-title:text("Clasificación")');
      assert.equal(await headline.innerText(),'88');
      await page.setViewportSize({width:390,height:844});
      await page.locator('#options').click();
      await page.locator('.method-link').click();
      await page.waitForSelector('#method-page h1:text("Cómo se cuentan")');
      await sizes('methods');
      await load('?district=C&mode=ped#methods-sources');
      await page.waitForSelector('details[open] #methods-sources');
      assert.match(page.url(),/council-district=C/);
      unavailable=true;
      await page.goto(app);
      await page.waitForSelector('#reload-link');
      assert(await page.locator('#export-btn').isDisabled());
      console.log('Layout and script errors',JSON.stringify(errors));
      assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
      return;
    }
    await page.locator('#section-picker summary').click();
    await page.locator('#section-from').selectOption({index:1});
    await page.locator('#section-to').selectOption({index:1});
    await page.locator('#section-use').click();
    assert.match(await page.locator('#section-status').innerText(),/different crossings/);
    await page.locator('#reset-views').click();
    assert(!new URL(page.url()).searchParams.has('map'));
    assert.deepEqual(optional,{'hin.geojson':0,'blockgroups.json':0});
    console.log('Deferred uncompressed bytes',Object.keys(optional).reduce((n,f)=>n+fs.statSync(path.join(docs,f)).size,0));
    // A missing optional overlay must leave the base data usable and retryable.
    await page.route('**/hin.geojson',r=>r.fulfill({status:404,body:''}),{times:1});
    await page.locator('#hin-shortcut').click();
    await page.waitForSelector('#network-status:text("Network unavailable")');
    assert(!await page.locator('#hin-shortcut').isChecked());
    assert(!new URL(page.url()).searchParams.has('hin'));
    assert(await page.locator('#export-btn').isEnabled());
    await page.locator('#hin-shortcut').check();
    await page.waitForFunction(()=>document.querySelector('#network-status').textContent===''&&document.querySelector('#hin').checked);
    assert.equal(optional['hin.geojson'],1);
    assert.equal(new URL(page.url()).searchParams.get('hin'),'1');
    await page.locator('#hin-shortcut').uncheck();
    await page.waitForFunction(()=>document.getElementById('timing-action').textContent.endsWith(' ms'));
    console.log('Load and longest input timing',await page.locator('#performance-info dd').allTextContents());
    await sizes('overview');await audit('overview');
    await page.locator('#export-btn').click();await audit('downloads');
    const beforeMap=page.url();
    const [png]=await Promise.all([page.waitForEvent('download'),page.locator('#map-image').click()]);
    const raster=fs.readFileSync(await png.path());
    assert.equal(raster.toString('ascii',1,4),'PNG');
    assert.equal(raster.readUInt32BE(16),2048);
    assert(raster.readUInt32BE(20)>1400);
    assert.equal(page.url(),beforeMap);
    await page.keyboard.press('Escape');
    await page.locator('#refine').click();await audit('filters');
    await page.keyboard.press('Escape');
    await load('?mode=ped&y=2025&lt=1&period=month#trends');
    await page.waitForSelector('[data-period=month][aria-pressed=true]');
    await page.waitForFunction(()=>document.querySelector('#eqbars').childElementCount>0);
    assert.equal(optional['blockgroups.json'],1);
    await sizes('trends');await audit('trends');
    await page.setViewportSize({width:390,height:844});
    await audit('phone trends');
    await page.locator('#options').click();
    await page.locator('#export-btn').click();
    await page.keyboard.press('Escape');
    await page.waitForSelector('#options:focus');
    await page.setViewportSize({width:1280,height:900});
    const total=Number((await page.locator('#trend-stats b').first().innerText()).replaceAll(',',''));
    await page.locator('#export-btn').click();
    for(const format of ['csv','geojson']){
      const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format='+format+']').click()]);
      const file=fs.readFileSync(await download.path(),'utf8');
      if(format==='geojson'){
        const rows=JSON.parse(file).features;
        assert.equal(rows.reduce((n,r)=>n+r.properties.total,0),total);
        assert(rows.some(r=>r.geometry?.coordinates?.length));
      }else assert(file.includes('segment_id,location,type,measure,total,crashes'));
    }
    await page.keyboard.press('Escape');
    await page.locator('#report-btn').click();
    await audit('report');
    await page.locator('#rc-s-map').uncheck();
    const [pdf]=await Promise.all([page.waitForEvent('download'),page.locator('#rcfg-go').click()]);
    const bytes=fs.readFileSync(await pdf.path());
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
    assert(bytes.includes(Buffer.from('period=month#trends')));
    for(const format of ['svg','png']){
      const [figure]=await Promise.all([page.waitForEvent('download'),page.locator('[data-figure='+format+']').click()]);
      const image=fs.readFileSync(await figure.path());
      if(format==='svg'){
        assert(image.includes(Buffer.from('Walking')));
        assert(image.includes(Buffer.from('Source: TxDOT')));
        assert(image.includes(Buffer.from('Monthly totals in 2025')));
      }else{
        assert.equal(image.toString('ascii',1,4),'PNG');
        assert.equal(image.readUInt32BE(16),2400);
      }
    }
    await page.locator('#hour-grid .tile').first().focus();await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#hour-grid .tile').nth(1).evaluate(el=>el===document.activeElement),true);
    await page.locator('[data-period=year]').click();
    await page.locator('#ytd-filter').click();
    await page.waitForFunction(()=>new URLSearchParams(location.search).has('mo'));
    const matched=new URL(page.url()).searchParams;
    assert.equal(matched.get('mo'),'1.2.3.4.5.6.7.8.9');
    assert.equal(matched.get('mode'),'ped');
    assert.equal(matched.get('y'),'2025');
    assert.equal(matched.get('lt'),'1');
    await page.waitForSelector('#ytd-filter:text("Show all months")');
    const value=await page.locator('#time-bars [data-value="2025"] .period-value').innerText();
    assert.equal(value,await page.locator('#trend-stats b').first().innerText());
    await sizes('matched months');
    await page.locator('#ytd-filter').click();
    await page.waitForFunction(()=>!new URLSearchParams(location.search).has('mo'));
    await page.locator('#period-compare summary').click();
    await page.waitForSelector('#period-results');
    const comparison=page.locator('#period-results tbody tr').nth(1);
    assert.equal(await comparison.locator('td').first().innerText(),value);
    const link=page.url();
    assert.match(link,/compare=2025-01,2025-09,2026-01,2026-09/);
    await sizes('compare periods');await audit('compare periods');
    await page.locator('#first-to').selectOption(String(2024*12));
    assert(await page.locator('#period-results').isHidden());
    await load(link.slice(app.length));
    await page.waitForSelector('#period-results');
    assert.equal(await comparison.locator('td').first().innerText(),value);
    await page.locator('#project-mode').check();
    assert.match(await page.locator('#project-window').innerText(),/September 2024 through August 2025/);
    assert.deepEqual(await page.locator('#period-results tbody tr:first-child td').allTextContents(),['12','12','0']);
    const projectURL=page.url();
    assert.match(projectURL,/project=2025-09,12/);
    await page.locator('#project-open').selectOption(String(2026*12+1));
    assert(await page.locator('#period-results').isHidden());
    await load(projectURL.slice(app.length));
    await page.waitForSelector('#period-results');
    assert(await page.locator('#project-mode').isChecked());
    await sizes('project dates');
    await load('?fwy=1&list=freeways&sort=f&page=2#rankings');
    await page.waitForSelector('#rank-table tr[data-entry]');
    assert.match(await page.locator('#rank-range').innerText(),/^11 to 20/);
    await page.locator('#rank-next').click();assert.match(page.url(),/page=3/);
    await sizes('rankings');await audit('rankings');
    await page.locator('#pair-toggle').click();
    const entry=page.locator('#rank-table .rank-name').first();
    const firstName=await entry.innerText();
    await entry.click();
    await page.locator('#rank-prev').click();
    const secondName=await entry.innerText();
    await entry.click();
    await page.waitForSelector('#pair-results');
    const pairLink=page.url();
    assert.match(pairLink,/left=.*&right=/);
    const results=page.locator('#pair-results thead th');
    assert.deepEqual(await results.allTextContents(),['Measure',firstName,secondName]);
    await sizes('compare locations');
    await load(pairLink.slice(app.length));
    await page.waitForSelector('#pair-results');
    assert.deepEqual(await results.allTextContents(),['Measure',firstName,secondName]);
    await audit('compare locations');
    await page.locator('#pair-clear').click();
    assert(!new URL(page.url()).searchParams.has('left'));
    await page.locator('.method-link').click();await audit('methods');
    assert.match(await page.locator('#citation').innerText(),/Houston traffic crash dashboard/);
    await page.locator('[data-ref=bib]').click();
    const reference=await page.locator('#citation').textContent();
    assert(reference.startsWith('@misc{HoustonCrash'));
    assert(reference.includes(app+'#methods'));
    assert(!reference.includes('roads=freeways'));
    const [bib]=await Promise.all([page.waitForEvent('download'),page.locator('#save-ref').click()]);
    assert.equal(fs.readFileSync(await bib.path(),'utf8').trim(),reference);
    await sizes('citation');
    await page.locator('#changes summary').click();
    assert.match(await page.locator('.history').innerText(),/11,688/);
    await page.locator('#report-issue').click();
    await page.waitForSelector('#fbmodal[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#report-issue:focus');
    await page.locator('.topics a[href="#methods-dates"]').click();
    await page.waitForSelector('#methods-dates:focus');
    assert.match(page.url(),/roads=freeways.*#methods-dates$/);
    assert.match(await page.locator('#coverage-period').innerText(),/September 2026/);
    await page.goBack();
    assert.equal(new URL(page.url()).hash,'#methods');
    await load('?district=C&mode=ped#methods-sources');
    assert.match(page.url(),/council-district=C/);
    const districtLink=page.url();
    await load(districtLink.slice(app.length));
    assert.equal(await page.locator('#district').inputValue(),'C');
    await page.waitForSelector('details[open] #methods-sources');
    await page.locator('#return-view').click();
    assert.equal(new URL(page.url()).searchParams.get('mode'),'ped');
    assert.equal(new URL(page.url()).hash,'');
    await page.locator('#export-btn').click();
    const [fact]=await Promise.all([page.waitForEvent('download'),page.locator('#area-sheet').click()]);
    const contents=fs.readFileSync(await fact.path()).toString('latin1');
    assert(contents.includes('Houston City Council District C'));
    assert(contents.includes('council-district=C'));
    assert(contents.includes('1 of 1'));
    await page.keyboard.press('Escape');
    const neighborhood=await page.locator('#snsel option').nth(1).getAttribute('value');
    await load('?sn='+neighborhood);
    await page.locator('#export-btn').click();
    const [profilePDF]=await Promise.all([page.waitForEvent('download'),page.locator('#area-sheet').click()]);
    const profileBytes=fs.readFileSync(await profilePDF.path()).toString('latin1');
    assert(profileBytes.includes('Super Neighborhood '+neighborhood));
    assert(profileBytes.includes('sn='+neighborhood));
    assert(profileBytes.includes('1 of 1'));
    await page.keyboard.press('Escape');
    await load('?list=intersections#rankings');
    await page.waitForSelector('#rank-table .rank-name');
    const count=await page.locator('#rank-table .c-t b').first().innerText();
    await page.locator('#rank-table .rank-name').first().click();
    await page.waitForSelector('#crossing-data dl');
    for(const chart of (await page.locator('#crossing-data dl').all()).slice(0,3)){
      const numbers=await chart.locator('dd b').allTextContents();
      assert.equal(numbers.reduce((sum,n)=>sum+Number(n.replaceAll(',','')),0),Number(count.replaceAll(',','')));
    }
    await sizes('intersection history');await audit('intersection history');
    await page.locator('#crossing a').click();
    assert.match(page.url(),/seg=.*#trends$/);
    await load('');
    await page.locator('#refine').click();
    await page.locator('[data-sec=where] summary').click();
    await page.locator('#study-open').click();
    const corners=page.locator('#corners');
    await corners.fill('29.73,-95.41\n29.78,-95.41');
    assert(await page.locator('#study-apply').isDisabled());
    await corners.fill('29.73,-95.41\n29.78,-95.41\n29.78,-95.33\n29.73,-95.33');
    await page.locator('#study-apply').click();
    await page.waitForFunction(()=>location.search.includes('area=custom'));
    assert.match(await page.locator('#summary').innerText(),/Custom study area/i);
    const areaLink=page.url(),headline=await page.locator('#summary .map-total').first().innerText();
    await load(areaLink.slice(app.length));
    assert.equal(await page.locator('#summary .map-total').first().innerText(),headline);
    await page.locator('#export-btn').click();
    const [areaFile]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format=geojson]').click()]);
    const area=JSON.parse(fs.readFileSync(await areaFile.path(),'utf8'));
    assert.equal(area.study_area,'Custom study area');
    assert.equal(area.study_boundary.coordinates[0].length,5);
    assert.equal(area.features.reduce((n,f)=>n+f.properties.total,0),Number(headline.split(' ')[0].replaceAll(',','')));
    await page.keyboard.press('Escape');
    await page.locator('#report-btn').click();
    await page.locator('#rc-s-map').uncheck();
    const [studyReport]=await Promise.all([page.waitForEvent('download'),page.locator('#rcfg-go').click()]);
    const studyBytes=fs.readFileSync(await studyReport.path());
    assert(studyBytes.includes(Buffer.from('Drawn boundary with 4 corners')));
    assert(studyBytes.includes(Buffer.from('area=custom')));
    await page.locator('#refine').click();
    await page.locator('#study-open').click();
    await page.locator('#study-undo').click();
    assert.equal((await corners.inputValue()).split('\n').length,3);
    await page.locator('#study-apply').click();
    await page.waitForFunction(()=>new URLSearchParams(location.search).get('area')?.split(';').length===3);
    await page.locator('#reset-views').click();
    assert(!new URL(page.url()).searchParams.has('area'));
    await load('?mode=ped&y=2025');
    await page.locator('#export-btn').click();
    await page.locator('#embed-options summary').click();
    const code=await page.locator('#embed-code').inputValue();
    assert(code.includes('embed=1')&&code.includes('title='));
    const src=code.match(/src="([^"]+)"/)[1].replaceAll('&amp;','&');
    await load(src.slice(app.length));
    assert(await page.locator('#toolbar').isHidden());
    assert.match(await page.locator('#embed-caption').innerText(),/Walking/);
    const full=new URL(await page.locator('#embed-full').getAttribute('href'));
    assert.equal(full.searchParams.get('y'),'2025');
    assert(!full.searchParams.has('embed'));
    await sizes('embedded map');
    await load('?mode=ped&y=2025&lt=1#trends');
    const baseline=await page.locator('#trend-stats b').first().innerText();
    await page.locator('#language-link').click();
    await page.waitForSelector('html[lang=es] #export-btn:enabled',{state:'attached'});
    await page.waitForSelector('#section-title:text("Tendencias")');
    await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    assert.equal(await page.locator('#trend-stats b').first().innerText(),baseline);
    assert.equal(await page.locator('#travel-label').innerText(),'A pie');
    await sizes('Spanish trends');await audit('Spanish trends');
    await page.locator('#travel').press('ArrowDown');
    await page.waitForSelector('#travel-pop');
    await page.keyboard.press('Escape');
    await page.locator('#search').fill('Distrito C');
    await page.waitForSelector('#match-0 span:text-is("Distrito C")');
    await page.locator('#search').press('Enter');
    await page.waitForURL(/council-district=C/);
    await page.locator('a[data-page=rankings]').first().click();
    await page.waitForSelector('#section-title:text("Clasificación")');
    const firstStreet=page.locator('#rank-table .rank-name').first();
    assert.equal(await firstStreet.getAttribute('aria-label'),'Ver '+await firstStreet.innerText()+' en el mapa');
    await sizes('Spanish rankings');
    await page.locator('nav a[data-page=map]').first().click();
    const layerButton=page.locator('#map .leaflet-control-layers-toggle');
    assert.equal(await layerButton.evaluate(el=>getComputedStyle(el,'::after').content),'"Capas"');
    await audit('Spanish map');
    await page.locator('.method-link').click();
    await page.waitForSelector('#method-page h1:text("Cómo se cuentan")');
    await sizes('Spanish methods');await audit('Spanish methods');
    assert.match(page.url(),/lang=es/);
    await page.locator('#language-link').click();
    await page.waitForSelector('html[lang=en] #export-btn:enabled',{state:'attached'});
    const restored=new URL(page.url());
    assert(!restored.searchParams.has('lang'));
    for(const [key,expected] of Object.entries({'council-district':'C',mode:'ped',y:'2025',lt:'1'}))assert.equal(restored.searchParams.get(key),expected,key);
    assert.equal(restored.hash,'#methods');
    for(const lang of ['en','es']){
      await page.goto(new URL('overview.html'+(lang==='es'?'?lang=es':''),app).href);
      await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.locator('.bars a:visible').count(),10);
      assert.equal(await page.locator('.bars a b').last().innerText(),'1,086');
      await sizes('overview page '+lang);await audit('overview page '+lang);
      assert.equal(await page.locator('.bars a').last().getAttribute('href').then(h=>new URL(h,app).searchParams.get('lang')),lang==='es'?'es':null);
    }
    unavailable=true;
    await page.goto(app+'?y=2025');
    await page.waitForSelector('#reload-link');
    assert(await page.locator('#export-btn').isDisabled());
    console.log('Layout and script errors',JSON.stringify(errors));
    assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
  }finally{local.close();await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
