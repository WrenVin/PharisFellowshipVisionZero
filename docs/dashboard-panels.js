// Filterable chart calculations, chart controls and breakdowns.
// ---- breakdown panels --------------------------------------------------------
// Charts follow every filter. The ones whose categories are also sidebar filters
// (travel mode, age, sex, lighting) skip their own filter so the full split stays
// visible, highlight the active choice, and set that sidebar filter when clicked.
const MODE_COL={veh:'#1f8f7a', ped:'#d9622b', bike:'#7b61c9'};
const MODE_LAB={veh:'Driving or riding', ped:'Walking', bike:'Biking'};
const esc=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const unitWord=()=> sev==='all' ? 'crashes' : 'killed or seriously injured';
// horizontal bars: rows [{label, f, s, on, click, val}]; f = dark (killed) part, s = light part
function hbars(el, rows, head){
  const max=Math.max(1,...rows.map(r=>(r.f||0)+(r.s||0))), anyOn=rows.some(r=>r.on);
  const key=(head||'')+'#'+rows.map(r=>r.label+(r.click?'*':'')).join('|');
  const cls=r=>'hb'+(r.click?' hb-click':'')+(anyOn&&!r.on?' hb-off':'')+(r.on?' hb-on':'');
  const val=r=> r.val!=null ? r.val : fmt((r.f||0)+(r.s||0));
  if(el._hbKey===key && el.childElementCount){   // same rows: update in place so the bar widths transition
    el.querySelectorAll(':scope > .hb').forEach((d,i)=>{ const r=rows[i];
      d.className=cls(r); if(r.click) d.setAttribute('aria-pressed',!!r.on);
      d.querySelector('.hb-f').style.width=(100*(r.f||0)/max)+'%'; const hs=d.querySelector('.hb-s'); hs.style.width=(100*(r.s||0)/max)+'%'; hs.style.borderLeft=(r.f&&r.s)?'2px solid #fff':'0';
      d.querySelector('.hb-v').textContent=val(r); });
    return;
  }
  el._hbKey=key;
  el.innerHTML=(head?'<div class="hbh">'+esc(head)+'</div>':'')+rows.map(r=>{
    const act=r.click?' role="button" tabindex="0" aria-pressed="'+(!!r.on)+'" onclick="'+r.click+'" title="'+esc(r.title||('Show only '+r.label))+'"':'';
    return '<div class="'+cls(r)+'"'+act+'><span class="hb-l">'+esc(r.label)+'</span>'
      +'<span class="hb-t"><span class="hb-f" style="width:'+(100*(r.f||0)/max)+'%"></span><span class="hb-s" style="width:'+(100*(r.s||0)/max)+'%;border-left:'+((r.f&&r.s)?'2px solid #fff':'0')+'"></span></span>'
      +'<span class="hb-v">'+val(r)+'</span></div>'; }).join('');
}
const legKS=()=> sev==='all'
  ? '<span><span class="dot" style="background:'+FATAL_C+'"></span>Killed or seriously injured</span><span><span class="dot" style="background:'+SERIOUS_C+'"></span>Other crashes</span>'
  : '<span><span class="dot" style="background:'+FATAL_C+'"></span>Killed</span><span><span class="dot" style="background:'+SERIOUS_C+'"></span>Seriously injured</span>';
// sidebar setters used by the chart shortcuts
function setMode(m){ mode=m; render(); }
function pickMode(m){ setMode(mode===m?'all':m); }
function pickLight(v){ lightSel = lightSel===v ? 0 : v; render(); }
function pickAge(v){ ageSel = ageSel===v ? 0 : v; render(); }
function pickSex(v){ sexSel = sexSel===v ? 0 : v; render(); }
function pickFac(v){ facSel = facSel===v ? 0 : v; render(); }

// Travel mode comparison
// A crash can involve both a pedestrian and a cyclist.
function crashModes(p){
  const modes=p[4]?(p[5]?[1,2]:[1]):p[5]?[2]:[0];
  if(!ageSel&&!sexSel)return modes;
  return modes.filter(m=>p[PPL]?.some(c=>(c>>6)===m && (!ageSel||((c>>2)&7)===ageSel) && (!sexSel||(c&3)===sexSel)));
}
function crossingStats(rows){
  const years=new Map(),hours=[0,0,0,0,0],travel=[0,0,0],factors=FACTORS.map(()=>0);
  const end=lastDataMonth();
  for(let m=vz.years[0]*12;m<=end;m++){
    const y=Math.floor(m/12);
    if(mrActive()?m<ymLo||m>ymHi:selY.size&&!selY.has(y))continue;
    if(selM.size&&!selM.has(m%12+1))continue;
    if(!years.has(y))years.set(y,{months:0,n:0});
    years.get(y).months++;
  }
  let crashes=0;
  for(const p of rows){
    if(!inLens(p)||!timeOk(p))continue;
    const [a,b]=wts(p),n=a+b;
    if(!n)continue;
    crashes++;
    years.get(p[6]).n+=n;
    hours[p[8]==null?4:Math.floor(p[8]/6)]+=n;
    if(sev==='all'){
      for(const k of crashModes(p))if(mode==='all'||TRAVEL_KEY[k]===mode)travel[k]++;
    }else for(const c of p[PPL]||[]){
      const k=c>>6;
      if(mode!=='all'&&TRAVEL_KEY[k]!==mode)continue;
      if(ageSel&&((c>>2)&7)!==ageSel || sexSel&&(c&3)!==sexSel)continue;
      travel[k]++;
    }
    FACTORS.forEach(([bit],i)=>{if(p[FAC]&bit)factors[i]++;});
  }
  return {years,hours,travel,factors,crashes};
}
function drawMode(){
  let unique=0;
  const n={veh:0,ped:0,bike:0}, k={veh:0,ped:0,bike:0};
  for(const p of chartRows()){ if(!inArea(p)||!ownerOkP(p)||!selOk(p)||!timeOk(p,'mode')) continue;
    if(sev==='all'){
      unique++;
      for(const index of crashModes(p)){const m=TRAVEL_KEY[index];n[m]++;if(p[3])k[m]++;}
      continue;
    }
    const pp=p[PPL]; if(!pp) continue;   // people, by how each was traveling
    for(const c of pp){ if(ageSel && ((c>>2)&7)!==ageSel) continue; if(sexSel && (c&3)!==sexSel) continue;
      const m=TRAVEL_KEY[c>>6]; n[m]++; if((c>>5)&1) k[m]++; } }
  TrendCharts.travel(n,k,unique);
}
function drawWhen(){
  const g=new Array(168).fill(0);
  for(const p of chartRows()){ if(p[8]==null||!p[7]) continue;
    if(!timeOk(p,'hour,dow')||!inLens(p)) continue; const w=wts(p), v=w[0]+w[1]; if(v) g[dowOf(p[7])*24+p[8]]+=v; }
  document.getElementById('when-sub').textContent='Choose a weekday, an hour, or a square for both.';
  TrendCharts.heat(g);
}

