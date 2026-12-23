// Browser checks use the files under test. No live analytics, tiles or external data.
'use strict';
const {chromium}=require('playwright-core');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const docs=path.resolve(__dirname,'../docs');
const app='https://dashboard.test/vision-zero.html';
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
    const errors=[],issues=[];
    page.on('pageerror',error=>errors.push(error.message));
    let unavailable=false;
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const name=path.basename(url.pathname);
      if(url.host==='unpkg.com'&&['leaflet.css','leaflet.js'].includes(name))
        return route.fulfill({path:require.resolve('leaflet/dist/'+name)});
      if(url.host!=='dashboard.test')return route.abort();
      if(unavailable&&name==='intersections.packed.json')return route.fulfill({status:503,body:''});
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
        const bad=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.topline,#fields,#ranking-board,#rank-table,.section-heading')]
          .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>[el.id||el.className||el.tagName,el.clientWidth,el.scrollWidth]));
        if(bad.length)errors.push([view,width,bad]);
      }
    }
    await load('?street=Westheimer%20Road&view=corridor&map=29.74,-95.46,13');
    assert.match(await page.locator('#summary').innerText(),/Westheimer Road/);
    assert.match(page.url(),/map=29.74,-95.46,13/);
    assert.match(page.url(),/street=Westheimer[+]Road/);
    const profile=await page.locator('#summary').innerText();
    await load('?street=westheimer-road&view=corridor&map=29.74,-95.46,13');
    assert.equal(await page.locator('#summary').innerText(),profile);
    await sizes('profile');await audit('profile');
    await page.locator('#section-picker summary').click();
    await page.locator('#section-from').selectOption({index:1});
    await page.locator('#section-to').selectOption({index:1});
    await page.locator('#section-use').click();
    assert.match(await page.locator('#section-status').innerText(),/different crossings/);
    await page.locator('#reset-views').click();
    assert(!new URL(page.url()).searchParams.has('map'));
    await page.locator('#hin-shortcut').check();
    assert.equal(new URL(page.url()).searchParams.get('hin'),'1');
    await page.locator('#hin-shortcut').uncheck();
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
    unavailable=true;
    await page.goto(app+'?y=2025');
    await page.waitForSelector('#reload-link');
    assert(await page.locator('#export-btn').isDisabled());
    console.log('Layout and script errors',errors);
    assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
