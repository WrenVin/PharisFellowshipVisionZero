// Render coordination, map legend, controls and area selection.
let countsFor=null, corridorFor=null, overviewTally=null;
function render(keepZoom=false){
  syncDerived();
  const signature=viewSig();
  if(countsFor!==signature){
    computeCounts(); countsFor=signature;
    corridorFor=null;overviewTally=null;
    if(hinLayer && map.hasLayer(hinLayer))refreshHinClip();
  }
  const scaleKey=signature+'|'+perMile;
  if(view==='corridor' && corridorFor!==scaleKey){
    computeCorridorCounts();corridorFor=scaleKey;
  }
  // resolve the active selection within the current filter (before the panels,
  // which cross-filter to selIds via selOk). Drops a selection the filter hides.
  let selProps=null;
  if(selStreet!==null){
    selProps=collectStreetProps();
    const section=StreetSection.current;
    if(section)selProps=selProps.filter(p=>section.ids.has(p.seg_id));
    if(selProps.length){ selIds=new Set(selProps.map(p=>p.seg_id)); }
    else { selStreet=null; selProps=null; selIds=new Set(); }
  } else if(selSeg!==null){
    if(segOk(selSeg)) selIds=new Set([selSeg.seg_id]);
    else { selSeg=null; selIds=new Set(); }
  } else selIds=new Set();
  if(!selStreet)StreetSection.clear();
  selectedRows=rowsForSelection();
  traffic.update();
  const _t=selIds.size?tally():(overviewTally??=tally());
  syncWhoWhenUI();
  Dashboard.render(_t,selProps,keepZoom===true);
  updateBlinkBtn();
  drawLegend(); schedulePanels();
  // map popup: road makeup for the active selection (crash data lives in the panels)
  if(selStreet!==null) openInfoStreet(selStreet, selProps);
  else if(selSeg!==null) openInfoSeg(selSeg);
  else document.getElementById('info').style.display='none';
  updateResetBtn();
  syncAreaUI();
  syncURL();
}
// Defer work for offscreen views. A new selection invalidates both groups.
const panelGroups={
  rankings:[Rankings.draw],
  trends:[()=>drawTrend(),()=>drawMode(),()=>drawWhen(),()=>drawFactors(),()=>drawPeople(),()=>drawLight(),()=>drawEquity()]
};
const pendingPanels=new Set(Object.keys(panelGroups));
let panelVersion=0;
function schedulePanels(){
  const version=++panelVersion, page=document.body.dataset.page;
  Object.keys(panelGroups).forEach(key=>pendingPanels.add(key));
  if(!panelGroups[page])return;
  let i=0;
  const next=()=>{
    if(version!==panelVersion || page!==document.body.dataset.page)return;
    panelGroups[page][i++]();
    if(i<panelGroups[page].length)setTimeout(next,0);else pendingPanels.delete(page);
  };
  requestAnimationFrame(next);
}
function flushPanels(page){
  panelVersion++;
  for(const key of page?[page]:[...pendingPanels]){
    if(!pendingPanels.has(key))continue;
    panelGroups[key].forEach(draw=>draw());pendingPanels.delete(key);
  }
}
function chartRows(){
  return selIds.size?selectedRows:sev==='ksi'?injuryRows:pts;
}
// name of what the numbers cover: a selected street or block, else the area, else Houston
function scopeName(){
  if(selStreet&&StreetSection.current)return StreetSection.current.label;
  if(selStreet!==null) return selStreet.startsWith('__seg__') ? 'the selected block' : selStreet;
  if(selSeg!==null) return selSeg._ix ? selSeg.name : (selSeg.name||'the selected block')+' (one '+pieceWord(selSeg)+')';
  return areaName()||'Houston';
}
const scopeIn=()=> (selIds.size?' on ':' in ')+scopeName()+', '+timeSpan(false);
function fullSpan(){ if(!DATA_END) return null; return 'January '+vz.years[0]+' to '+MONTHS[+DATA_END.slice(5,7)-1]+' '+DATA_END.slice(0,4); }
// one chip per active filter, each with an x that clears just that filter
const _fbClear={
  area:()=>selectArea('',''), location:()=>clearSel(),
  dates:()=>{ selY.clear(); ymLo=ymHi=null; render(); },
  mode:()=>setMode('all'),
  view:()=>document.querySelector('input[name=view][value=streets]').click(),
  ...Object.fromEntries(['hin','parks','schools'].map(key=>[key,()=>{
    const box=document.getElementById(key);
    box.checked=false;box.dispatchEvent(new Event('change'));
  }])),
  month:()=>{ selM.clear(); render(); }, dow:()=>{ selD.clear(); render(); }, hour:()=>{ selH.clear(); render(); },
  age:()=>pickAge(ageSel), sex:()=>pickSex(sexSel), light:()=>{ lightSel=0; render(); }, fac:()=>pickFac(facSel),
  owner:()=>{ owner='all'; const r=document.querySelector('input[name=owner][value=all]'); if(r) r.checked=true; render(); },
  roads:()=>setRoads('streets'), sev:()=>{ sev='ksi'; const r=document.querySelector('input[name=sev][value=ksi]'); if(r) r.checked=true; render(); }
};
function drawFilterBar(){
  const el=document.getElementById('fb-chips'); if(!el) return;
  const chips=[], chip=(label,key)=>chips.push('<button type="button" class="active-filter" data-k="'+key+'" aria-label="Remove '+esc(label)+'" title="Remove '+esc(label)+'"><span>'+esc(label)+'</span><span aria-hidden="true">×</span></button>');
  if(areaName()) chip(areaName(),'area');
  if(selIds.size) chip(scopeName(),'location');
  if(mrActive()||selY.size) chip(Dashboard.shortDate(),'dates');
  if(mode!=='all') chip(MODE_LAB[mode],'mode');
  if(roads!=='streets') chip(roads==='frontage'?'Frontage roads included':'All roads and freeways','roads');
  if(sev==='all') chip('All crashes','sev');
  if(selM.size) chip(rangeStr([...selM].sort((a,b)=>a-b),m=>MONTHS[m-1]),'month');
  if(selD.size) chip(timeChoice(DOW_OPTS,selD,'dow'),'dow');
  if(selH.size) chip(timeChoice(HOUR_BANDS,selH,'hour'),'hour');
  if(ageSel) chip('Age '+AGE_LAB[ageSel].toLowerCase(),'age');
  if(sexSel) chip(SEX_LAB[sexSel],'sex');
  if(lightSel) chip(lightName(lightSel),'light');
  if(facSel) chip(FACTORS.find(f=>f[0]===facSel)[1],'fac');
  if(owner!=='all') chip(owner==='city'?'City-owned roads':'TxDOT-owned roads','owner');
  if(view!=='streets') chip(view==='points'?'Crash locations':'Whole streets','view');
  for(const [key,label] of [['hin','High Injury Network'],['schools','Schools'],['parks','Parks']]){
    if(document.getElementById(key).checked) chip(label,key);
  }
  const markup=chips.join('');
  if(el._markup===markup)return;
  el._markup=markup;
  el.innerHTML=markup;
  document.getElementById('filter-rail').hidden=!chips.length;
  document.getElementById('scope-message').textContent=chips.length?'All views':'Filters apply across views';
}
document.getElementById('fb-chips').addEventListener('click',e=>{
  const key=e.target.closest('button')?.dataset.k;
  if(!key || !_fbClear[key])return;
  const bar=e.currentTarget, index=[...bar.children].indexOf(e.target.closest('button'));
  _fbClear[key]();
  if(e.detail===0) (bar.children[index]||bar.lastElementChild||document.getElementById('search')).focus({preventScroll:true});
});
// --- per-district filter ------------------------------------------------------
function setupDistricts(dists){
  distFeats = dists.features;
  const sel=document.getElementById('district');
  const opts=['<option value="">All districts</option>'];
  distFeats.map(f=>f.properties.DISTRICT).sort()
    .forEach(d=>opts.push('<option value="'+d+'">District '+d+'</option>'));
  sel.innerHTML=opts.join('');
}
function selectDistrict(d){
  district = d || null;
  if(district!==null){ _clearSN(); _clearPoly(); }   // district and super neighborhood are mutually exclusive
  // keep any selected street; render() re-derives it within the new district
  // (narrowing to the in-district part, or clearing if none remains).
  if(distLayer){ map.removeLayer(distLayer); distLayer=null; }
  if(district!==null){
    const f=distFeats.find(x=>x.properties.DISTRICT===district);
    if(f){ distLayer=L.geoJSON(f,{interactive:false,style:{color:'#111',weight:2.5,
      fill:false,opacity:.75,dashArray:'5 3'}}).addTo(map);
      try{ map.fitBounds(distLayer.getBounds().pad(0.04)); }catch(e){} }
  } else { try{ fitCity(); }catch(e){} }
  render();
}
// --- per-super-neighborhood filter (mutually exclusive with district) ---------
function _clearSN(){ sn=null; const ss=document.getElementById('snsel'); if(ss) ss.value='';
  if(snLayer){ map.removeLayer(snLayer); snLayer=null; } }