// --- contributing factors ---
const FACTORS=[[1,'Speeding'],[2,'Driver failed to yield'],[16,'Ran a red light or stop sign'],[8,'Distracted driving'],[4,'Alcohol or drugs']];
function drawFactors(){
  const c={}; let n=0;
  for(const p of chartRows()){ if(!timeOk(p,'fac')||!inLens(p)||!chartInc(p)) continue; n++; const b=p[FAC]; if(b) for(const [bit] of FACTORS) if(b&bit) c[bit]=(c[bit]||0)+1; }
  document.getElementById('fac-sub').textContent='Share of '+fmt(n)+(facSel?' crashes before filtering by factor.':' matching crashes.')+' A crash can have several factors.';
  const rows=FACTORS.map(([bit,lab])=>({label:lab, f:c[bit]||0, val:n?Math.round(100*(c[bit]||0)/n)+'%':'–', on:facSel===bit, click:'pickFac('+bit+')'})).sort((a,b)=>b.f-a.f);
  hbars(document.getElementById('facbars'), rows);
}

// --- age and sex of people killed or seriously injured (clickable filters) ---
const AGE_LAB=['Age not recorded','Under 15','15 to 24','25 to 44','45 to 64','65 and older'];
const SEX_LAB=['Not recorded','Male','Female'];
function drawPeople(){
  const af=[0,0,0,0,0,0], as=[0,0,0,0,0,0], sf=[0,0,0], ss=[0,0,0];
  for(const p of chartRows()){ const pp=p[PPL]; if(!pp||!inLens(p)) continue;
    const okA=timeOk(p,'age'), okS=timeOk(p,'sex'); if(!okA && !okS) continue;
    for(const c of pp){ if(mode!=='all' && (c>>6)!==TRAVEL[mode]) continue;   // people traveling the selected way
      const killed=(c>>5)&1, ag=(c>>2)&7, sx=c&3;
      if(okA && (!sexSel||sx===sexSel)) (killed?af:as)[ag]++;
      if(okS && (!ageSel||ag===ageSel)) (killed?sf:ss)[sx]++; } }
  const ageRows=[1,2,3,4,5].map(a=>({label:AGE_LAB[a], f:af[a], s:as[a], on:ageSel===a, click:'pickAge('+a+')'}));
  if(af[0]+as[0]) ageRows.push({label:AGE_LAB[0], f:af[0], s:as[0]});
  const sexRows=[1,2].map(x=>({label:SEX_LAB[x], f:sf[x], s:ss[x], on:sexSel===x, click:'pickSex('+x+')'}));
  if(sf[0]+ss[0]) sexRows.push({label:SEX_LAB[0], f:sf[0], s:ss[0]});
  const ae=document.getElementById('agebars'), se=document.getElementById('sexbars');
  hbars(ae, ageRows, 'Age');
  hbars(se, sexRows, 'Sex');
  document.getElementById('ppl-sub').textContent='People killed or seriously injured. Select an age group and sex together.';
  document.getElementById('ppl-leg').innerHTML='<span><span class="dot" style="background:'+FATAL_C+'"></span>Killed</span><span><span class="dot" style="background:'+SERIOUS_C+'"></span>Seriously injured</span>';
}

// --- lighting (clickable filter) ---
const LIGHT_LAB=['Not recorded','Daylight','Dark, with street lights','Dawn or dusk','Dark, no street lights','Dark, lighting not recorded'];
const lightName=v=> v===9 ? 'Dark' : LIGHT_LAB[v];
function drawLight(){
  const f=[0,0,0,0,0,0], s_=[0,0,0,0,0,0];
  for(const p of chartRows()){ if(!timeOk(p,'light')||!inLens(p)) continue; const w=wts(p); f[p[LT]]+=w[0]; s_[p[LT]]+=w[1]; }
  const rows=[1,3,2,4].map(v=>({label:LIGHT_LAB[v], f:f[v], s:s_[v], on:lightSel===v||(lightSel===9&&DARK.includes(v)), click:'pickLight('+v+')'}));
  if(f[5]+s_[5]) rows.push({label:LIGHT_LAB[5], f:f[5], s:s_[5], on:lightSel===9});
  if(f[0]+s_[0]) rows.push({label:LIGHT_LAB[0], f:f[0], s:s_[0]});
  hbars(document.getElementById('lightbars'), rows);
  document.getElementById('light-sub').textContent=sev==='all'?'Reported crashes by lighting condition.':'Deaths and serious injuries by lighting condition.';
  document.getElementById('light-leg').innerHTML=legKS();
  let tot=0, dk=0; for(let v=1;v<=5;v++){ tot+=f[v]+s_[v]; if(DARK.includes(v)) dk+=f[v]+s_[v]; }
  document.getElementById('light-note').textContent=lightSel?'Showing all lighting conditions for comparison. The other charts use '+lightName(lightSel).toLowerCase()+' only.':tot?Math.round(100*dk/tot)+'% occurred in the dark among records with known lighting.':'';
}

