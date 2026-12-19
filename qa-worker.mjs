// Run with node --test qa-worker.mjs. No network calls or Cloudflare credentials.
import test from 'node:test'
import assert from 'node:assert/strict'
import {asset,channels,mapError,retrySeconds} from './request.js'

function cache(){
 const entries=new Map()
 const key=r=>r.url||r
 return {
  async match(r){return entries.get(key(r))?.clone()},
  async put(r,res){entries.set(key(r),res)},
  async delete(r){return entries.delete(key(r))}
 }
}

let isolate=0
async function setup(t){
 const privateCache=cache(),images=cache(),jobs=[]
 const state={links:0,ranges:0,ttl:3600}
 globalThis.caches={default:images,open:async name=>{
   assert.equal(name,'pbr-github')
   return privateCache
 }}
 t.after(()=>{delete globalThis.caches})
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.equal(options.redirect,'manual')
   if(new URL(url).hostname==='github.com'){
     state.links++
     if(state.redirect)return state.redirect()
     const se=new Date(Date.now()+state.ttl*1000).toISOString()
     const location='https://release-assets.githubusercontent.com/test?se='+encodeURIComponent(se)+'&sig=private'
     return new Response(null,{status:302,headers:{location}})
   }
   assert.equal(new URL(url).hostname,'release-assets.githubusercontent.com')
   state.ranges++
   if(state.range)return state.range()
   const [start,end]=options.headers.Range.slice(6).split('-').map(Number)
   return new Response('PNG',{status:206,headers:{
     'Content-Range':'bytes '+start+'-'+end+'/1000000000','Content-Length':String(end-start+1)
   }})
 })
 async function restart(){
   state.worker=(await import('./worker.js?test='+ ++isolate)).default
 }
 await restart()
 state.restart=restart
 state.drain=()=>Promise.all(jobs)
 state.get=(path,init)=>state.worker.fetch(new Request('https://pbr.corysimmons.com'+path,init),
   {ASSETS:{fetch:()=>new Response('static')}},{waitUntil:job=>jobs.push(job)})
 return state
}

const png='/maps/cryogen/2k/albedo.png'
const other='/maps/oiled/4k/height.png'

test('static files, HEAD, 304 and bad requests do not reach GitHub',async t=>{
 const s=await setup(t)
 assert.equal(await (await s.get('/maps/cryogen/view_arm.webp')).text(),'static')
 const head=await s.get(png,{method:'HEAD'})
 assert.equal(head.status,200)
 assert.equal(head.body,null)
 assert.equal((await s.get(png,{headers:{'If-None-Match':head.headers.get('ETag')}})).status,304)
 assert.equal((await s.get('/maps/unknown123/arm.png')).status,404)
 assert.equal((await s.get(png,{method:'POST'})).status,405)
 assert.equal(s.links+s.ranges,0)
})

test('concurrent maps share one lookup, duplicates share one fill, aliases hit the cache',async t=>{
 const s=await setup(t)
 const requests=channels.map(c=>s.get('/maps/cryogen/2k/'+c+'.png'))
 const responses=await Promise.all([...requests,s.get(png+'?x=2'),s.get('/maps/cryogen/albedo.png')])
 await s.drain()
 for(const r of responses){
   assert.equal(r.status,200)
   assert.equal(await r.text(),'PNG')
   assert.match(r.headers.get('Cache-Control'),/s-maxage=2592000/)
   assert.doesNotMatch(JSON.stringify([...r.headers]),/private|githubusercontent/)
 }
 assert.equal(s.links,1)
 assert.equal(s.ranges,4)
 await s.restart()
 assert.equal((await s.get('/maps/cryogen/4k/height.png')).status,200)
 assert.equal(s.links,1)
 assert.equal(s.ranges,5)
})

test('redirect throttling is shared, leaves cached images and known links usable and expires',async t=>{
 const s=await setup(t)
 t.mock.timers.enable({apis:['Date'],now:Date.now()})
 await s.get(png)
 await s.drain()
 s.redirect=()=>new Response('',{status:429,headers:{'Retry-After':'15'}})
 const [a,b]=await Promise.all([s.get(other),s.get(other)])
 for(const res of [a,b]){
   assert.equal(res.status,503)
   assert.equal(res.headers.get('Retry-After'),'15')
   assert.equal(res.headers.get('Cache-Control'),'no-store')
 }
 await s.restart()
 t.mock.timers.tick(3000)
 assert.equal((await s.get(other)).headers.get('Retry-After'),'12')
 assert.equal((await s.get(png)).status,200)
 assert.equal((await s.get('/maps/cryogen/1k/arm.png')).status,200)
 assert.equal(s.links,2)
 assert.equal(s.ranges,2)
 t.mock.timers.tick(12000)
 s.redirect=null
 assert.equal((await s.get(other)).status,200)
 assert.equal(s.links,3)
})

