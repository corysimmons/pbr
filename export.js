import pkg from './package.json' with {type:'json'}
import {dimensions} from './dimensions.js'
import {asset,mapError,mapPath,channels} from './request.js'
import {decode,encode} from 'fast-png'
import {zipSync,strToU8} from 'fflate'

const clamp=x=>Math.max(0,Math.min(1,x))
const byte=x=>Math.round(255*clamp(x))
const toLin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4
const toSRGB=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055
export async function build({m,s,kind,size},load=asset,license=__PBR_LICENSE__){
 const raw=kind==='original',id=m.id
 const gl=raw||kind==='gl'
 const normalY=gl?1:-1
 const files={'LICENSE.txt':strToU8(license)}
 const rangeMeters=s.depthScale*dimensions(s.shape,m.size,s.tiles).metersPerUnit
 const maps=channels
 const get=async k=>{
    const r=await load(mapPath(id,k,size))
    if(!r.ok)throw mapError(r,k)
    return new Uint8Array(await r.arrayBuffer())
 }
 const inputs=await Promise.all(maps.map(get))
 if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)postMessage({packing:true})
 files['settings.json']=strToU8(JSON.stringify({
   release:'v'+pkg.version,material:m.name,tags:m.tags,source:'https://pbr.corysimmons.com/?m='+id,format:kind,
   resolution:size,normal:gl?'OpenGL +Y':'DirectX -Y',height:'16-bit linear, midpoint 0.5',
   ...(raw?{}:{surface:{tint:s.tint,roughnessOffset:s.rough,metallicOffset:s.metal,normalStrength:s.bump,
   occlusionStrength:s.ao,displacement:s.relief,heightMidpoint:s.base},mapping:{repeat:s.tiles/s.scale,tiles:s.tiles,scale:s.scale,tileWidthMeters:m.size,
    scaledTileWidthMeters:m.size*s.scale,
    uvRepeat:[s.tiles/s.scale*(s.shape==='Sphere'||s.shape==='Cylinder'?2:1),s.tiles/s.scale],
    uvOffset:[(s.tiles-s.tiles/s.scale)*(s.shape==='Sphere'||s.shape==='Cylinder'?1:.5),(s.tiles-s.tiles/s.scale)*.5],
    displacementRangeInPreviewUnits:s.depthScale,previewSphereRadius:1,
    displacementRangeMeters:rangeMeters,editedDisplacementBiasMeters:-.5*rangeMeters},preview:s})
 },null,2))
 files['README.txt']=strToU8([
   m.name+' / PBR surface library','',
   'Use sRGB for base color and linear sampling for all other maps.',
   'Tangent normals use '+(gl?'OpenGL (+Y).':'DirectX (-Y).'),
   kind==='unreal'?'ARM is red ambient occlusion, green roughness and blue metallic. Import as Masks.':'',
   raw?'Original maps. ARM packs ambient occlusion, roughness and metallic in RGB.':
   'Surface changes are baked. Set height midpoint to 0.5. Tile count, mesh, lighting and scale are preview settings in settings.json. Do not apply the surface changes twice.',
   'Procedural PBR library v'+pkg.version+'.',
   'https://pbr.corysimmons.com/?m='+id
 ].filter(Boolean).join('\n'))
 if(raw)maps.forEach((k,i)=>files[id+'_'+k+'.png']=inputs[i])
 else {
   let [c,n,a,h]=inputs.map((v,i)=>{
     const im=decode(v)
     if(im.width!==size||im.height!==size||im.channels!==(i===3?1:3)||im.depth!==(i===3?16:8))throw Error('Unexpected map format')
     return im.data
   })
   const pix=size*size,col=new Uint8Array(3*pix),nor=col.slice(),arm=col.slice(),height=new Uint16Array(pix)
   const tint=[1,3,5].map(pos=>toLin(parseInt(s.tint.slice(pos,pos+2),16)/255))
   for(let p=0;p<pix;p++){
     const j=p*3
     for(let i=0;i<3;i++)col[j+i]=byte(toSRGB(toLin(c[j+i]/255)*tint[i]))
     const x=(n[j]/127.5-1)*s.bump, y=(n[j+1]/127.5-1)*s.bump*normalY,z=Math.max(1e-5,n[j+2]/127.5-1)
     const d=Math.sqrt(x*x+y*y+z*z)
     nor[j]=byte(.5+.5*x/d);nor[j+1]=byte(.5+.5*y/d);nor[j+2]=byte(.5+.5*z/d)
     arm[j]=byte(1+(a[j]/255-1)*s.ao)
     arm[j+1]=byte(a[j+1]/255+s.rough)
     arm[j+2]=byte(a[j+2]/255+s.metal)
     height[p]=Math.round(65535*clamp(.5+(h[p]/65535-s.base)*s.relief))
   }
   const put=(k,data,channels=3,depth=8)=>files[id+'_'+k+'.png']=encode({width:size,height:size,channels,depth,data},{zlib:{level:3}})
   put('BaseColor',col);put(gl?'NormalGL':'NormalDX',nor);put('Height',height,1,16)
   if(kind==='unreal')put('ARM',arm)
   else ['AO','Roughness','Metallic'].forEach((k,i)=>{
     let mask=new Uint8Array(pix)
     for(let j=0;j<pix;j++)mask[j]=arm[3*j+i]
     put(k,mask,1)
   })
 }
 return zipSync(files,{level:0})
}
if(typeof self!=='undefined')self.onmessage=async({data})=>{
 try{const bytes=await build(data);postMessage({bytes},[bytes.buffer])}
 catch(e){postMessage({error:e.message,retryAfter:e.retryAfter})}
}
