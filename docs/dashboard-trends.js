// Charts keep other categories visible for comparison. Each action changes the
// same selection sets used by the map, report builder and shareable URL.
const TrendCharts=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const ramp=['#edf4f6','#d5ebee','#acdce0','#76c4cb','#3d9faa','#147380','#06445a'];
  const labels=()=>sev==='all'?['Fatal or serious injury crashes','Other crashes']:['Killed','Seriously injured'];
  let period=new URLSearchParams(location.search).get('period')==='month'?'month':'year';
  const totalLabel=n=>sev==='all'?n===1?'crash':'crashes':n===1?'person':'people';
  const exact=(set,n)=>set.size===1 && set.has(n);
  const toggle=(set,n)=>{const matched=exact(set,n);set.clear();if(!matched)set.add(n);};
  function headline(d){
    const metric=(n,name)=>'<div><b>'+fmt(n)+'</b><span>'+name+'</span></div>';
    const primary=sev==='all'?metric(d.total,'Reported crashes'):metric(d.ksi,'Killed or seriously injured');
    $('trend-stats').innerHTML=primary+metric(d.killed,'People killed')+metric(d.injured,'Seriously injured');
    $('trend-empty').hidden=!!d.total;
  }
  function choosePeriod(dim){
    period=dim;
    for(const b of $('time-grain').children) b.setAttribute('aria-pressed',b.dataset.period===period);
    time();syncURL();
  }
  function showComparison(counts){
    const end=lastDataMonth(), month=end%12;
    const year=selY.size?Math.max(...selY):Math.floor(end/12);
    const active=sameMonths();
    const box=$('ytd-note');
    box.hidden=period!=='year'||month===11||mrActive()||!!(selM.size&&!active)||counts.size<2;
    if(box.hidden)return;
    const span=month?'January to '+MONTHS[month]:'January';
    const latest=counts.get(year), earlier=counts.get(year-1);
    const difference=latest-earlier;
    const change=difference===0?'No change':fmt(Math.abs(difference))+(difference>0?' more':' fewer');
    $('ytd-heading').textContent=span+' each year';
    $('ytd-result').textContent=earlier===undefined?fmt(latest)+' '+totalLabel(latest)+' in '+year+'.':fmt(latest)+' '+totalLabel(latest)+' in '+year+' and '+fmt(earlier)+' in '+(year-1)+'. '+change+'.';
    $('ytd-filter').textContent=active?'Show all months':'Compare '+span;
  }
  function time(){
    const year=period==='year', keys=year?vz.years:MONTHS.map((_,i)=>i+1);
    const active=year?selY:selM;
    const hasRange=year && mrActive();
    const selected=value=>hasRange?value*12<=ymHi && value*12+11>=ymLo:!active.size || active.has(value);
    const groups=new Map(keys.map(x=>[x,[0,0]]));
    const cutoff=lastDataMonth()%12+1;
    const matched=new Map(vz.years.map(y=>[y,0]));
    for(const p of chartRows()){
      if(!inLens(p)||!timeOk(p,period))continue;
      const value=year?p[6]:p[7] && +p[7].slice(5,7);
      const tally=groups.get(value);
      if(!tally)continue;
      // At a range boundary show only the selected months, while years
      // entirely outside the range remain available as muted comparisons.
      if(hasRange && selected(value) && !timeOk(p)) continue;
      const [f,s]=wts(p);tally[0]+=f;tally[1]+=s;
      if(year && +p[7].slice(5,7)<=cutoff)matched.set(value,matched.get(value)+f+s);
    }
    const top=Math.max(1,...[...groups.values()].map(([a,b])=>a+b));
    const series=$('time-bars'), key=period+'-'+keys.length;
    if(series.dataset.series!==key){
      series.dataset.series=key;
      series.style.setProperty('--steps',keys.length);
      series.innerHTML=keys.map(k=>'<button type="button" class="period-bar" data-value="'+k+'"><span class="period-height"><span class="period-fill"><span class="period-value"></span><i></i></span></span><span class="period-label"></span></button>').join('');
      for(const b of series.children){
        const k=+b.dataset.value;
        b.onclick=()=>year?selectYear(k):selectMonth(k);
        b.onpointerenter=b.onfocus=()=>{$('time-readout').textContent=b.getAttribute('aria-label');};
        b.onpointerleave=b.onblur=()=>{$('time-readout').textContent=series.dataset.caption;};
      }
    }
    const last=lastDataMonth(),partial=last%12!==11?Math.floor(last/12):null;
    const caption=year?(sameMonths()&&!hasRange?'Every bar includes the same months.':hasRange?'Boundary years include only the selected months.':partial?partial+' is partial. '+MONTHS[last%12]+' is the last complete month.':'Select a year to focus the dashboard.'):
      'Each month combines records across the selected years.';
    series.dataset.caption=caption;
    $('time-readout').textContent=caption;
    const [one,two]=labels();
    for(const b of series.children){
      const k=+b.dataset.value, [f,s]=groups.get(k),n=f+s, name=year?String(k):MONTHS[k-1];
      const on=selected(k), pressed=on && (!!active.size || hasRange);
      b.classList.toggle('muted',!on);
      b.setAttribute('aria-pressed',pressed);
      b.setAttribute('aria-label',name+', '+fmt(n)+' '+totalLabel(n)+', '+one+' '+fmt(f)+', '+two+' '+fmt(s));
      b.querySelector('.period-label').textContent=year?name:name.slice(0,3);
      const value=b.querySelector('.period-value');
      value.textContent=fmt(n);
      value.dataset.compact=n>=10000?fmtTick(n):n>=1000?String(n):fmt(n);
      b.querySelector('.period-fill').style.height=n?Math.max(1,n/top*100)+'%':'0';
      b.querySelector('i').style.height=(n?f/n*100:0)+'%';
    }
    $('trend-title').textContent=year?'By year':'By month of year';
    $('trend-leg').innerHTML=legKS();
    $('trend-sub').textContent=year?'Select a bar to focus on one year.':'Select a month to compare it across years.';
    showComparison(matched);
    drawPeriods();
  }
  function travel(counts,deaths,unique){
    const keys=['veh','ped','bike'], el=$('mode-bars');
    if(!el.children.length){
      el.innerHTML=keys.map(k=>'<button class="mode-row" data-mode="'+k+'"><span>'+MODE_LAB[k]+'</span><strong></strong><span class="mode-share"></span><span class="mode-track"><i></i></span></button>').join('');
      for(const b of el.children) b.onclick=()=>pickMode(b.dataset.mode);
    }
    const sum=sev==='all'?unique:keys.reduce((n,k)=>n+counts[k],0);
    for(const b of el.children){
      const k=b.dataset.mode,n=counts[k],share=sum?n/sum:0;
      b.querySelector('strong').textContent=fmt(n);
      b.querySelector('.mode-share').textContent=sum?Math.round(share*100)+'%':'–';
      b.querySelector('i').style.width=share*100+'%';
      b.setAttribute('aria-pressed',String(mode===k));
      b.setAttribute('aria-label',MODE_LAB[k]+', '+fmt(n)+' '+totalLabel(n));
      b.title=MODE_LAB[k]+', '+fmt(deaths[k])+(sev==='all'?' fatal crashes':' killed');
    }
    $('mode-sub').textContent=sev==='all'?'Share of crashes. Walking and biking can overlap.':'Share of people killed or seriously injured across all modes.';
  }
  function buildHeat(){
    const grid=$('hour-grid');
    const hours=Array.from({length:24},(_,h)=>h);
    const axis=(n,d)=>'<button class="axis-label" data-'+(d?'day':'hour')+'="'+n+'" aria-label="'+(d?days[n]:hourLabel(n))+'">'+(d?DOW_LAB[n]:n%12===0?(n?'12p':'12a'):n%12)+'</button>';
    grid.innerHTML='<span></span>'+hours.map(h=>axis(h,false)).join('')+days.map((day,d)=>axis(d,true)+hours.map(h=>
      '<button class="tile" tabindex="-1" data-day="'+d+'" data-hour="'+h+'"></button>').join('')).join('');
    $('heat-key').innerHTML=ramp.map(c=>'<i style="background:'+c+'"></i>').join('');
    const cells=Array.from(grid.querySelectorAll('.tile'));
    cells[0].tabIndex=0;
    const setTab=b=>{const old=grid.querySelector('.tile[tabindex="0"]');if(old)old.tabIndex=-1;b.tabIndex=0;};
    grid.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      const day=+b.dataset.day, hour=+b.dataset.hour;
      if(b.classList.contains('tile')){
        setTab(b);
        const reset=exact(selD,day)&&exact(selH,hour);
        selD.clear();selH.clear();
        if(!reset){selD.add(day);selH.add(hour);}
      }else if(Number.isInteger(day)) toggle(selD,day);
      else toggle(selH,hour);
      render();
    };
    grid.onkeydown=e=>{
      if(!e.target.matches('.tile'))return;
      const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-24,ArrowDown:24}[e.key];
      if(!delta)return;
      e.preventDefault();const next=cells[cells.indexOf(e.target)+delta];
      if(next){setTab(next);next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'});}
    };
    grid.onpointerover=grid.onfocusin=e=>{
      $('heat-value').textContent=e.target.matches('.tile')?e.target.getAttribute('aria-label'):grid.dataset.caption;
    };
    grid.onpointerleave=grid.onfocusout=()=>{$('heat-value').textContent=grid.dataset.caption;};
    return grid;
  }
  function heat(g){
    const grid=$('hour-grid').children.length?$('hour-grid'):buildHeat();
    let peak=-1, max=Math.max(1,...g);
    for(const b of grid.querySelectorAll('button')){
      const d=+b.dataset.day,h=+b.dataset.hour,cell=b.classList.contains('tile');
      const included=(!selD.size || isNaN(d) || selD.has(d)) && (!selH.size || isNaN(h) || selH.has(h));
      const active=cell?(selD.size&&selH.size):isNaN(d)?selH.size:selD.size;
      b.setAttribute('aria-pressed',String(!!active && included));
      b.classList.toggle('muted',!included);
      if(!cell)continue;
      const idx=d*24+h, n=g[idx];
      if(included && n && (peak<0||n>g[peak]))peak=idx;
      b.style.backgroundColor=ramp[n?Math.max(1,Math.ceil(n/max*(ramp.length-1))):0];
      b.setAttribute('aria-label',days[d]+' '+hourLabel(h)+' to '+hourLabel((h+1)%24)+', '+fmt(n)+' '+totalLabel(n));
    }
    const caption=peak<0?'No matching hours.':'Peak hour on '+DOW_LAB[Math.floor(peak/24)]+' '+hourLabel(peak%24)+' to '+hourLabel((peak+1)%24)+', '+fmt(g[peak]);
    $('heat-value').textContent=grid.dataset.caption=caption;

  }
  const periodBox=$('period-compare');
  const periodFields=Array.from(periodBox.querySelectorAll('#manual-dates select'));
  const periodValues=()=>periodFields.map(el=>Number(el.value));
  const monthCode=m=>Math.floor(m/12)+'-'+String(m%12+1).padStart(2,'0');
  function setupPeriods(){
    const start=vz.years[0]*12,end=lastDataMonth(),current=end-end%12;
    const saved=new URLSearchParams(location.search).get('compare')?.split(',');
    const codes=new Map();
    for(let m=start;m<=end;m++)codes.set(monthCode(m),m);
    const valid=saved?.length===4 && saved.every(key=>codes.has(key));
    const defaults=valid?saved.map(k=>codes.get(k)):[current-12,end-12,current,end];
    const options=Array.from(codes.values(),m=>'<option value="'+m+'">'+ymStr(m,false)+'</option>').join('');
    for(const [i,el] of periodFields.entries()){
      el.innerHTML=options;
      el.value=String(Math.max(start,defaults[i]));
      el.onchange=()=>{drawPeriods();syncURL();};
    }
    const project=new URLSearchParams(location.search).get('project')?.split(',');
    const restoringProject=project?.length===2&&codes.has(project[0])&&[12,24,36].includes(Number(project[1]));
    $('project-open').innerHTML=options;
    $('project-open').value=String(restoringProject?codes.get(project[0]):Math.max(start,end-12));
    $('project-length').value=restoringProject?project[1]:'12';
    $('project-mode').checked=!!restoringProject;
    for(const key of ['project-mode','project-open','project-length'])$(key).onchange=()=>{drawPeriods();syncURL();};
    periodBox.open=!!(valid||restoringProject);
    periodBox.ontoggle=()=>{drawPeriods();syncURL();};
  }
  function drawPeriods(){
    if(!periodBox.open)return;
    const table=$('period-results'),feedback=$('period-feedback');
    table.hidden=true;
    const project=$('project-mode').checked;
    $('project-dates').hidden=!project;$('manual-dates').hidden=project;
    const ranges=project?projectPeriods(+$('project-open').value,+$('project-length').value):periodValues();
    $('project-window').textContent='';
    if(!ranges){
      feedback.textContent='Both periods must fit within '+fullSpan()+'. Pick a different opening month or a shorter period.';
      return;
    }
    const [a,b,c,d]=ranges;
    if(project)$('project-window').textContent='Before covers '+ymStr(a,false)+' through '+ymStr(b,false)+'. After covers '+ymStr(c,false)+' through '+ymStr(d,false)+'. The opening month is excluded.';
    const headers=table.tHead.rows[0].cells;
    headers[1].textContent=project?'Before':'First';
    headers[2].textContent=project?'After':'Second';
    if(a>b||c>d){
      feedback.textContent='The start month must come before or equal the end month in each period.';
      return;
    }
    const [first,second]=periodTotals([[a,b],[c,d]],chartRows());
    if(!first.months||!second.months){
      feedback.textContent='The month filter excludes an entire period. Choose different dates or clear that filter.';
      return;
    }
    const notes=[];
    if(Math.max(a,c)<=Math.min(b,d))notes.push('The periods overlap. Shared months count in both periods.');
    if(first.months!==second.months)notes.push('These periods have different lengths.');
    if(selM.size)notes.push('Included months are limited by the month filter.');
    feedback.textContent=notes.join(' ');
    const row=(label,x,y,digits=0)=>{
      const number=n=>n.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
      const delta=y-x;
      return '<tr><th scope="row">'+label+'</th><td>'+number(x)+'</td><td>'+number(y)+'</td><td>'+(delta>0?'+':'')+number(delta)+'</td></tr>';
    };
    table.querySelector('caption').textContent=sev==='all'?'Reported crashes':'People killed or seriously injured';
    table.tBodies[0].innerHTML=row('Months',first.months,second.months)+row('Observed',first.count,second.count)+row('Annualized',first.annual,second.annual,1);
    table.hidden=false;
  }
  function init(){
    $('ytd-filter').onclick=()=>{toggleMatchedMonths();render();};
    for(const b of $('time-grain').children)b.setAttribute('aria-pressed',b.dataset.period===period);
    for(const b of $('time-grain').children) b.onclick=()=>choosePeriod(b.dataset.period);
  }
  function save(q){
    if(period==='month')q.push('period=month');
    if(!periodBox.open)return;
    if($('project-mode').checked)q.push('project='+monthCode(+$('project-open').value)+','+$('project-length').value);
    else q.push('compare='+periodValues().map(monthCode).join(','));
  }
  return {save,setupPeriods,init,headline,time,travel,heat};
})();
