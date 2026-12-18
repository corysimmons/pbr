// Derive Cryo Blue's raised paint from its blue coating. The original Tatami
// files remain separate, including on builds that hard-link the original maps.
import {readFileSync,writeFileSync} from 'node:fs'
import {decode,encode} from 'fast-png'

const clamp=v=>Math.max(0,Math.min(1,v))
function smooth(a,b,x){
 const t=clamp((x-a)/(b-a))
 return t*t*(3-2*t)
}

export function buildPaint(){
 const read=k=>decode(readFileSync('maps/cryogen/'+k+'.png'))
 const {width:n,data:albedo}=read('albedo')
 const height=read('height').data,normal=read('normal').data,arm=read('arm').data
 const count=n*n,mask=new Float32Array(count),lip=new Float32Array(count)
 const at=(x,y)=>((y+n)%n)*n+(x+n)%n
 for(let i=0;i<count;i++){
  const k=3*i
  mask[i]=smooth(21,54,albedo[k+2]-albedo[k])*smooth(9,26,albedo[k+1]-albedo[k])
 }
 // Periodic separable filter. Compare a narrow and a broad footprint to
 // isolate the inside of the chipped edges and the recess just outside them.
 function blur(radius){
  const pass=new Float32Array(count),out=new Float32Array(count)
  for(let i=-radius;i<=radius;i++){
   const w=(radius+1-Math.abs(i))/(radius+1)**2
   for(let y=0;y<n;y++)for(let x=0;x<n;x++)pass[y*n+x]+=w*mask[at(x+i,y)]
  }
  for(let i=-radius;i<=radius;i++){
   const w=(radius+1-Math.abs(i))/(radius+1)**2
   for(let y=0;y<n;y++)for(let x=0;x<n;x++)out[y*n+x]+=w*pass[at(x,y+i)]
  }
  return out
 }
 const fine=blur(1),wide=blur(14)
 for(let i=0;i<count;i++){
  const raised=fine[i]*(1-wide[i]),gap=(1-fine[i])*wide[i]
  // Keep tiny flecks close to the metal. A wider island can curl farther.
  lip[i]=.32*raised*smooth(.015,.23,wide[i])-.09*gap
  const k=3*i
  const oxide=smooth(5,32,albedo[k]-albedo[k+2])
  // Leave the enamel and oxide diffuse. Give the exposed steel a softer,
  // mottled reflection, and the remaining paint a smoother finish.
  arm[k+2]=Math.round(255*(1-fine[i])*(1-oxide)*(.26+.22*smooth(70,148,albedo[k])))
  arm[k+1]=Math.round(Math.max(0,Math.min(255,arm[k+1]-27*fine[i]+10*oxide)))
  height[i]=Math.round(65535*clamp(height[i]/65535+lip[i]))
  arm[3*i]=Math.round(arm[3*i]*(1-.65*gap))
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=3*(y*n+x)
  // Match the +Y tangent convention of the source normals.
  const dx=lip[at(x+1,y)]-lip[at(x-1,y)],dy=lip[at(x,y+1)]-lip[at(x,y-1)]
  if(!dx&&!dy)continue
  const a=normal[i]/127.5-1-2.6*dx,b=normal[i+1]/127.5-1+2.6*dy,c=normal[i+2]/127.5-1
  const f=127.5/Math.hypot(a,b,c)
  normal[i]=Math.round(127.5+a*f);normal[i+1]=Math.round(127.5+b*f);normal[i+2]=Math.round(127.5+c*f)
 }
 for(const [key,data] of Object.entries({height,normal,arm})){
  const channels=key==='height'?1:3
  function save(name,size,pixels,depth){
   writeFileSync('public/maps/cryogen/'+name+'.png',encode({width:size,height:size,data:pixels,channels,depth}))
  }
  save('paint_'+key,n,data,key==='height'?16:8)
  const small=new Uint8Array(count*channels/4)
  for(let y=0;y<n/2;y++)for(let x=0;x<n/2;x++)for(let k=0;k<channels;k++){
   const i=(2*y*n+2*x)*channels+k,j=i+n*channels
   small[(y*n/2+x)*channels+k]=Math.round((data[i]+data[i+channels]+data[j]+data[j+channels])/(channels===1?1028:4))
  }
  save('small_paint_'+key,n/2,small,8)
 }
}