// --- neighborhood income: rate per 100,000 residents per year ---
const INC_LAB=['Under $50k','$50k to $100k','$100k to $150k','$150k and up'];
let BG=null, DATA_END='';   // block groups [lat, lon, pop, inc_tier, district, sn]; last crash date
function monthsInView(){   // months of data covered by the year/month filters (2026 is partial)
  if(!DATA_END) return 0; const endYM=+DATA_END.slice(0,4)*12+(+DATA_END.slice(5,7)-1), y0=vz.years[0];
  let n=0; for(let ym=y0*12; ym<=endYM; ym++){ const y=Math.floor(ym/12), m=ym%12+1;
    if(mrActive() ? ym<ymLo||ym>ymHi : selY.size&&!selY.has(y)) continue;
    if(selM.size&&!selM.has(m)) continue;
    n++; } return n; }
function drawEquity(){
  const el=document.getElementById('eqbars'), note=document.getElementById('eqnote');
  if(!el.childElementCount) el._hbKey=null;
  const who=sev==='all'?'Crashes':'People killed or seriously injured';
  document.getElementById('eq-sub').textContent=who+' per 100,000 residents per year.';
  if(selIds.size){ el.innerHTML=''; note.textContent='Rates require an area population. Clear the selected location to see area rates.'; return; }
  if(!BG){
    populationReady??=population();
    el.replaceChildren();
    note.textContent=populationFailed?'Population data unavailable. ':'Loading population data…';
    if(populationFailed){
      const retry=document.createElement('button');
      retry.textContent='Retry';retry.onclick=()=>{populationReady=population();drawEquity();};note.append(retry);
    }
    return;
  }
  const pop=[0,0,0,0]; let popAll=0;
  for(const b of BG){ if(!inDist(b[4])||!snOk(b[5])||(poly&&!poly.test(b[1],b[0]))) continue; popAll+=b[2]; if(b[3]!=null) pop[b[3]]+=b[2]; }
  const cnt=[0,0,0,0]; let cAll=0;
  for(const p of chartRows()){ if(!timeOk(p)||!inLens(p)) continue; const w=wts(p), v=w[0]+w[1]; if(!v) continue; cAll+=v; if(p[11]!=null) cnt[p[11]]+=v; }
  const yrs=monthsInView()/12;
  if(!yrs||!popAll){ el.innerHTML=''; note.textContent=yrs?'No population estimate for this area.':'No months match these dates.'; return; }
  const rate=(c,pp)=> pp>=2000 ? c/pp*1e5/yrs : null;
  const rows=[0,1,2,3].map(i=>{ const r=rate(cnt[i],pop[i]); return {label:INC_LAB[i], f:r||0, val:r==null?'too few':(r<10?r.toFixed(1):Math.round(r))}; });
  hbars(el, rows);
  const all=cAll/popAll*1e5/yrs;
  note.textContent='All neighborhoods in this view: '+(all<10?all.toFixed(1):Math.round(all))+' per 100,000 residents per year ('+fmt(Math.round(popAll))+' residents).';
}

// --- most dangerous streets (table) ---
let _lenCache={key:null, v:null}, _rankCache={sig:null, rows:null};
function streetLengths(){   // street name -> {ft, tx, hin} over segments in the current area and owner filter
  const key=(district||'')+'|'+(sn||'')+'|'+(poly?poly.key:'')+'|'+owner+'|'+roads;
  if(_lenCache.key===key) return _lenCache.v; const o={};
  geo.eachLayer(l=>{ const p=l.feature.properties; if(p._ix||p._fwy||!p.name||!p.name.trim()||!segOk(p)) return;
    const name=streetCase[p.name.toLowerCase()]||p.name;
    const r=o[name]||(o[name]={ft:0,tx:0,hin:0}), ft=p.length_ft||0; r.ft+=ft; if(p.on_txdot) r.tx+=ft; if(p.on_hin) r.hin+=ft; });
  _lenCache={key, v:o}; return o;
}
// Compare a selected street with its peers, then rank its own intersections.
function selectedSurfaceStreet(){
  return !!selStreet && !selStreet.startsWith('__seg__') && [...selIds].some(id=>!seg2fwy[id]);
}


