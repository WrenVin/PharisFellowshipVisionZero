// Data decoding, segment indexes, validation and staged initialization.
// ---- packed data (src/pack_webmap_data.py) ----------------------------------
// The two large exports ship column-packed (~70% smaller downloads, far less to
// parse). These rebuild the exact crash_points.json rows and segments_vz.geojson
// features, so the rest of the page is unchanged. tests/validate_exports.py runs
// the same decode and checks it against the canonical exports.
function _undelta(a){ const o=new Array(a.length); let s=0; for(let i=0;i<a.length;i++){ s+=a[i]; o[i]=s; } return o; }
const _segId=n=>'H-'+String(n).padStart(5,'0');
function unpackCrashes(pk){
  const steps=crashRowSteps(pk);
  for(;;){const step=steps.next();if(step.done)return step.value;}
}
function* crashRowSteps(pk){
  const column=a=>pk.expanded?a:_undelta(a);
  const c=pk.cols, n=pk.n, lat=column(c.lat), lon=column(c.lon), day=column(c.day), seg=column(c.seg);
  const d0=Date.parse(pk.day0+'T00:00:00Z'), F=pk.flagFields, D=pk.districts, rows=new Array(n), dcache=new Map();
  const PPL=(pk.people||[]).map(v=>v.split(',').map(Number));   // people killed/seriously injured: code = 32*killed + 4*age group + sex
  for(let i=0;i<n;i++){
    let ds=dcache.get(day[i]); if(ds===undefined){ ds=new Date(d0+day[i]*86400000).toISOString().slice(0,10); dcache.set(day[i],ds); }
    const r=[lat[i]/1e5, lon[i]/1e5, 0,0,0,0, +ds.slice(0,4), ds,
      c.hour[i]===-1?null:c.hour[i], c.yll[i], c.dist[i]===-1?null:D[c.dist[i]],
      c.inc[i]===-1?null:c.inc[i], 0,0, seg[i]===-1?null:_segId(seg[i]), c.sn[i]===-1?null:c.sn[i],
      c.k[i], c.a[i], c.b[i], c.c[i], c.o[i],
      c.light[i], c.fac[i], c.ppl[i]===-1?null:PPL[c.ppl[i]]];
    const fl=c.flags[i]; for(let b=0;b<F.length;b++) r[F[b]]=(fl>>b)&1;
    if(c.road) r.push(c.road[i]);   // freeway rows (field 24): road_type 1 = TxDOT freeway main lanes or ramps, 2 = toll road
    rows[i]=r;
    if((i&4095)===4095)yield;
  }
  return rows;
}
async function decodeCrashFile(blob){
  const started=performance.now();
  let worker,timeout,expanded;
  try{
    if(typeof Worker==='function'){
      const input=await blob.arrayBuffer();
      worker=new Worker('dashboard-worker.js?v=dash30');
      expanded=await new Promise(resolve=>{
        timeout=setTimeout(()=>resolve(null),20000);
        worker.onmessage=e=>{
          if(e.data?.expanded)resolve(e.data);
          else{console.warn('Crash worker fallback',e.data?.error);resolve(null);}
        };
        worker.onerror=e=>{e.preventDefault();console.warn('Crash worker fallback: script load',e.message);resolve(null);};
        worker.onmessageerror=()=>resolve(null);
        worker.postMessage(input,[input]);
      });
    }
  }catch(error){console.warn('Crash worker fallback',error.name);expanded=null;}
  finally{clearTimeout(timeout);worker?.terminate();}
  // The blob remains available when a content policy blocks workers.
  performance.mark(expanded?'crash-worker-ready':'crash-local-decode');
  const steps=crashRowSteps(expanded||JSON.parse(await blob.text()));
  let start=performance.now();
  for(;;){
    const step=steps.next();
    if(step.done){
      performance.measure('crash-decoding',{start:started,end:performance.now()});
      return step.value;
    }
    if(performance.now()-start<12)continue;
    if(globalThis.scheduler?.yield)await scheduler.yield();
    else await new Promise(resolve=>setTimeout(resolve,0));
    start=performance.now();
  }
}
function unpackSegments(pk){
  const c=pk.cols, K=pk.keys, sid=_undelta(c.seg_id), xy=pk.xy, feats=new Array(pk.n);
  let x=0, y=0, j=0;
  for(let i=0;i<pk.n;i++){
    const props={};
    for(const k of K){ let v=c[k][i];
      if(k==='seg_id') v=_segId(sid[i]);
      else if(pk.dicts[k]) v= v===-1?null:pk.dicts[k][v];
      else if(k==='on_txdot'||k==='on_hin') v=!!v;
      props[k]=v; }
    const m=pk.npts[i], coords=new Array(m);
    for(let t=0;t<m;t++){ x+=xy[j++]; y+=xy[j++]; coords[t]=[x/1e5, y/1e5]; }
    feats[i]={type:'Feature', properties:props, geometry: pk.geom==='Polygon' ? {type:'Polygon', coordinates:[coords]} : {type:'LineString', coordinates:coords}};
  }
  return {type:'FeatureCollection', features:feats};
}

