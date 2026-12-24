// Follow the selected street's connected centerlines. A junction joins endpoints
// within its polygon. Separate pieces are never joined by straight-line proximity.
const StreetSection=(()=>{
  let active=null,lastOptions='';
  const $=id=>document.getElementById(id);
  const name=(id,street)=>ix2streets[id].filter(n=>n.toLowerCase()!==street.toLowerCase()).join(' & ')||ixProps[id].name;
  function endpointLookup(features){
    const crossings=features.filter(f=>f.properties._ix).map(f=>({id:f.properties.seg_id,g:f.geometry,b:_bboxOf(f.geometry)}));
    const nodes=new Map();
    function node(point){
      const key=point.join(',');
      if(nodes.has(key))return nodes.get(key);
      const [x,y]=point;
      const hit=crossings.find(({b,g})=>x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3]&&_geomHas(x,y,g));
      const result=hit?.id||key;
      nodes.set(key,result);
      return result;
    }
    return node;
  }
  function trace(features,from,to){
    if(!from||!to||from===to)return null;
    const adjacency=new Map();
    const node=endpointLookup(features);
    function link(a,b,cost,id){
      if(!adjacency.has(a))adjacency.set(a,[]);
      adjacency.get(a).push({b,cost,id});
    }
    for(const {properties:p,geometry:g} of features){
      if(p._ix||p._fwy||g.type!=='LineString')continue;
      const a=node(g.coordinates[0]),b=node(g.coordinates.at(-1));
      if(a===b||!p.length_ft)continue;
      link(a,b,p.length_ft,p.seg_id);link(b,a,p.length_ft,p.seg_id);
    }
    if(!adjacency.has(from)||!adjacency.has(to))return null;
    const dist=new Map([[from,0]]),prev=new Map(),pending=new Set([from]);
    while(pending.size){
      let cur;
      for(const id of pending)if(cur===undefined||dist.get(id)<dist.get(cur))cur=id;
      if(cur===to)break;
      pending.delete(cur);
      for(const edge of adjacency.get(cur)){
        const cost=dist.get(cur)+edge.cost;
        if(cost>=(dist.get(edge.b)??Infinity))continue;
        dist.set(edge.b,cost);prev.set(edge.b,[cur,edge.id]);pending.add(edge.b);
      }
    }
    if(!prev.has(to))return null;
    const ids=new Set([from,to]);
    for(let n=to;n!==from;){
      const [previous,edge]=prev.get(n);
      ids.add(edge);ids.add(previous);n=previous;
    }
    return new Set(features.map(f=>f.properties.seg_id).filter(id=>ids.has(id)));
  }
  function select(street,from,to){
    const layers=streetIndex[street.toLowerCase()]||[];
    const ids=trace(layers.map(l=>l.feature),from,to);
    if(!ids)return false;
    active={street,from,to,ids,label:street+' from '+name(from,street)+' to '+name(to,street)};
    return true;
  }
  function display(props){
    const box=$('section-picker');
    const choices=selStreet&&props?.filter(p=>p._ix);
    box.hidden=!choices||(!active&&choices.length<2);
    if(box.hidden){lastOptions='';return;}
    const key=[selStreet,district,sn,poly?.key,owner,roads,active?.from,active?.to].join('|');
    if(key===lastOptions)return;
    lastOptions=key;
    const options=active?collectStreetProps(selStreet).filter(p=>p._ix):choices;
    const items=options.map(p=>[p.seg_id,name(p.seg_id,selStreet)]).sort((a,b)=>a[1].localeCompare(b[1]));
    const names=new Map();
    for(const [,n] of items)names.set(n,(names.get(n)||0)+1);
    for(const side of ['from','to']){
      const field=$('section-'+side),chosen=active?.[side]||field.value;
      field.replaceChildren(new Option('Choose a crossing',''));
      for(const [id,n] of items)field.add(new Option(names.get(n)===1?n:n+' ('+id+')',id));
      if(items.some(([id])=>id===chosen))field.value=chosen;
    }
    $('section-whole').hidden=!active;
    $('section-status').textContent=active?'The highlighted section includes both end intersections. Street rankings still show full streets.':'';
  }
  function init(){
    $('section-use').onclick=()=>{
      const from=$('section-from').value,to=$('section-to').value;
      if(!from||!to||from===to){$('section-status').textContent='Choose two different crossings.';return;}
      if(!select(selStreet,from,to)){
        $('section-status').textContent='No connected path on this street joins those crossings. Try another pair.';return;
      }
      render();
    };
    $('section-whole').onclick=()=>{active=null;render();};
  }
  return {endpointLookup,name,trace,display,select,init,clear(){active=null;},get current(){return active;}};
})();
