export const channels=['albedo','normal','arm','height']
export const levels=[1024,2048,4096]

// The same bounded retry policy is used in the viewport and in the download worker.
export async function asset(url, signal) {
 for(let attempt=0; ; attempt++) {
   signal?.throwIfAborted()
   try {
     const res=await fetch(url,{signal,cache:attempt?'reload':'default'})
     if(res.ok || attempt>=3 || (res.status<500 && res.status!==429 && res.status!==408))return res
     await res.body?.cancel()
   } catch(error) {
     if(attempt>=3||signal?.aborted)throw error
   }
   await new Promise(ok=>setTimeout(ok,350*2**attempt))
 }
}

export function mapPath(id,channel,size=2048){
 if(!levels.includes(size)||!channels.includes(channel))throw Error('Invalid map request')
 return '/maps/'+id+'/'+size/1024+'k/'+channel+'.png'
}
export function previewPath(id,channel,size){
 return '/maps/'+id+'/'+(size===512?'small_':'view_')+channel+'.webp'
}
