// Custom study areas use the dashboard's point and midpoint boundary tests.
const StudyArea=(()=>{
  const $=id=>document.getElementById(id);
  const limit=32;
  function parse(text){
    const lines=text.trim().split(/\n|;/).filter(s=>s.trim());
    if(lines.length>limit)return {error:'Use at most '+limit+' corners.'};
    const points=[];
    for(const s of lines){
      const nums=s.trim().split(/\s*,\s*|\s+/);
      if(nums.length!==2||!nums.every(x=>/^-?\d+(?:\.\d+)?$/.test(x)))return {error:'Enter one latitude and longitude on each line.'};
      const [lat,lng]=nums.map(x=>Math.round(Number(x)*1e5)/1e5);
      if(lat<28||lat>31||lng< -97||lng> -94)return {error:'Use coordinates near Houston, with latitude first.'};
      points.push([lat,lng]);
    }
    if(points.length>3&&String(points.at(-1))===String(points[0]))points.pop();
    const n=points.length;
    if(new Set(points.map(String)).size<n)return {points,error:'Remove repeated corners.'};
    if(n<3)return {points,error:'Add at least three corners.'};
    const cross=([x,y],[u,v],[i,j])=>(u-x)*(j-y)-(v-y)*(i-x);
    const overlap=(a,b,c,d)=>Math.max(Math.min(a,b),Math.min(c,d))<=Math.min(Math.max(a,b),Math.max(c,d));
    for(let i=0;i<n;i++){
      const a=points[i],b=points[(i+1)%n];
      for(let j=i+2;j<n;j++){
        if(!i&&j===n-1)continue;
        const c=points[j],d=points[(j+1)%n];
        if([0,1].every(k=>overlap(a[k],b[k],c[k],d[k]))&&cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)
          return {points,error:'The boundary crosses itself. Move a corner or change the order.'};
      }
    }
    const area=points.reduce((sum,p,i)=>sum+cross(points[0],p,points[(i+1)%n]),0);
    if(Math.abs(area)<1e-10)return {points,error:'Spread the corners apart to enclose an area.'};
    const ring=points.map(([lat,lng])=>[lng,lat]);ring.push(ring[0]);
    return {points,geometry:{type:'Polygon',coordinates:[ring]},id:points.join(';')};
  }
  function feature(id){
    const shape=parse(id);
    if(shape.error)return null;
    return {type:'Feature',properties:{id,name:'Custom study area'},geometry:shape.geometry};
  }
  function init(){
    const dialog=$('study-editor'),input=$('corners'),feedback=$('study-message');
    let editor,layer;
    function draw(){
      layer.clearLayers();
      const {points=[],error}=parse(input.value);
      $('study-apply').disabled=!!error;
      feedback.textContent=error||points.length+' corners. Ready to apply.';
      if(points.length>1)L.polygon(points,{color:'#005c75',weight:3,fillOpacity:.13,interactive:false}).addTo(layer);
      points.forEach((p,i)=>{
        const marker=L.marker(p,{draggable:true,keyboard:false,icon:L.divIcon({className:'study-handle',html:String(i+1),iconSize:[26,26]})}).addTo(layer);
        marker.on('dragend',()=>{
          const {lat,lng}=marker.getLatLng();
          points[i]=[lat.toFixed(5),lng.toFixed(5)];
          input.value=points.join('\n');draw();
        });
      });
    }
    function add({lat,lng}){
      const lines=input.value.trim().split('\n').filter(Boolean);
      if(lines.length>=limit){feedback.textContent='Use at most '+limit+' corners.';return;}
      lines.push(lat.toFixed(5)+', '+lng.toFixed(5));
      input.value=lines.join('\n');draw();
    }
    $('study-open').onclick=()=>{
      dialog.showModal();
      if(!editor){
        editor=L.map('study-map',{doubleClickZoom:false,zoomAnimation:false});
        for(const name of ['Base','Reference'])L.tileLayer(ESRI_GRAY+name+'/MapServer/tile/{z}/{y}/{x}',{
          maxNativeZoom:16,maxZoom:20,attribution:'Tiles © Esri, HERE, Garmin, © OpenStreetMap contributors'
        }).addTo(editor);
        layer=L.layerGroup().addTo(editor);
        editor.on('click',e=>add(e.latlng));
      }
      editor.invalidateSize(false);
      const current=poly?.type==='custom';
      if(current)editor.fitBounds(polyLayer.getBounds().pad(.15),{animate:false});
      else editor.setView(map.getCenter(),map.getZoom(),{animate:false});
      input.value=current?poly.id.replaceAll(';','\n'):'';
      draw();
    };
    input.oninput=draw;
    $('study-undo').onclick=()=>{input.value=input.value.trim().split('\n').slice(0,-1).join('\n');draw();};
    $('study-cancel').onclick=()=>dialog.close();
    $('study-apply').onclick=async()=>{
      const shape=parse(input.value);if(shape.error)return;
      dialog.close();$('filters').close();
      Dashboard.clearPosition();
      await selectPoly('custom',shape.id);
    };
  }
  return {init,feature,parse};
})();