test('range throttling honors HTTP dates and avoids re-fetching the redirect',async t=>{
 const s=await setup(t)
 t.mock.timers.enable({apis:['Date'],now:Math.floor(Date.now()/1000)*1000})
 await s.get(png)
 await s.drain()
 s.range=()=>new Response(null,{status:503,headers:{'Retry-After':new Date(Date.now()+9000).toUTCString()}})
 assert.equal((await s.get(other)).headers.get('Retry-After'),'9')
 await s.restart()
 assert.equal((await s.get(other)).status,503)
 assert.equal((await s.get(png)).status,200)
 assert.equal(s.ranges,2)
 t.mock.timers.tick(9000)
 s.range=null
 assert.equal((await s.get(other)).status,200)
 assert.equal(s.links,2)
})

test('refreshes expired or rejected links, never caches a bad range or follows an unexpected host',async t=>{
 const s=await setup(t)
 t.mock.timers.enable({apis:['Date'],now:Date.now()})
 s.ttl=120
 await s.get(png)
 t.mock.timers.tick(61000)
 s.range=()=>new Response(null,{status:403})
 assert.equal((await s.get('/maps/cryogen/1k/arm.png')).status,502)
 assert.equal(s.links,2)
 await s.restart()
 s.range=()=>new Response('wrong',{status:206})
 assert.equal((await s.get('/maps/cryogen/1k/arm.png')).status,502)
 assert.equal(s.links,3)
 s.range=null
 assert.equal((await s.get('/maps/cryogen/1k/arm.png')).status,200)
 s.redirect=()=>new Response(null,{status:302,headers:{location:'https://example.net/test'}})
 assert.equal((await s.get(other)).status,502)
 assert.equal(s.ranges,4)
})

test('cache outages still allow valid texture downloads',async t=>{
 const s=await setup(t)
 const unavailable=async()=>{throw Error('cache unavailable')}
 caches.open=caches.default.match=caches.default.put=unavailable
 assert.equal((await s.get(png)).status,200)
 await s.drain()
 assert.equal((await s.get(png)).status,200)
 assert.equal(s.links,1)
 assert.equal(s.ranges,2)
})

test('client honors delay, stops on long cooldowns and bounds retries',async t=>{
 const delays=[]
 t.mock.method(globalThis,'setTimeout',(fn,ms)=>{delays.push(ms);queueMicrotask(fn)})
 const mock=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503,headers:{'Retry-After':'3'}}))
 const response=await asset(png)
 assert.equal(response.status,503)
 assert.equal(mock.mock.callCount(),3)
 assert.equal(delays.length,2)
 assert(delays.every(ms=>ms>=3000&&ms<3500))
 mock.mock.mockImplementation(async()=>new Response(null,{status:503,headers:{'Retry-After':'60'}}))
 assert.equal(mapError(await asset(png),'arm').retryAfter,60)
 assert.equal(mock.mock.callCount(),4)
 assert.equal(retrySeconds('invalid'),0)
})

test('switching materials cancels a pending retry',async t=>{
 const controller=new AbortController()
 const mock=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503,headers:{'Retry-After':'10'}}))
 const pending=asset(png,controller.signal)
 await new Promise(resolve=>setImmediate(resolve))
 controller.abort()
 await assert.rejects(pending,{name:'AbortError'})
 assert.equal(mock.mock.callCount(),1)
})

test('a 429 without Retry-After pauses new lookups briefly, even in a fresh isolate',async t=>{
 const s=await setup(t)
 t.mock.timers.enable({apis:['Date'],now:Date.now()})
 s.redirect=()=>new Response(null,{status:429})
 assert.equal((await s.get(png)).headers.get('Retry-After'),'5')
 await s.restart()
 assert.equal((await s.get(other)).status,503)
 assert.equal(s.links,1)
 t.mock.timers.tick(5000)
 s.redirect=null
 assert.equal((await s.get(other)).status,200)
 assert.equal(s.links,2)
})

test('a stalled fill cannot lock out later requests for the same image',async t=>{
 const s=await setup(t)
 const write=caches.default.put
 const stalled=Promise.withResolvers()
 caches.default.put=()=>stalled.promise
 assert.equal((await s.get(png)).status,200)
 caches.default.put=write
 t.mock.method(globalThis,'setTimeout',(fn,ms)=>{assert.equal(ms,15000);queueMicrotask(fn)})
 assert.equal((await s.get(png)).status,200)
 stalled.resolve()
 await s.drain()
 assert.equal((await s.get(png)).status,200)
 assert.equal(s.ranges,2)
})
