// Presentation for the Houston dashboard. All views use the same geographic and person filters.
const Dashboard = (() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const icons = {
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
    print:'<path d="M6 9V3h12v6m0 8h3V9H3v8h3m0-3h12v7H6zM17 11.5h1"/>',
    map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
    rankings:'<path d="M4 5h16M4 12h11M4 19h6"/>',
    trends:'<path d="m3 17 6-7 4 4 8-9m-6 0h6v6"/>',
    book:'<path d="M12 6C9 4 6 4 2 4v14c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2Zm0 0v14"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
    link:'<path d="m10 8 3-3a4.3 4.3 0 0 1 6 6l-3 3M8 10l-3 3a4.3 4.3 0 0 0 6 6l3-3m-6 0 8-8"/>',
    search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    travel:'<circle cx="14" cy="4" r="2"/><path d="m5 14 2-5 5-2 3 4 4 1m-9 3 2-8m-7 14 5-6 5 2 1 5"/>',
    road:'<path d="M7 3 3 21M17 3l4 18M12 3v3m0 4v4m0 4v3"/>',
    check:'<path d="m5 12 4 4 10-10"/>',
    date:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M7 15h3"/>',
    chevron:'<path d="m6 9 6 6 6-6"/>',
    filter:'<path d="M2 5h10m4 0h6M2 12h4m4 0h12M2 19h12m4 0h4"/><circle cx="14" cy="5" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="19" r="2"/>',
    doc:'<path d="M4 2h10l6 6v14H4zM14 2v6h6M8 13h8M8 17h6"/>',
    share:'<circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 11 8-5M8 13l8 5"/>',
    menu:'<path d="M3 5h18M3 12h18M3 19h18"/>',
    fit:'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/><circle cx="12" cy="12" r="3"/>'
  };
  let page='map', readyForInput=false, lastLocation='', current=null, edition='', callouts=null;
  function parsePosition(value){
    const parts=value?.split(',').map(Number);
    if(parts?.length!==3||!parts.every(Number.isFinite))return null;
    const [lat,lon,z]=parts;
    return Math.abs(lat)<=85&&Math.abs(lon)<=180&&z>=1&&z<=20?parts:null;
  }
  let position=parsePosition(new URLSearchParams(location.search).get('map')),fitting=false;
  function savePosition(q){if(position)q.push('map='+position.join(','));}
  function clearPosition(){position=null;}
  function restorePosition(){
    if(!position)return fit();
    fitting=true;
    try{
      map.invalidateSize(false);
      map.setView(position.slice(0,2),position[2],{animate:false});
      placeLabels();
    }finally{fitting=false;}
  }
  const embedded=document.body.classList.contains('embedded'),originView=location.href;
  const firstPage=location.hash.slice(1);
  const topics=new Map(all('#method-page [id^="methods-"]').map(el=>[el.id,el]));
  const routes=['map','rankings','trends','methods'];
  const needsPanels=()=>page==='trends'||page==='rankings';
  function dateBounds(){
    const first=vz.years[0]*12, last=lastDataMonth();
    if(mrActive()) return [Math.max(first,ymLo),Math.min(last,ymHi)];
    if(selY.size) return [Math.min(...selY)*12, Math.min(last,Math.max(...selY)*12+11)];
    return [first,last];
  }
  function shortDate(){
    const [lo,hi]=dateBounds();
    if(selY.size && Math.max(...selY)-Math.min(...selY)+1!==selY.size) return selY.size+' years selected';
    if(lo===hi) return ymStr(lo,true);
    if(lo%12===0 && hi%12===11) return Math.floor(lo/12)===Math.floor(hi/12) ? String(lo/12) : lo/12+'–'+Math.floor(hi/12);
    return ymStr(lo,true)+' – '+ymStr(hi,true);
  }
  const metric=()=>sev==='all'?'crashes':'people killed or seriously injured';
  const locationKey=()=>[district,sn,poly?.key,selStreet,StreetSection.current?.from,StreetSection.current?.to,selSeg?.seg_id,roads].join('|');
  const money=n=>fmtMoney(n).replace(/B$/,' billion').replace(/M$/,' million');
  const pct=(n,d)=>d?Math.round(100*n/d):0;
  const count=(n,one,many=one+'s')=>fmt(n)+' '+(n===1?one:many);
  function route(next,write=true){
    const topic=topics.get(next);
    if(topic) next='methods';
    if(!routes.includes(next)) next='map';
    const destination=topic?.id || next;
    if(next==='methods' && page!=='methods'){
      const back=$('return-view');
      back.href='#'+page;back.dataset.page=page;
      back.querySelector('span').textContent='Back to '+page;
    }
    hideDates();
    closeChoice();
    dismiss();
    if(readyForInput) syncSearch();
    page=next;
    document.body.dataset.page=next;
    $('actions').classList.remove('is-open');
    $('options').setAttribute('aria-expanded','false');
    $('toolbar').hidden=next==='methods';
    $('explorer').hidden=next!=='map';
    $('method-page').hidden=next!=='methods';
    $('panel-loading').hidden=!needsPanels() || readyForInput;
    document.querySelector('.below').hidden=!needsPanels() || !readyForInput;
    all('a[data-page]').forEach(a=>{
      if(a.dataset.page===topic?.id) a.setAttribute('aria-current','location');
      else if(a.dataset.page===page) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    if(write && (location.hash.slice(1)||'map')!==destination){
      history.pushState(null,'',location.pathname+location.search+(page==='map'?'':'#'+destination));
    }
    if(readyForInput){
      if(needsPanels()){ sectionHeading();flushPanels(page); }
      if(page==='map') restorePosition();
      syncURL();
    }
    if(topic){
      if(topic.matches('summary')) topic.parentElement.open=true;
      else topic.tabIndex=-1;
      if(topic.id==='methods-changes') $('changes').querySelector('details').open=true;
      topic.focus({preventScroll:true});
      topic.scrollIntoView({block:'start'});
    }else window.scrollTo(0,0);
  }
  function openMap(){ if(page!=='map') route('map'); }
  function fit(){
    fitting=true;
    try{fitBounds();}finally{fitting=false;}
  }
  function fitBounds(){
    if(!geo||page!=='map')return;
    map.invalidateSize(false);
    let bounds;
    if(selStreet) {
      const layers=(streetIndex[selStreet.toLowerCase()]||[]).filter(l=>selIds.has(l.feature.properties.seg_id));
      if(layers.length) bounds=L.latLngBounds(layers.map(l=>l.getBounds()));
    }else if(selSeg) {
      bounds=traffic.byId.get(selSeg.seg_id)?.getBounds();
    }
    if(!bounds) bounds=(distLayer||snLayer||polyLayer)?.getBounds();
    if(bounds?.isValid()) map.fitBounds(bounds,{animate:false,maxZoom:selSeg?17:16,padding:[Math.min(62,map.getSize().x*.07),selStreet?64:20]});
    else fitCity();
    placeLabels();
  }
  function sectionHeading(){
    const rankings=page==='rankings', place=rankings?areaName()||'Houston':scopeName();
    $('section-title').textContent=rankings?'Rankings in '+place:'Trends for '+place;
    $('section-description').textContent=rankings?(selIds.size?'Summary for '+scopeName()+'. Select another location to see its profile.':'Select a location to open its map and profile.'):'Select a bar, category or time to filter all views.';
  }
  // For a mode-specific selection, the headline and the report both use the same people.
  function selectedTally(t){
    const killed=mode==='all'?t.killed:mode==='ped'?t.ped_killed:mode==='bike'?t.bike_killed:t.killed-t.ped_killed-t.bike_killed;
    const ksi=mode==='all'?t.ksi:mode==='ped'?t.ped_ksi:mode==='bike'?t.bike_ksi:t.ksi-t.ped_ksi-t.bike_ksi;
    return {...t,killed,ksi};
  }
  function measure(t,props){
    const selected=selectedTally(t);
    const data={...selected,injured:selected.ksi-selected.killed,at:0,mid:0,freeway:0,tx:0,toll:0,network:0,total:0,
      atKilled:0,crashesInMode:0,unmatched:0,loss:0,cost:{econ:0,comp:0},intersections:new Map(),blocks:new Map(),
      deaths:[['Walking',t.ped_killed],['In or on a vehicle',t.killed-t.ped_killed-t.bike_killed],['Biking',t.bike_killed]]};
    for(const p of chartRows()){
      if(!inLens(p)||!timeOk(p))continue;
      const [a,b]=wts(p), n=a+b;
      if(!n)continue;
      addImpact(data,p,sev==='all'?(p[9]&&ppl(p)[0]):a);
      data.crashesInMode++;
      data.total+=n;
      if(p[12]===1)data.network+=n;
      if(p[RT]===2)data.toll+=n;else if(p[13]===1)data.tx+=n;
      if(!traffic.byId.has(p[SEG])){data.unmatched+=n;continue;}
      if(seg2fwy[p[SEG]])data.freeway+=n;
      if(seg2ix[p[SEG]]){
        data.at+=n;
        if(sev!=='all') data.atKilled+=a;
        if(props) data.intersections.set(p[SEG],(data.intersections.get(p[SEG])||0)+n);
      }else{
        data.mid+=n;
        if(props)data.blocks.set(p[SEG],(data.blocks.get(p[SEG])||0)+n);
      }
    }
    data.loss=Math.round(data.loss);
    if(props){
      const blocks=props.filter(p=>!p._ix);
      const tx=blocks.filter(p=>p.on_txdot).length;
      data.meta=[(blocks.reduce((sum,p)=>sum+(p.length_ft||0),0)/5280).toFixed(2)+' miles',
        count(blocks.length,blocks[0]?._fwy?'section':'block'),count(props.length-blocks.length,'intersection'),
        tx&&tx<blocks.length?'City and TxDOT':tx?'TxDOT':blocks[0]?.road_class==='Toll road'?'Toll road':'City of Houston'].join(', ');
    }
    return data;
  }
  function stat(value,title){return '<div class="number"><strong>'+fmt(value)+'</strong><span>'+title+'</span></div>';}
  function statistic(name,val,help){
    return '<div class="stat grp"><span>'+name+' <button class="info" onclick="toggleTip(this)" aria-label="About '+name.toLowerCase()+'">i</button></span><b>'+val+'</b><div class="tip">'+help+'</div></div>';
  }
  function costs(d){
    return '<div class="costs">'+statistic('Years of life lost',fmt(d.loss),'Years before age 75 lost across entire crashes with a matching death, including other deaths in those crashes.')+
      statistic(sev==='all'?'Estimated economic cost':'Cost of KSI crashes',money(d.cost.econ),'KSI means killed or seriously injured. Medical costs, lost work and other expenses for everyone in matching crashes, in 2024 dollars. Including quality of life, comprehensive cost is '+money(d.cost.comp)+'.')+'</div>';
  }
  function overview(d){
    const place=areaName(), share=pct(d.network,d.total), pctStreet=streetShare(d.concentration);
    const outcome=sev==='all'?'crashes':'deaths and serious injuries';
    const cover=fwyOn?'All roads, including freeways and ramps':frontOn?'Surface streets and frontage roads':'Surface streets only';
    function comparison(key,label,num){
      const part=d.total?num/d.total*100:0;
      return '<a href="#rankings" data-page="rankings" data-list="'+key+'" class="map-row"><span>'+label+'</span><b>'+fmt(num)+'</b><span class="row-meter"><i style="width:'+part+'%"></i></span><i class="rk-arrow" aria-hidden="true"></i></a>';
    }
    const where=comparison('streets','Between intersections',d.mid-d.freeway)+comparison('intersections','At intersections',d.at)+
      (fwyOn?comparison('freeways','Freeways and ramps',d.freeway):'')+
      (d.unmatched?'<div class="map-row"><span>Unassigned</span><b>'+fmt(d.unmatched)+'</b><span class="row-meter"><i style="width:'+100*d.unmatched/d.total+'%"></i></span></div>':'');
    const finding=pctStreet?'Half of mapped '+outcome+' occurred on <b>'+pctStreet+'</b> of street miles.':
      d.total?'At least 20 '+outcome+' are needed to measure concentration.':'No matching records. Try a wider area or date range.';
    const title=sev==='all'?fmt(d.total)+' reported crashes':fmt(d.total)+' killed or seriously injured';
    return '<div class="map-intro"><div class="place"><h1>'+esc(place||'Houston')+'</h1><p>'+cover+'</p></div>'+
      '<div class="numbers">'+stat(d.killed,'People killed')+stat(d.injured,'Seriously injured')+'</div>'+
      '<div class="map-total">'+title+'</div>'+costs(d)+'</div>'+
      '<div class="where"><div class="map-heading"><h2>'+(sev==='all'?'Crash locations':'By road location')+'</h2><a href="#rankings" data-page="rankings">All rankings</a></div>'+
      '<div class="map-rows">'+where+'</div><p>'+finding+'</p></div>'+
      '<div class="network"><div class="map-heading"><h2>High Injury Network</h2><label><input type="checkbox" role="switch" id="hin-shortcut" '+($('hin').checked?'checked':'')+'> Show on map</label></div>'+
      '<p>Share on the city’s 2022 network</p>'+
      (d.total?'<div class="stacked" aria-hidden="true"><i style="width:'+share+'%"></i></div><div class="split"><b>'+share+'% on network</b><b>'+(100-share)+'% outside</b></div>':'')+'</div>';
  }
  function profile(d){
    const type=StreetSection.current?'Street section':selStreet?'Street':selSeg._ix?'Intersection':'Block';
    const meta=d.meta||[selSeg.road_class,selSeg.on_txdot?'TxDOT':'Houston',selSeg.on_hin?'High Injury Network':''].filter(Boolean).join(', ');
    return '<div class="place"><div class="crumb"><button id="back-area">Back to '+esc(areaName()||'Houston')+'</button> <span>'+type+' profile</span></div><h1>'+esc(scopeName())+'</h1><p>'+esc(meta)+'</p></div>'+
      '<div class="numbers">'+stat(d.total,sev==='all'?'Reported crashes':'Killed or seriously injured')+stat(d.killed,'People killed')+stat(d.injured,'Seriously injured')+'</div>';
  }
  function breakdown(d){
    const split=selectedSurfaceStreet()&&d.total>0;
    const deaths=d.deaths.filter((_,i)=>mode==='all'||['ped','veh','bike'][i]===mode);
    const max=Math.max(1,...deaths.map(row=>row[1]));
    const bars=deaths.map(([s,n])=>'<div class="death-row"><span>'+s+'</span><div><i style="width:'+n/max*100+'%"></i></div><b>'+fmt(n)+'</b></div>').join('');
    const left=split?'<h2>'+(sev==='all'?'Where crashes occurred':'Where people were killed or seriously injured')+'</h2>'+
      '<div class="stacked"><i style="width:'+d.at/d.total*100+'%"></i></div><div class="split"><span><b>'+fmt(d.at)+'</b> at intersections</span><span><b>'+fmt(d.mid)+'</b> between intersections</span></div>'+
      '<p>Street totals include all approaches at each intersection. Shared crossings count toward each street.</p>':
      '<h2>Impact at this location</h2>'+costs(d);
    const note=d.killed && mode==='all'?'People walking accounted for '+pct(d.ped_killed,d.killed)+'% of deaths in this view.':d.killed?'Deaths for the selected travel mode.':'No deaths recorded in this view.';
    return '<div>'+left+'</div><div><h2>Deaths by travel mode</h2>'+bars+'<p>'+note+'</p></div>';
  }
  const localized=(en,es)=>document.documentElement.lang==='es'?es:en;
  let spotlight=null;
  function clearSpotlight(){
    spotlight?.remove();
    spotlight=null;
    all('#street-locations .location-row[aria-pressed=true]').forEach(el=>el.setAttribute('aria-pressed','false'));
  }
  function streetLocations(d){
    const host=$('street-locations');
    clearSpotlight();
    host.hidden=!d;
    host.replaceChildren();
    if(!d)return;
    const rank=!StreetSection.current&&streetRankNow(selStreet);
    if(rank){
      const line=document.createElement('div');
      line.className='street-rank';
      line.textContent=localized('Rank by count among matching streets','Posición por total entre las calles filtradas')+
        ' '+fmt(rank.rank)+localized(' of ',' de ')+fmt(rank.total);
      if(view==='corridor' && perMile){
        const value=streetPaint[selStreet.toLowerCase()]?.value;
        if(value!=null)line.textContent=fmt(value)+localized(' per mile. ',' por milla. ')+line.textContent;
      }
      $('summary').querySelector('.place').append(line);
    }
    const groups=[d.intersections,d.blocks].map(values=>[...values].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]))));
    const endpoint=StreetSection.endpointLookup(streetIndex[selStreet.toLowerCase()].map(l=>l.feature));
    const crossing=id=>StreetSection.name(id,selStreet);
    function label(id){
      if(seg2ix[id])return crossing(id);
      const {geometry:g,properties:p}=traffic.byId.get(id).feature;
      const names=g.type==='LineString'?[...new Set([g.coordinates[0],g.coordinates.at(-1)].map(endpoint).filter(k=>ixProps[k]).map(crossing))]:[];
      if(names.length===2)return names.join(localized(' to ',' a '));
      if(p.label&&p.label!==p.name)return p.label;
      const length=fmt(Math.round(p.length_ft||0))+localized(' ft',' pies');
      return names.length?length+localized(' near ',' cerca de ')+names[0]:localized('Block ','Tramo ')+id+', '+length;
    }
    const tabs=[localized('Intersections','Cruces'),localized('Blocks','Tramos')];
    let group=d.at||!d.mid?0:1,start=0;
    const limit=5;
    const heading=sev==='all'?localized('Reported crashes','Siniestros reportados'):localized('People killed or seriously injured','Personas fallecidas o heridas graves');
    host.innerHTML='<h2>'+localized('Locations by count','Ubicaciones por total')+'</h2><p>'+heading+'</p>'+
      '<div class="location-types">'+tabs.map((name,i)=>'<button>'+name+' <b>'+fmt(i?d.mid:d.at)+'</b></button>').join('')+'</div>'+
      '<div class="location-list"></div><div class="location-nav"><span role="status"></span><button>'+localized('Previous','Anterior')+'</button><button>'+localized('Next','Siguiente')+'</button></div>';
    const types=all('#street-locations .location-types button'),list=host.querySelector('.location-list');
    const nav=host.querySelector('.location-nav'),[prev,next]=nav.querySelectorAll('button');
    function show(){
      clearSpotlight();
      types.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===group)));
      const rows=groups[group],visible=rows.slice(start,start+limit);
      list.replaceChildren();
      if(!visible.length)list.textContent=localized('No records match the current filters.','No hay registros con estos filtros.');
      visible.forEach(([id,n],offset)=>{
        const button=document.createElement('button'),name=label(id);
        button.className='location-row';
        button.setAttribute('aria-pressed','false');
        button.title=localized('Show on map','Mostrar en el mapa')+' '+name;
        button.innerHTML='<span>'+fmt(start+offset+1)+'</span><span>'+esc(name)+'<i style="width:'+100*n/rows[0][1]+'%"></i></span><b>'+fmt(n)+'</b>';
        button.onclick=()=>{
          clearSpotlight();
          const layer=traffic.byId.get(id);
          button.setAttribute('aria-pressed','true');
          spotlight=L.geoJSON(layer.feature,{interactive:false,style:{color:'#083b59',weight:9,opacity:.8,fillOpacity:.2}}).addTo(map);
          map.fitBounds(layer.getBounds(),{padding:[42,42],maxZoom:17,animate:false});
          if(matchMedia('(max-width: 1000px)').matches)$('mapwrap').scrollIntoView({block:'center'});
        };
        list.append(button);
      });
      nav.querySelector('span').textContent=visible.length?fmt(start+1)+'–'+fmt(start+visible.length)+localized(' of ',' de ')+fmt(rows.length):'';
      prev.disabled=!start;
      next.disabled=start+limit>=rows.length;
      nav.hidden=rows.length<=limit;
    }
    types.forEach((el,i)=>el.onclick=()=>{group=i;start=0;show();});
    prev.onclick=()=>{start-=limit;show();if(prev.disabled)next.focus();};
    next.onclick=()=>{start+=limit;show();if(next.disabled)prev.focus();};
    show();
  }
  function locationHistory(street){
    const host=$('crossing');
    host.hidden=!street&&!selSeg?._ix;
    if(host.hidden)return;
    const stats=crossingStats(chartRows()),allCrashes=sev==='all';
    const extent=allCrashes?'Reported crashes':'People killed or seriously injured';
    $('crossing-title').textContent=street?localized('Street history','Historial de la calle'):'Intersection history';
    $('crossing-scope').textContent=street?
      (allCrashes?localized('Reported crashes','Siniestros reportados'):localized(extent,'Personas fallecidas o heridas graves'))+', '+timeSpan(false)+'. '+
      localized('Street totals include all approaches at each intersection. Shared crossings count toward each street.','Los totales incluyen todos los accesos a cada cruce. Los cruces compartidos cuentan en cada calle.'):
      extent+' on all approaches, '+timeSpan(false)+'.';
    const bars=(label,rows,extra='')=>{
      const top=Math.max(1,...rows.map(r=>r[1]));
      return '<div><h3>'+label+'</h3><dl>'+rows.map(([name,n])=>
        '<div><dt>'+name+'</dt><dd><span aria-hidden="true" style="width:'+n/top*100+'%"></span><b>'+fmt(n)+'</b></dd></div>'
      ).join('')+'</dl>'+extra+'</div>';
    };
    const years=[...stats.years].map(([y,v])=>[y+(v.months===12?'':' ('+v.months+' mo)'),v.n]);
    const hours=['Midnight to 6 AM','6 AM to noon','Noon to 6 PM','6 PM to midnight','Unknown time']
      .map((s,i)=>[s,stats.hours[i]]).filter((r,i)=>i!==4||r[1]);
    const modes=TRAVEL_KEY.map((k,i)=>[MODE_LAB[k],stats.travel[i]]).filter((r,i)=>mode==='all'||TRAVEL_KEY[i]===mode);
    const factors=FACTORS.map(([,name],i)=>[name,stats.factors[i]]).sort((a,b)=>b[1]-a[1]);
    $('crossing-data').innerHTML=stats.crashes?
      bars('By year',years)+bars('Time of day',hours)+
      bars('Travel mode',modes,allCrashes&&mode==='all'?'<p>A crash can involve both walking and biking.</p>':'')+
      bars('Reported factors',factors,'<p>Based on '+count(stats.crashes,'crash','crashes')+'. Multiple factors can appear in one report.</p>'):
      '<p>No records match the current filters.</p>';
  }
  let overviewData=null;
  function render(t,props,keepZoom){
    const selected=selIds.size>0;
    if(!selected && overviewData?.tally!==t){
      overviewData={tally:t,...measure(t,props),concentration:concentration()};
    }
    const d=current=selected?measure(t,props):overviewData;
    const changed=lastLocation!==locationKey();lastLocation=locationKey();
    $('explorer').classList.toggle('selected',selected);
    $('summary').innerHTML=selected?profile(d):overview(d);
    if(embedded){
      const desc=viewDesc();
      $('embed-title').textContent=scopeName()+', '+fmt(d.total)+' '+metric();
      $('embed-caption').textContent=[selected?areaName():null,desc.when,desc.modeTxt,...desc.extras,'TxDOT CRIS'].filter(Boolean).join(', ');
      $('embed-reset').hidden=!selected;
    }
    StreetSection.display(props);
    const street=selected&&!embedded&&selectedSurfaceStreet();
    $('explorer').classList.toggle('street-view',street);
    streetLocations(street?d:null);
    locationHistory(street);
    $('breakdown').hidden=!selected||street;
    $('breakdown').innerHTML=selected&&!street?breakdown(d):'';
    TrendCharts.headline(d);
    $('road-info').hidden=!selected;
    if(changed) $('road-info').open=!!selSeg;
    $('road-info').querySelector('summary').textContent=selStreet?'Road details and impact':'Location details and connecting streets';
    if($('back-area')) $('back-area').onclick=clearSel;
    if($('hin-shortcut')) $('hin-shortcut').onchange=()=>$('hin').click();
    setChoice('travel',mode);setChoice('roads',roads);$('display').value=view;
    $('date-label').textContent=shortDate();
    $('lookup').classList.toggle('filtered',selected || !!areaName());
    $('dates').classList.toggle('filtered',mrActive() || !!selY.size);
    $('travel').classList.toggle('filtered',mode!=='all');
    $('roads').classList.toggle('filtered',roads!=='streets');
    if(changed || document.activeElement!==$('search')) syncSearch();
    if(selected&&selStreet){
      $('road-info').querySelector('.other-costs').innerHTML=costs(d);
    }else $('road-info').querySelector('.other-costs').replaceChildren();
    if(needsPanels()) sectionHeading();
    if(changed&&!restoring&&!keepZoom)clearPosition();
    if(changed && page==='map'){
      if(keepZoom && selSeg){
        // A direct tap changes the layout. Keep the same scale and only
        // move the map if the now-smaller viewport would hide that block.
        map.invalidateSize({pan:true,animate:false});
        const bounds=traffic.byId.get(selSeg.seg_id)?.getBounds();
        if(bounds && !map.getBounds().pad(-.05).intersects(bounds))map.panTo(bounds.getCenter(),{animate:false});
        placeLabels();
      }else fit();
    }else placeLabels();
  }
  function legend(){
    if(!readyForInput) return;
    const selected=selIds.size>0, points=view==='points',corr=view==='corridor';
    let heading=sev==='all'?'Reported crashes':'People killed or seriously injured';
    const scale=$('street-scale');
    scale.hidden=!corr||selected||embedded;
    scale.setAttribute('aria-label',localized('Street measure','Medida por calle'));
    scale.firstElementChild.setAttribute('aria-pressed',String(!perMile));
    scale.lastElementChild.setAttribute('aria-pressed',String(perMile));
    let note='Per block or intersection';
    let bins='';
    const key=(color,text)=>'<span><i style="--color:'+color+'"></i>'+text+'</span>';
    if(points){
      heading='Crash locations';note='Each dot represents one crash.';
      bins=key('#c0151a','Fatal or serious injury')+(sev==='all'?key('#f08a5c','Other'):'');
    }else if(selected){
      heading=selStreet?'Selected street':selSeg?._ix?'Selected intersection':'Selected block';
      note=selStreet?'Callouts show '+metric()+' at selected crossings.':'Open location details for connecting streets.';
      if(!current?.intersections.size && selStreet) note='The selected street is shown in blue.';
    }else if(corr){
      note=perMile?localized('Per mile, including crossings. Streets under 0.1 mile are gray.','Por milla, incluidos los cruces. Calles de menos de 0.1 millas en gris.'):
        localized('Street totals include crossings.','Los totales por calle incluyen cruces.');
      if(!corridorBands.length)note=localized('No streets to shade with these filters.','No hay calles para colorear con estos filtros.');
      else note+=localized(' Ranges adjust to filters.',' Los intervalos cambian con los filtros.');
      let previous=null;
      for(const {low:first,high,tone} of corridorBands){
        const low=previous===null?first:perMile?Number((previous+0.1).toFixed(1)):previous+1;
        previous=high;
        bins+=key(streetColors[tone],low===high?fmt(low):fmt(low)+'–'+fmt(high));
      }
    }else{
      const breaks=_breaks;
      let low=1;
      REDS.forEach((color,i)=>{
        const high=i===REDS.length-1?Infinity:Math.floor(breaks[i]);
        if(high<low)return;
        bins+=key(color,high===Infinity?fmt(low)+'+':high===low?fmt(low):fmt(low)+' to '+fmt(high));
        low=high+1;
      });
      if(!corr && map.getZoom()<IX_ALL_ZOOM && _ixDotMin>1) note+='. Intersections '+_ixDotMin+'+ at this zoom';
    }
    if(fwyOn&&!points&&!selected)note+='. Freeways by section';
    if($('hin-shortcut')) $('hin-shortcut').checked=$('hin').checked;
    for(const [id,color,name] of [['hin',HINCOLOR,'High Injury Network'],['schools',SCHOOL_C,'Schools'],['parks',PARK_C,'Parks']]){
      if($(id).checked) bins+=key(color,name);
    }
    $('legend').innerHTML='<div><strong>'+heading+'</strong><small>'+note+'</small></div><div class="swatches">'+bins+'</div>';
  }
  function placeLabels(){
    if(callouts) {callouts.remove();callouts=null;}
    if(!current||!selStreet||page!=='map'||view==='points') return;
    const group=callouts=L.layerGroup().addTo(map), used=[], size=map.getSize();
    const sorted=[...current.intersections].sort((a,b)=>b[1]-a[1]);
    for(const [id,v] of sorted){
      const layer=traffic.byId.get(id);
      if(!layer) continue;
      const pos=layer.getBounds().getCenter(), p=map.latLngToContainerPoint(pos);
      if(p.x<84||p.x>size.x-84||p.y<18||p.y>size.y-16)continue;
      const above=p.y>119;
      const rect={x:p.x,y:p.y+(above?-65:65)};
      if(rect.y>size.y-46||used.some(r=>Math.abs(r.x-rect.x)<168&&Math.abs(r.y-rect.y)<90))continue;
      const name=ix2streets[id].filter(n=>n!==selStreet).join(' & ')||ixProps[id].name;
      const val=sev==='all'?count(v,'crash','crashes'):count(v,'person','people');
      const icon=L.divIcon({className:'crossing '+(above?'above':'under'),iconSize:[14,14],iconAnchor:[7,7],html:'<span><b>'+esc(name)+'</b>'+val+'</span>'});
      L.marker(pos,{icon,title:name+', '+val,keyboard:true}).addTo(group).on('click',()=>selectSegById(id));
      used.push(rect);if(used.length===(size.x<600?1:2))break;
    }
  }
  let places=[], choices=[], cursor=-1;
  const normalize=q=>q.toLowerCase().replace(/[.]/g,'').replace(/\b(?:and|at)\b|\//g,'&').replace(/\s+/g,' ').trim();
  function indexLocations(){
    const item=(label,type,value)=>({label,key:normalize(label),type,value});
    places=[
      ...(distFeats||[]).map(f=>item('District '+f.properties.DISTRICT,'Council district',f.properties.DISTRICT)),
      ...(snFeats||[]).map(f=>item(titleCase(f.properties.SNBNAME),'Super neighborhood',f.properties.POLYID)),
      ...Object.values(streetCase).map(n=>item(n,'Street',n)),
      ...Object.values(ixIndex).map(l=>item(l.feature.properties.name,'Intersection',l.feature.properties.seg_id))
    ];
  }
  function dismiss(){
    $('suggestions').hidden=true;$('search').setAttribute('aria-expanded','false');
    $('search').removeAttribute('aria-activedescendant');cursor=-1;
  }
  function syncSearch(){
    const q=$('search');
    q.value=selIds.size?scopeName():areaName()||'';
    if(document.documentElement.lang==='es')q.value=q.value.replace(/^District ([A-K])$/,'Distrito $1');
    $('searchnote').textContent='';
    $('clear-query').hidden=!q.value;
  }
  function suggest(){
    const raw=$('search').value, q=normalize(raw).replace(/^(?:council district|distrito municipal|distrito) /,'district ');
    $('clear-query').hidden=!raw && !selIds.size && !areaName();
    $('searchnote').textContent='';cursor=-1;
    if(!q){dismiss();choices=[];return;}
    const terms=q.split('&').map(s=>s.trim()).filter(Boolean);
    const score=p=>p.key===q?0:(p.type==='Intersection'&&terms.length<2?4:0)+(p.key.startsWith(q)?1:2);
    choices=places.filter(p=>terms.length>1?p.type==='Intersection'&&terms.every(x=>p.key.includes(x)):p.key.includes(q))
      .sort((a,b)=>score(a)-score(b)||
        (a.type==='Street'&&b.type==='Street'?streetIndex[b.value.toLowerCase()].length-streetIndex[a.value.toLowerCase()].length:0)||
        a.key.length-b.key.length||a.key.localeCompare(b.key)).slice(0,8);
    $('suggestions').innerHTML=choices.length?choices.map((p,i)=>'<div role="option" aria-selected="false" data-index="'+i+'" id="match-'+i+'"><span>'+esc(p.label)+'</span><small>'+p.type+'</small></div>').join(''):'<div class="empty">No match. Try a street name, two streets with &amp;, a district or a neighborhood.</div>';
    $('suggestions').hidden=false;$('search').setAttribute('aria-expanded','true');
  }
  function choose(index){
    const hit=choices[index];if(!hit)return;
    dismiss();$('search').blur();
    if(hit.type==='Street'){
      if(!selectStreet(hit.value,page!=='trends').length) $('searchnote').textContent='Outside the active filters. Reset filters to search citywide.';
    }else if(hit.type==='Intersection'){
      if(!segIdOk(hit.value)) $('searchnote').textContent='Outside the active filters. Reset filters to search citywide.';
      else selectSegById(hit.value,page!=='trends');
    }else{
      selStreet=null;selSeg=null;selIds=new Set();
      selectArea(hit.type==='Council district'?'district':'sn',hit.value);
    }
  }
  function searchInit(){
    const q=$('search');
    q.addEventListener('input',suggest);
    q.addEventListener('focus',()=>q.select());
    q.addEventListener('blur',()=>{
      if(!q.value && $('suggestions').hidden) syncSearch();
    });
    q.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();dismiss();syncSearch();return;}
      if(e.key==='Enter'){e.preventDefault();if($('suggestions').hidden)suggest();choose(cursor<0?0:cursor);return;}
      if(!['ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();if($('suggestions').hidden)suggest();if(!choices.length)return;
      cursor=cursor===-1?(e.key==='ArrowDown'?0:choices.length-1):(cursor+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
      all('#suggestions [role=option]').forEach((row,i)=>row.setAttribute('aria-selected',i===cursor));
      q.setAttribute('aria-activedescendant','match-'+cursor);
      $('match-'+cursor).scrollIntoView({block:'nearest'});
    };
    $('suggestions').onmousedown=e=>e.preventDefault();
    $('suggestions').onclick=e=>{const row=e.target.closest('[data-index]');if(row)choose(+row.dataset.index);};
    $('clear-query').onclick=()=>{
      dismiss();q.value='';$('searchnote').textContent='';
      if(selIds.size)clearSel();else if(areaName())selectArea('','');else $('clear-query').hidden=true;
    };
    document.addEventListener('focusin',e=>{if(!e.target.closest('#lookup') && (!$('suggestions').hidden || $('searchnote').textContent)){dismiss();syncSearch();}});
  }
  // Single-choice pickers share one focus and dismissal model.
  let activeChoice=null;
  function closeChoice(restore=false){
    if(!activeChoice)return;
    const trigger=activeChoice;
    activeChoice=null;
    $(trigger.id+'-pop').hidden=true;
    trigger.setAttribute('aria-expanded','false');
    if(restore)trigger.focus({preventScroll:true});
  }
  function setChoice(id,value){
    const label=$(id+'-label');
    for(const b of $(id+'-pop').querySelectorAll('[role=menuitemradio]')){
      b.setAttribute('aria-checked',b.value===value);
      if(b.value===value)label.textContent=b.textContent;
    }
  }
  function setupChoice(id,apply){
    const button=$(id),menu=$(id+'-pop'),field=button.parentElement;
    const items=Array.from(menu.querySelectorAll('[role=menuitemradio]'));
    const focus=i=>items[(i+items.length)%items.length].focus({preventScroll:true});
    function open(){
      closeChoice();hideDates();dismiss();
      activeChoice=button;menu.hidden=false;
      button.setAttribute('aria-expanded','true');
      focus(items.findIndex(b=>b.getAttribute('aria-checked')==='true'));
    }
    button.onclick=()=>menu.hidden?open():closeChoice(true);
    button.onkeydown=e=>{
      if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();open();}
    };
    menu.onclick=e=>{
      const item=e.target.closest('[role=menuitemradio]');
      if(!item)return;
      closeChoice(true);
      if(item.getAttribute('aria-checked')!=='true')apply(item.value);
    };
    menu.onkeydown=e=>{
      const i=items.indexOf(e.target);
      if(e.key==='Escape'){e.preventDefault();closeChoice(true);return;}
      if(e.key==='Tab'){closeChoice(true);return;}
      const n={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key];
      if(n!==undefined){e.preventDefault();focus(n);return;}
      if(e.key.length===1 && e.key.trim() && !e.metaKey && !e.ctrlKey && !e.altKey){
        const index=items.findIndex(b=>b.textContent.toLowerCase().startsWith(e.key.toLowerCase()));
        if(index>=0){e.preventDefault();focus(index);}
      }
    };
    const outside=e=>{if(activeChoice===button&&!field.contains(e.target))closeChoice();};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('focusin',outside);
  }
  // The chip list scrolls within the navigation row, including on small screens.
  function setupFilterRail(){
    const rail=$('filter-rail'),chips=$('fb-chips'),prev=$('earlier-filters'),next=$('later-filters');
    function edges(){
      prev.disabled=chips.scrollLeft<1;
      next.disabled=chips.scrollLeft+chips.clientWidth>=chips.scrollWidth-1;
    }
    function layout(){
      if(rail.hidden)return;
      rail.classList.toggle('overflowing',chips.scrollWidth>rail.clientWidth+1);
      edges();
    }
    for(const b of [prev,next])b.onclick=()=>chips.scrollBy({left:(b===prev?-1:1)*Math.max(80,chips.clientWidth*.8)});
    chips.addEventListener('scroll',edges,{passive:true});
    new MutationObserver(layout).observe(chips,{childList:true});
    // The overflow arrows affect the rail's size. Defer writes until resize delivery finishes.
    if(window.ResizeObserver)new ResizeObserver(()=>requestAnimationFrame(layout)).observe(rail);
    else window.addEventListener('resize',layout);
    document.fonts?.ready.then(layout);
  }
  function hideDates(restoreFocus=false){
    if($('date-pop').hidden) return;
    $('date-pop').hidden=true;
    $('dates').setAttribute('aria-expanded','false');
    if(restoreFocus) $('dates').focus({preventScroll:true});
  }
  function setupDates(){
    const trigger=$('dates'), pop=$('date-pop'), presets=$('periods');
    const first=vz.years[0]*12, last=lastDataMonth(), latestYear=Math.floor(last/12);
    const endpoints=['start','end'];
    for(const id of endpoints){
      MONTHS.forEach((m,i)=>$(id+'-mo').add(new Option(m,i)));
      vz.years.forEach(y=>$(id+'-yr').add(new Option(y,y)));
    }
    const value=id=> +$(id+'-yr').value*12 + +$(id+'-mo').value;
    function update(){
      for(const id of endpoints){
        const mo=$(id+'-mo'), yr=+$(id+'-yr').value;
        const limit=yr===latestYear ? last%12 : 11;
        for(const opt of mo.options) opt.disabled=+opt.value>limit;
        if(+mo.value>limit) mo.value=limit;
      }
      const lo=value('start'),hi=value('end'), invalid=lo>hi;
      $('date-apply').disabled=invalid;
      const note=$('range-note');
      note.classList.toggle('invalid',invalid);
      note.textContent=invalid?'Choose an end month on or after the start month.':
        'Available from '+ymStr(first,true)+' to '+ymStr(last,true)+'.';
      for(const b of presets.children) b.setAttribute('aria-pressed',+b.dataset.from===lo && +b.dataset.to===hi);
    }
    function draft(range){
      endpoints.forEach((id,i)=>{
        $(id+'-yr').value=Math.floor(range[i]/12);
        $(id+'-mo').value=range[i]%12;
      });
      update();
    }
    const ranges=[
      ['All dates',first,last],
      ['Last 12 months',Math.max(first,last-11),last],
      [String(latestYear-1),(latestYear-1)*12,latestYear*12-1],
      [last%12===11?String(latestYear):'Jan–'+MONTHS[last%12].slice(0,3)+' '+latestYear,latestYear*12,last]
    ];
    for(const [label,lo,hi] of ranges){
      if(lo<first) continue;
      const b=document.createElement('button');
      b.textContent=label;b.dataset.from=lo;b.dataset.to=hi;
      b.onclick=()=>draft([lo,hi]);presets.append(b);
    }
    trigger.onclick=()=>{
      if(!pop.hidden){hideDates(true);return;}
      draft(dateBounds());
      pop.hidden=false;
      trigger.setAttribute('aria-expanded','true');
      (presets.querySelector('[aria-pressed=true]')||$('start-mo')).focus({preventScroll:true});
    };
    pop.onchange=update;
    $('date-close').onclick=$('date-cancel').onclick=()=>hideDates(true);
    $('date-apply').onclick=()=>{
      if(value('start')>value('end')) return;
      setDateRange(value('start'),value('end'));
      hideDates(true);window.render();
    };
    const outside=e=>{if(!e.target.closest('.date-field')) hideDates();};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('focusin',outside);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape' && !pop.hidden){e.preventDefault();hideDates(true);}
    });
  }
  function init(){
    const language=$('language-link'),spanish=new URLSearchParams(location.search).get('lang')==='es';
    if(spanish){
      language.querySelector('span').textContent='English';
      language.querySelector('abbr').textContent='EN';
      language.lang='en';
      language.title='English';
      language.setAttribute('aria-label','Switch to English');
    }
    language.onclick=()=>{
      if(readyForInput)syncURL();
      const target=new URL(location.href);
      if(spanish)target.searchParams.delete('lang');
      else target.searchParams.set('lang','es');
      location.assign(target.href);
    };
    all('[data-icon]').forEach(el=>{
      el.setAttribute('aria-hidden','true');
      el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9">'+icons[el.dataset.icon]+'</svg>';
    });
    $('road-info').insertAdjacentHTML('beforeend','<div class="other-costs"></div>');
    $('rcfg').addEventListener('close',()=>{if($('options').offsetWidth)$('options').focus();});
    $('options').onclick=()=>$('options').setAttribute('aria-expanded',$('actions').classList.toggle('is-open'));
    document.addEventListener('click',e=>{
      const a=e.target.closest('a[data-page]');
      if(a && !(e.ctrlKey||e.metaKey||e.shiftKey)){e.preventDefault();if(a.dataset.list)Rankings.request(a.dataset.list);route(a.dataset.page);}
      if(!e.target.closest('#lookup') && (!$('suggestions').hidden || $('searchnote').textContent)){dismiss();syncSearch();}
      if(!e.target.closest('#options')){$('actions').classList.remove('is-open');$('options').setAttribute('aria-expanded','false');}
    });
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('actions').classList.contains('is-open'))$('options').focus();$('actions').classList.remove('is-open');$('options').setAttribute('aria-expanded','false');}});
    window.addEventListener('popstate',()=>route(location.hash.slice(1),false));
    $('refine').onclick=()=>{
      syncWhoWhenUI();
      $('filters').showModal();
      $('filters').querySelector('.ctrl').scrollTop=0;
    };
    $('reset-views').onclick=()=>{
      resetAll();
      $('search').focus({preventScroll:true});
    };
    all('[data-done]').forEach(b=>b.onclick=()=>$('filters').close());
    $('filters').addEventListener('click',e=>{if(e.target===$('filters') && e.clientX<$('filters').getBoundingClientRect().left)$('filters').close();});
    $('filters').onclose=()=>{closeTip();if(page==='map')map.invalidateSize(false);};
    setupChoice('travel',setMode);
    setupChoice('roads',setRoads);
    setupFilterRail();
    all('#street-scale button').forEach((button,i)=>button.onclick=()=>{
      if(perMile===!!i)return;
      perMile=!!i;
      window.render();
    });
    $('display').onchange=e=>document.querySelector('input[name=view][value="'+e.target.value+'"]').click();
    if(embedded){
      map.scrollWheelZoom.disable();
      $('embed-reset').onclick=()=>location.replace(originView);
    }
    $('recenter').onclick=()=>{clearSpotlight();clearPosition();fit();syncURL();};
    document.querySelector('.skip-content').onclick=e=>{
      e.preventDefault();
      $('results').focus({preventScroll:true});
      $('results').scrollIntoView();
    };
    new MutationObserver(()=>{
      $('roads').disabled=$('roadsel').disabled;
      $('tool-status').textContent=$('fwy-note').textContent;
      if(!$('roads').disabled)setChoice('roads',roads);
    }).observe($('fwy-note'),{childList:true,subtree:true});
    Rankings.init();
    searchInit();
    TrendCharts.init();
    map.on('moveend',()=>{
      placeLabels();
      if(!readyForInput||restoring||fitting||page!=='map'||$('rcfg').open||$('map').dataset.exporting)return;
      const center=map.getCenter();
      position=[+center.lat.toFixed(6),+center.lng.toFixed(6),map.getZoom()];
      syncURL();
    });

    const widthQuery=matchMedia('(max-width: 1280px)');
    const adapt=()=>{$('search').placeholder=widthQuery.matches?'Find a street or area':'Search streets, intersections or areas';};
    adapt();widthQuery.addEventListener('change',adapt);
    let timer;
    window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(readyForInput&&page==='map')restorePosition();},200);});
    if(routes.includes(firstPage)||topics.has(firstPage)) route(firstPage,false);
  }
  function setupCitations(generated,edition){
    const url=new URL(location.href);
    url.search='';url.hash='methods';
    const date=new Date(generated+'T12:00:00').toLocaleDateString('en-US',{dateStyle:'long'});
    const accessed=new Date().toLocaleDateString('en-US',{dateStyle:'long'});
    const title='Houston traffic crash dashboard';
    const publisher='Pharis Fellowship, University of Houston';
    const bib=[
      '@misc{HoustonCrash'+generated.replaceAll('-','')+',',
      '  title = {{Houston Traffic Crash Dashboard}},',
      '  year = {'+generated.slice(0,4)+'},',
      '  howpublished = {'+publisher+'},',
      '  url = {'+url.href+'},',
      '  note = {'+edition+' edition. TxDOT CRIS records through '+DATA_END+'. Accessed '+accessed+'}',
      '}'
    ].join('\n');
    const preview=$('citation'),save=$('save-ref'),notice=$('cite-status');
    save.href='data:application/x-bibtex;charset=utf-8,'+encodeURIComponent(bib+'\n');
    save.download='houston-crash-dashboard-'+generated+'.bib';
    const controls=all('[data-ref]');
    function show(format){
      controls.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.ref===format)));
      preview.classList.toggle('bibtex',format==='bib');
      if(format==='bib')preview.textContent=bib;
      else {
        const name=document.createElement('em');
        name.textContent=title;
        preview.replaceChildren(name,' ['+edition+' edition, interactive dashboard]. ('+date+'). '+publisher+'. Retrieved '+accessed+', from '+url.href);
      }
      notice.textContent='';
    }
    controls.forEach(button=>button.onclick=()=>show(button.dataset.ref));
    $('cite').onclick=async()=>{
      try{await navigator.clipboard.writeText(preview.textContent);notice.textContent='Citation copied.';}
      catch{
        preview.focus();
        const selection=window.getSelection();
        selection.selectAllChildren(preview);
        notice.textContent='Citation selected. Use your device’s copy command.';
      }
    };
    show('apa');
    $('citation-loading').hidden=true;
    $('citation-controls').hidden=false;
  }
  function ready(){
    readyForInput=true;
    setupDates();
    $('fields').inert=false;
    $('export-btn').disabled=$('share').disabled=$('report-btn').disabled=false;
    if(vz.generated){
      edition=new Date(vz.generated+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'});
      $('release').textContent=edition+' edition';
      setupCitations(vz.generated,edition);
      $('coverage-period').textContent='The '+edition+' edition covers '+fullSpan().replace(' to ',' through ')+'.';
      $('data-asof').textContent='TxDOT crash records (CRIS), compiled '+edition;
    }
    if(fullSpan()){
      [$('start-month').textContent,$('end-month').textContent]=fullSpan().split(' to ');
    }
  }
  function restore(){
    route(location.hash.slice(1),false);
  }
  function failed(){
    readyForInput=false;
    if(embedded)$('embed-caption').textContent='Crash data unavailable.';
    $('citation-loading').textContent='Edition information unavailable. Reload to retry.';
    $('summary').removeAttribute('aria-busy');
    $('fields').inert=true;
    $('export-btn').disabled=$('share').disabled=$('report-btn').disabled=true;
    $('panel-loading').querySelector('.spinner').hidden=true;
    $('panel-loading').querySelector('span').textContent='Houston crash data could not be loaded.';
    const retry=$('panel-loading').querySelector('button');
    retry.hidden=false;retry.onclick=()=>location.reload();
    $('panel-loading').hidden=!needsPanels();
    document.querySelector('.below').hidden=true;
    $('loading').style.display='';
    $('summary').innerHTML='<h1>Houston</h1><p>Data unavailable. Reload to try again.</p>';
  }
  function restoreOverlays(params){
    for(const key of ['hin','schools','parks']){
      if(params.get(key)!=='1')continue;
      $(key).checked=true;
      if(key==='hin') hinLayer.addTo(map); else setOverlay(key,true);
    }
  }
  return {init,ready,failed,savePosition,clearPosition,shortDate,indexLocations,render,legend,openMap,restore,restoreOverlays,selectedTally,needsPanels,fit,restoreView:route,measurement:()=>current};
})();
