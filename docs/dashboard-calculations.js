// Spatial and temporal predicates, person-level counts and road aggregation.
const inDist=d=>district===null || d===district;   // is this segment/crash in the active district?
// Super Neighborhood filter (mutually exclusive with district; only one is ever
// non-null). s is a Super Neighborhood POLYID; segments/crashes in no SN are excluded
// when an SN is active.
const snOk=s=>sn===null || s===sn;
// combined "area" tests (district AND super-neighborhood), by data shape:
// Polygon areas (TIRZs, management districts, HPD divisions, ZIPs, tracts) are not tagged on the data; they are
// tested in the browser against the selected boundary: crashes by their point,
// segments by their midpoint. Results are cached per selection (poly.key), so the
// ~0.3 s grid-accelerated pass happens once per area, lazily, on first render.
const POLY_TYPES={
  mgmt:{file:'areas_mgmt.geojson', label:'Management district', pick:'Choose a district'},
  tirz:{file:'areas_tirz.geojson', label:'TIRZ', pick:'Choose a TIRZ'},
  hpd:{file:'areas_hpd.geojson', label:'HPD patrol division', pick:'Choose a division'},
  zip:{file:'areas_zip.geojson', label:'ZIP code', pick:'Choose a ZIP code'},
  tract:{file:'areas_tract.geojson', label:'Census tract', pick:'Choose a tract'}};
let poly=null, polyLayer=null, polyKey=0, wantArea=null, _segIn={}, _areaPicking=false;   // _areaPicking: a kind is chosen, no area yet
const _polyFeats={}, seg2mid={};
const inPoly=p=>{ if(!poly) return true; if(p._pk!==poly.key){ p._pk=poly.key; p._pin=poly.test(p[1],p[0]); } return p._pin; };
function inPolySeg(id){ if(!poly) return true; let v=_segIn[id];
  if(v===undefined){ const m=seg2mid[id]; v=_segIn[id]= m ? poly.test(m[0],m[1]) : false; } return v; }
