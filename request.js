export const channels=['albedo','normal','arm','height']
export const levels=[1024,2048,4096]

// Retry-After may be a delay in seconds or an HTTP date.
export function retrySeconds(value){
 if(!value)return 0
 if(/^\d+$/.test(value))return Number(value)
 const until=Date.parse(value)
 return Number.isFinite(until)?Math.max(0,Math.ceil((until-Date.now())/1000)):0
}

function wait(ms,signal){
 return new Promise((resolve,reject)=>{
   signal?.throwIfAborted()
   function cancel(){clearTimeout(timer);reject(signal.reason)}
   const timer=setTimeout(()=>{
     signal?.removeEventListener('abort',cancel)
     resolve()
   },ms)
   signal?.addEventListener('abort',cancel,{once:true})
 })
}

// Both the viewport and ZIP exporter back off. Never retry early or keep a
// browser job waiting through a long cooldown. A new selection cancels a wait.
export async function asset(url,signal){
 let waited=0
 for(let attempt=0; ; attempt++){
   signal?.throwIfAborted()
   let res
   try{
     res=await fetch(url,{signal,cache:attempt?'reload':'default'})
   }catch(error){
     if(attempt>=2||signal?.aborted)throw error
   }
   if(res&&(res.ok||attempt>=2||(res.status<500&&res.status!==429&&res.status!==408)))return res
   const seconds=retrySeconds(res?.headers.get('Retry-After'))
   const delay=Math.max(500*2**attempt,seconds*1000)+Math.random()*500
   if(res&&waited+delay>20000)return res
   await res?.body?.cancel()
   await wait(delay,signal)
   waited+=delay
 }
}

export function mapError(res,channel){
 const error=Error('Missing '+channel)
 if(res.status===503||res.status===429)error.retryAfter=retrySeconds(res.headers.get('Retry-After'))
 return error
}

export function mapPath(id,channel,size=2048){
 if(!levels.includes(size)||!channels.includes(channel))throw Error('Invalid map request')
 return '/maps/'+id+'/'+size/1024+'k/'+channel+'.png'
}
export function previewPath(id,channel,size){
 return '/maps/'+id+'/'+(size===512?'small_':'view_')+channel+'.webp'
}