function _clearDist(){ district=null; const ds=document.getElementById('district'); if(ds) ds.value='';
  if(distLayer){ map.removeLayer(distLayer); distLayer=null; } }
function setupSN(sns){
  snFeats = sns.features;
  const sel=document.getElementById('snsel');
  const opts=['<option value="">All neighborhoods</option>'];
  // sorted by SN number so a specific one (e.g. SN52) is easy to find; label carries the number
  snFeats.map(f=>[+f.properties.POLYID, titleCase(f.properties.SNBNAME)])
    .sort((a,b)=>a[0]-b[0])
    .forEach(([id,nm])=>opts.push('<option value="'+id+'">SN '+id+': '+nm+'</option>'));
  sel.innerHTML=opts.join('');
}
function selectSN(v){
  sn = (v===''||v==null) ? null : +v;
  if(sn!==null){ _clearDist(); _clearPoly(); }   // one area at a time
  if(snLayer){ map.removeLayer(snLayer); snLayer=null; }
  if(sn!==null){
    const f=snFeats.find(x=>+x.properties.POLYID===sn);
    if(f){ snLayer=L.geoJSON(f,{interactive:false,style:{color:'#111',weight:2.5,
      fill:false,opacity:.75,dashArray:'5 3'}}).addTo(map);
      try{ map.fitBounds(snLayer.getBounds().pad(0.05)); }catch(e){} }
  } else { try{ fitCity(); }catch(e){} }
  render();
}
let areaRequest=0;
function _clearPoly(){ areaRequest++; document.getElementById('area-note').textContent=''; poly=null; _segIn={}; _areaPicking=false; if(polyLayer){ map.removeLayer(polyLayer); polyLayer=null; } }
function polyFeatures(type){   // fetch + cache one polygon layer's features
  if(_polyFeats[type]) return Promise.resolve(_polyFeats[type]);
  return fetch(POLY_TYPES[type].file,{cache:'no-cache'}).then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); })
    .then(g=>(_polyFeats[type]=g.features));
}
function selectPoly(type, id){
  const request=++areaRequest;
  const note=document.getElementById('area-note'); note.textContent='Loading boundaries…';
  const features=type==='custom'?Promise.resolve([StudyArea.feature(id)].filter(Boolean)):polyFeatures(type);
  return features.then(fs=>{
    if(request!==areaRequest)return;
    note.textContent='';
    const f=fs.find(x=>x.properties.id===id); if(!f) return;
    _clearDist(); _clearSN(); _clearPoly();
    poly={type, id, name:f.properties.name, key:++polyKey, test:polyTester(f.geometry)};
    polyLayer=L.geoJSON(f,{interactive:false,style:{color:'#111',weight:2.5,fill:false,opacity:.75,dashArray:'5 3'}}).addTo(map);
    try{ map.invalidateSize(false); map.fitBounds(polyLayer.getBounds().pad(0.04),{animate:false}); }catch(e){}   // not animated: an async load can land mid-animation
    if(hinLayer && map.hasLayer(hinLayer)) refreshHinClip();
    render();
  }).catch(()=>{ if(request===areaRequest)note.textContent='Could not load those boundaries. Try again.'; });
}
// one entry point for every kind of area; returns a promise so callers can await it
function selectArea(type, id){
  if(!type || id==='' || id==null){ _clearPoly(); _clearSN(); selectDistrict(null); return Promise.resolve(); }
  if(type==='district'){ const s=document.getElementById('district'); if(s) s.value=id; selectDistrict(id); return Promise.resolve(); }
  if(type==='sn'){ const s=document.getElementById('snsel'); if(s) s.value=String(id); selectSN(+id); return Promise.resolve(); }
  if(type==='custom'||POLY_TYPES[type]) return selectPoly(type, id);
  return Promise.resolve();
}
const activeAreaType=()=> district!==null ? 'district' : sn!==null ? 'sn' : poly ? poly.type : '';
const activeAreaId=()=> district!==null ? district : sn!==null ? String(sn) : poly ? poly.id : '';
function areaName(){
  if(district!==null) return 'District '+district;
  if(sn!==null){ const f=snFeats.find(x=>+x.properties.POLYID===sn); return f?titleCase(f.properties.SNBNAME):null; }
  return poly ? poly.name : null;
}
// options for one kind of area: [[value,label], ...]; polygon kinds may need a fetch first
function areaOptions(type){
  if(type==='custom')return Promise.resolve(poly?.type==='custom'?[[poly.id,poly.name]]:[]);
  if(type==='district') return Promise.resolve((distFeats||[]).map(f=>f.properties.DISTRICT).sort().map(d=>[d,'District '+d]));
  if(type==='sn') return Promise.resolve((snFeats||[]).map(f=>[+f.properties.POLYID, titleCase(f.properties.SNBNAME)])
      .sort((a,b)=>a[0]-b[0]).map(([id,nm])=>[String(id),'SN '+id+': '+nm]));
  if(POLY_TYPES[type]) return polyFeatures(type).then(fs=>fs.map(f=>[f.properties.id,f.properties.name]));
  return Promise.resolve([]);
}
const AREA_PICK={district:'Choose a district', sn:'Choose a super neighborhood'};
function fillAreaSelect(sel, type, value){   // fill an area <select> for `type`, then select `value`
  sel.dataset.type=type;
  if(!type){ sel.innerHTML='<option value="">Choose an area type</option>'; sel.disabled=true; return Promise.resolve(); }
  sel.disabled=true; sel.innerHTML='<option value="">Loading…</option>';
  return areaOptions(type).then(opts=>{
    if(sel.dataset.type!==type) return;   // a newer choice superseded this fill
    const pick=(POLY_TYPES[type]&&POLY_TYPES[type].pick)||AREA_PICK[type]||'Choose an area';
    sel.innerHTML='<option value="">'+pick+'</option>'+opts.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('');
    sel.disabled=false; sel.value=value||'';
  }).catch(()=>{ sel.innerHTML='<option value="">Could not load areas</option>'; });
}
// keep the sidebar Area controls in step with the active area (URL, report, reset all call render())
function syncAreaUI(){
  const ts=document.getElementById('areatype'), as=document.getElementById('areasel'); if(!ts||!as) return;
  const t=activeAreaType(), id=activeAreaId();
  const custom=t==='custom';
  document.getElementById('study-open').textContent=custom?'Edit study area':'Draw study area';
  for(const select of [ts,document.getElementById('rc-areatype')]){
    const old=select.querySelector('option[value="custom"]');
    if(custom&&!old)select.add(new Option('Custom study area','custom'));
    if(!custom&&old)old.remove();
  }
  if(custom&&as.value!==id)as.dataset.type='';
  if(t==='' && _areaPicking) return;   // mid-choice: a kind is picked, the specific area not yet
  if(ts.value!==t) ts.value=t;
  if(t===''){ if(as.dataset.type) fillAreaSelect(as,''); return; }
  if(as.dataset.type!==t) fillAreaSelect(as,t,id); else if(as.value!==id) as.value=id;
}
(()=>{ const ts=document.getElementById('areatype'), as=document.getElementById('areasel');
  ts.onchange=()=>{ const t=ts.value;
    if(!t){ fillAreaSelect(as,''); selectArea('',''); return; }
    _areaPicking=true; fillAreaSelect(as,t,'');   // pick a kind, then a specific area; the current area stays until then
  };
  as.onchange=()=>{ if(as.value) selectArea(ts.value, as.value); else selectArea('',''); };
})();
function clearView(){
  selY.clear(); selM.clear(); selD.clear(); selH.clear(); ymLo=ymHi=null; syncDerived();   // clear all time facets
  lightSel=ageSel=sexSel=facSel=0;
  selStreet=null; selSeg=null; selIds=new Set();   // clear selection
  _clearSN(); _clearPoly();   // clear any super-neighborhood / polygon area too
  const sel=document.getElementById('district'); if(sel) sel.value='';
  selectDistrict(null);   // resets district, refits, renders once
}
// reset EVERY filter/selection back to the default citywide view in one click
function resetAll(){
  Dashboard.clearPosition();
  perMile=false;
  mode='all'; sev='ksi'; view='streets'; owner='all'; ymLo=ymHi=null;
  selY.clear(); selM.clear(); selD.clear(); selH.clear(); syncDerived();   // all time facets back to full
  lightSel=ageSel=sexSel=facSel=0; Rankings.reset();
  document.getElementById("period-compare").open=false;
  selStreet=null; selSeg=null; selIds=new Set();
  const setR=(name,val)=>{ const el=document.querySelector('input[name='+name+'][value="'+val+'"]'); if(el) el.checked=true; };
  setR('sev','ksi'); setR('view','streets'); setR('owner','all');
  const hin=document.getElementById('hin'); if(hin && hin.checked){ hin.checked=false; if(map.hasLayer(hinLayer)) map.removeLayer(hinLayer); }
  ['schools','parks'].forEach(k=>{ const b=document.getElementById(k), L_=k==='schools'?schoolsLayer:parksLayer; if(b) b.checked=false; if(L_ && map.hasLayer(L_)) map.removeLayer(L_); });
  applyRoads('streets');
  const ds=document.getElementById('district'); if(ds) ds.value='';
  _clearSN(); _clearPoly();   // also clear any super-neighborhood / polygon area
  document.getElementById('search').value=''; document.getElementById('searchnote').textContent='';
  selectDistrict(null);   // sets district=null, removes its outline, refits the map, and renders (which hides Reset again)
}
// the global Reset button only appears when something is off its default
function updateResetBtn(){
  const rb=document.getElementById('reset'); if(!rb) return;
  drawFilterBar();
  const def=!document.getElementById('fb-chips').childElementCount;
  rb.style.display = def ? 'none' : '';
  document.getElementById('reset-views').hidden=def;
}