const inArea=p=>inDist(p[10]) && snOk(p[CSN]) && inPoly(p);             // crash array
const inAreaProp=p=>inDist(p.district) && snOk(p.sn) && inPolySeg(p.seg_id);      // segment feature.properties (or selSeg)
const inAreaSeg=seg=>inDist(seg2dist[seg]) && snOk(seg2sn[seg]) && inPolySeg(seg);  // by seg_id
// fast point-in-polygon: a grid over the boundary's bbox marks cells as inside,
// outside, or crossed by an edge; only points in edge cells get the exact test
function polyTester(geom, N){
  N=N||128; const P=geom.type==='Polygon'?[geom.coordinates]:geom.coordinates;
  let a=1e9,b=1e9,c=-1e9,d=-1e9;
  for(const pg of P) for(const r of pg) for(const q of r){ if(q[0]<a)a=q[0]; if(q[1]<b)b=q[1]; if(q[0]>c)c=q[0]; if(q[1]>d)d=q[1]; }
  const exact=(x,y)=>{ for(const pg of P){ if(!_ringHas(x,y,pg[0])) continue; let hole=false;
    for(let k=1;k<pg.length;k++) if(_ringHas(x,y,pg[k])){ hole=true; break; } if(!hole) return true; } return false; };
  const cw=(c-a)/N||1e-9, ch=(d-b)/N||1e-9, st=new Uint8Array(N*N);   // 1 edge, 2 in, 3 out
  for(const pg of P) for(const r of pg) for(let i=0,j=r.length-1;i<r.length;j=i++){
    const x0=Math.max(0,Math.floor((Math.min(r[i][0],r[j][0])-a)/cw)), x1=Math.min(N-1,Math.floor((Math.max(r[i][0],r[j][0])-a)/cw));
    const y0=Math.max(0,Math.floor((Math.min(r[i][1],r[j][1])-b)/ch)), y1=Math.min(N-1,Math.floor((Math.max(r[i][1],r[j][1])-b)/ch));
    for(let X=x0;X<=x1;X++) for(let Y=y0;Y<=y1;Y++) st[Y*N+X]=1; }
  for(let Y=0;Y<N;Y++) for(let X=0;X<N;X++){ const k=Y*N+X; if(!st[k]) st[k]=exact(a+(X+.5)*cw,b+(Y+.5)*ch)?2:3; }
  return (x,y)=>{ if(x<a||x>c||y<b||y>d) return false;
    const v=st[Math.min(N-1,Math.floor((y-b)/ch))*N+Math.min(N-1,Math.floor((x-a)/cw))];
    return v===2 ? true : v===3 ? false : exact(x,y); };
}
const titleCase=s=>String(s||'').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
const ownerOk=otx=>owner==='all' || (owner==='city' && !otx) || (owner==='txdot' && otx);  // otx: on_txdot (truthy/1)
// crash-row owner test: toll-road crashes (p[RT]===2, freeway toggle only) belong to neither City nor TxDOT
const ownerOkP=p=> p[SEG]==null || p[RT]===2 ? owner==='all' : ownerOk(p[13]);
// is a street segment / freeway section in view? Freeway sections show only with the Freeways
// toggle on; toll-road sections, like toll crashes, only under Road owner: All.
const segOk=p=> inAreaProp(p) && (!p._fwy || fwyOn) && (frontOn || p.road_class!=='Frontage road') && (p.road_class==='Toll road' ? owner==='all' : ownerOk(p.on_txdot));
const segIdOk=sg=> inAreaSeg(sg) && (!seg2fwy[sg] || fwyOn) && (frontOn || !seg2front[sg]) && (seg2toll[sg] ? owner==='all' : ownerOk(seg2tx[sg]));
let seg2fwy={}, seg2toll={}, seg2front={};
// intersections (polygons, intersections.packed.json): crashes inside one belong to it, not to a block
let seg2ix={}, ix2streets={}, ix2corr={}, ixProps={}, ixLayers=[], ixIndex={}, streetCase={}, _ixDotMin=1;
const IX_ALL_ZOOM=13;   // below this, only the top fifth of intersections are shaded
// freeway toggle: cityPts are the default crashes; fwyPts load on first use and are appended to pts
let fwyOn=false, cityPts=[], fwyPts=null, wantFwy=false;
let roads='streets', frontOn=false, streetPts=null, wantRoads=null;   // roads: 'streets' (default) | 'frontage' | 'freeways'
const SEG=14;   // crash-point field index: nearest segment id (for the click-to-filter)
const LT=21, FAC=22, PPL=23, RT=24;   // lighting code, contributing-factor bits, people codes, freeway road_type