const viewSig=()=>[mode,sev,owner,district,sn,poly?poly.key:'',[...selY],[...selM],[...selD],[...selH],ymLo,ymHi,lightSel,ageSel,sexSel,facSel,roads].join('|');
// streets ranked within the current filters (not the street selection); shared by the table and the popups
function rankStreets(){
  const sig=viewSig(); if(_rankCache.sig===sig) return _rankCache.rows;
  // Count records once per segment, then use the same segment membership as
  // the profile. Shared crossings contribute once to each street, never to
  // an aggregate used for the citywide or area-wide totals.
  const bySegment=segmentTotals;
  const rows=[];
  for(const [nm,L] of Object.entries(streetLengths())){
    let f=0,s=0;
    const ids=new Set(collectStreetProps(nm).map(p=>p.seg_id));
    for(const id of ids){
      const counts=bySegment.get(id);
      if(counts){f+=counts.f;s+=counts.s;}
    }
    if(f+s)rows.push({nm,f,s,t:f+s,L});
  }
  rows.sort((a,b)=>b.t-a.t||b.f-a.f||a.nm.localeCompare(b.nm));
  _rankCache={sig, rows}; return rows;
}
function streetRankNow(name){
  if(!name || name.startsWith('__seg__')) return null;
  const rows=rankStreets(), i=rows.findIndex(r=>r.nm===name); if(i<0) return null;
  const rank=i+1; // same ordered position as the default table
  return {rank, total:rows.length};
}
// freeway sections one at a time, ramps by interchange or exit; shown when freeways are included
function rankFreeways(){
  const units={}, props={};
  geo.eachLayer(l=>{ const p=l.feature.properties; if(p._fwy) props[p.seg_id]=p; });
  for(const [sg,w] of segmentTotals){
    const pr=props[sg]; if(!pr)continue;
    const key = pr.road_class==='Ramp' ? 'g:'+pr.name : 's:'+sg;
    const u=units[key]||(units[key]={f:0,s:0,pr}); u.f+=w.f; u.s+=w.s; }
  const len={}; for(const sg in props){ const pr=props[sg]; if(!segOk(pr)) continue; const key=pr.road_class==='Ramp'?'g:'+pr.name:'s:'+sg; len[key]=(len[key]||0)+(pr.length_ft||0); }
  return Object.keys(units).map(k=>({k, ...units[k], t:units[k].f+units[k].s, ft:len[k]||0}))
    .sort((a,b)=>b.t-a.t||b.f-a.f||a.k.localeCompare(b.k));
}
function selectSegById(id,showMap=true){
  const layer=traffic.byId.get(id);
  if(layer)selectSeg(layer.feature.properties,true,showMap);
}
let _ixRank={sig:null,rows:null};
function rankIntersections(){   // within the current filters (not the selection), like the street table
  const sig=viewSig(); if(_ixRank.sig===sig) return _ixRank.rows;
  const agg={};
  for(const [sg,w] of segmentTotals)if(seg2ix[sg])agg[sg]=w;
  const rows=Object.keys(agg).map(id=>({id, f:agg[id].f, s:agg[id].s, t:agg[id].f+agg[id].s, p:ixProps[id]})).sort((a,b)=>b.t-a.t||b.f-a.f);
  _ixRank={sig, rows}; return rows;
}
function ixRankNow(id){
  const rows=rankIntersections(), i=rows.findIndex(r=>r.id===id); if(i<0) return null;
  const rank=i+1; // same ordered position as the default table
  return {rank, total:rows.length};
}
// year-to-date comparison uses the same complete months for every year.
function matchingMonths(){
  return Array.from({length:lastDataMonth()%12+1},(_,i)=>i+1);
}
function sameMonths(){
  const months=matchingMonths();
  return selM.size===months.length && months.every(m=>selM.has(m));
}
function toggleMatchedMonths(){
  const clear=sameMonths();
  selM.clear();
  if(!clear)for(const m of matchingMonths())selM.add(m);
}
function projectPeriods(opening,length){
  if(![12,24,36].includes(length)||!Number.isInteger(opening))return null;
  if(opening-length<vz.years[0]*12||opening+length>lastDataMonth())return null;
  return [opening-length,opening-1,opening+1,opening+length];
}
function periodTotals(windows,rows){
  const totals=windows.map(([from,to])=>{
    let months=0;
    for(let m=from;m<=to;m++)if(!selM.size||selM.has(m%12+1))months++;
    return {months,count:0,annual:null};
  });
  for(const p of rows){
    const m=p[6]*12+Number(p[7].slice(5,7))-1;
    if(!windows.some(([lo,hi])=>lo<=m&&m<=hi)||!timeOk(p,'year')||!inLens(p))continue;
    const [a,b]=wts(p);
    windows.forEach(([lo,hi],i)=>{if(lo<=m&&m<=hi)totals[i].count+=a+b;});
  }
  for(const t of totals)if(t.months)t.annual=t.count*12/t.months;
  return totals;
}
// --- stacked-bar charts (killed + seriously injured), all mode/year aware -----
function inLens(p){ return modeOkP(p) && inArea(p) && ownerOkP(p) && selOk(p); }   // lens + district + owner + selection (no severity filter)
// The by-year / time-of-day / day-of-week charts follow the SHOW toggle (sev).
// KSI mode: count only KSI, split dark=killed / light=seriously injured.
// All-crashes mode: count every crash, split dark=killed or seriously injured / light=other crashes.
// In both, f is the dark (top) series and s is the light (bottom) series.
function chartInc(p){ if(sev==='all') return true; const w=ppl(p); return w[0]+w[1]>0; }   // is this crash part of the view
function yearStacks(){ const f={},s={}; for(const p of chartRows()){ if(!timeOk(p)||!inLens(p))continue;
  const w=wts(p); if(!w[0]&&!w[1]) continue; const y=p[6]; f[y]=(f[y]||0)+w[0]; s[y]=(s[y]||0)+w[1]; } return {f,s}; }

function fmtTick(v){ v=Math.round(v); if(v<1000) return ''+v; const k=v/1000; return (k>=10?Math.round(k):Math.round(k*10)/10)+'k'; }
const AX={
  year: {cyc:false, set:()=>selY, n:()=>vz.years.length, val:i=>vz.years[i], idx:v=>vz.years.indexOf(v), fmt:v=>String(v)},
  month:{cyc:true,  set:()=>selM, n:()=>12, val:i=>i+1, idx:v=>v-1, fmt:v=>MONTHS[v-1]},
  dow:  {cyc:true,  set:()=>selD, n:()=>7,  val:i=>i,   idx:v=>v,   fmt:v=>DOW_LAB[v]},
  hour: {cyc:true,  set:()=>selH, n:()=>24, val:i=>i,   idx:v=>v,   fmt:v=>hourLabel(v)}
};
function _commitSel(dim){ if(dim==='year') ymLo=ymHi=null; render(); }
// the selected buckets as a contiguous arc {from,to,all} in index space (for the slider + labels).
// cyclical wrap is encoded as from>to (e.g. hour 18..6 = evening through morning).
function arcOf(dim){ const ax=AX[dim], S=ax.set(), n=ax.n();
  if(!S.size || S.size>=n) return {from:0,to:n-1,all:true};
  const sel=new Array(n).fill(false); S.forEach(v=>{ const i=ax.idx(v); if(i>=0)sel[i]=true; });
  if(!ax.cyc){ let lo=sel.indexOf(true), hi=n-1; while(hi>0&&!sel[hi])hi--; return {from:lo,to:hi,all:false}; }
  let from=0,to=n-1; for(let i=0;i<n;i++){ if(sel[i]&&!sel[(i-1+n)%n])from=i; if(sel[i]&&!sel[(i+1)%n])to=i; }
  return {from,to,all:false}; }
function facetLabel(dim){ const ax=AX[dim], arc=arcOf(dim); if(arc.all) return null;
  return arc.from===arc.to ? ax.fmt(ax.val(arc.from)) : (ax.fmt(ax.val(arc.from))+'–'+ax.fmt(ax.val(arc.to))); }
