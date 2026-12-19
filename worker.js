// The v2 release uses ZIP_STORED. A range identifies one uncompressed PNG entry.
import ranges from './ranges.json' with {type:'json'}
import {channels,levels,retrySeconds} from './request.js'
import manifest from './packs.json' with {type:'json'}
const release=manifest.release
const source='https://github.com/corysimmons/pbr/releases/download/'+release+'/'
const headers={'User-Agent':'PBR-Surface-Library/2','Accept-Encoding':'identity'}

// Only manifest pack names and the two upstream hosts become metadata keys.
// Store signed URLs separately from the public PNG cache, never in responses.
const local=new Map(),lookups=new Map(),fills=new Map()
const github='github.com',assets='release-assets.githubusercontent.com'
class Throttled extends Error{
 constructor(until){super('Upstream busy');this.until=until}
}
function validTarget(href){
 const target=new URL(href)
 if(target.origin!=='https://'+assets||target.username||target.password)throw Error('Unexpected asset host')
 return target
}
function metadata(origin,cache){
 const key=name=>origin+'/.pbr/'+release+'/'+name
 return {
   async get(name){
     let entry=local.get(name)
     if(entry?.expires>Date.now())return entry
     if(!cache)return
     try{
       entry=await (await cache.match(key(name)))?.json()
       if(entry?.expires>Date.now()){
         local.set(name,entry)
         return entry
       }
     }catch{} // The edge cache is an optimization, not a dependency.
   },
   async set(name,entry){
     const ttl=Math.floor((entry.expires-Date.now())/1000)
     if(ttl<1)return
     local.set(name,entry)
     if(cache)await cache.put(key(name),Response.json(entry,{
       headers:{'Cache-Control':'public, max-age='+ttl}
     })).catch(()=>{})
   },
   async forget(name,href){
     if(local.get(name)?.href!==href)return
     local.delete(name)
     if(cache)await cache.delete(key(name)).catch(()=>{})
   }
 }
}

async function checkLimit(store,host){
 const pause=await store.get(host)
 if(pause)throw new Throttled(pause.expires)
}
async function checkResponse(store,host,res){
 const seconds=retrySeconds(res.headers.get('Retry-After'))
 if(res.status!==429&&!(seconds&&(res.status===403||res.status===503)))return
 await res.body?.cancel()
 const expires=Date.now()+(seconds||5)*1000
 await store.set(host,{expires})
 throw new Throttled(expires)
}
async function resolvePack(store,name){
 const entry=await store.get(name)
 if(entry)return validTarget(entry.href).href
 // Throttling redirects must not interrupt packs with a working signed URL.
 await checkLimit(store,github)
 const res=await fetch(source+name,{redirect:'manual',headers,cache:'no-store'})
 await checkResponse(store,github,res)
 await res.body?.cancel()
 if(![301,302,303,307,308].includes(res.status))throw Error('Release redirect '+res.status)
 const target=validTarget(res.headers.get('location'))
 const until=Date.parse(target.searchParams.get('se'))
 const now=Date.now()
 // Leave a safety margin on GitHub's signed expiry. Keep the short fallback
 // for unrecognized URL formats and cap reuse at 30 minutes.
 const expires=Number.isFinite(until)?Math.min(until-60000,now+1800000):now+240000
 await store.set(name,{href:target.href,expires})
 return target.href
}
// A leader can disappear if its client disconnects. A follower only waits
// for a bounded time before using its own single normal fetch.
async function join(pending){
 let timer
 try{
   return await Promise.race([pending,new Promise(resolve=>{
     timer=setTimeout(()=>resolve(null),15000)
   })])
 }finally{clearTimeout(timer)}
}
async function locate(store,name){
 // A material requests four channels in parallel. Share only a string,
 // never a response body or another request's I/O handles.
 const pending=lookups.get(name)
 if(pending){
   const link=await join(pending)
   if(link)return link
 }
 const next=resolvePack(store,name)
 lookups.set(name,next)
 try{return await next}
 finally{if(lookups.get(name)===next)lookups.delete(name)}
}
async function read(origin,name,start,length){
 const cache=await caches.open('pbr-github').catch(()=>null)
 const store=metadata(origin,cache)
 await checkLimit(store,assets)
 const target=await locate(store,name)
 const end=start+length-1
 const res=await fetch(target,{headers:{...headers,Range:'bytes='+start+'-'+end},redirect:'manual',cache:'no-store'})
 await checkResponse(store,assets,res)
 if(res.status!==206||!res.headers.get('Content-Range')?.startsWith('bytes '+start+'-'+end+'/')||Number(res.headers.get('Content-Length'))!==length){
   await res.body?.cancel()
   // A rejected/expired URL needs refreshing. Transient failures do not.
   if([401,403,404,410,618].includes(res.status))await store.forget(name,target)
   throw Error('Range response '+res.status)
 }
 return res.body
}

function unavailable(until){
 const delay=until?Math.max(1,Math.ceil((until-Date.now())/1000)):2
 return new Response('Texture temporarily unavailable',{
   status:until?503:502,
   headers:{'Retry-After':String(delay),'Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Retry-After'}
 })
}

export default {
 async fetch(req,env,ctx){
  const url=new URL(req.url)
  const m=/^\/maps\/([a-z0-9]+)\/(?:(1|2|4)k\/)?(albedo|normal|arm|height)\.png$/.exec(url.pathname)
  if(!m)return env.ASSETS.fetch(req)
  if(!Object.hasOwn(ranges,m[1]))return new Response('Unknown material',{status:404})
  if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
  const level=Number(m[2]||2)
  const offset=1+2*(levels.indexOf(level*1024)*channels.length+channels.indexOf(m[3]))
  const row=ranges[m[1]],start=row[offset],length=row[offset+1]
  const key=new Request(url.origin+'/maps/'+m[1]+'/'+level+'k/'+m[3]+'.png?release='+release)
  const meta={'Cache-Control':'public, max-age=86400, s-maxage=2592000, no-transform','Access-Control-Allow-Origin':'*','Content-Type':'image/png','Content-Length':String(length),'X-Content-Type-Options':'nosniff','ETag':'"'+release+'-'+row[0]+'-'+start+'"'}
  if(req.headers.get('if-none-match')===meta.ETag)return new Response(null,{status:304,headers:{ETag:meta.ETag}})
  if(req.method==='HEAD')return new Response(null,{headers:meta})
  const cached=await caches.default.match(key).catch(()=>null)
  if(cached)return cached

  // One in-flight fill per PNG per isolate. Followers read their own stream
  // from the edge after the write, avoiding extra downloads of large 4K maps.
  const filling=fills.get(key.url)
  if(filling){
    const result=await join(filling)
    if(result?.failed)return unavailable(result.until)
    const hit=await caches.default.match(key).catch(()=>null)
    if(hit)return hit
  }
  const {promise,resolve}=Promise.withResolvers()
  fills.set(key.url,promise)
  function done(result){
    if(fills.get(key.url)===promise)fills.delete(key.url)
    resolve(result)
  }
  try{
    const body=await read(url.origin,row[0],start,length)
    const response=new Response(body,{headers:meta})
    ctx.waitUntil(caches.default.put(key,response.clone()).catch(()=>{}).finally(()=>done({})))
    return response
  }catch(error){
    const until=error instanceof Throttled?error.until:0
    done({failed:true,until})
    return unavailable(until)
  }
 }
}
