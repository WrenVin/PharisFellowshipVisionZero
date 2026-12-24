// Leaflet owns panning, zooming and tiles. The street geometry stays off the
// interactive renderer so a pointer move never walks every street in Houston.
function createTrafficMap(map, geo) {
  'use strict';
  const level=14, edge=256;
  const world=ll=>map.project(ll,level);
  const cells=new Map(), byId=new Map();
  const cityBounds=L.latLngBounds([]);
  const pane=map.createPane('traffic');
  pane.style.zIndex=370;
  pane.style.pointerEvents='none';
  const highlights=L.layerGroup().addTo(map);
  const cellKey=(x,y)=>y*16384+x;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  // All positions are in the same projected coordinates at the indexing zoom.
  // Most blocks occupy one cell. Querying a tile or a tap only visits nearby cells.
  function eachCell(left,top,right,bottom,visit) {
    const x1=Math.max(minX,Math.floor(left/edge)), x2=Math.min(maxX,Math.floor(right/edge));
    const y1=Math.max(minY,Math.floor(top/edge)), y2=Math.min(maxY,Math.floor(bottom/edge));
    for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++)visit(cellKey(x,y));
  }
  function bucket(key) {
    let cell=cells.get(key);
    if(!cell){cell={roads:[],dots:[]};cells.set(key,cell);}
    return cell;
  }
  function indexRoads() {
    geo.eachLayer(layer=>{
      const p=layer.feature.properties;
      if(byId.has(p.seg_id))return;
      byId.set(p.seg_id,layer);
      const b=layer.getBounds(), a=world(b.getNorthWest()), z=world(b.getSouthEast());
      cityBounds.extend(b);
      minX=Math.min(minX,Math.floor(a.x/edge));maxX=Math.max(maxX,Math.floor(z.x/edge));
      minY=Math.min(minY,Math.floor(a.y/edge));maxY=Math.max(maxY,Math.floor(z.y/edge));
      const item={layer,p,left:a.x,top:a.y,right:z.x,bottom:z.y,stamp:0};
      eachCell(a.x,a.y,z.x,z.y,key=>bucket(key).roads.push(item));
    });
  }
  indexRoads();
  let stamp=0;
  function visitRoads(left,top,right,bottom,visit) {
    const token=++stamp;
    eachCell(left,top,right,bottom,key=>{
      const cell=cells.get(key);
      if(!cell)return;
      for(const item of cell.roads){
        if(item.stamp===token || item.left>right || item.right<left || item.top>bottom || item.bottom<top)continue;
        item.stamp=token;
        visit(item);
      }
    });
  }
  // Trim blocks lazily when they are wide enough to draw as bands. Both the
  // drawing and the tap test use these cached coordinates.
  function pathFor(item) {
    const p=item.p;
    const trim=map.getZoom()>=15 && view!=='corridor' && !p._ix && !p._fwy && (p.trim_a || p.trim_b);
    const field=trim?'trimmed':'path';
    if(!item[field]){
      let ll=item.layer.getLatLngs();
      if(p._ix)ll=ll[0];
      if(trim){
        const part=cutLine(ll,p.trim_a/1000,1-p.trim_b/1000);
        if(part.length>1)ll=part;
      }
      item[field]=ll.map(world);
    }
    return item[field];
  }
  function refreshPoints() {
    for(const cell of cells.values())cell.dots.length=0;
    if(view!=='points')return;
    for(const p of chartRows()){
      if(!crashIn(p) || !inArea(p) || !ownerOkP(p) || !timeOk(p) || (sev==='ksi' && p[2]!==1))continue;
      const pos=world([p[0],p[1]]),x=Math.floor(pos.x/edge),y=Math.floor(pos.y/edge);
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      bucket(cellKey(x,y)).dots.push({pos,p});
    }
  }
  const scaleAt=z=>Math.pow(2,z-level);
  const forDots=(x,y,r,b,visit)=>eachCell(x,y,r,b,key=>{
    const cell=cells.get(key);
    if(cell)for(const d of cell.dots)if(d.pos.x>=x && d.pos.x<=r && d.pos.y>=y && d.pos.y<=b)visit(d);
  });
  function paint(tile,coords) {
    const ratio=Math.min(2,Math.ceil(window.devicePixelRatio||1));
    tile.width=tile.height=edge*ratio;
    // These tiles are painted once and then reused as bitmaps while moving.
    const ctx=tile.getContext('2d',{willReadFrequently:true});
    const k=scaleAt(coords.z), screen=scaleAt(map.getZoom());
    const left=coords.x*edge/k, top=coords.y*edge/k, right=left+edge/k, bottom=top+edge/k;
    // Include road widths and circle radii at tile edges to avoid seams.
    const pad=(map.getZoom()>=15 ? Math.max(10,bandPx({road_class:'Major arterial'})/2+2) : 10)/screen;
    const pens=new Map();
    ctx.scale(ratio,ratio);
    ctx.lineJoin='round';
    visitRoads(left-pad,top-pad,right+pad,bottom+pad,item=>{
      const p=item.p;
      if(p._ix && (view==='corridor' || (map.getZoom()<15 && (view==='points' || !activeCounts[p.seg_id]))))return;
      const style=view==='points'?faintStyle(item.layer.feature):styleFor(item.layer.feature);
      if(!style.opacity && !style.fillOpacity)return;
      // Batch paths sharing a pen. Wide roads and intersections draw last.
      const key=(p._ix?'i':'r')+style.color+':'+style.weight;
      let pen=pens.get(key);
      if(!pen){
        pen={style,paths:[new Path2D()],count:0,order:(p._ix?10:0)+(style.color===ZERO?0:(style.order??(1+REDS.indexOf(style.color))))};
        pens.set(key,pen);
      }
      // Bound the complexity of a single stroke at citywide zoom.
      if(pen.count===64){pen.paths.push(new Path2D());pen.count=0;}
      pen.count++;
      const path=pen.paths[pen.paths.length-1], pts=pathFor(item);
      if(!pts.length)return;
      path.moveTo((pts[0].x-left)*k,(pts[0].y-top)*k);
      for(let i=1;i<pts.length;i++)path.lineTo((pts[i].x-left)*k,(pts[i].y-top)*k);
      if(p._ix)path.closePath();
    });
    for(const {paths,style} of [...pens.values()].sort((a,b)=>a.order-b.order)){
      if(style.fillOpacity){
        ctx.fillStyle=style.fillColor;ctx.globalAlpha=style.fillOpacity;
        for(const path of paths)ctx.fill(path);
      }
      if(style.weight && style.opacity){
        ctx.strokeStyle=style.color;ctx.globalAlpha=style.opacity;
        ctx.lineWidth=style.weight*k/screen;ctx.lineCap=style.lineCap||'round';
        for(const path of paths)ctx.stroke(path);
      }
    }
    if(view==='points'){
      const size=Math.max(1.3,Math.min(6,(map.getZoom()-9)*.95));
      forDots(left-pad,top-pad,right+pad,bottom+pad,({pos,p})=>{
        const major=p[2]===1;
        ctx.fillStyle=major?'#c0151a':'#f08a5c';ctx.globalAlpha=major?.5:.3;
        ctx.beginPath();ctx.arc((pos.x-left)*k,(pos.y-top)*k,(major?size:Math.max(1,size*.6))*k/screen,0,2*Math.PI);ctx.fill();
      });
    }
  }
  const Tiles=L.GridLayer.extend({
    createTile(coords){
      const tile=document.createElement('canvas');paint(tile,coords);return tile;
    }
  });
  const tiles=new Tiles({pane:'traffic',tileSize:edge,keepBuffer:2,noWrap:true,updateWhenIdle:false,updateInterval:100});
  function highlight(){
    highlights.clearLayers();
    pane.style.opacity=selIds.size && view!=='points'?'.14':'1';
    for(const id of selIds){
      const layer=byId.get(id);if(!layer)continue;
      const p=layer.feature.properties;
      const band=map.getZoom()>=15 && view!=='corridor' && !p._fwy;
      const opts={interactive:false,color:'#055784',opacity:.95,weight:5.5,fillOpacity:.45};
      if(p._ix) L.polygon(layer.getLatLngs(),{...opts,weight:map.getZoom()>=15?2:5}).addTo(highlights);
      else {
        let ll=layer.getLatLngs();
        if(band && view!=='points'){
          opts.weight=bandPx(p);opts.opacity=.55;opts.lineCap='butt';
          if(p.trim_a||p.trim_b){const segment=cutLine(ll,p.trim_a/1000,1-p.trim_b/1000);if(segment.length>1)ll=segment;}
        }
        L.polyline(ll,opts).addTo(highlights);
      }
    }
  }
  function pick(e){
    const q=world(e.latlng), scale=scaleAt(map.getZoom()), tolerance=8/scale;
    let best=null, distance=Infinity;
    if(view==='points'){
      forDots(q.x-tolerance,q.y-tolerance,q.x+tolerance,q.y+tolerance,({pos,p})=>{
        const d=pos.distanceTo(q);if(d<distance && d<=tolerance){best=p;distance=d;}
      });
      if(best)showCrash(best);
      return;
    }
    const pad=map.getZoom()>=15 ? Math.max(tolerance,(bandPx({road_class:'Major arterial'})/2+2)/scale) : tolerance;
    visitRoads(q.x-pad,q.y-pad,q.x+pad,q.y+pad,item=>{
      const p=item.p, style=styleFor(item.layer.feature);
      if(!style.opacity && !style.fillOpacity)return;
      const line=pathFor(item);
      if(line.length<2)return;
      let d=Infinity;
      if(p._ix && _ringHas(e.latlng.lng,e.latlng.lat,item.layer.feature.geometry.coordinates[0]))d=0;
      else for(let i=1;i<line.length;i++)d=Math.min(d,_d2seg(q.x,q.y,line[i-1].x,line[i-1].y,line[i].x,line[i].y));
      if(d>Math.max(tolerance,(style.weight/2+2)/scale))return;
      // Prefer a visible colored feature over an unshaded line within a few pixels.
      const score=d*scale+(style.color===ZERO?4:0)-(p._ix?1:0);
      if(score<distance){best=p;distance=score;}
    });
    if(view==='corridor' && best && !best._fwy && best.name?.trim()){
      selectStreet(streetCase[best.name.toLowerCase()]||best.name,true);
    }else if(best)selectSeg(best);
  }
  map.on('click',pick);
  let lastKey=null, lastZoom=map.getZoom();
  function update() {
    const key=viewSig()+'|'+view+(view==='corridor'&&perMile?'|mile':'')+(view==='points'?'|'+(selStreet||selSeg?.seg_id||''):'');
    if(key!==lastKey){
      lastKey=key;
      refreshPoints();
      if(map.hasLayer(tiles))tiles.redraw();else tiles.addTo(map);
    }
    highlight();
  }
  map.on('zoomend',()=>{
    const zoom=map.getZoom();
    // A fractional fit can cross an intersection visibility threshold without
    // changing Leaflet's integer tile level.
    if(Math.round(lastZoom)===Math.round(zoom) && [IX_ALL_ZOOM,15,...(view==='corridor'?[13]:[])].some(z=>(zoom>=z)!==(lastZoom>=z)))tiles.redraw();
    lastZoom=zoom;
    if(selIds.size)highlight();
    drawLegend();
  });
  function capture(ctx,rect){
    ctx.save();ctx.globalAlpha=Number(pane.style.opacity||1);
    pane.querySelectorAll('canvas.leaflet-tile-loaded').forEach(tile=>{
      const r=tile.getBoundingClientRect();
      ctx.drawImage(tile,r.left-rect.left,r.top-rect.top,r.width,r.height);
    });
    ctx.restore();
  }
  return {update,indexRoads,byId,cityBounds,capture};
}