function drawTrend(){TrendCharts.time();}
const DOW_LAB=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function selectYear(y){ if(selY.size===1 && selY.has(y)) selY.clear(); else { selY.clear(); selY.add(y); } _commitSel('year'); }
function selectMonth(m){ if(selM.size===1 && selM.has(m)) selM.clear(); else { selM.clear(); selM.add(m); } _commitSel(); }
const hourLabel=h=> h==null?null : (h===0?'12 AM':h<12?h+' AM':h===12?'12 PM':(h-12)+' PM');
// nearest street segment to a crash, found geometrically at click time (crash
// points carry no segment link, so this avoids bloating crash_points.json).
// point-to-segment distance in a flat lon*cosLat / lat space (deg).
function _d2seg(px,py,ax,ay,bx,by){ const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;
  let t=l2>0?((px-ax)*dx+(py-ay)*dy)/l2:0; t=t<0?0:t>1?1:t;
  const cx=ax+t*dx,cy=ay+t*dy; return Math.hypot(px-cx,py-cy); }
function nearestSegProps(lat,lon){
  const cosL=Math.cos(lat*Math.PI/180), px=lon*cosL, py=lat;
  let best=null,bd=Infinity;
  geo.eachLayer(l=>{ const f=l.feature, c=f.geometry&&f.geometry.coordinates; if(!c||f.properties._ix)return;
    const lines=f.geometry.type==='MultiLineString'?c:[c];
    for(const line of lines){
      if(Math.abs(line[0][1]-lat)>0.02 && Math.abs(line[line.length-1][1]-lat)>0.02) continue;  // bbox prefilter
      for(let i=0;i+1<line.length;i++){
        const d=_d2seg(px,py, line[i][0]*cosL,line[i][1], line[i+1][0]*cosL,line[i+1][1]);
        if(d<bd){bd=d;best=f.properties;} } }
  });
  return (best && bd<0.0015) ? best : null;   // ~150 m cutoff
}
function showCrash(p){  // p=[lat,lon,sev,fatal,ped,bike,year,date,hour,yll,district,inc_tier]
  const sevTxt = p[3] ? 'Killed' : (p[2] ? 'Serious injury' : 'Other reported crash');
  const sevCol = p[3] ? '#7a1419' : (p[2] ? '#b4232a' : '#5b6672');
  const modeTxt = p[4] ? 'Pedestrian' : (p[5] ? 'Bicyclist' : 'Vehicle occupant');
  const when = p[7] || (p[6]!=null ? String(p[6]) : 'date unknown');
  const tm = hourLabel(p[8]);
  const rows=[];
  rows.push(['When', when + (tm?', '+tm:'')]);
  rows.push(['Mode', modeTxt]);
  if(p[10]) rows.push(['Council district', p[10]]);
  if(p[11]!=null) rows.push(['Neighborhood income', INC_LAB[p[11]]]);
  if(p[3] && p[9]) rows.push(['Years of life lost', Math.round(p[9])]);
  if(p[LT]) rows.push(['Lighting', LIGHT_LAB[p[LT]]]);
  if(p[FAC]) rows.push(['Factors recorded', FACTORS.filter(([bit])=>p[FAC]&bit).map(f=>f[1]).join(', ')]);
  if(p[PPL]) rows.push(['People hurt', p[PPL].map(c=>(((c>>5)&1)?'Killed':'Seriously injured')+', '+['in or on a vehicle','walking','biking'][c>>6]+', '+(((c>>2)&7)?'age '+AGE_LAB[(c>>2)&7].toLowerCase():'age not recorded')+((c&3)?', '+SEX_LAB[c&3].toLowerCase():'')).join('; ')]);
  // nearest street + its design, so a crash reads in context of the road it's on
  if(p[SEG]!=null && seg2ix[p[SEG]]) rows.push(['Location', 'At '+esc(ixProps[p[SEG]].name)]);
  if(p[RT]) rows.push(['Road', p[RT]===2 ? 'Toll road' : 'Freeway or ramp']);
  const sp=p[RT] ? null : nearestSegProps(p[0],p[1]);   // a freeway crash is not on the nearest city street
  const swTxt={both:'both sides',one_side:'one side',partial:'partial',none:'none mapped'};
  const street=[];
  if(sp){
    if(sp.lanes_final!=null) street.push(['Lanes', sp.lanes_final]);
    if(sp.roadway_width_ft!=null) street.push(['Roadway width', sp.roadway_width_ft+' ft']);
    if(sp.posted_speed_mph!=null) street.push(['Posted speed', sp.posted_speed_mph+' mph']);
    if(sp.sidewalk_presence) street.push(['Sidewalks', swTxt[sp.sidewalk_presence]||sp.sidewalk_presence]);
    if(sp.adt!=null) street.push(['Traffic volume', fmt(sp.adt)+' veh/day']);
    street.push(['Road owner', sp.on_txdot ? 'TxDOT (state)' : 'City of Houston']);
  }
  const kv=(k,v)=>'<div style="display:flex;justify-content:space-between;gap:16px">'
    +'<span style="color:#5b6672">'+k+'</span><span style="font-weight:600;text-align:right">'+v+'</span></div>';
  let h='<div style="font:13px/1.55 var(--sans);min-width:195px">'
    +'<div style="font-weight:700;font-size:14px;color:'+sevCol+';margin-bottom:5px">'+sevTxt+'</div>';
  if(sp) h+='<div style="font-weight:600;margin-bottom:4px">'+(sp.name||'(unnamed street)')
    +'<span style="color:#5b6672;font-weight:400">, '+sp.road_class+'</span></div>';
  for(const [k,v] of rows) h+=kv(k,v);
  if(street.length){
    h+='<div style="font-size:12px;font-weight:600;color:#15212b;margin:7px 0 3px">Street design</div>';
    for(const [k,v] of street) h+=kv(k,v);
  }
  h+='</div>';
  L.popup({closeButton:true,maxWidth:260}).setLatLng([p[0],p[1]]).setContent(h).openOn(map);
}