// info tips open in one floating box beside the button, so the page layout never shifts
let _tipBtn=null;
function closeTip(){ const b=document.getElementById('tipbox'); if(b) b.classList.remove('show'); if(_tipBtn) _tipBtn.setAttribute('aria-expanded','false'); _tipBtn=null; }
function toggleTip(btn){
  if(_tipBtn===btn){ closeTip(); return; }
  const box=btn.closest('.grp,.card,.kpi'), t=box&&box.querySelector('.tip'); if(!t) return;
  closeTip();
  let tb=document.getElementById('tipbox');
  if(!tb){ tb=document.createElement('div'); tb.id='tipbox'; tb.setAttribute('role','dialog'); document.body.appendChild(tb); }
  (btn.closest('dialog')||document.body).appendChild(tb);
  tb.innerHTML='<button class="tx" aria-label="Close">×</button>'+t.innerHTML;
  tb.querySelector('.tx').onclick=closeTip;
  tb.classList.add('show'); _tipBtn=btn; btn.setAttribute('aria-expanded','true');
  const r=btn.getBoundingClientRect(), w=tb.offsetWidth, h=tb.offsetHeight, vw=document.documentElement.clientWidth;
  let left = r.right+10+w <= vw-8 ? r.right+10 : (r.left-10-w >= 8 ? r.left-10-w : Math.max(8, Math.min(vw-w-8, r.left-w/2)));
  let top = (left===r.right+10 || left===r.left-10-w) ? r.top-8 : r.bottom+8;   // beside the button, or below it on narrow screens
  top=Math.max(72, Math.min(top, window.innerHeight-h-8));
  tb.style.position='fixed'; tb.style.left=(left)+'px'; tb.style.top=(top)+'px';
}
document.addEventListener('click',e=>{ if(_tipBtn && !e.target.closest('#tipbox') && !e.target.closest('.info')) closeTip(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeTip(); });
document.addEventListener('scroll',e=>{ if(_tipBtn && e.target!==document && e.target.contains && e.target.contains(_tipBtn)) closeTip(); }, true);   // the sidebar scrolled under the box
// FHWA-SA-25-021 (Oct 2025) per-PERSON KABCO costs, 2024 dollars: [economic, comprehensive].
// Applied to each crash's person counts pts[16..20] = [killed K, serious A, minor B, possible C, no-injury].
// Economic = societal economic loss (medical, lost productivity, property damage, emergency/legal services).
// Comprehensive adds the monetized value of lost quality + length of life (its fatal share overlaps Years of life lost).
// Unknown-severity persons carry no FHWA cost and are not counted, making the total a conservative floor.
const PERSON_COST={ K:[1606644,11258495], A:[172179,1089524], B:[44490,224597], C:[25933,111281], O:[6269,10196] };
// Apply costs to every person in each eligible crash, including non-KSI injuries.
function addImpact(data,p,killed){
  if(killed)data.loss+=p[9]||0;
  const {K,A,B,C,O}=PERSON_COST;
  data.cost.econ+=p[16]*K[0]+p[17]*A[0]+p[18]*B[0]+p[19]*C[0]+p[20]*O[0];
  data.cost.comp+=p[16]*K[1]+p[17]*A[1]+p[18]*B[1]+p[19]*C[1]+p[20]*O[1];
}
function fmtMoney(v){ if(v>=1e9) return '$'+(v/1e9).toFixed(1)+'B'; if(v>=1e6) return '$'+(v/1e6).toFixed(1)+'M'; if(v>=1e3) return '$'+Math.round(v/1e3)+'k'; return '$'+Math.round(v); }

function drawLegend(){ Dashboard.legend(); }

// stacked bars morph in place: one persistent div per category, so widths slide
// from their old values to the new ones (CSS width transition) instead of the bar
// rebuilding on every filter change. segs: [{key, pct, color, label}] (stable keys/order).
function setStack(id, segs){
  const el=document.getElementById(id); if(!el) return;
  let map=el._segs; if(!map){ map={}; el._segs=map; el.textContent=''; }
  for(const s of segs){
    let d=map[s.key];
    if(!d){ d=document.createElement('div'); d.style.width='0%'; el.appendChild(d); map[s.key]=d; }
    d.style.background=s.color;
    d.style.width=Math.max(0,s.pct)+'%';
    d.textContent=s.label||'';
  }
}
