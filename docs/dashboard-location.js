// Location index, selections and map highlighting.
// --- find a street ------------------------------------------------------------
let streetIndex={};   // lowercased name -> array of layers
function buildStreetIndex(){   // rebuilt when freeway sections load, so it starts fresh
  streetIndex={}; ixIndex={}; streetCase={}; const names=new Set(), ixl=[];
  geo.eachLayer(l=>{ const p=l.feature.properties; if(p._ix){ ixl.push(l); return; } const n=p.name; if(!n) return;
    names.add(n); streetCase[n.toLowerCase()]=n; (streetIndex[n.toLowerCase()]=streetIndex[n.toLowerCase()]||[]).push(l); });
  // a whole street includes the intersections along it
  for(const l of ixl){ const p=l.feature.properties; ixIndex[p.name.toLowerCase()]=l;
    const seen=new Set();
    for(const s of ix2streets[p.seg_id]){ const k=s.toLowerCase(); if(seen.has(k))continue;seen.add(k);if(!streetCase[k]) streetCase[k]=s; (streetIndex[k]=streetIndex[k]||[]).push(l); } }
  Dashboard.indexLocations();
}
// select every in-filter segment of a street by name; returns the seg_ids selected.
// fitView: pan/zoom to the street (true for search, false for a map click).
// select a SINGLE segment (a map click): show just that segment's info, with a
// "View this whole street" action in the panel. Street-wide highlight is reserved
// for the search box / that action.
// selecting cross-filters the whole dashboard; render() resolves selIds, redraws
// every panel for the selection, and opens the road-makeup popup.
function selectSeg(p,fitView=false,showMap=true){
  if(showMap) Dashboard.openMap();
  StreetSection.clear();selStreet=null; selSeg=p; render(!fitView);
}
function selectStreet(name, fitView, ends=null){
  StreetSection.clear();
  if(ends&&!StreetSection.select(name,...ends))return [];
  selStreet=name; selSeg=null;
  const props=collectStreetProps();
  if(!props.length){ selStreet=null; selIds=new Set(); render(); return []; }
  selIds=new Set(props.map(p=>p.seg_id));
  if(fitView) Dashboard.openMap();
  render();
  return [...selIds];
}
// the in-filter properties for the current selStreet (handles the __seg__ fallback)
function collectStreetProps(name=selStreet){
  if(name===null) return [];
  const out=[];
  if(name.startsWith('__seg__')){
    const id=name.slice(7);
    geo.eachLayer(l=>{ const p=l.feature.properties;
      if(String(p.seg_id)===id && segOk(p)) out.push(p); });
  } else {
    const layers=streetIndex[name.toLowerCase()]||[];
    for(const l of layers){ const p=l.feature.properties;
      if(segOk(p)) out.push(p); }
  }
  return out;
}
function clearSel(){ selStreet=null; selSeg=null; selIds=new Set(); render(); }

function faintStyle(f){ if(!segOk(f.properties)) return {opacity:0, fillOpacity:0, weight:0};
  if(f.properties._ix){ const big=map.getZoom()>=15; return {color:ZERO, weight:big?.6:0, opacity:big?.3:0, fillColor:ZERO, fillOpacity:big?.1:0}; }
  return {color:ZERO, weight:1, opacity:.35}; }
// The crash filter used by the map and Blink.
// Stop once the cap is exceeded.
// returns null if there are none or more than cap.
function filteredCrashes(cap){
  const hits=[];
  for(const p of chartRows()){
    if(!crashIn(p) || !inArea(p) || !ownerOkP(p) || !selOk(p) || !timeOk(p)) continue;
    if(sev==='ksi' && p[2]!==1) continue;
    hits.push(p); if(hits.length>cap) return null;
  }
  return hits.length ? hits : null;
}
// manual "Blink": a short, emphatic flash on each crash in the current view,
// then it clears itself. Works at any filtered level up to BLINK_MAX.
function doBlink(){
  if(blinkLayer){ map.removeLayer(blinkLayer); blinkLayer=null; }
  if(blinkTimer){ clearTimeout(blinkTimer); blinkTimer=null; }
  const hits=filteredCrashes(BLINK_MAX);
  if(!hits) return;
  const g=L.layerGroup();
  for(const p of hits){
    const icon=L.divIcon({className:'', iconSize:[11,11], iconAnchor:[5,5],
      html:'<div class="blink'+(p[2]===1?'':' oth')+'"></div>'});
    L.marker([p[0],p[1]], {icon, interactive:false, keyboard:false}).addTo(g);
  }
  blinkLayer=g.addTo(map);
  blinkTimer=setTimeout(()=>{ if(blinkLayer){ map.removeLayer(blinkLayer); blinkLayer=null; } }, 4000);   // matches .blink (5 x .75s)
}
// enable the Blink button only when the view is filtered down to a workable size
function updateBlinkBtn(){
  const count=Dashboard.measurement().crashesInMode;
  const btn=document.getElementById('blink'), note=document.getElementById('blink-note');
  if(count===0){ btn.disabled=true; note.textContent='No crashes in this view.'; }
  else if(count>BLINK_MAX){ btn.disabled=true; note.textContent='Too many crashes to highlight. Narrow the filters first.'; }
  else { btn.disabled=false; note.textContent='Flash the '+fmt(count)+' crash'+(count===1?'':'es')+'.'; }
}