// road makeup for ONE clicked block (crash data is cross-filtered into the panels).
// includes a "View this whole street" action.
function _selProps(){ const out=[]; if(selIds.size) geo.eachLayer(l=>{ if(selIds.has(l.feature.properties.seg_id)) out.push(l.feature.properties); }); return out.slice(0,1); }
function groupWord(name, props){
  const p=props&&props[0]; if(!p||!p._fwy) return 'street';
  return p.road_class==='Ramp' ? (/interchange/.test(name)?'interchange':'ramps') : 'freeway direction';
}
const pieceWord=p=> !p ? 'block' : p._ix ? 'intersection' : !p._fwy ? 'block' : (p.road_class==='Ramp' ? 'ramp' : 'section');
function openInfoIx(p){
  const I=document.getElementById('info');
  const row=(k,v)=>'<div class="kv"><span class="k">'+k+'</span><span class="v">'+v+'</span></div>';
  const st=ix2streets[p.seg_id].filter(n=>streetIndex[n.toLowerCase()]);
  const b=ixRankNow(p.seg_id);
  I.innerHTML='<button class="x" aria-label="Clear selection" onclick="clearSel()">×</button>'
    +'<div class="hd"><div class="n">'+esc(p.name)+'</div><div class="c">Intersection, '+(p.on_txdot?'on a TxDOT (state) road':'City of Houston')+'</div></div>'
    +'<div class="g"><h4>This intersection</h4>'+row('Largest street', p.top_class||'n/a')+row('High Injury Network', p.on_hin?'Yes':'No')+'</div>'
    +(b ? '<div class="g" style="padding-top:0;font-size:12px"><b>#'+fmt(b.rank)+'</b> of '+fmt(b.total)+' intersections with '+(sev==='all'?'crashes':'people killed or seriously injured')+' in this view</div>' : '')
    +st.map((n,i)=>'<div class="g" style="padding-top:'+(i?0:2)+'px"><a href="#" class="view-ix-street" data-i="'+i+'" style="font-size:12.5px">View all of '+esc(n)+'</a></div>').join('');
  I.querySelectorAll('.view-ix-street').forEach(a=>a.onclick=e=>{ e.preventDefault(); selectStreet(st[+a.dataset.i], true); });
  const wasHidden=I.style.display!=='block'; I.style.display='block'; if(wasHidden) reveal(I);
}
function openInfoSeg(p){
  if(p._ix) return openInfoIx(p);
  const I=document.getElementById('info');
  const sw={both:'both sides',one_side:'one side',partial:'partial',none:'none mapped'}[p.sidewalk_presence]||'n/a';
  const row=(k,v)=>'<div class="kv"><span class="k">'+k+'</span><span class="v">'+v+'</span></div>';
  const hasName = !!(p.name && p.name.trim());
  // wired via JS below, not an inline onclick, so a name with quotes/apostrophes can't break it
  const whole = hasName
    ? '<div class="g" style="padding-top:2px"><a href="#" id="view-whole-street" style="font-size:12.5px">View '+(p._fwy?(p.road_class==='Ramp'?(/interchange/.test(p.name)?'the whole interchange':'all ramps at this exit'):'this whole direction'):'this whole street')+'</a></div>'
    : '';
  I.innerHTML='<button class="x" aria-label="Clear selection" onclick="clearSel()">×</button>'
    +'<div class="hd"><div class="n">'+esc(p.label||p.name||'(unnamed street)')+'</div><div class="c">'+p.road_class
      +', '+(p.on_txdot?'TxDOT (state)':'City of Houston')+'</div></div>'
    +(p._fwy ? ('<div class="g"><h4>This '+pieceWord(p)+'</h4>'+row('Length',(p.length_ft/5280).toFixed(2)+' mi')
        +row('Kind', p.road_class==='Ramp' ? (/interchange/.test(p.name) ? 'Connector, part of '+esc(p.name) : 'Ramp, part of '+esc(p.name)) : 'Main lanes, one direction, between ramps')+'</div>')
      : ('<div class="g"><h4>Road makeup of this block</h4>'
      +row('Lanes',(p.lanes_final!=null?p.lanes_final:'n/a'))
      +row('Roadway width',(p.roadway_width_ft!=null?p.roadway_width_ft+' ft':'n/a'))
      +row('Posted speed',(p.posted_speed_mph!=null?p.posted_speed_mph+' mph':'n/a'))
      +row('Sidewalks',sw)
      +row('Traffic volume',(p.adt!=null?fmt(p.adt)+' veh/day':'n/a'))+'</div>'))
    +(()=>{ const b=p._fwy ? null : streetRankNow(p.name); return b
      ? '<div class="g" style="padding-top:0;font-size:12px"><b>#'+fmt(b.rank)+'</b> of '+fmt(b.total)+' streets with '+(sev==='all'?'crashes':'people killed or seriously injured')+' in this view, including intersections</div>'
      : ''; })()
    +'<div class="g" style="padding-top:0;font-size:11.5px;color:var(--muted)">Crash data for this '+pieceWord(p)+' is available in Trends.'+(p._fwy?'':' Crashes at the intersections at either end count for those intersections.')+'</div>'
    +whole;
  if(hasName){ const vw=document.getElementById('view-whole-street');
    if(vw) vw.onclick=e=>{ e.preventDefault(); selectStreet(p.name, true); }; }
  const wasHidden=I.style.display!=='block'; I.style.display='block'; if(wasHidden) reveal(I);
}
function openInfoStreet(name, allProps){
  const I=document.getElementById('info');
  const props=allProps.filter(p=>!p._ix), nIx=allProps.length-props.length;   // blocks; the street's intersections are counted apart
  // range "min–max" (or single value if uniform) for design fields that don't add up
  const range=(f,suf)=>{ const vs=props.map(p=>p[f]).filter(v=>v!=null);
    if(!vs.length) return 'n/a';
    const mn=Math.min(...vs), mx=Math.max(...vs); suf=suf||'';
    return mn===mx ? (fmt(mn)+suf) : (fmt(mn)+'–'+fmt(mx)+suf); };
  // predominant sidewalk value across the selected blocks
  const swMap={both:'both sides',one_side:'one side',partial:'partial',none:'none mapped'};
  const swCount={}; for(const p of props){ const v=p.sidewalk_presence; if(v) swCount[v]=(swCount[v]||0)+1; }
  let swTop=null,swN=-1; for(const k in swCount){ if(swCount[k]>swN){swN=swCount[k];swTop=k;} }
  const sw=swTop?(swMap[swTop]||swTop):'n/a';
  const miles=props.reduce((a,p)=>a+(p.length_ft||0),0)/5280;
  const cls=props[0]?props[0].road_class:'';
  const nBlocks=props.length;
  const txN=props.filter(p=>p.on_txdot).length;
  const owner = txN===0?'City of Houston' : txN===nBlocks?'TxDOT (state)' : 'City + TxDOT';
  const row=(k,v)=>'<div class="kv"><span class="k">'+k+'</span><span class="v">'+v+'</span></div>';
  const title=name.startsWith('__seg__')?'(unnamed street)':name;
  I.innerHTML='<button class="x" aria-label="Clear selection" onclick="clearSel()">×</button>'
    +'<div class="hd"><div class="n">'+esc(title)+'</div><div class="c">'+cls+', '+owner
      +', '+nBlocks+' '+(props[0]&&props[0]._fwy?(cls==='Ramp'?'ramp piece':'section'):'block')+(nBlocks!==1?'s':'')+(nIx?' and '+fmt(nIx)+' intersection'+(nIx!==1?'s':''):'')+', '+miles.toFixed(2)+' mi</div></div>'
    +(props[0]&&props[0]._fwy ? '' : ('<div class="g"><h4>Road makeup</h4>'
      +row('Lanes',range('lanes_final'))
      +row('Roadway width',range('roadway_width_ft',' ft'))
      +row('Posted speed',range('posted_speed_mph',' mph'))
      +row('Sidewalks',sw)
      +row('Traffic volume',range('adt',' veh/day'))+'</div>'))
    +(()=>{ const b=StreetSection.current?null:streetRankNow(name); return b
      ? '<div class="g" style="padding-top:0;font-size:12px"><b>#'+fmt(b.rank)+'</b> of '+fmt(b.total)+' streets with '+(sev==='all'?'crashes':'people killed or seriously injured')+' in this view, including intersections</div>'
      : ''; })()
    +'<div class="g" style="padding-top:0;font-size:11.5px;color:var(--muted)">Crash data for this '+groupWord(name,props)+(nIx?', including its intersections,':'')+' is available in Trends.</div>';
  const wasHidden=I.style.display!=='block'; I.style.display='block'; if(wasHidden) reveal(I);
}