const dayByDate=new Map();
function weekday(ds){
  if(!dayByDate.has(ds))dayByDate.set(ds,(new Date(ds+'T00:00:00').getDay()+6)%7);
  return dayByDate.get(ds);
}
// turn freeway crashes on/off; the first time on, fetch them (~2 MB) before re-rendering
function registerSegs(features, fwy){
  for(const f of features){ const p=f.properties; if(fwy) p._fwy=true;
    if(p.road_class==='Intersection'){ p._ix=true; seg2ix[p.seg_id]=true; ixProps[p.seg_id]=p;
      ix2streets[p.seg_id]=p.streets ? p.streets.split('|') : [];
      ix2corr[p.seg_id]=[...new Set(ix2streets[p.seg_id].map(n=>n.toLowerCase()).filter(k=>_corrKeys.has(k)))]; }   // the whole streets it is part of
    seg2mid[p.seg_id]=_lineMid(f.geometry); seg2dist[p.seg_id]=p.district; seg2tx[p.seg_id]=!!p.on_txdot; seg2sn[p.seg_id]=(p.sn==null?null:+p.sn);
    if(fwy){ seg2fwy[p.seg_id]=true; if(p.road_class==='Toll road') seg2toll[p.seg_id]=true; }
    if(p.road_class==='Frontage road') seg2front[p.seg_id]=true;
    // corridor key: one name across owners. Owner filtering happens before aggregation.
    // unnamed segments are their own corridor (no name to group on).
    seg2corr[p.seg_id]=(!p._ix && p.name && p.name.trim()) ? p.name.toLowerCase() : '\u0000'+p.seg_id;
    if(!p._ix) _corrKeys.add(seg2corr[p.seg_id]); }
}
const _corrKeys=new Set();
// freeway crashes + the freeway sections they sit on, fetched once on first use
let _fwyLoad=null;
function loadFwy(){
  if(fwyPts) return Promise.resolve();
  if(!_fwyLoad) _fwyLoad=Promise.all([
      loadRecordFile('freeway_crashes.packed.json'),
      loadRecordFile('freeway_sections.packed.json')])
    .then(([pk,sk])=>{ const fc=unpackSegments(sk); registerSegs(fc.features, true); geo.addData(fc); traffic.indexRoads(); fwyPts=pk.filter(covered); buildStreetIndex(); })
    .catch(e=>{ _fwyLoad=null; throw e; });
  return _fwyLoad;
}
// which crashes are in play: streets only, + frontage roads, + freeways (freeway file)
// A selection changes the profile, not the area counts or the road colors.
// Index once per road coverage so small selections avoid scanning the city.
let rowsBySegment=new Map(), selectedRows=[], injuryRows=[], indexedCoverage=null;
function indexRecords(){
  if(indexedCoverage===roads)return;
  indexedCoverage=roads;
  rowsBySegment=new Map();injuryRows=[];
  for(const p of pts){
    if(p[PPL])injuryRows.push(p);
    const id=p[SEG];
    if(id==null)continue;
    let bucket=rowsBySegment.get(id);
    if(!bucket)rowsBySegment.set(id,bucket=[]);
    bucket.push(p);
  }
}
function rowsForSelection(){
  if(!selIds.size)return pts;
  const rows=[];
  for(const id of selIds)for(const row of rowsBySegment.get(id)||[])rows.push(row);
  return rows;
}
let coverageRequest=0, allRoadRows=null;
function applyRoads(v){
  coverageRequest++; // Invalidate an earlier download if filters were reset while loading.
  document.getElementById('roadsel').disabled=false;
  document.getElementById('fwy-note').textContent='';
  roads = ['streets','frontage','freeways'].includes(v) ? v : 'streets';
  if(roads==='freeways' && !fwyPts) roads='streets';
  frontOn = roads!=='streets'; fwyOn = roads==='freeways';
  if(!streetPts) streetPts=cityPts.filter(p=>p[RT]!==3);
  pts = (frontOn ? cityPts : streetPts);
  if(fwyOn) pts = (allRoadRows??=pts.concat(fwyPts));
  const rs=document.getElementById('roadsel'); if(rs) rs.value=roads;
  indexRecords();
}
async function setRoads(v,onReady){
  const control=document.getElementById('roadsel'),note=document.getElementById('fwy-note');
  if(v==='freeways' && !fwyPts){
    const request=++coverageRequest;
    control.disabled=true;
    note.textContent='Loading freeways…';
    let failed=false;
    try{await loadFwy();}catch(e){failed=true;}
    if(request!==coverageRequest)return;
    control.disabled=false;
    note.textContent=failed?'Could not load freeways. Try again.':'';
    if(failed){control.value=roads;return;}
  }
  applyRoads(v);
  render();
  if(onReady && !selIds.size)onReady();
}
function setFwy(on){ setRoads(on ? 'freeways' : 'streets'); }   // older callers

