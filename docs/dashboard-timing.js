// Local diagnostics for this page load. Never retain event targets, URLs or input values.
const DashboardTiming=(()=>{
  'use strict';
  const get=id=>document.getElementById(id);
  const display=(id,value)=>{get(id).textContent=Math.round(value).toLocaleString(document.documentElement.lang==='es'?'es-US':'en-US')+' ms';};
  let slowest=0;
  function update(ms){
    if(ms>slowest){slowest=ms;display('timing-action',ms);}
  }
  function observe(){
    try{
      if(!globalThis.PerformanceObserver?.supportedEntryTypes?.includes('event'))return false;
      const observer=new PerformanceObserver(list=>{
        for(const e of list.getEntries())if(e.interactionId)update(e.duration);
      });
      observer.observe({type:'event',buffered:true,durationThreshold:16});
      return true;
    }catch{return false;}
  }
  function ready(){
    display('timing-ready',performance.now());
    if(observe())return;
    get('timing-estimate').hidden=false;
    let scheduled=false;
    const start=()=>{
      if(scheduled||document.hidden)return;
      const t=performance.now();
      scheduled=true;
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        scheduled=false;
        if(!document.hidden)update(performance.now()-t);
      }));
    };
    for(const event of ['click','keydown'])document.addEventListener(event,start,{capture:true,passive:true});
  }
  return {ready};
})();