document.querySelectorAll('input[name=sev]').forEach(r=>r.onchange=()=>{sev=document.querySelector('input[name=sev]:checked').value; render();});
document.querySelectorAll('input[name=view]').forEach(r=>r.onchange=()=>{view=document.querySelector('input[name=view]:checked').value; render();});
document.querySelectorAll('input[name=owner]').forEach(r=>r.onchange=()=>{owner=document.querySelector('input[name=owner]:checked').value; render();});
document.getElementById('hin').onchange=e=>{
  if(e.target.checked){ refreshHinClip(); hinLayer.addTo(map); } else if(map.hasLayer(hinLayer)){ map.removeLayer(hinLayer); }
  drawLegend(); updateResetBtn(); syncWhoWhenUI(); syncURL();   // HIN is part of the view, so it counts toward "off-default"
};
document.getElementById('roadsel').onchange=e=>setRoads(e.target.value);
// ---- Schools / Parks overlays (loaded on first use) ---------------------------
// Schools draw on the shared canvas renderer (so the printable report captures
// them); parks fill in their own pane beneath the street shading.
let schoolsLayer=null, parksLayer=null;
const SCHOOL_C='#1f5fbf', PARK_C='#2e8b57';
map.createPane('parksPane'); map.getPane('parksPane').style.zIndex=350;
const parksRenderer=L.canvas({pane:'parksPane'});
function _spLoad(file){ return fetch(file,{cache:'no-cache'}).then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); }); }
function setOverlay(kind, on){
  const box=document.getElementById(kind), note=document.getElementById('sp-note');
  const have = kind==='schools' ? schoolsLayer : parksLayer;
  if(on && !have){
    box.disabled=true; note.textContent='Loading '+kind+'…'; updateResetBtn();
    _spLoad(kind+'.geojson').then(g=>{
      if(kind==='schools'){
        schoolsLayer=L.geoJSON(g,{pointToLayer:(f,ll)=>L.circleMarker(ll,{renderer,radius:4.5,color:'#fff',weight:1.2,fillColor:SCHOOL_C,fillOpacity:.95}),
          onEachFeature:(f,l)=>{ const p=f.properties; l.bindPopup('<div style="font:13px/1.5 var(--sans)"><div style="font-weight:700">'+p.name+'</div>'
            +'<div style="color:#5b6672">Grades '+p.grades+', '+p.district+(p.charter?' (charter)':'')+'</div></div>'); }});
      } else {
        parksLayer=L.geoJSON(g,{renderer:parksRenderer,interactive:false,style:{color:PARK_C,weight:1,opacity:.8,fillColor:PARK_C,fillOpacity:.22}});
      }
      box.disabled=false; note.textContent=''; setOverlay(kind, box.checked);
    }).catch(()=>{ box.disabled=false; box.checked=false; note.textContent='Could not load '+kind+'. Try again.'; updateResetBtn();syncURL(); });
    return;
  }
  if(have){ if(on) have.addTo(map); else if(map.hasLayer(have)) map.removeLayer(have); }
  drawLegend(); updateResetBtn(); syncWhoWhenUI(); syncURL();
}
document.getElementById('schools').onchange=e=>setOverlay('schools', e.target.checked);
document.getElementById('parks').onchange=e=>setOverlay('parks', e.target.checked);
document.getElementById('reset').onclick=resetAll;
document.getElementById('blink').onclick=()=>{ document.getElementById('filters').close(); Dashboard.openMap(); doBlink(); };
// range-reset links (used by the chart sub text)
function resetYearRange(){ selY.clear(); _commitSel('year'); }
function resetHourRange(){ selH.clear(); _commitSel(); }
function resetDowRange(){ selD.clear(); _commitSel(); }
// ---- sidebar When / Who controls -------------------------------------------
// The selects write the same facet Sets the rest of the page reads (selY/selM/selD/selH),
// so links, the report and every chart keep working. A Set that matches no preset
// (an old shared link) shows as "Custom".
const HOUR_BANDS=[['','All day',[]],['night','Late night, 12 AM to 6 AM',[0,1,2,3,4,5]],['am','Morning, 6 AM to 10 AM',[6,7,8,9]],
  ['mid','Midday, 10 AM to 3 PM',[10,11,12,13,14]],['pm','Afternoon, 3 PM to 7 PM',[15,16,17,18]],['eve','Evening, 7 PM to 12 AM',[19,20,21,22,23]]];
