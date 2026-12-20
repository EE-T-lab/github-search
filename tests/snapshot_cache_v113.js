'use strict';
const assert=require('node:assert/strict');
const Cache=require('../snapshot-cache.js');
async function main(){
 const store=new Map(),calls=[];
 const cacheStorage={open:async()=>({put:async(k,v)=>store.set(k,v),match:async k=>store.get(k)?.clone()})};
 const url='https://example.test/data/live_feed_snapshot.json';
 const valid=async response=>(await response.json()).revision==='good';
 const first=await Cache.readWithFallback(url,{cacheStorage,wait:async()=>{},fetcher:async(u,o)=>{calls.push(o);return new Response(JSON.stringify({revision:'good'}),{status:200})},validate:valid});
 assert.equal(first.source,'network');
 assert.equal((await first.response.json()).revision,'good');
 const second=await Cache.readWithFallback(url,{cacheStorage,wait:async()=>{},fetcher:async()=>{throw new Error('ERR_ABORTED')},validate:valid});
 assert.equal(second.source,'cache');
 assert.equal((await second.response.json()).revision,'good');
 assert.equal(calls.length,1);
 let attempts=0;
 const noCache={open:async()=>({match:async()=>null,put:async()=>{}})};
 await assert.rejects(()=>Cache.readWithFallback(url,{cacheStorage:noCache,wait:async()=>{},fetcher:async()=>{attempts++;throw new Error('offline')}}));
 assert.equal(attempts,2,'one bounded retry is attempted before failure');
 const bad=await Cache.readWithFallback(url,{cacheStorage,wait:async()=>{},fetcher:async()=>new Response(JSON.stringify({revision:'bad'})),validate:valid});
 assert.equal(bad.source,'cache','invalid network payload must not replace the last valid snapshot');
 assert.equal((await bad.response.json()).revision,'good');
 console.log('PASS snapshot cache: successful response persisted; transient failure retries once then falls back; invalid response cannot replace last valid snapshot.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
