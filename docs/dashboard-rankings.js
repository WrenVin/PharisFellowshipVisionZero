// Keep the ranked populations independent of pagination and of report exports.
const Rankings=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const names={streets:'Streets',intersections:'Intersections',freeways:'Freeway sections'};
  const size=10;
  let kind='streets',sort='t',page=0,cache=null,signature='',lastFocus='',requested='';
  const fields=()=>({t:'Total',f:sev==='all'?'Fatal or serious':'Killed',s:sev==='all'?'Other crashes':'Seriously injured',rate:'Per mile'});
  function model(){
    const key=viewSig()+'|'+(selectedSurfaceStreet()?scopeName():'');
    if(cache&&key===signature)return cache;
    signature=key;
    const streets=rankStreets().map(r=>{
      const ft=r.L?.ft||0, tx=ft?r.L.tx/ft:0, hin=ft?r.L.hin/ft:0;
      return {name:r.nm,street:r.nm,f:r.f,s:r.s,t:r.t,mi:ft/5280,
        owner:tx>=.9?'TxDOT':tx<=.1?'City':'City and TxDOT',network:hin>=.5?'HIN':hin>=.05?'Part HIN':''};
    });
    const scoped=selectedSurfaceStreet();
    const intersections=rankIntersections().filter(r=>!scoped||selIds.has(r.p.seg_id))
      .map(r=>({name:r.p.name,id:r.p.seg_id,f:r.f,s:r.s,t:r.t,owner:r.p.on_txdot?'TxDOT':'City',network:r.p.on_hin?'HIN':''}));
    const freeways=fwyOn?rankFreeways().map(r=>({name:r.k.startsWith('g:')?r.pr.name:r.pr.label||r.pr.name,
      ...(r.k.startsWith('g:')?{street:r.pr.name}:{id:r.pr.seg_id}),mi:r.ft/5280,f:r.f,s:r.s,t:r.t} )):[];
    for(const rows of [streets,freeways])for(const r of rows)r.rate=r.mi>=(rows===streets ? .1 : .05)?r.t/r.mi:null;
    cache={streets,intersections,freeways};
    return cache;
  }
  const matches=r=>r.street!=null?r.street===selStreet:r.id===selSeg?.seg_id;
  const order=rows=>sort==='t'?rows:[...rows].sort((a,b)=>(b[sort]??-1)-(a[sort]??-1)||b.t-a.t||b.f-a.f);
  const initial=new URLSearchParams(location.search);
  let restore=initial.has('list');
  const keyFor=r=>r.street!=null?'street:'+r.street:'id:'+r.id;
  let pairing=initial.has('left')&&initial.has('right')&&Object.hasOwn(names,initial.get('list'));
  let pairKind=pairing?initial.get('list'):'';
  let pair=pairing?[...new Set([initial.get('left'),initial.get('right')])]:[];
  function endPair(){
    pairing=false;pair=[];pairKind='';
  }
  function showPair(rows){
    $('pair-panel').hidden=$('pair-help').hidden=!pairing;
    $('pair-toggle').setAttribute('aria-expanded',String(pairing));
    $('pair-toggle').textContent=pairing?'Finish comparing':'Compare locations';
    if(!pairing)return;
    $('pair-clear').hidden=!pair.length;
    const found=pair.map(key=>rows.find(r=>keyFor(r)===key));
    const table=$('pair-results'), status=$('pair-status');
    table.hidden=true;
    if(found.some(r=>!r)){
      status.textContent='A selected location has no ranked result under these filters. Change filters or clear the comparison.';
      return;
    }
    if(found.length<2){
      status.textContent=found.length?found[0].name+' selected. Choose one more location.':'Choose the first location.';
      return;
    }
    const [a,b]=found,labels=fields();
    status.textContent='Comparing '+a.name+' and '+b.name+'. Share includes both locations.';
    const row=(label,x,y)=>'<tr><th scope="row">'+label+'</th><td>'+x+'</td><td>'+y+'</td></tr>';
    const rate=r=>r.rate==null?'Unavailable':r.rate.toFixed(1);
    const miles=r=>r.mi.toFixed(kind==='streets'?1:2);
    const unit=sev==='all'?'Reported crashes':'People killed or seriously injured';
    table.innerHTML='<caption>'+unit+'</caption><thead><tr><th scope="col">Measure</th><th scope="col">'+esc(a.name)+'</th><th scope="col">'+esc(b.name)+'</th></tr></thead><tbody>'+
      row(labels.t,fmt(a.t),fmt(b.t))+row(labels.f,fmt(a.f),fmt(b.f))+row(labels.s,fmt(a.s),fmt(b.s))+
      (kind==='intersections'?'':row('Miles',miles(a),miles(b))+row('Per mile',rate(a),rate(b)))+'</tbody>';
    table.hidden=false;
  }
  function save(q){
    if(document.body.dataset.page!=='rankings')return;
    q.push('list='+kind);
    if(pairing&&pair.length===2&&kind===pairKind)q.push('left='+encodeURIComponent(pair[0]),'right='+encodeURIComponent(pair[1]));
    if(sort!=='t')q.push('sort='+sort);
    if(page)q.push('page='+(page+1));
  }
  function draw(){
    const before=signature, lists=model();
    const focus=selStreet||selSeg?.seg_id||'';
    const select=requested || (focus!==lastFocus && focus ?
      (selSeg?._fwy || selStreet&&!selectedSurfaceStreet()?'freeways':selSeg?._ix?'intersections':'streets') : '');
    requested='';
    if(select&&select!==kind){kind=select;sort='t';page=0;}
    if(restore){
      const list=initial.get('list'),field=initial.get('sort');
      if(Object.hasOwn(names,list))kind=list;
      sort=Object.hasOwn(fields(),field)&&!(kind==='intersections'&&field==='rate')?field:'t';
    }
    if(!fwyOn&&kind==='freeways'){kind='streets';page=0;sort='t';}
    if(pairing&&kind!==pairKind)endPair();
    const rows=order(lists[kind]);
    showPair(rows);
    if(before!==signature||lastFocus!==focus){
      page=focus?Math.max(0,Math.floor(rows.findIndex(matches)/size)):0;
      lastFocus=focus;
    }
    if(restore){
      restore=false;
      const requestedPage=Number(initial.get('page'));
      page=Number.isSafeInteger(requestedPage)?Math.max(0,requestedPage-1):0;
    }
    page=Math.min(page,Math.max(0,Math.ceil(rows.length/size)-1));
    syncURL();
    const max=Math.max(1,...lists[kind].slice(0,1).map(r=>r.t));
    const first=page*size, count=rows.length, shown=rows.slice(first,first+size);
    const ix=kind==='intersections',street=kind==='streets',labels=fields();
    for(const b of $('rank-switch').children){
      const key=b.dataset.list;
      b.hidden=key==='freeways'&&!fwyOn;
      b.setAttribute('aria-pressed',key===kind);
      b.querySelector('span').textContent=fmt(lists[key].length);
    }
    $('rank-order').innerHTML=Object.entries(labels).filter(([k])=>!ix||k!=='rate')
      .map(([k,s])=>'<option value="'+k+'">'+s+'</option>').join('');
    $('rank-order').value=sort;
    $('rank-sub').textContent=street?(selectedSurfaceStreet()&&!rows.some(matches)?'No ranked records on '+selStreet+' with these filters.':'Street totals include intersections. Shared crossings count toward each street.')
      :ix?(selectedSurfaceStreet()?'Intersections along '+scopeName()+', including all approaches.':'Each intersection includes all approaches.')
      :'Main lanes are split by direction between ramps. Ramps are grouped by exit or interchange.';
    $('rank-tip').innerHTML=ix?'Intersection areas extend 75 feet along local streets and collectors and 125 feet along arterials and frontage roads. HIN identifies the 2022 High Injury Network.':
      street?'Each intersection includes all approaches. Citywide totals count each person or crash once. Per mile uses the street length within the filtered area. HIN identifies streets on the 2022 High Injury Network. Part HIN means only part of a street is on the network.':'The per-mile figure divides the count by the section or ramp length. Very short sections have no rate.';
    const noun=street?'Street':ix?'Intersection':'Freeway section or ramps';
    const col=k=>'<th scope="col" class="c-'+k+'"'+(sort===k?' aria-sort="descending"':'')+'><button data-sort="'+k+'">'+labels[k]+(sort===k?' ↓':'')+'</button></th>';
    const subLabels=ix?'':'<th class="c-length" scope="col">Miles</th>'+col('rate');
    $('rank-table').innerHTML='<thead><tr><th scope="col">#</th><th scope="col">'+noun+'</th><th scope="col" class="c-chart"><span class="rk-key"><i></i>'+labels.f+'<i></i>'+labels.s+'</span></th>'+
      col('f')+col('s')+col('t')+subLabels+'<th aria-label="Open on map"></th></tr></thead><tbody>'+
      shown.map((r,i)=>{
        const picked=pairing&&pair.includes(keyFor(r));
        const action=pairing?'aria-pressed="'+picked+'" aria-label="Compare '+esc(r.name)+'"':'title="Show on map" aria-label="Show '+esc(r.name)+' on map"';
        const bar='<span class="rk-track"><i style="width:'+100*r.f/max+'%"></i><i style="width:'+100*r.s/max+'%"></i></span>';
        const tags=(r.owner&&r.owner!=='City'?'<span class="road-tag">'+r.owner+'</span>':'')+(r.network?'<span class="road-tag hin">'+r.network+'</span>':'');
        const mobile='<small>'+fmt(r.f)+' '+labels.f.toLowerCase()+', '+fmt(r.s)+' '+labels.s.toLowerCase()+
          (sort==='rate'?', '+(r.rate==null?'unavailable':r.rate.toFixed(1))+' per mile':'')+'</small>';
        return '<tr data-entry="'+i+'"'+((pairing?picked:matches(r))?' class="selected-row"':'')+'><td>'+fmt(first+i+1)+'</td><td><button class="rank-name" '+action+'>'+esc(r.name)+'</button>'+tags+mobile+'</td>'+
          '<td class="c-chart">'+bar+'</td><td class="c-f">'+fmt(r.f)+'</td><td class="c-s">'+fmt(r.s)+'</td><td class="c-t"><b>'+fmt(r.t)+'</b></td>'+
          (ix?'':'<td class="c-length">'+r.mi.toFixed(street?1:2)+'</td><td class="c-rate">'+(r.rate==null?'–':r.rate.toFixed(1))+'</td>')+
          '<td>'+(pairing?'<span class="pair-box" aria-hidden="true">'+(picked?(pair.indexOf(keyFor(r))+1):'')+'</span>':'<i aria-hidden="true" class="rk-arrow"></i>')+'</td></tr>';
      }).join('')+'</tbody>';
    $('rank-table').onclick=e=>{
      const key=e.target.closest('[data-sort]')?.dataset.sort, tr=e.target.closest('[data-entry]');
      if(key){sort=key;page=0;draw();$('rank-table').querySelector('[data-sort="'+key+'"]').focus({preventScroll:true});}
      if(tr&&pairing){
        const id=keyFor(shown[+tr.dataset.entry]);
        if(pair.includes(id))pair=pair.filter(key=>key!==id);
        else if(pair.length<2)pair.push(id);
        else {
          $('pair-status').textContent='Two locations selected. Deselect one or clear the comparison to choose another.';
          $('pair-clear').focus();return;
        }
        const i=tr.dataset.entry;
        draw();
        if(pair.length===2)$('pair-clear').focus();
        else $('rank-table').querySelector('[data-entry="'+i+'"] .rank-name').focus({preventScroll:true});
        return;
      }
      if(tr){const r=shown[+tr.dataset.entry];if(r.street)selectStreet(r.street,true);else selectSegById(r.id);}
    };
    $('rank-empty').hidden=!!count;
    $('rank-table').hidden=$('rank-paging').hidden=!count;
    $('rank-range').textContent=count?fmt(first+1)+' to '+fmt(first+shown.length)+' of '+fmt(count):'';
    $('rank-prev').disabled=!page; $('rank-next').disabled=first+size>=count;
    $('rank-context').textContent=(sort==='rate'?'Per-mile counts use road length. ':'')+'These rankings do not adjust for traffic volume.';
    const d=Dashboard.measurement();
    const share=n=>Math.round(n*100/d.total)+'%';
    $('roadfacts').textContent=d.total?[share(d.tx)+' on TxDOT roads',d.toll?share(d.toll)+' on toll roads':'',share(d.network)+' on the 2022 High Injury Network'].filter(Boolean).join(', '):'';
    $('rank-table').setAttribute('aria-label',names[kind]+' ranked by '+labels[sort].toLowerCase());
  }
  function init(){
    $('pair-toggle').onclick=()=>{
      if(pairing)endPair();
      else {pairing=true;pairKind=kind;}
      draw();
    };
    $('pair-clear').onclick=()=>{pair=[];draw();$('pair-toggle').focus();};
    $('rank-switch').onclick=e=>{
      const b=e.target.closest('button');if(!b || b.dataset.list===kind)return;
      kind=b.dataset.list;sort='t';page=0;draw();
    };
    $('rank-order').onchange=e=>{sort=e.target.value;page=0;draw();};
    for(const [id,step] of [['rank-next',1],['rank-prev',-1]])$(id).onclick=()=>{
      page+=step;draw();
      const top=$('ranking-board').getBoundingClientRect().top;
      const sticky=$('toolbar').getBoundingClientRect().bottom;
      if(top<sticky-4)window.scrollBy(0,top-sticky-10);
    };
  }
  function request(next){requested=next;pendingPanels.add('rankings');}
  return {save,draw,init,model,request,reset:()=>{endPair();restore=false;kind='streets';page=0;sort='t';requested='';}};
})();
