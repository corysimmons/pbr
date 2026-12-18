// The v2 release uses ZIP_STORED. A range identifies one uncompressed PNG entry.
import ranges from './ranges.json' with {type:'json'}
import {channels,levels} from './request.js'
import manifest from './packs.json' with {type:'json'}
const release=manifest.release
const source='https://github.com/corysimmons/pbr/releases/download/'+release+'/'
const redirects=new Map()
const headers={'User-Agent':'PBR-Surface-Library/2','Accept-Encoding':'identity'}
async function locate(name){
 const previous=redirects.get(name)
 if(previous?.expires>Date.now())return previous.pending
 const pending=(async()=>{
  const res=await fetch(source+name,{redirect:'manual',headers,cache:'no-store'})
  await res.body?.cancel()
  if(![301,302,303,307,308].includes(res.status))throw Error('Release redirect '+res.status)
  const target=new URL(res.headers.get('location'))
  if(target.protocol!=='https:'||target.hostname!=='release-assets.githubusercontent.com')throw Error('Unexpected asset host')
  return target.href
 })()
 redirects.set(name,{pending,expires:Date.now()+240000})
 try{return await pending}catch(error){redirects.delete(name);throw error}
}
async function read(name,start,length){
 const target=await locate(name)
 const end=start+length-1
 const res=await fetch(target,{headers:{...headers,Range:'bytes='+start+'-'+end},redirect:'manual',cache:'no-store'})
 if(res.status!==206||!res.headers.get('Content-Range')?.startsWith('bytes '+start+'-'+end+'/')||Number(res.headers.get('Content-Length'))!==length){
   await res.body?.cancel()
   redirects.delete(name)
   throw Error('Range response '+res.status)
 }
 return res.body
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
  const meta={'Cache-Control':'public, max-age=86400, s-maxage=604800, no-transform','Access-Control-Allow-Origin':'*','Content-Type':'image/png','Content-Length':String(length),'X-Content-Type-Options':'nosniff','ETag':'"'+release+'-'+row[0]+'-'+start+'"'}
  if(req.headers.get('if-none-match')===meta.ETag)return new Response(null,{status:304,headers:{ETag:meta.ETag}})
  if(req.method==='HEAD')return new Response(null,{headers:meta})
  const cached=await caches.default.match(key)
  if(cached)return cached
  try{
    const body=await read(row[0],start,length)
    const response=new Response(body,{headers:meta})
    ctx.waitUntil(caches.default.put(key,response.clone()).catch(()=>{}))
    return response
  }catch(e){
    console.error('Material unavailable',m[1],level,m[3],e.message.slice(0,40))
    return new Response('Texture temporarily unavailable',{status:502,headers:{'Retry-After':'2','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'}})
  }
 }
}
