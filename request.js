// The viewport and export worker use the same source orientation for each material.
import mapOptions from './surface-options.json' with { type: 'json' }
export {mapOptions}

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

// Previews and edited exports use the same coating. Raw exports bypass it.
export function mapPath(id,channel,small=false){
 const coat=mapOptions[id]?.paint&&channel!=='albedo'
 return '/maps/'+id+'/'+(small?'small_':'')+(coat?'paint_':'')+channel+(small&&!coat?'.webp':'.png')
}
