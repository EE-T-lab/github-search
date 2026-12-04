(function(root){'use strict';
 const CACHE_NAME='discovery-radar-live-snapshot-v1';
 async function readWithFallback(url,options={}){
  const fetcher=options.fetcher||((...args)=>root.fetch(...args));
  const storage=options.cacheStorage===undefined?root.caches:options.cacheStorage;
  const wait=options.wait||((ms)=>new Promise(resolve=>setTimeout(resolve,ms)));
  const validate=typeof options.validate==='function'?options.validate:null;
  let lastError=null;
  for(let attempt=0;attempt<2;attempt++){
   try{
    const extra=typeof options.requestOptions==='function'?options.requestOptions(attempt):(options.requestOptions||{});
    const response=await fetcher(url,{...extra,cache:'no-store',redirect:'error'});
    if(!response||!response.ok)throw new Error('快照 HTTP '+(response?.status||'未知'));
    if(validate&&!await validate(response.clone()))throw new Error('快照来源或格式无法验证');
    if(storage?.open){try{const cache=await storage.open(CACHE_NAME);await cache.put(url,response.clone());}catch{}}
    return {response,source:'network',retried:attempt>0};
   }catch(error){lastError=error;if(attempt===0)await wait(options.retryDelayMs??350);}
  }
  if(storage?.open){
   try{
    const cache=await storage.open(CACHE_NAME),response=await cache.match(url);
    if(response&&(!validate||await validate(response.clone())))return {response,source:'cache',networkError:String(lastError?.message||lastError||'')};
   }catch{}
  }
  throw lastError||new Error('云端快照不可用');
 }
 const api={readWithFallback,CACHE_NAME};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarSnapshotCache=api;
})(typeof window==='undefined'?globalThis:window);
