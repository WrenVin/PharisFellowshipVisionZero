// Leaflet map, base layers and viewport.
const renderer=L.canvas({tolerance:8});
// Fractional zoom fits the city within the available space.
const map=L.map('map',{renderer,preferCanvas:true,zoomControl:false,zoomSnap:0.25,zoomAnimation:false}).setView([29.74,-95.42],12);
L.control.zoom({position:'topright'}).addTo(map);
L.control.scale({position:'bottomleft',metric:false,maxWidth:140,updateWhenIdle:true}).addTo(map);
function fitCity(){
  if(!geo || !map.getContainer().clientWidth) return;
  map.invalidateSize(false);
  map.fitBounds(traffic.cityBounds, {padding:[8,8],animate:false});
}
// Esri Light Gray Canvas (base + street-label reference layer): keyless and CORS-enabled,
// so the printable report can still capture it. CARTO's free tiles now require an API key.
const ESRI_GRAY='https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_';
const bases={Light:L.layerGroup([
    L.tileLayer(ESRI_GRAY+'Base/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles © Esri, HERE, Garmin, © OpenStreetMap contributors',maxNativeZoom:16,maxZoom:20,crossOrigin:true}),
    L.tileLayer(ESRI_GRAY+'Reference/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:16,maxZoom:20,crossOrigin:true})]),
  Satellite:L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'© Esri',maxZoom:19,crossOrigin:true})};
bases.Light.addTo(map);
L.control.layers(bases,null,{position:'topleft',collapsed:true}).addTo(map);
