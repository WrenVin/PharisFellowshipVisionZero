// Standalone, editable charts from the same filtered series used by the PDF.
const Figures=(()=>{
  const $=id=>document.getElementById(id);
  const ink='#112f44',muted='#425d6e',teal='#127482',fatal='#942f2d',serious='#e78d66';
  function chart(d,choice){
    const timeline=choice==='time',factors=choice==='Contributing factors';
    const [title,rows,description]=timeline?[d.periodTitle,d.periods,d.all?'Reported crashes':'People killed or seriously injured']:d.cards.find(r=>r[0]===choice);
    if(!rows.length||!rows.some(r=>r[1]+r[2]))return null;
    const all=d.all&&!['Age','Sex'].includes(choice);
    const first=all?'Fatal or serious injury crashes':'Killed',second=all?'Other crashes':'Seriously injured';
    const parts=[],context=document.createElement('canvas').getContext('2d');
    function rect(x,y,width,height,fill){if(width>0)parts.push('<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" fill="'+fill+'"/>');}
    function text(x,y,value,size=22,bold=false,color=ink,end=false){
      parts.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+(bold?700:400)+'" fill="'+color+'" text-anchor="'+(end?'end':'start')+'">'+esc(value)+'</text>');
    }
    let y=60;
    function wrap(value,size,bold,color){
      let line='';
      context.font=(bold?'bold ':'')+size+'px Arial, sans-serif';
      for(const word of value.split(/\s+/)){
        const next=line?line+' '+word:word;
        if(line&&context.measureText(next).width>1070){text(54,y,line,size,bold,color);y+=size+10;line=word;}
        else line=next;
      }
      if(line){text(54,y,line,size,bold,color);y+=size+10;}
    }
    rect(0,0,1200,10,teal);
    text(54,y,'Houston Traffic Crash Dashboard',23,true,teal);
    text(1146,y,'Records through '+DATA_END,20,false,muted,true);
    y+=60;wrap(title,42,true,ink);
    wrap([d.place,d.filters].join(', '),24,false,muted);
    if(d.zones)wrap(d.zones,21,false,muted);
    y+=10;wrap(factors?'Crashes by reported factor':description,22,true,ink);
    if(!factors){
      y+=5;
      rect(54,y-16,17,17,fatal);text(82,y,first,21);
      rect(451,y-16,17,17,serious);text(479,y,second,21);
      y+=28;
    }
    const top=Math.max(1,...rows.map(r=>r[1]+r[2]));
    const start=timeline?171:430,span=1026-start;
    for(const [label,a,b] of rows){
      y+=28;
      text(54,y,label,22,true);
      rect(start,y-21,span,26,'#eff4f6');
      rect(start,y-21,a*span/top,26,factors?teal:fatal);
      rect(start+a*span/top,y-21,b*span/top,26,serious);
      text(1146,y,fmt(a+b),22,true,ink,true);y+=24;
    }
    y+=16;rect(54,y,1092,2,'#ccdbe1');y+=36;
    if(d.yearNote)wrap(d.yearNote,20,false,muted);
    if(factors)wrap('Bars count crashes with each reported factor. One crash can have several factors.',20,false,muted);
    wrap('Source: TxDOT Crash Records Information System (CRIS). Edition compiled '+vz.generated+'.',19,false,muted);
    wrap('Independent research, Pharis Fellowship, University of Houston',19,false,muted);
    const height=y+22;
    const desc=rows.map(([label,a,b])=>label+', '+(factors?a+' crashes':first+' '+a+', '+second+' '+b)).join('. ');
    return {height,svg:'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="'+height+'" viewBox="0 0 1200 '+height+'" font-family="Arial, sans-serif" role="img" aria-labelledby="title desc"><title id="title">'+esc(title+', '+d.place)+'</title><desc id="desc">'+esc(desc)+'</desc><rect width="100%" height="100%" fill="white"/>'+parts.join('')+'</svg>'};
  }
  function download(blob,filename){
    const a=document.createElement('a');
    a.download=filename;a.href=URL.createObjectURL(blob);a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  async function png(blob,height){
    const url=URL.createObjectURL(blob);
    try{
      const img=new Image();img.src=url;await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=2400;canvas.height=2*height;
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      return await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    }finally{URL.revokeObjectURL(url);}
  }
  function init(){
    const status=$('figure-feedback');
    for(const button of document.querySelectorAll('[data-figure]'))button.onclick=async()=>{
      const choice=$('figure-type').value,format=button.dataset.figure;
      button.disabled=true;
      status.textContent='Preparing chart…';
      try{
        const d=reportData({sourceURL:location.href,sections:{trend:true,mode:true,factors:true,light:true,people:true}});
        const result=chart(d,choice);
        if(!result){status.textContent='No matching records for this chart.';return;}
        const svg=new Blob([result.svg],{type:'image/svg+xml;charset=utf-8'});
        const file=format==='png'?await png(svg,result.height):svg;
        download(file,'houston-'+choice.toLowerCase().replaceAll(' ','-')+'-'+vz.generated+'.'+format);
        status.textContent=format.toUpperCase()+' chart prepared.';
      }catch(error){console.error(error);status.textContent='The chart could not be prepared. Try again.';}
      finally{button.disabled=false;}
    };
  }
  return {init,download};
})();
