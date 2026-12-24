// Read legacy and canonical links, then serialize the current selection.
// --- shareable URL state -----------------------------------------------------
// write the current non-default state into the URL (replaceState, so filter
// clicks don't spam browser history). read back by applyURL() on load.
function syncURL(){
  if(restoring)return;
  const q=[];
  if(mode!=='all') q.push('mode='+mode);
  if(sev!=='ksi') q.push('sev='+sev);
  const encSet=S=>[...S].sort((a,b)=>a-b).join('.');   // facet selection -> dot-separated list
  if(mrActive()) q.push('ym='+ymLo+'-'+ymHi);   // month bounds (year*12 + month-1)
  else if(selY.size) q.push('y='+encSet(selY));
  if(selM.size) q.push('mo='+encSet(selM));
  if(selH.size) q.push('hr='+encSet(selH));
  if(selD.size) q.push('dw='+encSet(selD));
  if(lightSel) q.push('lt='+lightSel);
  if(ageSel) q.push('age='+ageSel);
  if(sexSel) q.push('sex='+sexSel);
  if(facSel) q.push('cf='+facSel);
  if(district!=null) q.push('council-district='+encodeURIComponent(district));
  if(sn!=null) q.push('sn='+sn);   // mutually exclusive with district; only one is ever set
  if(poly) q.push('area='+poly.type+':'+encodeURIComponent(poly.id));
  if(owner!=='all') q.push('owner='+owner);
  if(roads!=='streets') q.push('roads='+roads);
  if(view==='corridor'&&perMile)q.push('scale=mile');
  if(view!=='streets') q.push('view='+view);
  if(selSeg!=null && selSeg.seg_id!=null) q.push('seg='+encodeURIComponent(selSeg.seg_id));
  else if(selStreet!=null){
    if(selStreet.startsWith('__seg__')) q.push('seg='+encodeURIComponent(selStreet.slice(7)));
    else q.push(new URLSearchParams({street:selStreet}).toString());
    const section=StreetSection.current;
    if(section)q.push('between='+section.from+','+section.to);
  }
  for(const key of ['hin','schools','parks']) if(document.getElementById(key).checked) q.push(key+'=1');
  Dashboard.savePosition(q);
  Rankings.save(q);
  TrendCharts.save(q);
  if(new URLSearchParams(location.search).get('lang')==='es')q.push('lang=es');
  const embedded=new URLSearchParams(location.search).get('embed')==='1';
  if(embedded)q.push('embed=1');
  const url=location.pathname+(q.length?'?'+q.join('&'):'')+location.hash;
  try{ history.replaceState(null,'',url); }catch(e){}
  if(embedded){
    const full=new URL(url,location.origin);full.searchParams.delete('embed');
    document.getElementById('embed-full').href=full.href;
  }
}
// read the URL on load: set globals + sync the UI controls, then return a
// deferred street/segment selection to run AFTER the load's render() (those
// call render() themselves and need streetIndex / the geo layer built).
function applyURL(){
  const p=new URLSearchParams(location.search);
  if(!p.toString()) return null;
  Dashboard.restoreOverlays(p);
  const m=p.get('mode');
  if(m && ['all','veh','ped','bike'].includes(m)){
    mode=m;
  }
  const setRadio=(name,val)=>{ const el=document.querySelector('input[name='+name+'][value="'+val+'"]'); if(el) el.checked=true; };
  const sv=p.get('sev'); if(sv==='all'||sv==='ksi'){ sev=sv; setRadio('sev',sv); }
  perMile=p.get('view')==='corridor'&&p.get('scale')==='mile';
  const vw=p.get('view'); if(['corridor','streets','points'].includes(vw)){ view=vw; setRadio('view',vw); }
  { const rd=p.get('roads'); wantFwy = rd==='freeways' || p.get('fwy')==='1';   // fwy=1: older links
    if(rd==='frontage') applyRoads('frontage'); }
  { const ar=p.get('area'); if(ar && ar.includes(':')){ const i=ar.indexOf(':'), t=ar.slice(0,i); if(Object.hasOwn(POLY_TYPES,t)||t==='custom') wantArea=[t, ar.slice(i+1)]; } }
  const ow=p.get('owner'); if(['all','city','txdot'].includes(ow)){ owner=ow; setRadio('owner',ow); }
  // facet selections: "y/mo/hr/dw" are dot-separated lists; legacy "yr"/"dow" ranges (a-b) still parse
  const decSet=(str, lo, hi)=>{ const S=new Set(); if(!str) return S;
    if(/^\d+-\d+$/.test(str)){ let [a,b]=str.split('-').map(Number); if(a>b)[a,b]=[b,a]; for(let i=Math.max(lo,a);i<=Math.min(hi,b);i++) S.add(i); }
    else str.split('.').forEach(x=>{ const v=+x; if(x!==''&&Number.isInteger(v)&&v>=lo&&v<=hi) S.add(v); }); return S; };
  const Ylo=(vz&&vz.years)?vz.years[0]:2000, Yhi=(vz&&vz.years)?vz.years[vz.years.length-1]:2030;
  const yp=p.get('y')||p.get('yr'); if(yp) selY=decSet(yp,Ylo,Yhi);
  else { const y1=p.get('year'); if(y1)selY=decSet(y1,Ylo,Yhi); }   // legacy single-year link
  const mp=p.get('mo')||p.get('month'); if(mp) selM=decSet(mp,1,12);
  const hp=p.get('hr'); if(hp) selH=decSet(hp,0,23);
  const dp=p.get('dw')||p.get('dow'); if(dp) selD=decSet(dp,0,6);
  const ip=(k,hi)=>{ const v=+p.get(k); return Number.isInteger(v)&&v>=1&&v<=hi?v:0; };
  { const v=+p.get('lt'); lightSel=[1,2,3,4,9].includes(v)?v:0; }
  ageSel=ip('age',5); sexSel=ip('sex',2);
  { const v=+p.get('cf'); facSel=[1,2,4,8,16].includes(v)?v:0; }
  const ym=p.get('ym');   // continuous month range replaces the year filter
  if(ym && /^\d+-\d+$/.test(ym)){ let [a,b]=ym.split('-').map(Number); if(a>b)[a,b]=[b,a]; if(a<=lastDataMonth() && b>=vz.years[0]*12) setDateRange(Math.max(a,vz.years[0]*12),Math.min(b,lastDataMonth())); }
  syncDerived();
  const d=(p.get('council-district') || p.get('district') || '').trim().toUpperCase();
  if(d && distFeats.length && distFeats.some(f=>f.properties.DISTRICT===d)){
    const sel=document.getElementById('district'); if(sel) sel.value=d;
    selectDistrict(d);
  }
  const snp=p.get('sn');   // only if no district (mutually exclusive)
  if(district===null && snp!=null && snp!=='' && !isNaN(+snp) && snFeats.length && snFeats.some(f=>+f.properties.POLYID===+snp)){
    const sel=document.getElementById('snsel'); if(sel) sel.value=snp;
    selectSN(+snp);
  }
  const seg=p.get('seg'), street=p.get('street');
  if(seg!=null){
    return ()=>{ const props=traffic.byId.get(seg)?.feature.properties;
      if(props) selectSeg(props,true,false); };
  }
  if(street!=null) return ()=>{
    const key=street.trim().toLowerCase();
    // Preserve exact names, including real hyphens. A typed alias must be unique.
    let name=Object.hasOwn(streetCase,key)?streetCase[key]:null;
    if(!name && key.includes('-')){
      const matches=Object.keys(streetCase).filter(s=>s.replace(/ +/g,'-')===key);
      if(matches.length===1)name=streetCase[matches[0]];
    }
    if(name) selectStreet(name,false,p.has('between')?p.get('between').split(','):null);
  };
  return null;
}
