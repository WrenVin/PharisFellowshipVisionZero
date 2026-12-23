// Aggregate once by unique location. No person codes or individual crash records.
const Downloads=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  function aggregate(rows){
    const groups=new Map();
    for(const p of rows){
      if(!inLens(p)||!timeOk(p))continue;
      const [top,bottom]=wts(p);
      if(!top&&!bottom)continue;
      const id=p[SEG]??null;
      let row=groups.get(id);
      if(!row){
        const prop=traffic.byId.get(id)?.feature.properties;
        row={segment_id:id,location:prop?.label||prop?.name||'Unassigned',
          type:!prop?'unassigned':prop._ix?'intersection':prop._fwy?'freeway':'block',
          measure:sev==='all'?'crashes':'people',total:0,crashes:0,killed:0,seriously_injured:0,serious_or_fatal_crashes:0};
        groups.set(id,row);
      }
      const [k,a]=sev==='all'?ppl(p):[top,bottom];
      row.total+=top+bottom;row.crashes++;row.killed+=k;row.seriously_injured+=a;
      if(p[2])row.serious_or_fatal_crashes++;
    }
    return groups;
  }
  function cell(value){
    if(typeof value==='number')return String(value);
    let s=String(value??'');
    if(/^\s*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  function encode(groups,format,context){
    const csv=format==='csv',chunks=[];
    let buffer=csv?'\uFEFF':JSON.stringify({type:'FeatureCollection',...context}).slice(0,-1)+',"features":[';
    let first=true;
    for(const row of groups.values()){
      if(csv){
        const record={...row,...context};
        if(first)buffer+=Object.keys(record).join(',')+'\r\n';
        buffer+=Object.values(record).map(cell).join(',')+'\r\n';
      }else{
        const geometry=traffic.byId.get(row.segment_id)?.feature.geometry??null;
        buffer+=(first?'':',')+JSON.stringify({type:'Feature',properties:row,geometry});
      }
      first=false;
      if(buffer.length>262144){chunks.push(buffer);buffer='';}
    }
    chunks.push(buffer+(csv?'':']}'));
    return new Blob(chunks,{type:csv?'text/csv;charset=utf-8':'application/geo+json'});
  }
  function metadata(format){
    const section=StreetSection.current;
    const context={through:DATA_END,edition:vz.generated,source:'TxDOT CRIS',view:location.href,
      study_area:areaName()||'Houston',section_start:section?.from||'',section_end:section?.to||''};
    if(format==='geojson'&&poly?.type==='custom')context.study_boundary=StudyArea.feature(poly.id).geometry;
    return context;
  }
  function init(){
    const dialog=$('downloads'),status=$('download-status'),buttons=[...dialog.querySelectorAll('[data-format]')];
    $('export-btn').onclick=()=>{
      if(document.body.dataset.page==='rankings')flushPanels('rankings');
      const {total}=Dashboard.measurement();
      $('area-sheet').hidden=!!selIds.size||(district==null&&sn==null);
      $('sheet-label').textContent=sn!=null?'Neighborhood safety profile':'District '+district+' fact sheet';
      const target=new URL(location.href);target.hash='';target.searchParams.set('embed','1');
      const frame=document.createElement('iframe');
      frame.title='Houston Traffic Crash Dashboard, '+scopeName();
      frame.src=target.href;frame.loading='lazy';
      frame.style.cssText='width:100%;height:clamp(520px,65vh,850px);border:0;display:block';
      $('embed-code').value=frame.outerHTML;
      $('embed-options').open=false;
      const desc=viewDesc();
      $('download-scope').textContent=[scopeName(),selIds.size?areaName():null,desc.when,desc.modeTxt,...desc.extras].filter(Boolean).join(', ')+'. '+fmt(total)+(sev==='all'?' crashes':' people killed or seriously injured');
      $('download-edition').textContent='Through '+DATA_END+', compiled '+vz.generated;
      status.textContent=total?'':'No matches. Adjust your filters to download data.';
      buttons.forEach(b=>b.disabled=!total);
      dialog.showModal();
    };
    $('area-sheet').onclick=()=>{
      const button=$('area-sheet');
      button.disabled=true;
      try{
        const data=reportData({sourceURL:location.href,sections:{trend:true,summary:true,worst:true,ix:true}});
        const neighborhood=sn!=null;
        data.sheet=neighborhood?'Neighborhood safety profile':'Council district fact sheet';
        data.place=neighborhood?areaName()+', Super Neighborhood '+sn:'Houston City Council District '+district;
        if(neighborhood){
          const count=Dashboard.measurement().crashesInMode;
          data.insight=fmt(count)+(count===1?' crash matches':' crashes match')+' these filters. '+data.insight;
        }
        const slug=neighborhood?'neighborhood-'+sn:'district-'+district;
        const pdf=CrashReport.compose(data).pdf();
        Figures.download(new Blob([pdf],{type:'application/pdf'}),'houston-'+slug+'-'+vz.generated+'.pdf');
        status.textContent=neighborhood?'Neighborhood profile prepared.':'District fact sheet prepared.';
      }catch(error){console.error(error);status.textContent='The fact sheet could not be prepared. Try again.';}
      finally{button.disabled=false;}
    };
    $('embed-copy').onclick=async()=>{
      try{await navigator.clipboard.writeText($('embed-code').value);status.textContent='Embed code copied.';}
      catch{ $('embed-code').select();status.textContent='The code is selected. Use the copy command.'; }
    };
    dialog.onclose=()=>{if($('options').offsetWidth)$('options').focus();};
    for(const button of buttons)button.onclick=async()=>{
      const format=button.dataset.format;
      buttons.forEach(b=>b.disabled=true);
      status.textContent='Preparing '+format.toUpperCase()+'…';
      await new Promise(resolve=>setTimeout(resolve,40));
      try{
        if(!dialog.open)return;
        const groups=aggregate(chartRows());
        let total=0;
        for(const row of groups.values())total+=row.total;
        if(!total||total!==Dashboard.measurement().total)throw Error('Selection changed');
        const blob=encode(groups,format,metadata(format));
        const a=document.createElement('a');
        a.download='houston-'+(sev==='all'?'crashes':'ksi')+'-'+vz.generated+'.'+format;
        a.href=URL.createObjectURL(blob);
        document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(a.href),60000);
        status.textContent=fmt(groups.size)+(groups.size===1?' location':' locations')+' prepared as '+(format==='csv'?'CSV':'GeoJSON');
      }catch(error){
        console.error(error);
        status.textContent='Could not prepare this selection. Close and retry.';
      }finally{buttons.forEach(b=>b.disabled=false);}
    };
  }
  return {init,aggregate,encode,metadata};
})();