// ---- HIN overlay clipping ---------------------------------------------------
// The HIN geojson carries no district/SN tags, so each segment is tagged with the
// area its midpoint falls in (point-in-polygon, the same rule the pipeline uses for
// super neighborhoods). That lets the overlay be trimmed to the selected area, in
// both the live map and the printable report (which captures the live map canvas).
function _ringHas(x,y,r){ let inside=false;   // ray casting; r = [[lng,lat],...]
  for(let i=0,j=r.length-1;i<r.length;j=i++){ const xi=r[i][0],yi=r[i][1],xj=r[j][0],yj=r[j][1];
    if(((yi>y)!==(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) inside=!inside; }
  return inside; }
function _polyHas(x,y,rings){ if(!_ringHas(x,y,rings[0])) return false;   // inside outer ring...
  for(let k=1;k<rings.length;k++){ if(_ringHas(x,y,rings[k])) return false; } return true; }  // ...and not in a hole
function _geomHas(x,y,g){ if(!g) return false;
  if(g.type==='Polygon') return _polyHas(x,y,g.coordinates);
  if(g.type==='MultiPolygon'){ for(const poly of g.coordinates){ if(_polyHas(x,y,poly)) return true; } return false; }
  return false; }
function _bboxOf(g){ let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;   // [minLng,minLat,maxLng,maxLat]
  (function walk(co){ if(typeof co[0]==='number'){ if(co[0]<a)a=co[0]; if(co[1]<b)b=co[1]; if(co[0]>c)c=co[0]; if(co[1]>d)d=co[1]; } else co.forEach(walk); })(g.coordinates);
  return [a,b,c,d]; }
function _areaOf(x,y){   // {dist, snid} the point falls in (bbox pre-filter, then PIP); nulls if none
  let dist=null, snid=null;
  for(const f of distFeats){ const bb=f._bb||(f._bb=_bboxOf(f.geometry)); if(x>=bb[0]&&x<=bb[2]&&y>=bb[1]&&y<=bb[3] && _geomHas(x,y,f.geometry)){ dist=f.properties.DISTRICT; break; } }
  for(const f of snFeats){ const bb=f._bb||(f._bb=_bboxOf(f.geometry)); if(x>=bb[0]&&x<=bb[2]&&y>=bb[1]&&y<=bb[3] && _geomHas(x,y,f.geometry)){ snid=+f.properties.POLYID; break; } }
  return {dist, snid}; }
function _lineMid(g){   // representative interior point [lng,lat] of the longest part of a (Multi)LineString (or a polygon's middle)
  if(g.type==='Polygon'){ const r=g.coordinates[0]; let x=0,y=0; for(const q of r){ x+=q[0]; y+=q[1]; } return [x/r.length, y/r.length]; }
  const parts = g.type==='MultiLineString' ? g.coordinates : [g.coordinates];
  let best=parts[0], bestLen=-1;
  for(const part of parts){ let L=0; for(let i=1;i<part.length;i++) L+=Math.hypot(part[i][0]-part[i-1][0], part[i][1]-part[i-1][1]); if(L>bestLen){ bestLen=L; best=part; } }
  let half=bestLen/2, acc=0;
  for(let i=1;i<best.length;i++){ const seg=Math.hypot(best[i][0]-best[i-1][0], best[i][1]-best[i-1][1]);
    if(acc+seg>=half){ const t=seg===0?0:(half-acc)/seg; return [best[i-1][0]+(best[i][0]-best[i-1][0])*t, best[i-1][1]+(best[i][1]-best[i-1][1])*t]; } acc+=seg; }
  return best[Math.floor(best.length/2)] || best[0]; }
function tagHIN(feats){ feats.forEach(f=>{ const m=_lineMid(f.geometry); const a=_areaOf(m[0],m[1]);
  f.properties=f.properties||{}; f.properties._dist=a.dist; f.properties._sn=a.snid; f.properties._mid=m; }); }
function _hinShow(f){ const p=f.properties||{}; return inDist(p._dist) && snOk(p._sn) && (!poly || (p._mid && poly.test(p._mid[0],p._mid[1]))); }   // visible only inside the active area
const _hinCasingStyle=f=> _hinShow(f) ? {color:'#ffffff',weight:6,opacity:.7,lineCap:'round'} : {opacity:0,weight:0};
const _hinCoreStyle  =f=> _hinShow(f) ? {color:HINCOLOR,weight:2.6,opacity:.95,lineCap:'round'} : {opacity:0,weight:0};
function refreshHinClip(){ if(hinCasing) hinCasing.setStyle(_hinCasingStyle); if(hinCore) hinCore.setStyle(_hinCoreStyle); }
const CSN=15;   // crash-point field index: Super Neighborhood POLYID
// clicking a street/segment cross-filters the whole dashboard: when a selection is
// active, every crash panel narrows to crashes on the selected segment(s).
const selOk=p=>selIds.size===0 || selIds.has(p[SEG]);
// any facet active on a dimension? (a non-empty selection set)
const yrNarrow=()=> selY.size>0;
const hrNarrow=()=> selH.size>0;
const dowNarrow=()=> selD.size>0;
const mrActive=()=> ymLo!=null;
// Use the same inclusive date bounds for the dashboard and report builder.
function lastDataMonth(){
  return DATA_END ? +DATA_END.slice(0,4)*12 + +DATA_END.slice(5,7)-1 : vz.years.at(-1)*12+11;
}
function setDateRange(lo,hi){
  const end=lastDataMonth(), yLo=Math.floor(lo/12), yHi=Math.floor(hi/12);
  selY.clear(); ymLo=ymHi=null;
  if(lo<=vz.years[0]*12 && hi>=end) return;
  if(lo===yLo*12 && (hi===yHi*12+11 || hi>=end)){
    for(let y=yLo;y<=yHi;y++) selY.add(y);
  }else { ymLo=lo; ymHi=hi; }
}
function ymStr(ym, short){ const y=Math.floor(ym/12), m=ym%12; return (short?MONTHS[m].slice(0,3):MONTHS[m])+' '+y; }
// Mon=0..Sun=6 weekday for a "YYYY-MM-DD" date string.
const dowOf=ds=>weekday(ds);
// a sorted list -> "a", "a–b" (contiguous), "a, b, c" (a few), or "N selected"
function rangeStr(arr, fmt){ if(!arr.length) return ''; if(arr.length===1) return fmt(arr[0]);
  const contig=arr.every((v,i)=> i===0 || v===arr[i-1]+1);
  if(contig) return fmt(arr[0])+'–'+fmt(arr[arr.length-1]);
  return arr.length<=3 ? arr.map(fmt).join(', ') : arr.length+' selected'; }
// year+month label for the active selection (or the report month-range, or the full span)
function timeSpan(short){
  if(mrActive()){
    const range=ymLo===ymHi ? ymStr(ymLo,short) : ymStr(ymLo,short)+'–'+ymStr(ymHi,short);
    return selM.size ? facetLabel('month')+' only, '+range : range;
  }
  const yl=facetLabel('year'), ml=facetLabel('month');   // arc-aware (handles wrap), null when the axis is "all"
  const yStr = yl!==null ? yl : (vz.years[0]+'–'+vz.years[vz.years.length-1]);   // all-years totals include the partial current year
  if(ml!==null) return ml+' '+yStr;
  return yStr;
}
function timeSuffix(short){ return (mrActive()||selY.size||selM.size) ? (', '+timeSpan(short)) : ''; }
function totalsSpan(){ const one = selY.size===1 && !selM.size && !mrActive();
  return (one?'totals in ':'totals over ')+timeSpan(false); }
// derive the legacy year/month/yrLo../hr/dow vars from the facet Sets so the many existing
// readers (labels, KPIs, report prefill) keep working. Called at the top of render().
function syncDerived(){ if(!vz) return; const Y=vz.years;
  if(selY.size){ const a=[...selY].sort((x,y)=>x-y); yrLo=a[0]; yrHi=a[a.length-1]; year=(selY.size===1?a[0]:null); }
  else { yrLo=Y[0]; yrHi=Y[Y.length-1]; year=null; }
  month = selM.size===1 ? [...selM][0] : null;
  if(selH.size){ const a=[...selH].sort((x,y)=>x-y); hrLo=a[0]; hrHi=a[a.length-1]; } else { hrLo=0; hrHi=23; }
  if(selD.size){ const a=[...selD].sort((x,y)=>x-y); dowLo=a[0]; dowHi=a[a.length-1]; } else { dowLo=0; dowHi=6; }
}
function deriveYear(){ syncDerived(); }   // back-compat alias for old callers
// unified filter predicate for the time and who filters. skip names the filters to
// ignore (e.g. 'hour,dow') so a chart can show its own full distribution while still
// following every other filter.
function timeOk(p, skip){
  const sk=d=> !!skip && skip.indexOf(d)>=0;
  if(!sk('year')){
    if(mrActive()){ const d=p[7]; if(!d) return false; const ym=p[6]*12+(+d.slice(5,7)-1); if(ym<ymLo || ym>ymHi) return false; }
    else if(selY.size && !selY.has(p[6])) return false;
  }
  if(!sk('month') && selM.size){ const m=p[7]?+p[7].slice(5,7):0; if(!selM.has(m)) return false; }
  if(!sk('hour') && selH.size){ if(p[8]==null || !selH.has(p[8])) return false; }
  if(!sk('dow') && selD.size){ if(!p[7] || !selD.has(dowOf(p[7]))) return false; }
  if(!sk('light') && lightSel && (lightSel===9 ? !DARK.includes(p[LT]) : p[LT]!==lightSel)) return false;
  if(!sk('fac') && facSel && !(p[FAC]&facSel)) return false;
  const a=ageSel && !sk('age'), x=sexSel && !sk('sex');
  if(a || x){ const pp=p[PPL]; if(!pp) return false;   // only people killed or seriously injured carry age/sex
    if(!pp.some(c=> (sk('mode') || mode==='all' || (c>>6)===TRAVEL[mode]) && (!a || ((c>>2)&7)===ageSel) && (!x || (c&3)===sexSel))) return false; }
  return true;
}
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const FATAL_C='#a3302a', SERIOUS_C='#df735c';   // stacked bars: killed / seriously injured (same as --fatal / --serious)
// shared mode test: ped/bike flags -> does this crash belong to the active lens?
function modeMatch(ped, bike){
  return mode==='all' || (mode==='ped'&&ped) || (mode==='bike'&&bike) || (mode==='veh'&&!ped&&!bike);
}
// --- counting people, not crashes ---------------------------------------------
// With "Killed or seriously injured", every count is of PEOPLE, from each crash's person
// records (p[PPL] codes: 64*travel + 32*killed + 4*age group + sex; travel 0 in or on a
// vehicle, 1 walking, 2 biking). Travel mode, age and sex pick people, so "walking"
// means people who were walking, and a crash that kills two people counts two. A crash
// is included when at least one of its people matches. With "All crashes", counts are
// of crashes (top series = crashes that killed or seriously injured someone).
const TRAVEL={veh:0, ped:1, bike:2}, TRAVEL_KEY=['veh','ped','bike'];
function ppl(p, skip){   // [killed, seriously injured] people in this crash matching the filters (skip one: 'mode'|'age'|'sex')
  const pp=p[PPL]; if(!pp) return [0,0];
  const tm=(mode==='all'||skip==='mode')?-1:TRAVEL[mode], ag=skip==='age'?0:ageSel, sx=skip==='sex'?0:sexSel;
  let k=0, a=0;
  for(const c of pp){ if(tm>=0 && (c>>6)!==tm) continue; if(ag && ((c>>2)&7)!==ag) continue; if(sx && (c&3)!==sx) continue;
    if((c>>5)&1) k++; else a++; }
  return [k,a];
}
function wts(p, skip){ if(sev==='all') return p[2]?[1,0]:[0,1]; return ppl(p, skip); }   // [top, bottom] this crash adds to a chart
const modeOkP=p=> sev==='all' ? modeMatch(p[4],p[5]) : true;   // people mode: ppl() applies the travel mode
function crashIn(p){ if(sev==='all') return modeMatch(p[4],p[5]); const w=ppl(p); return w[0]+w[1]>0; }   // is this crash part of the view
// Per-segment counts use the same records and point-level filters as the profile.
let segmentTotals=new Map();
function computeCounts(){
  activeCounts={};
  segmentTotals=new Map();
  for(const p of (sev==='ksi'?injuryRows:pts)){
    const seg=p[SEG];
    if(seg==null || !modeOkP(p) || !inArea(p) || !ownerOkP(p) || !timeOk(p) || !segIdOk(seg))continue;
    const [a,b]=wts(p);
    if(!a&&!b)continue;
    let bucket=segmentTotals.get(seg);
    if(!bucket){bucket={f:0,s:0};segmentTotals.set(seg,bucket);}
    bucket.f+=a;bucket.s+=b;
    activeCounts[seg]=bucket.f+bucket.s;
  }
  const r=buildRamp(activeCounts); if(sev==="ksi") r.breaks=[1,3,5]; _breaks=r.breaks; _segCap=r.cap; _segMax=r.max;
  { const iv=[]; for(const k in activeCounts) if(seg2ix[k] && activeCounts[k]>0) iv.push(activeCounts[k]);   // zoomed out, only the top fifth of intersections show as dots
    iv.sort((a,b)=>a-b); _ixDotMin=iv.length ? Math.max(1, iv[Math.floor(0.8*(iv.length-1))]) : 1; }
  _shownCount=0; for(const k in activeCounts) _shownCount+=activeCounts[k];   // ~crashes shown, for the Blink button
}
// Geometric color breaks for a counts map. The scale tops out at the 97th
// percentile of nonzero values, not the max, so a single 773-crash outlier
// doesn't squash every other street into the palest bucket. Values above the cap
// just clamp to the deepest red. Returns the cap + true max for the legend.
function buildRamp(counts){
  const vals=[]; for(const k in counts){ const v=counts[k]; if(v>0) vals.push(v); }
  vals.sort((a,b)=>a-b);
  const max=vals.length?vals[vals.length-1]:0;
  const cap=vals.length?Math.max(4, vals[Math.floor(0.97*(vals.length-1))]):2;
  const M=Math.max(cap,2), br=[];
  for(let i=1;i<REDS.length;i++) br.push(Math.pow(M,i/REDS.length));
  return {breaks:br, cap, max};
}
// Each mile of visible road with a count has equal weight in the scale.
// Keep tied values together and never split the same street across bins.
const streetColors=['#94abb2','#498596','#e2a136','#d75428','#811735'];
function streetBands(rows){
  if(!rows.length)return [];
  rows.sort((a,b)=>a.value-b.value);
  const total=rows.reduce((sum,r)=>sum+r.ft,0);
  const cuts=new Set(),targets=[.4,.7,.88,.97];
  let cumulative=0;
  for(const {value,ft} of rows){
    cumulative+=ft;
    while(targets.length && cumulative>=targets[0]*total){
      cuts.add(value);targets.shift();
    }
  }
  cuts.add(rows.at(-1).value);
  const bands=Array.from(cuts,high=>({high}));
  let band=0;
  for(const row of rows){
    if(row.value>bands[band].high)band++;
    const bin=bands[band];
    bin.low??=row.value;
    bin.tone=bands.length===1?1:Math.round(4*band/(bands.length-1));
    row.tone=bin.tone;
  }
  return bands;
}
function streetValue(count,feet,minimum=528){
  if(!perMile)return count;
  return feet>=minimum?Number((count/(feet/5280)).toFixed(1)):null;
}
function streetKey(p){
  return p._fwy?'f:'+p.seg_id:seg2corr[p.seg_id];
}
function computeCorridorCounts(){
  corrTotal=Object.create(null);
  streetPaint=Object.create(null);
  const rows=[];
  function add(key,count,ft,minimum){
    corrTotal[key]=count;
    const value=streetValue(count,ft,minimum);
    if(value===null)return;
    const row={value,ft:Math.max(ft,1)};
    streetPaint[key]=row;
    rows.push(row);
  }
  // Use the rankings' filtered lengths, names and intersection membership.
  for(const r of rankStreets())add(r.nm.toLowerCase(),r.t,r.L.ft);
  for(const [id,{f,s}] of segmentTotals){
    if(seg2ix[id])continue;
    const p=traffic.byId.get(id)?.feature.properties;
    if(p && (p._fwy||!p.name?.trim()))add(streetKey(p),f+s,p.length_ft||0,p._fwy?264:528);
  }
  corridorBands=streetBands(rows);
}
function corridorStyle(p){
  const row=streetPaint[streetKey(p)];
  if(!row)return {color:ZERO,weight:1,opacity:.18,lineCap:'round'};
  const i=row.tone;
  const wide=map.getZoom()>=13;
  return {color:streetColors[i],weight:(wide?[1.4,2,2.7,3.6,4.8]:[.75,1.1,1.7,2.5,3.5])[i],
    opacity:[.52,.71,.87,.94,1][i],order:i+1,lineCap:'round'};
}
// Intersections: zoomed out, a thick outline in the shade color makes each one read as a
// dot the size of a block's line; zoomed in (15+), the filled polygon shows. Below
// IX_ALL_ZOOM (city-wide views) only the top fifth (_ixDotMin) are drawn so the streets
// still read; closer in, every intersection with a count shows.
function ixStyle(p){
  const big=map.getZoom()>=15;
  if(view==='corridor') return {opacity:0, fillOpacity:0, weight:0};   // counted in the whole-street totals
  const v=activeCounts[p.seg_id]||0;
  if(!(v>0)) return {color:ZERO, weight:big?.6:0, opacity:big?.35:0, fillColor:ZERO, fillOpacity:big?.12:0};
  if(v<_ixDotMin && map.getZoom()<IX_ALL_ZOOM) return big ? {color:ZERO, weight:.6, opacity:.35, fillColor:ZERO, fillOpacity:.12} : {opacity:0, fillOpacity:0, weight:0};
  let i=0; while(i<_breaks.length && v>_breaks[i]) i++;
  return {color:REDS[i], weight:big?1:mapStroke()+i*0.7, opacity:.9, fillColor:REDS[i], fillOpacity:.8};
}
// Zoomed in (15+), a block is drawn as a band as wide as its intersections (Austin's
// buffer each side: 40 ft local and collector, 50 ft arterial and frontage, 75 ft major
// arterial) and stops at their edges, so blocks and intersections tile the street.
const HALF_W_FT={'Major arterial':75, 'Arterial':50, 'Frontage road':50};
function bandPx(p){ const mpp=156543.03*0.868/Math.pow(2,map.getZoom());   // meters per pixel at Houston's latitude
  return Math.max(3, 2*(HALF_W_FT[p.road_class]||40)*0.3048/mpp); }
function cutLine(ll, f0, f1){   // the part of a polyline between fractions f0 and f1 of its length
  const d=[0]; for(let i=1;i<ll.length;i++){ const a=ll[i-1], b=ll[i], k=Math.cos(a.lat*Math.PI/180);
    d.push(d[i-1]+Math.hypot((b.lng-a.lng)*k, b.lat-a.lat)); }
  const T=d[d.length-1], s0=f0*T, s1=f1*T, at=s=>{ let i=1; while(i<d.length-1 && d[i]<s) i++;
    const t=(s-d[i-1])/((d[i]-d[i-1])||1), a=ll[i-1], b=ll[i]; return L.latLng(a.lat+t*(b.lat-a.lat), a.lng+t*(b.lng-a.lng)); };
  if(!(T>0) || s1-s0<=0) return [];
  const out=[at(s0)]; for(let i=1;i<ll.length-1;i++) if(d[i]>s0 && d[i]<s1) out.push(ll[i]); out.push(at(s1)); return out;
}
// Make sparse selections legible at city scale and at print resolution.
function mapStroke(){
  return map.getZoom()<13 && _shownCount<500 ? 2+4*(1-_shownCount/500) : 2;
}
function styleFor(f){
  const p=f.properties;
  if(!segOk(p)) return {opacity:0, fillOpacity:0, weight:0};  // hide other areas / owners, and freeways when off
  if(p._ix) return ixStyle(p);
  if(view==='corridor')return corridorStyle(p);
  const band = map.getZoom()>=15 && !p._fwy;   // zoomed in: blocks as bands between intersections
  if(band && (p.trim_a+p.trim_b)>=995) return {opacity:0, weight:0};   // wholly inside an intersection
  const v = activeCounts[p.seg_id]||0;
  if(!(v>0)) return band ? {color:ZERO, weight:bandPx(p), opacity:.15, lineCap:'butt'} : {color:ZERO, weight:1, opacity:.3, lineCap:'round'};   // 0 crashes: recessive
  const br = _breaks; let i=0; while(i<br.length && v>br[i]) i++;
  if(band) return {color:REDS[i], weight:bandPx(p), opacity:.8, lineCap:'butt'};
  // low buckets stay thin + a touch transparent (recede); high buckets are thick + solid (pop)
  return {color:REDS[i], weight: mapStroke()+i, opacity: 0.85+i*0.03, lineCap:'round'};   // bolder + more opaque low end so 1-crash blocks read clearly
}

// the toll, computed from crash points so it filters by year AND district uniformly.
// p=[lat,lon,sev,fatal,ped,bike,year,date,hour,yll,district,inc_tier,on_hin,on_txdot,seg_id,sn,n_k,n_a,n_b,n_c,n_noinj]
// fields 16-20 are per-crash person counts by injury severity (killed K, serious A, minor B, possible C, no-injury) for the cost metric
function tally(){   // people killed / seriously injured by travel mode (age and sex filters apply), plus crash counts
  const K=[0,0,0], A=[0,0,0]; let crashes=0, pa=0, ba=0;
  for(const p of chartRows()){ if(!modeOkP(p) || !inArea(p) || !ownerOkP(p) || !selOk(p) || !timeOk(p)) continue;
    crashes++; if(p[4]) pa++; if(p[5]) ba++;
    const pp=p[PPL]; if(!pp) continue;
    for(const c of pp){ if(ageSel && ((c>>2)&7)!==ageSel) continue; if(sexSel && (c&3)!==sexSel) continue;
      if((c>>5)&1) K[c>>6]++; else A[c>>6]++; } }
  const killed=K[0]+K[1]+K[2], ksi=killed+A[0]+A[1]+A[2];
  return {killed, ksi, ped_killed:K[1], bike_killed:K[2], ped_ksi:K[1]+A[1], bike_ksi:K[2]+A[2], ped_all:pa, bike_all:ba, crashes};
}
// Concentration: street miles ranked by deaths and serious injuries per mile (in the
// current filters); pctForHalf = share of street miles holding 50% of them,
// hinKsi = share held by the worst 6% of street miles (the City's HIN size).
function streetShare(con){
  if(!con || con.totK<20 || con.pctForHalf==null)return null;
  const percent=100*con.pctForHalf;
  return (percent<.05?'&lt;0.1':percent<10?percent.toFixed(1):Math.round(percent))+'%';
}
function concentration(){
  const rows=[]; let totK=0, totM=0;
  geo.eachLayer(l=>{const p=l.feature.properties; if(!segOk(p)) return;   // the roads in view
    const k=activeCounts[p.seg_id]||0, m=((p._ix||p.mid_ft==null ? p.length_ft : p.mid_ft)||0)/5280;   // blocks count only their length outside intersections
    if(m>0){ rows.push([k,m]); totK+=k; totM+=m; }});
  if(totK<=0 || totM<=0) return {totK:0, pctForHalf:null, hinKsi:0};
  rows.sort((a,b)=> (b[0]/b[1]) - (a[0]/a[1]));   // most per mile first
  let cumM=0, cumK=0, pctForHalf=null, hinKsi=null;
  for(const [k,m] of rows){ cumM+=m; cumK+=k; const x=cumM/totM, y=cumK/totK;
    if(pctForHalf===null && y>=0.5) pctForHalf=x;
    if(hinKsi===null && x>=0.06) hinKsi=y; if(pctForHalf!==null && hinKsi!==null) break; }
  return {totK, pctForHalf, hinKsi: hinKsi===null?1:hinKsi};
}