// Retry a transient failure once without restarting the other downloads.
async function loadRecordFile(file,retry=true){
  let response;
  try{
    response=await fetch(file,{cache:'no-cache'});
    if(!response.ok) throw new Error(file+' returned '+response.status);
    if(file==='crashes.packed.json'||file==='freeway_crashes.packed.json')return await decodeCrashFile(await response.blob());
    return await response.json();
  }catch(error){
    if(!retry || (response && response.status<500 && response.status!==408 && !(error instanceof TypeError))) throw error;
    await new Promise(resolve=>setTimeout(resolve,450));
    return loadRecordFile(file,false);
  }
}
let restoring=true, populationFailed=false, populationReady;
function completeMonth(last){
  const date=new Date(last+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+1);
  date.setUTCDate(0);
  return date.toISOString().slice(0,10);
}
const covered=p=>p[7]<=DATA_END;
function progress(message){
  if(!restoring || document.getElementById('loading').classList.contains('err'))return;
  document.querySelector('#loading div:last-child').textContent=message;
  document.querySelector('#panel-loading span').textContent=message;
}
async function population(){
  populationFailed=false;
  try{
    const b=await loadRecordFile('blockgroups.json');
    if(!b.rows?.length)throw Error('Empty population file');
    BG=b.rows;
  }catch{populationFailed=true;}
  if(document.body.dataset.page==='trends'&&!restoring)drawEquity();
}
// Overlay geometry is separate from the HIN flags used for citywide totals.
let hinReady=null;
function ensureNetwork(){
  if(!hinReady){
    const status=document.getElementById('network-status');
    status.textContent='Loading the High Injury Network…';
    hinReady=loadRecordFile('hin.geojson').then(hin=>{
      if(!hin.features?.length)throw Error('Missing network geometry');
      tagHIN(hin.features);
      hinCasing=L.geoJSON(hin,{interactive:false,style:_hinCasingStyle});
      hinCore=L.geoJSON(hin,{interactive:false,style:_hinCoreStyle});
      hinLayer.addLayer(hinCasing);
      hinLayer.addLayer(hinCore);
      status.textContent='';
    }).catch(error=>{
      hinReady=null;
      hinLayer.clearLayers();
      if(map.hasLayer(hinLayer)){
        map.removeLayer(hinLayer);
        document.getElementById('hin').checked=false;
        const shortcut=document.getElementById('hin-shortcut');
        if(shortcut)shortcut.checked=false;
        status.textContent='Network unavailable. Switch it on again to retry.';
        drawLegend();updateResetBtn();syncWhoWhenUI();syncURL();
      }else status.textContent='';
      throw error;
    });
  }
  return hinReady;
}
function loadDashboard(){
let completed=0;
const requiredFiles=['vz_summary.json','boundary.geojson','segments.packed.json',
  'crashes.packed.json','intersections.packed.json','districts.geojson','superneighborhoods.geojson'];
return Promise.all(requiredFiles.map(async file=>{
  const raw=await loadRecordFile(file);
  progress('Loading Houston records, file '+(++completed)+' of '+requiredFiles.length);
  if(file==='crashes.packed.json')return raw;
  if(file.endsWith('.packed.json'))return unpackSegments(raw);
  return raw;
})).then(async ([summary,bnd,seg,points,ixs,dists,sns])=>{
  progress('Preparing streets and intersections…');
  await new Promise(resolve=>setTimeout(resolve,24));
  vz=summary;
  DATA_END=completeMonth(points.reduce((last,p)=>p[7]>last?p[7]:last,''));
  cityPts=points.filter(covered);
  applyRoads('streets');
  if(yrLo===null){ yrLo=vz.years[0]; yrHi=vz.years[vz.years.length-1]; }   // full span by default (overridden by applyURL)
  registerSegs(seg.features, false);
  if(dists && dists.features && dists.features.length) setupDistricts(dists);
  if(sns && sns.features && sns.features.length) setupSN(sns);
  L.geoJSON(bnd,{interactive:false,style:{color:'#758e99',weight:1.3,fill:false,opacity:.8}}).addTo(map);
  // Delay optional overlay work until it is first used.
  hinLayer=L.layerGroup();
  hinLayer.on('add',()=>{ensureNetwork().then(refreshHinClip).catch(()=>{});});
  hinLayer.on('remove',()=>{document.getElementById('network-status').textContent='';});
  progress('Building the interactive map…');
  await new Promise(resolve=>setTimeout(resolve,24));
  // Keep the original geometry for reports and lookups without mounting
  // 100,000 separate interactive layers on Leaflet's event loop.
  geo=L.geoJSON(seg);
  if(ixs){
    registerSegs(ixs.features,false); geo.addData(ixs);
    geo.eachLayer(l=>{if(l.feature.properties._ix)ixLayers.push(l);});
  }
  traffic=createTrafficMap(map,geo);
  try{fitCity();}catch(e){}
  buildStreetIndex();
  setupWhenUI();
  TrendCharts.setupPeriods();
  { const sp=fullSpan(); if(sp) document.querySelectorAll('.data-span').forEach(e=>e.textContent=sp); }   // date range from the data, never typed
  map.invalidateSize();
  if(window.ResizeObserver) new ResizeObserver(()=>requestAnimationFrame(()=>map.invalidateSize())).observe(document.getElementById('mapwrap'));   // the map stretches with the sidebar
  progress('Applying your filters…');
  const deferredSel=applyURL();
  if(wantFwy){
    progress('Loading freeway sections…');
    await loadFwy();
    applyRoads('freeways');
  }
  if(wantArea){
    await selectPoly(...wantArea);
    if(!poly)throw Error('Area could not be restored');
  }
  Dashboard.ready();
  if(deferredSel)deferredSel();
  if(!deferredSel || !selIds.size)render();
  if(deferredSel && !selIds.size){
    document.getElementById('tool-status').textContent='Linked location unavailable with these filters. Showing the surrounding area.';
  }
  restoring=false;
  Dashboard.restore();
  DashboardTiming.ready();
  document.getElementById('loading').style.display='none';
  document.getElementById('summary').removeAttribute('aria-busy');
}).catch(err=>{   // a data file failed to load: show a message instead of hanging on the spinner forever
  console.error('Dashboard data failed to load', err);
  Dashboard.failed();
  const l=document.getElementById('loading');
  if(l){ l.classList.add('err');
    l.innerHTML='<div style="max-width:250px"><b>Could not load the dashboard data.</b><br>Check your connection and try again.<br><a href="#" id="reload-link">Reload</a></div>';
    const rl=document.getElementById('reload-link'); if(rl) rl.onclick=e=>{ e.preventDefault(); location.reload(); }; }
});
}
