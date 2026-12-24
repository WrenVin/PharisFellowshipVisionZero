// Exercise the shipped calculations, with small stand-ins only for DOM and map surfaces.
// Run with Node 20+ from any directory. CI also exercises the checked-in Houston edition.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
require('./publish.test.cjs');
const docs=path.join(__dirname,'../docs');
const read=name=>fs.readFileSync(path.join(docs,name),'utf8');
const shell=read('vision-zero.html'),ui=read('dashboard-ui.js');
// Assemble production sources in their actual script order for the fixture harness.
const modules=[...shell.matchAll(/<script src="(dashboard-[a-z-]+\.js)\?v=[^"]+"><\/script>/g)].map(m=>m[1]);
assert.equal(new Set(modules).size,modules.length);
const html=[shell,...modules.slice(modules.indexOf('dashboard-state.js')).map(read)].join('\n');
function part(start,end,text=html){
  const i=text.indexOf(start),j=text.indexOf(end,i+start.length);
  assert(i>=0&&j>i,'Missing source section '+start);
  return text.slice(i,j)+'\n';
}
for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(script[1]);
for(const file of fs.readdirSync(docs).filter(f=>/^(dashboard-.*|traffic-map)\.js$/.test(f)))new Function(read(file));
const fields=read('dashboard-fields.csv').trim().split('\n').slice(1).map(line=>line.split(',')[0]);
assert(html.includes('href="dashboard-fields.csv" download'));
// Check the dashboard and report text, including labels assembled in script.
for(const name of fs.readdirSync(docs).filter(f=>/^((vision-zero|index|overview)\.html|dashboard\.css|dashboard-.*\.js|traffic-map\.js)$/.test(f))){
  // The weekend filter uses a two-letter key in existing URLs.
  const copy=read(name).replace("['we','Weekends',","['','Weekends',");
  assert.doesNotMatch(copy,/\b(?:we|our|ours|ourselves)\b/i,name+' should use neutral language');
  assert.doesNotMatch(read(name),/[\u00b7\u2022\u22c5\u2219]|&(?:middot|bull|#183|#xB7);|&nbsp;\/|>\/</i,name);
}
const ids=[...html.matchAll(/\sid="([\w-]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size,'Duplicate element IDs');
for(const id of html.matchAll(/aria-(?:controls|labelledby)="([\w-]+)"/g))assert(ids.includes(id[1]),id[1]);
const query='?mode=ped&yr=2024-2025&dow=0-4&fwy=1&street=Westheimer%20Road';
let redirected;
new Function('location',part('<script>','</script>',read('index.html')).slice(8))({search:query,hash:'#trends',replace:url=>redirected=url});
assert.equal(redirected,'vision-zero.html'+query+'#trends');
const overview=read('overview.html'),annualData=JSON.parse(read('api/v1/annual.json'));
const completeYears=annualData.rows.filter(r=>r.id<annualData.through.slice(0,4)||annualData.through.endsWith('12-31'));
const mostRecent=completeYears.at(-1),previousYear=completeYears.at(-2);
assert.equal(annualData.through,'2026-09-30','Refresh the coverage dates and comparison link on the bilingual overview');
for(const row of completeYears){
  assert(overview.includes('href="vision-zero.html?y='+row.id+'#trends" style="--value:'+(100*row.ksi/1500).toFixed(2)+'%"><span>'+row.id+'</span><b>'+row.ksi.toLocaleString('en-US')+'</b>'));
}
assert.equal((overview.match(/--value:/g)||[]).length,completeYears.length);
assert(overview.includes(mostRecent.killed+' people died and '+mostRecent.seriously_injured+' were seriously injured'));
assert(overview.includes((previousYear.ksi-mostRecent.ksi)+' fewer people'));
assert(overview.includes((100*(1-mostRecent.ksi/previousYear.ksi)).toFixed(1)+'%'));
const production=[
 part('const REDS=', '// --- transition polish'),
 part('const inDist=', 'function polyTester'),
 part('const ownerOk=', '// ---- HIN overlay'),
 part('function _lineMid','function tagHIN'),
 part('const CSN=', 'function rangeStr'),
 part('function syncDerived()', 'function ixStyle'),
 part('function tally()', 'const renderer='),
 part('function _undelta','// freeway crashes +'),
 part('let rowsBySegment=', 'let coverageRequest'),
 part('function completeMonth','function progress'),
 part('let streetIndex=', 'function selectSeg('),
 part('function collectStreetProps','function clearSel'),
 part('function chartRows()', 'function scopeName'),
 part('const PERSON_COST=', 'function drawLegend'),
 part('function crashModes','function drawMode'),
 part('function monthsInView','function drawEquity'),
 part('let _lenCache=', '// year-to-date comparison'),
 part('function matchingMonths()', '// --- stacked-bar charts'),
 part('function inLens','// The by-year'),
 part('function syncURL()', 'let countsFor='),
 part('const MODE_LAB=', 'const esc='),
 part('const FACTORS=', 'function drawFactors'),
 part('const AGE_LAB=', 'function drawPeople'),
 part('const LIGHT_LAB=', 'function drawLight'),
 part('function reportData(', 'async function generateReport'),
 part('function parsePosition','let position=',ui),
 part('function selectedTally','function stat(',ui),
 read('dashboard-section.js'),
 read('dashboard-worker.js'),
 part('function _ringHas','function _areaOf'),
 read('dashboard-area.js'),
 read('dashboard-downloads.js')
].join('\n');
async function exercise(assert,read,real,query){
  let DATA_END='2026-09-30',restoring=false,current,saved;
  const empty=()=>{},areaName=()=>null,scopeName=()=>'Houston',viewDesc=()=>({extras:[]});
  const Dashboard={indexLocations:empty,measurement:()=>current,restoreOverlays:empty,savePosition:empty};
  const Rankings={save:empty},TrendCharts={save:empty};
  const document={querySelectorAll:()=>[],getElementById:()=>({checked:false}),querySelector:()=>null};
  const location={pathname:'/vision-zero.html',search:query,hash:'#trends'},history={replaceState:(_,__,url)=>saved=url};
  vz={years:Array.from({length:11},(_,i)=>2016+i)};
  assert.equal(completeMonth('2024-02-29'),'2024-02-29');
  assert.equal(completeMonth('2024-03-01'),'2024-02-29');
  assert.equal(completeMonth('2026-01-03'),'2025-12-31');
  const crossing=(id,x)=>({properties:{_ix:true,seg_id:id},geometry:{type:'Polygon',coordinates:[[[x-0.1,-1],[x+0.1,-1],[x+0.1,1],[x-0.1,1],[x-0.1,-1]]]}});
  const block=(id,x,y)=>({properties:{seg_id:id,length_ft:100},geometry:{type:'LineString',coordinates:[[x,0],[y,0]]}});
  const network=[crossing('A',1),crossing('B',2),crossing('C',3),block('AB',1,2),block('BC',2,3),block('CD',3,4)];
  assert.deepEqual(StreetSection.trace(network,'A','C'),new Set(['A','B','C','AB','BC']));
  assert.equal(StreetSection.trace(network,'A','D'),null);
  assert(StudyArea.parse('29.7,-95.5;29.8,-95.4;29.8,-95.5;29.7,-95.4').error);
  assert(StudyArea.parse('29.7,-95.5;29.7,-95.5;29.8,-95.5').error);
  assert.equal(StudyArea.feature('abc'),null);
  const polygon=StudyArea.feature('29.7,-95.5;29.8,-95.5;29.8,-95.4');
  assert.deepEqual(polygon.geometry.coordinates[0],[[-95.5,29.7],[-95.5,29.8],[-95.4,29.8],[-95.5,29.7]]);
  assert.equal(monthsInView(),129);
  const opening=2025*12+8;
  assert.deepEqual(projectPeriods(opening,12),[opening-12,opening-1,opening+1,opening+12]);
  assert.equal(projectPeriods(opening+1,12),null);
  assert.equal(projectPeriods(2016*12,12),null);
  assert.equal(projectPeriods(opening,0),null);
  toggleMatchedMonths();
  assert.deepEqual([...selM],[1,2,3,4,5,6,7,8,9]);
  assert(sameMonths());assert.equal(monthsInView(),99);
  assert(timeOk([,,,,,,2024,'2024-09-30']));
  assert(!timeOk([,,,,,,2024,'2024-10-01']));
  toggleMatchedMonths();assert.equal(monthsInView(),129);
  assert.equal(weekday('2025-03-03'),0);
  assert.equal(weekday('2025-03-02'),6);
  assert.deepEqual(parsePosition('29.77,-95.4,12.5'),[29.77,-95.4,12.5]);
  assert.equal(parsePosition('NaN,0,1'),null);
  applyURL();
  assert(wantFwy);assert.deepEqual([...selY],[2024,2025]);assert.deepEqual([...selD],[0,1,2,3,4]);
  selStreet='Westheimer Road';syncURL();
  assert.equal(saved,'/vision-zero.html?mode=ped&y=2024.2025&dw=0.1.2.3.4&street=Westheimer+Road#trends');
  district='C';selStreet='A+B & Main';syncURL();
  const url=new URL(saved,'https://dashboard.test');
  assert.equal(url.searchParams.get('street'),selStreet);
  assert.equal(url.searchParams.get('council-district'),'C');
  district=null;
  selStreet=null;mode='all';selD.clear();selY.clear();
  const features=[],layers=new Map();
  geo={eachLayer:fn=>layers.forEach(fn)};traffic={byId:layers};
  function roadsFrom(rows,fwy=false){
    registerSegs(rows,fwy);
    for(const feature of rows)layers.set(feature.properties.seg_id,{feature});
  }
  function recalc(){
    indexedCoverage=null;indexRecords();selectedRows=rowsForSelection();
    computeCounts();computeCorridorCounts();current=measure(tally(),null);
    const rows=[...Downloads.aggregate(chartRows()).values()];
    for(const k of ['total','killed','seriously_injured','crashes']){
      assert.equal(rows.reduce((n,row)=>n+row[k],0),current[({seriously_injured:'injured',crashes:'crashesInMode'})[k]||k],k);
    }
    const report=reportData({sections:{trend:true,mode:true,people:true,light:true}});
    assert.equal(report.periods.reduce((n,row)=>n+row[1]+row[2],0),current.total);
    assert.equal(report.stats[0][0],fmt(current.total));
    assert.equal(current.total,current.mid+current.at+current.unmatched);
    return current;
  }
  if(real){
    const packed=name=>JSON.parse(read(name+'.packed.json'));
    vz=JSON.parse(read('vz_summary.json'));
    const city=unpackCrashes(packed('crashes'));
    // Check every field produced through the worker against the original decoder.
    const expanded=expandColumns(packed('crashes'));
    assert.equal(expanded.expanded,true);
    const rebuilt=unpackCrashes(expanded);
    assert.equal(rebuilt.length,city.length);
    for(let i=0;i<city.length;i++)assert.deepEqual(rebuilt[i],city[i]);
    DATA_END=completeMonth(city.reduce((d,p)=>p[7]>d?p[7]:d,''));
    const pinned=vz.generated==='2026-10-31';
    roadsFrom(unpackSegments(packed('segments')).features);
    roadsFrom(unpackSegments(packed('intersections')).features);
    buildStreetIndex();
    pts=city.filter(p=>covered(p)&&p[RT]!==3);
    const d=recalc();
    assert.equal(d.ksi,pts.reduce((n,p)=>n+p[16]+p[17],0));
    if(pinned)assert.deepEqual([DATA_END,d.killed,d.injured],['2026-09-30',1822,9866]);
    // Reconcile geographic profile summaries with crash points, including unassigned rows.
    function grouped(index){
      const sums=new Map();
      for(const p of pts){
        const key=p[index]??'unknown';
        const row=sums.get(key)||[0,0,0];
        row[0]++;row[1]+=p[16];row[2]+=p[17];sums.set(key,row);
      }
      assert.equal([...sums.values()].reduce((n,r)=>n+r[1]+r[2],0),d.total);
      return Object.fromEntries([...sums].sort(([a],[b])=>String(a).localeCompare(String(b))));
    }
    const areas={annual:grouped(6),districts:grouped(10),neighborhoods:grouped(CSN)};
    const catalog=JSON.parse(read('api/v1/index.json'));
    assert.equal(catalog.version,1);
    assert.equal(catalog.edition,vz.generated);
    assert.equal(catalog.through,DATA_END);
    assert.deepEqual(catalog.totals,{crashes:pts.length,killed:d.killed,seriously_injured:d.injured,ksi:d.total});
    for(const [group,values] of Object.entries(areas)){
      const dataset=JSON.parse(read('api/v1/'+catalog.datasets[group]));
      assert.equal(dataset.edition,catalog.edition);
      assert.equal(dataset.version,catalog.version);
      assert.equal(dataset.through,DATA_END);
      assert.equal(dataset.dataset,group);
      assert.equal(dataset.rows.length,Object.keys(values).length);
      const ids=new Set();
      for(const row of dataset.rows){
        assert(!ids.has(row.id));ids.add(row.id);
        assert.deepEqual([row.crashes,row.killed,row.seriously_injured],values[row.id??'unknown']);
        assert.equal(row.ksi,row.killed+row.seriously_injured);
        if(row.id!=null)assert.equal([...new URL(row.view).searchParams.values()][0],row.id);
      }
    }
    sn=Number(Object.keys(areas.neighborhoods)[0]);
    const neighborhood=recalc(), expected=areas.neighborhoods[sn];
    assert.deepEqual([neighborhood.killed,neighborhood.injured],expected.slice(1));
    sn=null;recalc();
    const west=rankStreets().find(r=>r.nm==='Westheimer Road');
    assert(west);
    const westFeatures=streetIndex[west.nm.toLowerCase()].map(l=>l.feature);
    const ends=westFeatures.filter(f=>f.properties._ix).map(f=>f.properties.seg_id);
    assert(ends.some(id=>StreetSection.trace(westFeatures,ends[0],id))||ends.slice(1).some(id=>StreetSection.trace(westFeatures,ends[1],id)));
    selStreet=west.nm;selIds=new Set(collectStreetProps().map(p=>p.seg_id));
    const profile=recalc();
    assert.equal(west.t,profile.total);
    assert.equal(corrTotal['westheimer road'],profile.total);
    const streets=rankStreets();
    const share=test=>Math.round(1000*streets.reduce((n,r)=>n+(test(r)?r.L.ft:0),0)/streets.reduce((n,r)=>n+r.L.ft,0))/10;
    console.log('Street bands',JSON.stringify(corridorBands),'mileage share at 15+',share(r=>r.t>=15),'new darkest share',share(r=>r.t>=corridorBands.at(-1).low));
    assert(corridorBands.at(-1).low>15);
    assert.equal(streetPaint['westheimer road'].value,profile.total);
    for(const r of streets)assert.equal(corrTotal[r.nm.toLowerCase()],r.t);
    if(pinned)assert.deepEqual([profile.killed,profile.injured,profile.at,profile.mid],[106,367,346,127]);
    selStreet=null;selIds.clear();selY.add(2025);mode='ped';lightSel=1;
    const walk=recalc();
    if(pinned)assert.deepEqual([walk.killed,walk.injured],[14,74]);
    mode='all';lightSel=0;selY.clear();sev='all';
    assert.equal(recalc().total,pts.length);
    roads='freeways';fwyOn=frontOn=true;sev='ksi';
    roadsFrom(unpackSegments(packed('freeway_sections')).features,true);
    pts=city.concat(unpackCrashes(packed('freeway_crashes'))).filter(covered);
    const all=recalc();
    if(pinned)assert.deepEqual([pts.length,all.killed,all.injured,all.total],[694793,2947,15103,18050]);
    assert(rankFreeways().length>10);
    console.log('Houston',vz.generated,DATA_END,d.total,west.t,walk.total,all.total);
    return;
  }
  for(const [id,name] of ['Westheimer','Hayes','Westheimer','Crossing'].entries()){
    features.push({properties:{seg_id:String(id),name,length_ft:5280,on_txdot:id===2,
      road_class:id===3?'Intersection':'Street',streets:id===3?'Westheimer|Hayes|WESTHEIMER':null},
      geometry:{type:'LineString',coordinates:[[-95,29],[-95,30]]}});
  }
  roadsFrom(features);buildStreetIndex();
  function crash(id,pp,k,a){
    return [29,-95,+(k+a>0),+!!k,+pp.includes(101),+pp.includes(138),2025,'2025-03-03',8,
      42*k,null,0,0,+(id==='2'),id,null,k,a,0,0,0,1,3,pp.length?pp:null];
  }
  pts=[crash('0',[32],1,0),crash('3',[101,138,0],1,2),crash('2',[0],0,1),crash(null,[],0,0)];
  const d=recalc();
  assert.deepEqual([d.total,d.crashesInMode,d.loss,d.cost.econ],[5,3,84,2*1606644+3*172179]);
  assert.equal(corrTotal.westheimer,5);
  assert.equal(streetPaint.westheimer.value,5);
  perMile=true;computeCorridorCounts();
  assert.equal(streetPaint.westheimer.value,2.5);
  assert.equal(streetPaint.hayes.value,3);
  assert.equal(streetValue(1,527),null);
  assert.equal(streetValue(1,528),10);
  assert.deepEqual(streetBands([]),[]);
  assert.equal(streetBands([{value:3,ft:1},{value:3,ft:2}]).length,1);
  const sample=Array.from({length:100},(_,i)=>({value:i+1,ft:1}));
  assert.deepEqual(streetBands(sample).map(b=>b.high),[40,70,88,97,100]);
  assert.equal(sample[99].tone,4);
  perMile=false;computeCorridorCounts();
  const jan=2025*12;
  selY.add(2024);
  assert.deepEqual(periodTotals([[jan,jan+1],[jan,jan+2]],pts),
    [{months:2,count:0,annual:0},{months:3,count:5,annual:20}]);
  selY.clear();selM.add(3);
  assert.deepEqual(periodTotals([[jan,jan+1],[jan,jan+2]],pts),
    [{months:0,count:0,annual:null},{months:1,count:5,annual:60}]);
  selM.clear();sev='all';
  assert.equal(periodTotals([[jan,jan+2]],pts)[0].count,4);
  sev='ksi';
  assert.deepEqual(rankStreets().map(r=>[r.nm,r.t,r.L.ft]),[['Westheimer',5,10560],['Hayes',3,5280]]);
  assert.equal(rankIntersections()[0].t,3);
  const cross=crossingStats([pts[1]]);
  assert.equal(cross.years.get(2025).n,3);
  assert.deepEqual(cross.hours,[0,3,0,0,0]);
  assert.deepEqual(cross.travel,[1,1,1]);
  assert.deepEqual(cross.factors,[1,1,0,0,0]);
  assert.equal(cross.crashes,1);
  owner='city';assert.equal(recalc().total,4);owner='all';
  selD.add(0);selM.add(3);selH.add(8);lightSel=1;facSel=2;mode='bike';ageSel=2;sexSel=2;
  assert.equal(recalc().total,1);assert.equal(current.loss,0);
  sev='all';assert.equal(recalc().total,1);
  mode='ped';assert.equal(recalc().total,0);
  ageSel=sexSel=0;mode='all';
  assert.deepEqual(crashModes(pts[1]),[1,2]);
  assert.deepEqual(crossingStats([pts[1]]).travel,[0,1,1]);
  assert.equal(recalc().unmatched,1);
  owner='city';assert.equal(recalc().unmatched,0);
  owner='txdot';assert.equal(recalc().unmatched,0);owner='all';
  setDateRange(2025*12+1,2025*12+2);assert.equal(monthsInView(),1);
  assert.equal(recalc().total,4);
  setDateRange(2025*12+3,2025*12+4);assert.equal(recalc().total,0);
  setDateRange(2016*12,lastDataMonth());
  layers.get('0').feature.properties.name='=A,"B"';
  const groups=Downloads.aggregate(chartRows());
  poly={type:'custom',id:polygon.properties.id};
  assert.deepEqual(Downloads.metadata('geojson').study_boundary,polygon.geometry);
  assert(!Object.hasOwn(Downloads.metadata('csv'),'study_boundary'));
  poly=null;
  const csv=await Downloads.encode(groups,'csv',Downloads.metadata('csv')).text();
  assert.deepEqual(csv.split('\r\n')[0].split(','),fields.slice(0,-2));
  assert(csv.includes('"\'=A,""B"""'));assert.equal(csv.trim().split('\r\n').length,5);
  const json=JSON.parse(await Downloads.encode(groups,'geojson',{edition:'test'}).text());
  assert.equal(json.type,'FeatureCollection');assert.equal(json.features.length,4);
  assert.equal(json.features.at(-1).geometry,null);
  assert.deepEqual(json.features[0].geometry.coordinates[0],[-95,29]);
  console.log('Passed links, dates, crossings, owner, demographics, modes, costs, PDF series and exports');
}
const run=new Function('fields','return '+exercise.toString().replace('  let DATA_END',()=>production+'\n  let DATA_END'))(fields);
(async()=>{
  await run(assert,read,false,query);
  if(!process.argv.includes('--fixtures-only'))await run(assert,read,true,query);
})().catch(err=>{console.error(err);process.exitCode=1;});