const DOW_OPTS=[['','All days',[]],['wk','Weekdays',[0,1,2,3,4]],['we','Weekends',[5,6]]].concat(
  ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((d,i)=>['d'+i,d,[i]]));
const _sameSet=(S,a)=> S.size===a.length && a.every(v=>S.has(v));
function _opts(sel, list){ sel.innerHTML=list.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join(''); }
function setupWhenUI(){
  _opts(document.getElementById('mosel'), [['','All months']].concat(MONTHS.map((m,i)=>[i+1,m])));
  _opts(document.getElementById('dowsel'), DOW_OPTS);
  _opts(document.getElementById('hrsel'), HOUR_BANDS);
  document.getElementById('mosel').onchange=e=>{ if(e.target.value==='custom')return; selM.clear(); if(e.target.value) selM.add(+e.target.value); render(); };
  document.getElementById('dowsel').onchange=e=>{ if(e.target.value==='custom') return; selD.clear(); const o=DOW_OPTS.find(x=>x[0]===e.target.value); if(o) o[2].forEach(v=>selD.add(v)); render(); };
  document.getElementById('hrsel').onchange=e=>{ if(e.target.value==='custom') return; selH.clear(); const o=HOUR_BANDS.find(x=>x[0]===e.target.value); if(o) o[2].forEach(v=>selH.add(v)); render(); };
  document.getElementById('lightsel').onchange=e=>{ lightSel=+e.target.value; render(); };
  document.getElementById('facsel').onchange=e=>{ facSel=+e.target.value; render(); };
  document.querySelectorAll('.secd').forEach(d=>d.addEventListener('toggle',()=>map.invalidateSize()));
  document.getElementById('agesel').onchange=e=>{ ageSel=+e.target.value; render(); };
  document.querySelectorAll('input[name=sexf]').forEach(r=>r.onchange=()=>{ sexSel=+document.querySelector('input[name=sexf]:checked').value; render(); });
}
function timeChoice(list,S,dim){
  const opt=list.find(o=>_sameSet(S,o[2]));
  if(opt)return opt[1];
  if(dim==='hour' && S.size===1){ const hr=[...S][0];return hourLabel(hr)+' to '+hourLabel((hr+1)%24); }
  return rangeStr([...S].sort((a,b)=>a-b),v=>dim==='hour'?hourLabel(v):DOW_LAB[v]);
}
function _syncSel(sel, list, S){   // pick the option matching Set S, adding a "Custom" option when none does
  const hit=list.find(o=>_sameSet(S,o[2])); let c=sel.querySelector('option[value="custom"]');
  if(hit){ if(c) c.remove(); sel.value=hit[0]; }
  else { if(!c){ c=document.createElement('option'); c.value='custom'; sel.appendChild(c); } c.textContent=S===selM?facetLabel('month'):timeChoice(list,S,list===DOW_OPTS?'dow':'hour'); sel.value='custom'; }
}
let _secPrev={};
function syncWhoWhenUI(){
  _syncSel(document.getElementById('mosel'),[['','All months',[]],...MONTHS.map((m,i)=>[i+1,m,[i+1]])],selM);
  _syncSel(document.getElementById('dowsel'), DOW_OPTS, selD);
  _syncSel(document.getElementById('hrsel'), HOUR_BANDS, selH);
  document.getElementById('lightsel').value=lightSel; document.getElementById('agesel').value=ageSel;
  document.getElementById('facsel').value=facSel;
  // count active filters per section; open a section when one of its filters turns on
  const hinOn=['hin','schools','parks'].some(k=>(document.getElementById(k)||{}).checked);
  const act={where:district!==null||sn!==null||!!poly, who:!!ageSel+!!sexSel,
    when:(selM.size>0)+(selD.size>0)+(selH.size>0), circumstances:!!lightSel+!!facSel,
    roads:(owner!=='all')+(roads!=='streets' && matchMedia('(max-width:1080px)').matches), map:(sev!=='ksi')+(view!=='streets')+hinOn};
  for(const k in act){ const n=+act[k], el=document.getElementById('secn-'+k); if(!el) continue;
    el.textContent=n?n+' on':''; const d=el.closest('details'); if(n>(_secPrev[k]||0) && d && !d.open) d.open=true; _secPrev[k]=n; }
  const sx=document.querySelector('input[name=sexf][value="'+sexSel+'"]'); if(sx) sx.checked=true;
}
// share: copy the current URL (syncURL keeps it in step with the active filters/selection)
let _shareTimer=null;
document.getElementById('share').onclick=async()=>{
  if(document.body.dataset.page==='rankings')flushPanels('rankings');
  syncURL();
  const url=location.href, notice=document.getElementById('share-notice');
  // on touch devices, offer the native share sheet; fall through to copy if it's dismissed-with-error or absent
  if(navigator.share && window.matchMedia && window.matchMedia('(pointer:coarse)').matches){
    try{ await navigator.share({title:document.title, url}); return; }
    catch(e){ if(e && e.name==='AbortError') return; }   // user cancelled the sheet: do nothing
  }
  let ok=true;
  try{ await navigator.clipboard.writeText(url); }
  catch(e){   // older browsers / non-secure context: fall back to a hidden textarea
    try{ const ta=document.createElement('textarea'); ta.value=url; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.select(); ok=document.execCommand('copy'); ta.remove(); }
    catch(_){ ok=false; }
  }
  if(_shareTimer) clearTimeout(_shareTimer);
  if(ok) notice.textContent='Link copied';
  else { window.prompt('Copy this dashboard link',url); }
  _shareTimer=setTimeout(()=>{ notice.textContent=''; }, 2200);
};
