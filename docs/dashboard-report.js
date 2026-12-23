// One set of US Letter drawing commands for a downloadable vector PDF and
// browser printing. Coordinates are points from the upper left, at 72 per inch.
const CrashReport=(()=>{
  'use strict';
  const W=612,H=792,L=34,R=W-L,wide=R-L;
  const ink='#102e45',blue='#005a88',teal='#147380',muted='#465f6e',line='#d2dfe4',tint='#eff5f7';
  const fatal='#962c27',serious='#e58865',white='#ffffff';
  const heat=['#edf4f6','#d5ebee','#acdce0','#76c4cb','#3d9faa','#147380','#06445a'];
  const fmt=n=>n.toLocaleString('en-US'), num=n=>String(Math.round(n*100)/100);
  const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const ext='€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”\u2022–—˜™š›œ\u0000žŸ';
  function encode(text){
    return Array.from(text,c=>{
      const n=c.codePointAt(0);
      if(n<128||n>=160&&n<256)return n;
      const i=ext.indexOf(c);
      return i>=0?128+i:63;
    });
  }
  // Widths for the two PDF standard fonts, in thousandths of an em.
  const widths=[[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,761,222,556,333,1000,556,556,333,1000,667,333,1000,761,611,761,761,222,222,333,333,350,556,1000,333,1000,500,333,944,761,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,761,278,556,500,1000,556,556,333,1000,667,333,1000,761,611,761,761,278,278,500,500,350,556,1000,333,1000,556,333,944,761,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
  function length(text,size,bold){
    const table=widths[bold?1:0];
    return encode(text).reduce((s,n)=>s+(table[n-32]||556),0)*size/1000;
  }
  function lines(text,size,bold,width){
    const rows=[];
    let row='';
    for(const word of text.trim().split(/\s+/)){
      const next=row?row+' '+word:word;
      if(row&&length(next,size,bold)>width){rows.push(row);row='';}
      if(length(word,size,bold)>width){
        for(const c of word){
          if(length(row+c,size,bold)>width){rows.push(row);row='';}
          row+=c;
        }
      }else row=row?row+' '+word:word;
    }
    if(row)rows.push(row);
    return rows;
  }
  function compose(d){
    const pages=[],first=d.all?'Fatal or serious':'Killed',second=d.all?'Other crashes':'Seriously injured';
    let p;
    const rect=(x,y,w,h,c)=>{if(w>0&&h>0)p.push({type:'rect',x,y,w,h,c});};
    const rule=(y,x=L,w=wide)=>rect(x,y,w,.7,line);
    function text(x,y,s,size=10,bold=false,c=ink,align='left',max=wide){
      s=String(s).replace(/[\r\n\t]+/g,' ');
      const width=length(s,size,bold);
      if(width>max)size*=max/width;
      const w=length(s,size,bold);
      if(align==='right')x-=w;
      if(align==='center')x-=w/2;
      p.push({type:'text',x,y,s,size,bold,c,w});
    }
    function para(x,y,s,size,lineHeight,width,c=muted,bold=false){
      const rows=lines(s,size,bold,width);
      rows.forEach((row,i)=>text(x,y+lineHeight*i,row,size,bold,c));
      return y+lineHeight*rows.length;
    }
    function start(label){
      p=[];pages.push(p);
      rect(L,28,24,24,ink);
      rect(L+5,31,3,18,white);rect(L+16,31,3,18,white);
      for(let i=0;i<18;i++)rect(L+3+i,43-Math.min(8,Math.max(0,i-4)),1.2,3.5,'#83d6df');
      text(L+33,39,'Houston Traffic Crash Dashboard',11,true);
      text(L+33,51,'Pharis Fellowship, University of Houston',8,false,muted);
      text(R,39,label.toUpperCase(),9,true,blue,'right');
      text(R,51,d.stamp,8,false,muted,'right');
      rect(L,62,wide,1.2,ink);
    }
    function heading(title){
      text(L,92,title,22,true,ink,'left',wide);
      text(L,110,d.place+', '+d.filters,9,false,muted,'left',wide);
    }
    function key(y){
      const w=length(first,8,false)+length(second,8,false)+34;
      let x=R-w;
      for(const [c,s] of [[fatal,first],[serious,second]]){
        rect(x,y-6,6,6,c);text(x+10,y,s,8,false,muted);x+=length(s,8,false)+22;
      }
    }
    function periodChart(y,bottom){
      if(!d.periods.length)return;
      text(L,y,d.periodTitle,13,true);
      key(y);
      const base=bottom-(d.yearNote?32:15);
      const n=d.periods.length,step=wide/n,bw=Math.min(46,step*.56);
      const max=Math.max(1,...d.periods.map(r=>r[1]+r[2]));
      if(n===1){
        const [yr,f,s]=d.periods[0];
        text(L,y+32,yr,12,true);rect(L+44,y+20,wide-115,13,tint);
        rect(L+44,y+20,(wide-115)*f/max,13,fatal);
        rect(L+44+(wide-115)*f/max,y+20,(wide-115)*s/max,13,serious);
        text(R,y+32,fmt(f+s),13,true,ink,'right');
      }else{
        rule(base);
        d.periods.forEach(([year,f,s],i)=>{
          const center=L+step*(i+.5),scale=(base-y-28)/max;
          rect(center-bw/2,base-s*scale,bw,s*scale,serious);
          rect(center-bw/2,base-(f+s)*scale,bw,f*scale,fatal);
          text(center,base-(f+s)*scale-5,fmt(f+s),8.5,true,ink,'center',step-2);
          text(center,base+13,year,8.5,false,muted,'center',step-2);
        });
      }
      if(d.yearNote)text(L,bottom-1,d.yearNote,8.3,false,muted);
    }
    if(d.sheet){
      start(d.sheet);
      text(L,97,d.place,24,true,ink,'left',wide);
      const y=para(L,117,d.filters,10,13,wide,muted)+8;
      rect(L,y,wide,63,tint);rect(L,y,4,63,teal);
      const step=wide/3;
      d.stats.slice(0,3).forEach(([number,label],i)=>{
        const x=L+step*i;
        if(i)rect(x,y+11,.8,41,line);
        text(x+14,y+29,number,21,true,i?ink:blue,'left',step-24);
        text(x+14,y+46,label,9.5,false,muted,'left',step-24);
      });
      const bottom=y+251;
      periodChart(y+88,bottom);
      rule(bottom+14);
      const rows=d.lists.map(([,entries])=>entries.slice(0,5));
      for(const [i,heading] of ['Streets','Intersections'].entries()){
        const x=L+i*282,w=262;
        text(x,bottom+39,heading,13,true);
        text(x+w,bottom+39,'Total',9,true,muted,'right');
        const list=rows[i]||[],max=list[0]?.t||1;
        if(!list.length)text(x,bottom+64,'No matching records.',9,false,muted);
        list.forEach((entry,j)=>{
          const top=bottom+61+j*27;
          text(x,top,entry.name,9.3,true,ink,'left',w-48);
          text(x+w,top,fmt(entry.t),10,true,ink,'right');
          rect(x,top+5,w,4,tint);rect(x,top+5,w*entry.t/max,4,teal);
        });
      }
      rule(bottom+199);
      text(L,bottom+219,'How to read the counts',12,true);
      const next=para(L,bottom+237,d.insight,10,13,wide,ink,true);
      para(L,next+7,'Rankings show up to five locations of each type. All approaches count at each intersection. Shared crossings count toward both streets, so street totals cannot be added. Counts do not adjust for traffic volume. Use the filtered dashboard link below to review the selection.',9.3,12,wide);
    }else{
    start('Overview');
    const titleSize=length(d.title,23,true)>2*wide?17:23;
    let y=para(L,94,d.title,titleSize,titleSize+2,wide,ink,true);
    text(L,y-3,d.place,14,true,blue,'left',wide);
    y=para(L,y+13,d.filters,9.6,12,wide)+3;
    if(d.zones)y=para(L,y+7,d.zones,9,11,wide,muted)+1;
    rect(L,y,wide,61,tint);rect(L,y,3,61,teal);
    const offsets=[0,145,234,339,440,wide];
    d.stats.forEach(([value,name],i)=>{
      const x=L+offsets[i],w=offsets[i+1]-offsets[i];
      if(i)rect(x,y+12,.7,37,line);
      text(x+11,y+28,value,19,true,i===0?blue:ink,'left',w-19);
      text(x+11,y+44,name,8.2,false,muted,'left',w-17);
    });
    y+=81;
    if(d.insight)y=para(L,y,d.insight,10.7,14,wide,ink,true)+7;
    const end=683, reserve=d.periods.length>1?158:d.periods.length?75:0;
    if(d.snapshot){
      const height=Math.min(wide/2,end-y-reserve-54);
      const w=height*2;
      p.push({type:'image',x:(W-w)/2,y,w,h:height,data:d.snapshot});
      y+=height;
      text(L,y+13,d.mapKey,8.5,true,ink,'left',wide-182);
      text(R,y+13,'© Esri, HERE, Garmin, OpenStreetMap contributors',7,false,muted,'right',176);
      let x=L;
      for(const [color,label] of d.legend){
        const len=length(label,8,false)+24;
        if(x+len>R){y+=11;x=L;}
        rect(x,y+21,12,6,color);text(x+16,y+27,label,8,false,muted);x+=len;
      }
      y+=36;
    }
    if(d.periods.length){
      rule(y);periodChart(y+19,Math.min(end,y+207));
    }
    rule(695);
    text(L,710,'How to read the estimates',9.5,true);
    para(L,723,'Years lost before 75 include all deaths in crashes with a matching death. Costs cover everyone in qualifying crashes (2024 dollars). Including changes in quality of life, the comprehensive estimate is '+d.cost+'. Unreported crashes are excluded.',8.5,11,wide);
    if(d.lists.length){
      start('Rankings');heading('Where crashes occurred');
      let y=134;
      const totalRows=d.lists.reduce((n,[,rows])=>n+Math.max(1,rows.length),0);
      const rowH=Math.min(30,(701-y-49*d.lists.length)/totalRows);
      const fixed=[[L+7,'#'],[L+30,'Location']];
      for(const [title,rows] of d.lists){
        text(L,y,title,13,true);
        text(R,y,rows.length?'Top '+rows.length:'No matches',9,false,muted,'right');
        y+=8;
        rect(L,y,wide,18,tint);
        for(const [x,s] of fixed)text(x,y+12,s,8,true,muted);
        const road=rows.some(r=>r.mi!=null), xx=[R-167,R-101,R-60,R-6];
        [first,second,'Total',road?'Per mile':''].forEach((s,i)=>text(xx[i],y+12,s,7.8,true,muted,'right',[58,61,37,49][i]));
        y+=18;
        const max=rows[0]?.t||1;
        if(!rows.length){text(L+8,y+rowH*.63,'No locations match these filters.',9,false,muted);y+=rowH;}
        rows.forEach((r,i)=>{
          const cy=y+rowH/2,base=cy+3;
          text(L+7,base,i+1,8,false,muted);
          const label=r.name+(r.network?', '+r.network:'')+(r.owner&&r.owner!=='City'?', '+r.owner:'');
          const chunks=lines(label,7.8,true,218);
          if(chunks.length>1){
            text(L+30,cy-1,chunks[0],7.8,true,ink,'left',218);
            text(L+30,cy+7,chunks.slice(1).join(' '),7.8,true,ink,'left',218);
          }else text(L+30,base,label,8.7,true,ink,'left',218);
          const x=L+255,bw=60;
          rect(x,cy-3,bw,6,tint);rect(x,cy-3,bw*r.f/max,6,fatal);rect(x+bw*r.f/max,cy-3,bw*r.s/max,6,serious);
          [fmt(r.f),fmt(r.s),fmt(r.t),road?(r.rate==null?'–':r.rate.toFixed(1)):''].forEach((s,k)=>text(xx[k],base,s,9,k===2,k===2?ink:muted,'right'));
          y+=rowH;rule(y);
        });
        y+=23;
      }
      para(L,712,'Ranked by '+d.metric+', without adjustment for traffic volume. Street totals include intersections. Shared crossings count toward each street. HIN indicates the city’s 2022 High Injury Network. Ramps are grouped by exit or interchange.',8.6,11,wide);
    }
    if(d.times||d.cards.length){
      start('Trends');heading('Patterns in the selected records');
      let y=138;
      if(d.times){
        text(L,y,'Day and time',13,true);
        const max=Math.max(1,...d.times),left=L+36,step=(wide-36)/24;
        text(R-79,y,'Fewer',8,false,muted,'right');
        heat.forEach((c,i)=>rect(R-73+i*7,y-6,6,6,c));
        text(R,y,'More',8,false,muted,'right');
        for(let h=0;h<24;h++)text(left+(h+.5)*step,y+17,h%12?h%12:h?'12p':'12a',7.7,false,muted,'center');
        ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach((day,i)=>{
          text(L,y+31+i*14,day,8.4,false,muted);
          for(let h=0;h<24;h++){
            const n=d.times[i*24+h],level=n?Math.ceil(n/max*6):0;
            rect(left+step*h,y+22+i*14,step-2,12,heat[level]);
          }
        });
        y+=142;
      }
      const step=Math.min(175,(695-y)/Math.max(1,Math.ceil(d.cards.length/2)));
      d.cards.forEach(([title,rows,description],i)=>{
        const x=i%2?L+wide/2+11:L,w=wide/2-11,top=y+step*Math.floor(i/2);
        rule(top-6,x,w);text(x,top+11,title,12.5,true);text(x,top+24,description,8.6,false,muted);
        const h=Math.min(23,(step-40)/Math.max(1,rows.length)),max=Math.max(1,...rows.map(r=>r[1]+r[2]));
        if(!rows.length)text(x,top+47,'No matching records.',9,false,muted);
        rows.forEach(([label,f,s,value],j)=>{
          const row=top+32+h*(j+.5),bw=w-161;
          text(x,row+3,label,8.8,false,ink,'left',121);
          rect(x+124,row-3,bw,7,tint);
          rect(x+124,row-3,bw*f/max,7,value==null?fatal:blue);
          rect(x+124+bw*f/max,row-3,bw*s/max,7,serious);
          text(x+w,row+3,value??fmt(f+s),9,true,ink,'right',34);
        });
      });
      key(696);
      text(L,696,'Counts use the filters shown above.',8.4,false,muted);
      para(L,715,'Travel mode and lighting use the selected measure. Demographics describe people killed or seriously injured. Contributing factors are recorded by police. Income rates use Census population estimates and are annualized.',8.6,11,wide);
    }
    }
    pages.forEach((page,i)=>{
      p=page;rule(747);
      text(L,761,'Sources: TxDOT CRIS, FHWA-SA-25-021 and 2023 ACS. Independent research, Pharis Fellowship.',8,false,muted);
      text(R,761,(i+1)+' of '+pages.length,9,true,ink,'right');
      text(L,775,'Open filtered dashboard',8.4,true,blue);
      text(L+118,775,'Data and methods',8.4,true,blue);
      const base=d.url.split(/[?#]/)[0];
      p.push({type:'link',x:L,y:765,w:107,h:13,url:d.url},{type:'link',x:L+118,y:765,w:90,h:13,url:base+'#methods'});
    });
    return {pdf:()=>pdf(pages),svg:()=>svg(pages)};
  }
  // Native drawing primitives keep chart labels and tables searchable. Only the
  // basemap and text outside the PDF standard encoding need an image.
  function svg(pages){
    return pages.map(commands=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 792">'+commands.map(o=>{
      const at=' x="'+o.x+'" y="'+o.y+'"';
      if(o.type==='text')return '<text'+at+' fill="'+o.c+'" font-family="Arial,sans-serif" font-size="'+o.size+'" font-weight="'+(o.bold?700:400)+'">'+xml(o.s)+'</text>';
      const dims=at+' width="'+o.w+'" height="'+o.h+'"';
      if(o.type==='rect')return '<rect'+dims+' fill="'+xml(o.c)+'"/>';
      if(o.type==='image')return '<image'+dims+' href="'+o.data+'"/>';
      return '<a href="'+xml(o.url)+'"><rect'+dims+' fill="transparent"/></a>';
    }).join('')+'</svg>').join('');
  }
  const lit=s=>'('+s.replace(/[()\\]/g,c=>'\\'+c).replace(/[\x00-\x1f]/g,' ')+')';
  function color(c){
    const hex=c.trim().replace('#','');
    if(!/^[0-9A-Fa-f]{6}$/.test(hex))return '0.1 0.3 0.4 rg ';
    return hex.match(/../g).map(x=>num(parseInt(x,16)/255)).join(' ')+' rg ';
  }
  function raster(o){
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    const font=(o.bold?'bold ':'')+o.size*4+'px Arial,sans-serif';
    ctx.font=font;
    canvas.width=Math.max(1,Math.ceil(ctx.measureText(o.s).width+3));canvas.height=Math.ceil(o.size*5.6);
    ctx.fillStyle=white;ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.font=font;ctx.fillStyle=o.c;ctx.fillText(o.s,0,o.size*4);
    return {x:o.x,y:o.y-o.size,w:Math.min(R-o.x,canvas.width/4),h:canvas.height/4,
      data:canvas.toDataURL('image/jpeg',.97),px:canvas.width,py:canvas.height};
  }
  function pdf(pages){
    // Binary strings have one code unit per output byte, including JPEG streams.
    const objects=['','<< /Type /Catalog /Pages 2 0 R >>',''],ids=[];
    const add=body=>objects.push(body)-1;
    const fonts=['Helvetica','Helvetica-Bold'].map(font=>add('<< /Type /Font /Subtype /Type1 /BaseFont /'+font+' /Encoding /WinAnsiEncoding >>'));
    const stream=(meta,data)=>add('<< '+meta+' /Length '+data.length+' >>\nstream\n'+data+'\nendstream');
    for(const commands of pages){
      let ops='',images='',links='';
      for(const o of commands){
        if(o.type==='link'){
          const box=[o.x,H-o.y-o.h,o.x+o.w,H-o.y].join(' ');
          const id=add('<< /Type /Annot /Subtype /Link /Rect ['+box+'] /Border [0 0 0] /A << /S /URI /URI '+lit(o.url)+' >> >>');
          links+=id+' 0 R ';continue;
        }
        if(o.type==='rect'){
          ops+=color(o.c)+[o.x,H-o.y-o.h,o.w,o.h].map(num).join(' ')+' re f\n';continue;
        }
        if(o.type==='text' && !Array.from(o.s).some(c=>c.codePointAt(0)>255&&!ext.includes(c))){
          const chars=String.fromCharCode(...encode(o.s));
          ops+=color(o.c)+'BT /F'+(o.bold?1:0)+' '+num(o.size)+' Tf '+num(o.x)+' '+num(H-o.y)+' Td '+lit(chars)+' Tj ET\n';continue;
        }
        const img=o.type==='image'?o:raster(o);
        const data=atob(img.data.split(',')[1]);
        const id=stream('/Type /XObject /Subtype /Image /Width '+(img.px||1320)+' /Height '+(img.py||660)+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',data);
        images+='/Im'+id+' '+id+' 0 R ';
        ops+='q '+[img.w,0,0,img.h,img.x,H-img.y-img.h].map(num).join(' ')+' cm /Im'+id+' Do Q\n';
      }
      const body=stream('',ops);
      ids.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F0 '+fonts[0]+' 0 R /F1 '+fonts[1]+' 0 R >> /XObject << '+images+'>> >> /Contents '+body+' 0 R /Annots ['+links+'] >>'));
    }
    objects[2]='<< /Type /Pages /Count '+ids.length+' /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] >>';
    let file='%PDF-1.4\n%\xe2\xe3\xcf\xd3\n',xref='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
    for(let i=1;i<objects.length;i++){
      xref+=String(file.length).padStart(10,'0')+' 00000 n \n';
      file+=i+' 0 obj\n'+objects[i]+'\nendobj\n';
    }
    file+=xref+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+file.length+'\n%%EOF';
    const bytes=new Uint8Array(file.length);
    for(let i=0;i<file.length;i++)bytes[i]=file.charCodeAt(i);
    return bytes;
  }
  return {compose};
})();
