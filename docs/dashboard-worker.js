// Decode numeric crash columns off the UI thread. The browser transfers their
// backing buffers, avoiding a structured clone of hundreds of thousands of rows.
function expandColumns(packed){
  const deltas=new Set(['lat','lon','day','seg']);
  for(const [key,values] of Object.entries(packed.cols)){
    if(!Array.isArray(values)||values.length!==packed.n)throw Error('Invalid crash column');
    const delta=deltas.has(key),out=new Int32Array(values.length);
    let n=0,exact=true;
    for(let i=0;i<values.length;i++){
      const x=values[i];
      if(typeof x!=='number'){exact=false;break;}
      n=delta?n+x:x;
      out[i]=n;
      if(out[i]!==n){exact=false;break;}
    }
    if(exact)packed.cols[key]=out;
    else if(delta)throw Error('Cannot expand integer deltas');
    // Leave any fractional or nullable column intact for the regular decoder.
  }
  packed.expanded=true;
  return packed;
}
if(typeof self!=='undefined')self.onmessage=({data})=>{
  try{
    const result=expandColumns(JSON.parse(new TextDecoder().decode(data)));
    const transfers=Object.values(result.cols).filter(ArrayBuffer.isView).map(c=>c.buffer);
    self.postMessage(result,transfers);
  }catch(error){self.postMessage({error:error.name});}
};
