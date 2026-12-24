// Report configuration, map capture and PDF data.
// ---- report map capture ----
// Snapshot the current map by compositing the basemap tiles + the vector overlay
// canvas onto one canvas. crossOrigin tiles keep it untainted; if a basemap blocks
// CORS the snapshot uses only the overlay (shape without the basemap).
function captureMap(){
  if(hinLayer && map.hasLayer(hinLayer)) refreshHinClip();   // ensure the HIN is trimmed to the active area before capture
  if(renderer && renderer._redraw) renderer._redraw();   // flush any pending (rAF-deferred) restyle so the canvas pixels are current
  const size=map.getSize(), mc=map.getContainer(), mr=mc.getBoundingClientRect(), oc=renderer._container;
  const draw=withTiles=>{ const c=document.createElement('canvas'); c.width=size.x; c.height=size.y;
    const ctx=c.getContext('2d'); ctx.fillStyle='#eef1f4'; ctx.fillRect(0,0,size.x,size.y);
    if(withTiles) mc.querySelectorAll('img.leaflet-tile-loaded').forEach(img=>{ const r=img.getBoundingClientRect();
      try{ ctx.drawImage(img, r.left-mr.left, r.top-mr.top, r.width, r.height); }catch(e){} });
    traffic.capture(ctx,mr);
    if(oc){ const r=oc.getBoundingClientRect(); try{ ctx.drawImage(oc, r.left-mr.left, r.top-mr.top, r.width, r.height); }catch(e){} }
    return c; };
  try{ return draw(true).toDataURL('image/jpeg',.95); }
  catch(e){ try{ return draw(false).toDataURL('image/jpeg',.95); }catch(e2){ return null; } }
}
// snap the map (no animation) to the active area's bounds and wait for its tiles,
// so the captured image is zoomed to the filtered view (not mid-animation / citywide).
function settleMap(){
  return new Promise(res=>{
    let b=null;
    try{
      if(selIds.size)b=L.latLngBounds([...selIds].map(id=>traffic.byId.get(id).getBounds()));
      if(!b){ if(district!==null && distLayer) b=distLayer.getBounds();
        else if(sn!==null && snLayer) b=snLayer.getBounds();
        else if(poly && polyLayer) b=polyLayer.getBounds();
        else b=traffic.cityBounds; }
    }catch(e){}
    if(b){ try{ if(b.isValid()) map.fitBounds(b, {animate:false, padding:[16,16]}); }catch(e){} }
    let base=null; map.eachLayer(l=>{ if(!base && l instanceof L.TileLayer) base=l; });
    let done=false; const fin=()=>{ if(done) return; done=true; if(base) base.off('load',fin); res(); };
    if(base) base.on('load', fin);
    setTimeout(fin, 1400);   // hard cap so it never hangs
  });
}
// human-readable description of the active view
function viewDesc(){
  const region = areaName()||'City of Houston';
  const when = !mrActive()&&!selY.size&&!selM.size&&fullSpan() ? fullSpan() : timeSpan(false);
  const modeTxt=mode==='all'?null:MODE_LAB[mode];
  const sel = selStreet!==null ? (selStreet.startsWith('__seg__')?'a selected block':scopeName()) : (selSeg!==null ? (selSeg.name||'a selected block') : null);
  const extras=[];
  if(hrNarrow()){ extras.push(timeChoice(HOUR_BANDS,selH,'hour')); }
  if(dowNarrow()){ extras.push(timeChoice(DOW_OPTS,selD,'dow')); }
  if(owner!=='all') extras.push(owner==='city'?'City-owned roads':'TxDOT-owned roads');
  if(roads==='frontage') extras.push('Frontage roads included'); if(fwyOn) extras.push('Freeways included');
  if(lightSel) extras.push(lightName(lightSel));
  if(facSel) extras.push(FACTORS.find(f=>f[0]===facSel)[1]);
  if(ageSel) extras.push('Age '+AGE_LAB[ageSel].toLowerCase());
  if(sexSel) extras.push(SEX_LAB[sexSel]);
  if(sev==='all') extras.push('All crashes');
  return {region, when, modeTxt, sel, extras};
}
const RSECT_KEYS=['summary','map','worst','ix','freeways','trend','mode','when','factors','people','light','eq'];
// All numbers in the exported charts describe the actual subset. Unlike the
// clickable charts, the report never restores muted categories for comparison.
function reportData(cfg){
  const d=Dashboard.measurement(), desc=viewDesc(), S=cfg.sections;
  const all=sev==='all', years=vz.years.filter(y=>mrActive()?y*12<=ymHi&&y*12+11>=ymLo:!selY.size||selY.has(y));
  // A one-year selection has a more useful comparison at monthly resolution.
  const monthly=years.length===1, times=new Array(168).fill(0);
  const periods=new Map();
  if(monthly){
    for(let m=1;m<=12;m++){
      const ym=years[0]*12+m-1;
      if(ym>lastDataMonth() || (mrActive()&&(ym<ymLo||ym>ymHi)) || (selM.size&&!selM.has(m)))continue;
      periods.set(m,[MONTHS[m-1].slice(0,3),0,0]);
    }
  }else for(const y of years)periods.set(y,[String(y),0,0]);
  const pair=name=>[name,0,0], travel=TRAVEL_KEY.map(m=>pair(MODE_LAB[m]));
  const age=AGE_LAB.map(pair), sex=SEX_LAB.map(pair), lighting=LIGHT_LAB.map(pair);
  const factors=FACTORS.map(([,name])=>pair(name));
  for(const p of chartRows()){
    if(!inLens(p)||!timeOk(p))continue;
    const [f,s]=wts(p),n=f+s;
    if(!n)continue;
    const add=row=>{if(row){row[1]+=f;row[2]+=s;}};
    add(periods.get(monthly?+p[7]?.slice(5,7):p[6]));add(lighting[p[LT]||0]);
    if(p[7]&&p[8]!=null)times[dowOf(p[7])*24+p[8]]+=n;
    if(all)for(const m of crashModes(p))if(mode==='all'||TRAVEL[mode]===m)add(travel[m]);
    FACTORS.forEach(([bit],i)=>{if(p[FAC]&bit)factors[i][1]++;});
    for(const c of p[PPL]||[]){
      const m=c>>6,ag=(c>>2)&7,sx=c&3,slot=(c>>5)&1?1:2;
      if((mode!=='all'&&m!==TRAVEL[mode])||(ageSel&&ag!==ageSel)||(sexSel&&sx!==sexSel))continue;
      if(!all)travel[m][slot]++;
      if(age[ag])age[ag][slot]++; if(sex[sx])sex[sx][slot]++;
    }
  }
  const positive=rows=>rows.filter(r=>r[1]+r[2]);
  const pct=n=>d.total?Math.round(100*n/d.total)+'%':'0%';
  const cost=fmtMoney(d.cost.econ),share=streetShare(d.concentration)?.replace('&lt;','<');
  const coverage=fwyOn?'All roads and freeways':frontOn?'Streets and frontage roads':'Surface streets only';
  const filters=[desc.when,coverage,desc.modeTxt,...desc.extras.filter(s=>!['Freeways included','Frontage roads included','All crashes'].includes(s))].filter(Boolean).join(', ');
  const metric=all?'crashes':'deaths and serious injuries';
  const place=selIds.size?scopeName():areaName()||'Houston';
  const units=all?'Reported crashes':'Killed or seriously injured';
  const stats=[[fmt(d.total),units],[fmt(d.killed),'People killed'],[fmt(d.injured),'Seriously injured'],[fmt(d.loss),'Years of life lost'],[cost,'Economic cost']];
  const lists=[];
  if(!selIds.size && (S.worst||S.ix||fwyOn&&S.freeways)){
    const ranked=Rankings.model();
    if(S.worst)lists.push(['Streets including intersections',ranked.streets.slice(0,10)]);
    if(S.ix)lists.push(['Intersections',ranked.intersections.slice(0,8)]);
    if(fwyOn&&S.freeways)lists.push(['Freeway sections and ramps',ranked.freeways.slice(0,5)]);
  }
  const scope=d.total?share?'Half of mapped '+metric+' occurred on '+share+' of street miles.':
    selectedSurfaceStreet()?fmt(d.at)+' '+metric+' occurred at intersections and '+fmt(d.mid)+' between intersections.':fmt(d.crashesInMode)+' matching '+(d.crashesInMode===1?'crash.':'crashes.'):'No records matched this selection.';
  const insight=scope+(d.total?' '+pct(d.network)+' of '+metric+' occurred on the 2022 High Injury Network.':'');
  const cards=[];
  if(S.mode)cards.push(['Travel mode',positive(travel),all?'Crashes. Modes can overlap.':units]);
  if(S.factors)cards.push(['Contributing factors',factors.sort((a,b)=>b[1]-a[1]).map(([label,n])=>[label,n,0,d.crashesInMode?Math.round(n/d.crashesInMode*100)+'%':'–']),'Share of crashes. Factors can overlap.']);
  if(S.people){
    cards.push(['Age',positive([...age.slice(1),age[0]]),'People killed or seriously injured']);
    cards.push(['Sex',positive([...sex.slice(1),sex[0]]),'People killed or seriously injured']);
  }
  if(S.light)cards.push(['Lighting',positive(lighting),units]);
  if(S.eq&&!BG&&!selIds.size)cards.push(['Neighborhood income',[],'Population data unavailable.']);
  if(S.eq&&BG&&!selIds.size){
    drawEquity();
    const eq=[...document.querySelectorAll('#eqbars .hb')].map(row=>{
      const v=row.querySelector('.hb-v').textContent;
      return [row.querySelector('.hb-l').textContent,+v||0,0,v];
    });
    cards.push(['Neighborhood income',eq,'Per 100,000 residents per year']);
  }
  const end=lastDataMonth(), partial=end%12!==11&&years.includes(Math.floor(end/12));
  const yearNote=partial?Math.floor(end/12)+' is partial. '+MONTHS[end%12]+' is the last complete month.':'';
  const section=StreetSection.current;
  const study=poly?.type==='custom'?'Drawn boundary with '+poly.id.split(';').length+' corners':'';
  const endpoints=section?'Crossings '+section.from+' to '+section.to:'';
  const zones=[selIds.size?d.meta:'',selIds.size?areaName():'',study,endpoints].filter(Boolean).join(', ');
  const mapKey=selIds.size&&view!=='points'?'Selected location in blue':view==='points'?'Each dot marks one crash':units+(view==='corridor'?(perMile?' per mile by street':' by street'):' by block or intersection');
  return {title:cfg.title,place,filters,stats,metric,all,lists,cards,yearNote,zones,mapKey,
    url:cfg.sourceURL||location.href,stamp:new Date().toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'}),
    legend:[...document.querySelectorAll('#legend .swatches span')].map(el=>[el.querySelector('i').style.getPropertyValue('--color'),el.textContent]),
    insight:S.summary?insight:'',periods:S.trend?[...periods.values()]:[],times:S.when?times:null,
    periodTitle:monthly?(periods.size===1?'Selected month':'Monthly totals')+' in '+years[0]:'Annual totals',
    cost:fmtMoney(d.cost.comp),snapshot:null};
}
async function generateReport(cfg){
  if(cfg.sections.eq&&!selIds.size)await (populationReady??=population());
  if(cfg.sections.map&&map.hasLayer(hinLayer))await ensureNetwork();
  const data=reportData(cfg);
  if(cfg.sections.map){
    const panel=document.getElementById('mapwrap'),style=panel.getAttribute('style')||'';
    const before=map.getCenter(),zoom=map.getZoom();
    try{
      panel.style.cssText=style+';flex:none;width:1320px;height:660px;min-height:0;max-width:none';
      map.invalidateSize(false);await settleMap();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      data.snapshot=captureMap();
      if(!data.snapshot)throw Error('Map image unavailable');
    }finally{
      panel.setAttribute('style',style);map.invalidateSize(false);map.setView(before,zoom,{animate:false});
    }
  }
  return CrashReport.compose(data);
}
// ---- "Build your report" configuration overlay -------------------------------
// Opened by the Create report button. Pre-fills every control from the current
// dashboard state, lets the user verify/change filters and deselect sections,
// then applies the chosen filters and hands a cfg to generateReport().
const _rcEl=id=>document.getElementById(id);
let _rcLastFocus=null;
// (re)populate the year selects from loaded data (the area selects fill on demand)
function _rcFillSelects(){
  const lo=_rcEl('rc-from-yr'), hi=_rcEl('rc-to-yr');
  if(lo && hi && vz && vz.years){
    const opts=vz.years.map(y=>'<option value="'+y+'">'+y+'</option>').join('');
    lo.innerHTML=opts; hi.innerHTML=opts;
  }
}
let _rcOriginalDates='';
let _rcAreaFill=Promise.resolve();   // the area list may still be loading
function _rcDateNote(){
  const end=lastDataMonth(), latest=Math.floor(end/12);
  for(const side of ['from','to']){
    const mm=_rcEl('rc-'+side+'-mo'), y=+_rcEl('rc-'+side+'-yr').value;
    const max=y===latest?end%12+1:12;
    for(const opt of mm.options) opt.disabled=+opt.value>max;
    if(+mm.value>max)mm.value=max;
  }
  const val=side=>+_rcEl('rc-'+side+'-yr').value*12+(+_rcEl('rc-'+side+'-mo').value)-1;
  const lo=val('from'), hi=val('to');
  _rcEl('rc-date-note').textContent=lo>hi?'Choose an end month on or after the start month.':'';
  const missing=_rcEl('rc-areatype').value && !_rcEl('rc-area').value;
  _rcEl('rc-s-freeways').closest('label').hidden=_rcEl('rc-fwy').value!=='freeways'||_rcEl('rc-street').checked;
  _rcEl('rc-s-eq').closest('label').hidden=_rcEl('rc-street').checked;
  _rcEl('rcfg-print').disabled=_rcEl('rcfg-go').disabled=lo>hi || !!missing;
  _rcEl('rc-message').textContent=lo>hi?'Check the date range.':missing?'Choose an area under Filters & map.':'US Letter with sources and methods';
  const name=k=>_rcEl('rc-'+k).selectedOptions[0]?.text||'';
  const region=_rcEl('rc-areatype').value?name('area'):'Houston';
  _rcEl('rc-scope-title').textContent=(_rcEl('rc-street').checked?scopeName()+', ':'')+region;
  const parts=[_rcOriginalDates===lo+'|'+hi?Dashboard.shortDate():ymStr(lo,true)+' – '+ymStr(hi,true),name('mode'),name('fwy')];
  for(const k of ['sev','month','dow','hr','age','sex','light','fac','owner']){
    if(_rcEl('rc-'+k).selectedIndex>0) parts.push(name(k));
  }
  _rcEl('rc-scope-detail').textContent=parts.join(', ');
  _rcEl('rc-area').closest('label').hidden=!_rcEl('rc-areatype').value;
  _rcEl('rc-all').textContent=reportChoices().every(c=>c.checked)?'Clear optional sections':'Select all sections';
}
function reportChoices(){
  return [..._rcEl('rc-content').querySelectorAll('.rc-check:not([hidden]) input')];
}
function reportPane(id){
  for(const b of _rcEl('rcfg').querySelectorAll('.rc-tabs button')){
    const target=b.getAttribute('aria-controls');
    b.setAttribute('aria-pressed',id===target);_rcEl(target).hidden=id!==target;
  }
  _rcEl('rcfg').querySelector('.rc-body').scrollTop=0;
  _rcDateNote();
}
function openReportModal(){
  const ov=_rcEl('rcfg'); if(!ov) return;
  _rcFillSelects();
  const suggested=sev==='all'?'Reported traffic crashes':'Traffic deaths and serious injuries';
  const field=_rcEl('rc-title');
  if(!field.value.trim() || field.value===field.dataset.default) field.value=suggested;
  field.dataset.default=suggested;
  // the filter lists match the sidebar's; a Set with no matching choice shows as Custom
  const copy=(id,src)=>{ _rcEl(id).innerHTML=_rcEl(src).innerHTML; };
  copy('rc-month','mosel');_rcEl('rc-month').value=_rcEl('mosel').value;
  copy('rc-age','agesel'); copy('rc-light','lightsel'); copy('rc-fac','facsel');
  _opts(_rcEl('rc-dow'), DOW_OPTS); _opts(_rcEl('rc-hr'), HOUR_BANDS);
  _syncSel(_rcEl('rc-dow'), DOW_OPTS, selD); _syncSel(_rcEl('rc-hr'), HOUR_BANDS, selH);
  _rcEl('rc-sev').value=sev; _rcEl('rc-mode').value=mode; _rcEl('rc-age').value=ageSel; _rcEl('rc-sex').value=sexSel;
  _rcEl('rc-light').value=lightSel; _rcEl('rc-fac').value=facSel; _rcEl('rc-owner').value=owner; _rcEl('rc-fwy').value=roads;
  { const nm = selIds.size ? scopeName() : null;
    _rcEl('rc-street-wrap').hidden=!nm; _rcEl('rc-street').checked=!!nm; if(nm) _rcEl('rc-street-lbl').textContent='Only '+nm+' (selected on the map)'; }
  _rcEl('rc-areatype').value = activeAreaType();
  _rcAreaFill=fillAreaSelect(_rcEl('rc-area'), activeAreaType(), activeAreaId()).then(_rcDateNote);
  _rcEl('rc-view').value = view;
  if(vz && vz.years){   // dates from the current view; the last data month when the view runs to the end
    const endYM=DATA_END?(+DATA_END.slice(0,4)*12+(+DATA_END.slice(5,7))-1):null;
    let lo, hi;
    if(mrActive()){ lo=ymLo; hi=ymHi; }
    else { const fy=yrLo!==null?yrLo:vz.years[0], ty=yrHi!==null?yrHi:vz.years[vz.years.length-1];
      lo=fy*12; hi=ty*12+11; if(endYM!=null && hi>endYM) hi=endYM; }
    _rcOriginalDates=lo+'|'+hi;
    _rcEl('rc-from-yr').value=String(Math.floor(lo/12)); _rcEl('rc-from-mo').value=String(lo%12+1);
    _rcEl('rc-to-yr').value=String(Math.floor(hi/12)); _rcEl('rc-to-mo').value=String(hi%12+1);
  }
  _rcDateNote();
  _rcEl('rc-hin').checked=!!(_rcEl('hin')||{}).checked;
  RSECT_KEYS.forEach(k=>{ const c=_rcEl('rc-s-'+k); if(c) c.checked=true; });
  const updateSections=()=>{
    const selected=_rcEl('rc-street').checked;
    for(const key of ['worst','ix']) _rcEl('rc-s-'+key).closest('label').hidden=selected;
    _rcEl('rc-profile-note').hidden=!selected;
  };
  _rcEl('rc-street').onchange=updateSections;
  updateSections();
  _rcLastFocus=document.activeElement;
  reportPane('rc-content');
  ov.showModal();
  _rcEl('rc-title').focus({preventScroll:true});
}
function closeReportModal(){
  const ov=_rcEl('rcfg'); if(!ov) return;
  ov.close();
  if(_rcLastFocus && _rcLastFocus.focus){ try{ _rcLastFocus.focus(); }catch(e){} }
}
_rcEl('rc-areatype').addEventListener('change',()=>{
  _rcAreaFill=fillAreaSelect(_rcEl('rc-area'),_rcEl('rc-areatype').value,'').then(_rcDateNote);
});
_rcEl('rcfg').addEventListener('change',_rcDateNote);
for(const b of _rcEl('rcfg').querySelectorAll('.rc-tabs button')) b.onclick=()=>reportPane(b.getAttribute('aria-controls'));
_rcEl('rc-edit').onclick=()=>{reportPane('rc-settings');_rcEl('rc-areatype').focus();};
_rcEl('rc-all').onclick=()=>{
  const boxes=reportChoices(),check=boxes.some(c=>!c.checked);
  boxes.forEach(c=>c.checked=check); _rcDateNote();
};
// apply the chosen filters to the live dashboard, then build cfg and print
async function _rcGenerate(print){
  await _rcAreaFill;
  if(!_rcEl('rcfg').open || _rcEl('rcfg-go').disabled)return;
  if(_rcEl('rc-fwy').value==='freeways' && !fwyPts){
    _rcEl('rc-message').textContent='Loading freeway data…';
    _rcEl('rcfg-go').disabled=true;
    try{await loadFwy();}
    catch(e){_rcEl('rc-message').textContent='Freeway data unavailable. Try again.';return;}
    finally{_rcEl('rcfg-go').disabled=false;}
    if(!_rcEl('rcfg').open)return;
  }
  _rcEl('rc-message').textContent='Preparing your report…';
  const radio=(name,val)=>{ const el=document.querySelector('input[name='+name+'][value="'+val+'"]'); if(el) el.checked=true; };
  const vw=_rcEl('rc-view').value; if(['corridor','streets','points'].includes(vw)){ view=vw; radio('view',vw); }
  sev=_rcEl('rc-sev').value==='all'?'all':'ksi'; radio('sev',sev);
  owner=['all','city','txdot'].includes(_rcEl('rc-owner').value)?_rcEl('rc-owner').value:'all'; radio('owner',owner);
  { const m=_rcEl('rc-mode').value; mode=['all','veh','ped','bike'].includes(m)?m:'all'; }
  ageSel=+_rcEl('rc-age').value||0; sexSel=+_rcEl('rc-sex').value||0; lightSel=+_rcEl('rc-light').value||0; facSel=+_rcEl('rc-fac').value||0;
  { const o=DOW_OPTS.find(x=>x[0]===_rcEl('rc-dow').value); if(o){ selD.clear(); o[2].forEach(v=>selD.add(v)); } }   // Custom keeps the current days
  { const o=HOUR_BANDS.find(x=>x[0]===_rcEl('rc-hr').value); if(o){ selH.clear(); o[2].forEach(v=>selH.add(v)); } }
  if(!_rcEl('rc-street').checked){ selStreet=null; selSeg=null; selIds=new Set(); }
  applyRoads(_rcEl('rc-fwy').value);
  if(_rcEl('rc-month').value!=='custom'){
    selM.clear();if(_rcEl('rc-month').value) selM.add(+_rcEl('rc-month').value);
  }
  // dates at month granularity; whole years become the plain year filter, the full span clears it
  const fm=+_rcEl('rc-from-mo').value, fy=+_rcEl('rc-from-yr').value, tm=+_rcEl('rc-to-mo').value, ty=+_rcEl('rc-to-yr').value;
  if(!isNaN(fy) && !isNaN(ty)){
    let lo=fy*12+(fm-1), hi=ty*12+(tm-1); if(lo>hi){ const t=lo; lo=hi; hi=t; }
    if(_rcOriginalDates!==lo+'|'+hi) setDateRange(lo,hi);
    syncDerived();
  }
  // High Injury Network overlay: match the sidebar checkbox + layer
  const wantHin=_rcEl('rc-hin').checked, hinBox=_rcEl('hin');
  if(hinBox){ hinBox.checked=wantHin;
    if(wantHin){ if(!map.hasLayer(hinLayer)) hinLayer.addTo(map); }
    else if(map.hasLayer(hinLayer)){ map.removeLayer(hinLayer); } }
  // Reuse the current area when possible to preserve a panned map.
  await _rcAreaFill;   // read the area only once its list has loaded
  { const t=_rcEl('rc-areatype').value, v=_rcEl('rc-area').value;
    const type=t&&v?t:'', id=t&&v?v:'';
    if(type!==activeAreaType() || id!==String(activeAreaId()))await selectArea(type,id);
    if(type && (type!==activeAreaType() || id!==String(activeAreaId()))){
      render();
      _rcEl('rc-message').textContent='Could not apply the selected area. Please retry.';
      return;
    } }
  render();   // recompute the charts and map with the report filters
  if(document.body.dataset.page==='rankings')flushPanels('rankings');
  // gather the config: headline stats are always on; a section renders only if its box is checked
  const cfg={ title:(_rcEl('rc-title').value||'').trim()||'Traffic deaths and serious injuries',
    sections:Object.fromEntries(RSECT_KEYS.map(k=>[k, !!(_rcEl('rc-s-'+k)||{}).checked])) };
  const previous=document.body.dataset.page;
  cfg.sourceURL=location.href;
  const switchView=previous!=='map' && cfg.sections.map, scroll=window.scrollY;
  if(switchView) Dashboard.restoreView('map',false);
  try{
    const output=await generateReport(cfg);
    if(!_rcEl('rcfg').open)return;
    if(print){
      const target=document.getElementById('report');
      target.innerHTML=output.svg();target.dataset.built='1';
      closeReportModal();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      window.print();
    }else{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([output.pdf()],{type:'application/pdf'}));
      link.download='Houston-crash-report-'+scopeName().replace(/[^a-zA-Z0-9]+/g,'-').slice(0,70)+'.pdf';
      closeReportModal();
      document.body.appendChild(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    }
  }finally{if(switchView){Dashboard.restoreView(previous,false);window.scrollTo(0,scroll);}}
}
(()=>{ const ov=_rcEl('rcfg'); if(!ov) return;
  _rcEl('rcfg-x').onclick=closeReportModal;
  _rcEl('rcfg-cancel').onclick=closeReportModal;
  for(const id of ['rcfg-print','rcfg-go']){
    _rcEl(id).onclick=async()=>{
      if(ov.hasAttribute('aria-busy'))return;
      ov.setAttribute('aria-busy','true');
      const body=ov.querySelector('.rc-body');
      body.inert=true;
      try{await _rcGenerate(id==='rcfg-print');}
      catch(err){console.error(err);_rcEl('rc-message').textContent='Report unavailable. Try again or deselect the map.';}
      finally{ov.removeAttribute('aria-busy');body.inert=false;}
    };
  }
  ov.addEventListener('click',e=>{ if(e.target===ov) closeReportModal(); });   // click backdrop to dismiss
})();
document.getElementById('report-btn').onclick=openReportModal;
window.addEventListener('beforeprint', ()=>{ const R=document.getElementById('report'); if(R && !R.dataset.built) R.innerHTML='<div class="r-foot">Use the Create report button to build a printable report.</div>'; });
window.addEventListener('afterprint', ()=>{ const R=document.getElementById('report'); R.innerHTML=''; R.removeAttribute('data-built'); });
// keyboard activation for clickable panel rows and table rows (Enter/Space)
document.querySelector('.below').addEventListener('keydown',e=>{
  const row=e.target.closest('[role=button]'); if(row && (e.key==='Enter'||e.key===' ')){
    e.preventDefault();
    if(row.matches('.barhit')) row.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    else row.click();
  }
});
// "Send feedback" modal: embeds a Google Form, so no backend is needed on GitHub Pages.
// TO ACTIVATE: paste your Google Form link into FEEDBACK_FORM_URL below (either the
// "Send > link" URL or the .../viewform address). Until it is set, the modal shows a
// short "being set up" note instead of a broken frame.
(()=>{ const FEEDBACK_FORM_URL='https://docs.google.com/forms/d/e/1FAIpQLSdBqbVZcpztHUjgpce20UpXMnXKJa7llHd4eNIWJE_XlxWVVQ/viewform';   // Google Form (short link: https://forms.gle/nd39e4SMiTNk1Yyo6)
  const m=document.getElementById('fbmodal'); if(!m) return;
  const frame=document.getElementById('fbframe'), note=document.getElementById('fb-note'), nt=document.getElementById('fb-newtab'), ntw=document.getElementById('fb-newtab-wrap');
  const embed=u=>{ const base=(u||'').split('#')[0].split('?')[0]; return base + (base.includes('/viewform')?'?embedded=true':''); };
  const open=e=>{ if(e) e.preventDefault();
    if(FEEDBACK_FORM_URL){ if(frame.dataset.loaded!=='1'){ frame.src=embed(FEEDBACK_FORM_URL); frame.dataset.loaded='1'; }
      frame.style.display=''; if(note) note.style.display='none'; if(nt) nt.href=FEEDBACK_FORM_URL; if(ntw) ntw.style.display=''; }
    else { frame.style.display='none'; if(note) note.style.display=''; if(ntw) ntw.style.display='none'; }
    m.showModal(); };
  const close=()=>m.close();
  document.getElementById('report-issue').onclick=open;
  document.getElementById('feedback-link').onclick=open;
  document.getElementById('fb-x').onclick=close;
  m.addEventListener('click',e=>{ if(e.target===m) close(); });

})();
