import {installHelp} from './help.js'
import {dimensions} from './dimensions.js'
import {asset,mapError,mapPath,previewPath} from './request.js'
import {createStage} from './stage.js'
const $=id=>document.getElementById(id)
const ico={
 person:'M9 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 1 0 0 5M4 15v-3q0-3 3-3h4q3 0 3 3v3M7 13v9m4-9v9M20 2v20M17 2h5M17 22h5',
 prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
 link:'M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-2 2M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l2-2',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',search:'M17 17l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
 reset:'M4 4v6h6M4 10a8.4 8.4 0 1 1 1 7',
 focus:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 wide:'M3 9V3h6m6 0h6v6m0 6v6h-6M3 15v6h6',spin:'M9 9H4V4M4 9C7-1 22 2 21 13M15 15h5v5m0-5C17 25 2 22 3 11',
 Sphere:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12c1 4 17 4 18 0M12 3c-6 2-6 16 0 18 6-2 6-16 0-18',
 Cube:'M12 2 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
 Cylinder:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 1 0 16 0V6',
 Torus:'M22 12a10 7.5 0 1 1-20 0 10 7.5 0 1 1 20 0M16 11a4 2.5 0 1 0-8 0 4 2.5 0 1 0 8 0',
 Plane:'M3 3h18v18H3zM3 12h18M12 3v18'}
function icon(key){return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+ico[key]+'"/></svg>'}
for(let b of document.querySelectorAll('[data-i]'))b.innerHTML=icon(b.dataset.i)
let timer
function toast(msg){$('toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',3700)}
const shapes=['Cube','Sphere','Cylinder','Torus','Plane']
const fields=[
 ['finish','rough','Roughness',-1,1,.01,0],['finish','metal','Metallic',-1,1,.01,0],['finish','ao','Occlusion',0,1,.01,1],
 ['depth','relief','Height strength',0,4,.01,1],['depth','base','Midpoint',0,1,.01,.5],['depth','depthScale','Mesh depth',0,.75,.005,.075],['depth','bump','Normal strength',0,4,.01,1],
 ['mapping','scale','Material scale',.1,5,.05,1],['mapping','tiles','Tiling',1,8,1,1],
 ['lights','azimuth','Rotation',-180,180,1,-42],['lights','elevation','Elevation',-85,85,1,40],
 ['lights','power','Key light',0,10,.05,2.8],['lights','env','Environment light',0,3,.01,1],
 ['lights','ev','Exposure',-3,3,.01,0]]
const defaults={shape:shapes[0],hdri:'',sky:false,tint:'#ffffff',back:'#383e46',channel:'render',spin:false,rig:0}
for(const [area,id,name,lo,hi,step,val] of fields){
  defaults[id]=val
  $(area).insertAdjacentHTML('beforeend','<div class="control"><div><label for="'+id+'">'+name+'</label><output id="v_'+id+'" for="'+id+'"></output></div><input type="range" min="'+lo+'" max="'+hi+'" step="'+step+'" id="'+id+'" aria-label="'+name+'"></div>')
  $(id).oninput=()=>{s[id]=Number($(id).value);refresh()}
  $(id).ondblclick=()=>{s[id]=current?.defaults[id]??val;refresh()}
}
$('depthScale').insertAdjacentHTML('afterend','<div class="depthHint" id="depthHint">Sets the full height range in the preview only.</div>')
$('depthScale').setAttribute('aria-describedby','depthHint')
installHelp()
for(let shape of shapes){
 const b=document.createElement('button')
 b.className='icon';b.innerHTML=icon(shape);b.id=shape;b.title=shape;b.setAttribute('aria-label',shape)
 b.onclick=()=>{s.shape=shape;refresh()}
 $('shapes').append(b)
}
const hdrs={"studio_small_09":"Photo studio","industrial_sunset_02":"Factory yard","abandoned_factory_canteen_01":"Abandoned factory","kloofendal_48d_partly_cloudy_puresky":"Open sky","venice_sunset":"Canal sunset","moonlit_golf":"Moonlight","empty_workshop":"Machine shop","brown_photostudio_02":"Warm studio"}
for(const [name,lbl] of Object.entries(hdrs))$('hdri').add(new Option(lbl,name))
const q=new URLSearchParams(location.search)
const sizes=[1024,2048,4096]
let resolution=sizes.includes(+q.get('size'))?+q.get('size'):2048
const sizeLabel=n=>n/1024+'K'
let s={...defaults},current,seq=0,stage,request,compare=q.get('person')==='1'
// Keep edits only for the lifetime of this page. A shared URL seeds the
// same per-material memory as a slider edit, including after a round trip.
const surfaces=new Map()
const common=['shape','spin','channel','hdri','sky']
let view={}
function remember(){
 if(!current)return
 const surface={}
 for(const key of Object.keys(defaults)){
  if(common.includes(key))view[key]=s[key]
  else surface[key]=s[key]
 }
 surfaces.set(current.id,surface)
}
function restore(m,initial=false,reset=false){
 const shared=initial&&q.get('m')===m.id&&(q.has('preset')||[...q.keys()].some(k=>k!=='m'&&Object.hasOwn(defaults,k)))
 const materialDefaults={...defaults,...m.defaults}
 const o=shared?Object.fromEntries(q.entries()):{...view,...(reset?{}:surfaces.get(m.id))}
 s={...materialDefaults}
 for(let [,id,,lo,hi,step] of fields)if(Object.hasOwn(o,id)&&Number.isFinite(+o[id]))s[id]=+Math.min(hi,Math.max(lo,Math.round(+o[id]/step)*step)).toFixed(4)
 for(let k of ['tint','back'])if(/^#[0-9a-f]{6}$/i.test(o[k]))s[k]=o[k]
 if(shapes.includes(o.shape))s.shape=o.shape
 if([...$('channel').options].some(x=>x.value===o.channel))s.channel=o.channel
 if(/^[0-3]$/.test(o.rig))s.rig=Number(o.rig)
 if(Object.hasOwn(hdrs,o.hdri))s.hdri=o.hdri
 for(let k of ['spin','sky'])s[k]=String(o[k])==='true'
 if(reset){s.hdri='';s.sky=false}
 if(shared||reset)remember()
}
try{stage=createStage($('viewport'))}catch(err){console.error(err);toast('3D needs WebGL 2. Texture downloads still work.')}
function refresh(save=true){
 if(save&&current){
  remember()
  if(location.search.includes('&'))history.replaceState(null,'','?m='+current.id+(resolution===2048?'':'&size='+resolution))
 }
 $('person').setAttribute('aria-pressed',compare)
 $('person').classList.toggle('on',compare)
 $('hdri').value=s.hdri;$('sky').checked=s.sky;$('sky').disabled=!s.hdri
 $('hdrcredit').hidden=!s.hdri;$('hdrcredit').href='https://polyhaven.com/a/'+s.hdri
 for(let [,id,,lo,hi,step] of fields){
   $(id).value=s[id]
   $(id).style.setProperty('--value',(s[id]-lo)*100/(hi-lo)+'%')
   $('v_'+id).textContent=(s[id]>0&&['rough','metal','ev'].includes(id)?'+':'')+s[id].toFixed(step===1?0:id==='depthScale'?3:2)+(['azimuth','elevation'].includes(id)?'°':['tiles','scale','relief','bump'].includes(id)?'×':'')
 }
 for(let k of ['tint','back','channel'])$(k).value=s[k]
 $('rig').selectedIndex=s.rig
 $('hex').textContent=s.tint.toUpperCase()
 $('stage').style.setProperty('--back',s.back)
 for(let k of [...shapes,'spin']){
    const on=k==='spin'?s.spin:k===s.shape
    $(k).classList.toggle('on',on);$(k).setAttribute('aria-pressed',on)
 }
 const size=dimensions(s.shape,current?.size??1,s.tiles)
 const mm=s.depthScale*size.metersPerUnit*1000
 $('v_depthScale').textContent='≈ '+mm.toFixed(1)+' mm'
 $('depthScale').setAttribute('aria-valuetext',$('v_depthScale').textContent)
 $('bias').textContent='Source bias ≈ '+(-s.base*s.relief*mm).toFixed(1)+' mm before clipping. The edited map already includes the midpoint adjustment. Use 0.50 as its neutral value.'
 stage?.update(s,size,compare,current?.id)
}
const link=()=>{
 const u=new URL(location.origin+location.pathname)
 u.searchParams.set('m',current.id)
 u.searchParams.set('preset','1')
 if(compare)u.searchParams.set('person','1')
 if(resolution!==2048)u.searchParams.set('size',resolution)
 for(let k of Object.keys(defaults))if(s[k]!== (current.defaults[k]??defaults[k]))u.searchParams.set(k,s[k])
 return u.href
}
$('share').onclick=async()=>{if(!current)return
 history.replaceState(null,'',link())
 try{await navigator.clipboard.writeText(link());toast('Link copied with your settings')}catch{prompt('Share this material',link())}
}
for(let k of ['tint','back','channel'])$(k).oninput=()=>{s[k]=$(k).value;refresh()}
$('rig').onchange=()=>{s.rig=Number($('rig').selectedIndex);s.azimuth=[-42,40,-62,84][s.rig];s.elevation=[40,62,15,8][s.rig];refresh()}
$('hdri').onchange=()=>{s.hdri=$('hdri').value;if(!s.hdri)s.sky=false;refresh()}
$('sky').onchange=()=>{s.sky=$('sky').checked;refresh()}
$('reset').onclick=()=>{if(!current)return;restore(current,false,true);history.replaceState(null,'','?m='+current.id);refresh(false);toast(current.name+' defaults restored')}
$('spin').onclick=()=>{s.spin=!s.spin;refresh()}
$('person').onclick=()=>{
 if(!current)return
 compare=!compare
 refresh(false)
}
$('center').onclick=()=>stage?.center()
$('wide').onclick=()=>{if(!document.body.classList.toggle('full'))revealSelection()}
for(let k of ['edit','light'])$(k).onclick=()=>{
 $('surface').hidden=k!=='edit';$('lighting').hidden=k!=='light';$('params').scrollTop=0
 for(let p of ['edit','light'])$(p).classList.toggle('on',p===k)
}
let drag
$('viewport').addEventListener('pointerdown',e=>{
 closeDrawers()
 if(!e.shiftKey||!stage)return
 e.stopImmediatePropagation();$('viewport').setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,s.azimuth,s.elevation]
},true)
$('viewport').addEventListener('pointermove',e=>{
 if(!drag)return
 s.azimuth=((Math.round(drag[2]+(e.clientX-drag[0])*.55)+1980)%360)-180
 s.elevation=Math.max(-85,Math.min(85,Math.round(drag[3]-(e.clientY-drag[1])*.32)));refresh()
})
$('viewport').addEventListener('lostpointercapture',()=>drag=null)
function closeDrawers(){for(let k of ['left','right'])$(k).classList.remove('visible')}
for(let [id,pane] of [['browse','left'],['tweak','right']])$(id).onclick=()=>{
 const active=$(pane).classList.contains('visible');closeDrawers();$(pane).classList.toggle('visible',!active)
 if(pane==='left'&&!active)revealSelection()
}
for(let b of document.querySelectorAll('.close'))b.onclick=()=>{b.closest('dialog')?.close();closeDrawers()}
document.onkeydown=e=>{if(e.key==='Escape'){closeDrawers();document.body.classList.remove('full');revealSelection()}}
$('about').onclick=()=>$('info').showModal()
const label=k=>k==='sci-fi'?'Sci-fi':k.charAt(0).toUpperCase()+k.slice(1)
const viewport=$('library')
let subset=[],redraw=0,pendingReveal=false
// Use the same filtered order as the virtual grid, including when its drawer is closed.
function updateNavigation(){
 const disabled=!subset.length||(subset.length===1&&subset[0]===current)
 $('prev').disabled=$('next').disabled=disabled
}
function stepMaterial(delta){
 if($('next').disabled)return
 const i=subset.indexOf(current)
 const target=i<0?(delta>0?0:subset.length-1):(i+delta+subset.length)%subset.length
 select(subset[target])
}
$('prev').onclick=()=>stepMaterial(-1)
$('next').onclick=()=>stepMaterial(1)
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.isComposing)return
 if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
 if(e.target.closest('input,select,textarea,[contenteditable],#library')||document.querySelector('dialog[open]'))return
 if($('left').classList.contains('visible')||$('right').classList.contains('visible'))return
 e.preventDefault()
 stepMaterial(e.key==='ArrowLeft'?-1:1)
})
const cells=new Map()
const grid=document.createElement('div')
grid.className='grid'
viewport.append(grid)
function gridBox(){
 const w=viewport.clientWidth-10
 const cols=w>=535?4:w>=295?3:2
 const gap=12
 const width=(w-(cols-1)*gap)/cols
 return {cols,gap,width,stride:Math.ceil(width)+43}
}
function paintTiles(){
 redraw=0
 if(!viewport.clientWidth)return
 const {cols,gap,width,stride}=gridBox()
 grid.style.height=Math.ceil(subset.length/cols)*stride+'px'
 const lo=Math.max(0,Math.floor(viewport.scrollTop/stride)-1)*cols
 const hi=Math.min(subset.length,(Math.ceil((viewport.scrollTop+viewport.clientHeight)/stride)+1)*cols)
 const wanted=new Set(subset.slice(lo,hi).map(m=>m.id))
 for(let [key,b] of cells)if(!wanted.has(key)){b.remove();cells.delete(key)}
 for(let i=lo;i<hi;i++){
   const m=subset[i]
   let b=cells.get(m.id)
   if(!b){
     b=document.createElement('button')
     b.id='card_'+m.id;b.className='tile';b.title=m.name+' · '+m.tags.join(', ');b.onclick=()=>select(m)
     const image=document.createElement('img')
     image.alt='';image.loading='lazy';image.decoding='async'
     image.src='/maps/'+m.id+'/tile.webp'
     image.addEventListener('error',()=>{if(b.isConnected)setTimeout(()=>{image.src='/maps/'+m.id+'/tile.webp?retry=1'},700)},{once:true})
     const name=document.createElement('span');name.textContent=m.name
     b.append(image,name);cells.set(m.id,b);grid.append(b)
   }
   b.setAttribute('aria-pressed',String(current?.id===m.id))
   b.classList.toggle('on',current?.id===m.id)
   b.style.width=width+'px'
   b.style.transform='translate('+(i%cols*(width+gap))+'px,'+Math.floor(i/cols)*stride+'px)'
   b.tabIndex=current?.id===m.id||i===lo?0:-1
   b.dataset.index=i
 }
}
function scheduleTiles(){if(!redraw)redraw=requestAnimationFrame(paintTiles)}
function reveal(i,focus=false){
 if(i<0||i>=subset.length||!viewport.clientWidth)return
 const {stride,cols}=gridBox()
 // Opening the mobile drawer can be the grid's first measurable layout.
 grid.style.height=Math.ceil(subset.length/cols)*stride+'px'
 const top=Math.floor(i/cols)*stride
 if(top<viewport.scrollTop||top+stride>viewport.scrollTop+viewport.clientHeight)viewport.scrollTop=Math.max(0,top-stride)
 paintTiles()
 if(focus)cells.get(subset[i].id)?.focus({preventScroll:true})
}
viewport.addEventListener('scroll',scheduleTiles,{passive:true})
function revealSelection(){
 pendingReveal=!viewport.clientWidth
 if(!pendingReveal)reveal(subset.indexOf(current))
}
new ResizeObserver(()=>{
 if(pendingReveal&&viewport.clientWidth)revealSelection()
 scheduleTiles()
}).observe(viewport)
viewport.onkeydown=e=>{
 if(!e.target.matches('.tile'))return
 const n=+e.target.dataset.index,{cols}=gridBox()
 const jumps={ArrowLeft:n-1,ArrowRight:n+1,ArrowUp:n-cols,ArrowDown:n+cols,Home:0,End:subset.length-1}
 if(e.key in jumps){e.preventDefault();reveal(jumps[e.key],true)}
}
function terms(value){
 return value.toLowerCase().replace(/sci[ -]?fi/g,'scifi').replace(/[^a-z0-9]+/g,' ').trim().split(/ +/).filter(Boolean)
}
const aliases={grey:'gray',flaked:'peeling',flaking:'peeling',hex:'hexagonal',grating:'grille',weave:'woven',riveted:'rivets',wooden:'wood',boards:'planks',plank:'planks',rusty:'rust',rusted:'rust',grungy:'grunge',
 aluminium:'aluminum',weathered:'worn',rocks:'rock',futuristic:'scifi',fabrics:'fabric',metals:'metal',plastics:'polymer',plastic:'polymer'}
function chips(id,tags){
 $(id).replaceChildren(...tags.map(tag=>{
   const b=document.createElement('button')
   b.textContent=label(tag);b.dataset.tag=tag;b.setAttribute('aria-pressed',String($('tag').value===tag))
   b.onclick=()=>{
     $('tag').value=id==='popular'&&$('tag').value===tag?'':tag
     $('filter').value=$('family').value=''
     showTiles()
     if(id==='tags'){
       closeDrawers()
       if($('browse').offsetWidth)$('browse').click()
       $('tag').focus()
     }
   }
   return b
 }))
}
function showTiles(){
 const search=terms($('filter').value).map(k=>aliases[k]??k),filter=$('family').value,tag=$('tag').value
 for(const b of document.querySelectorAll('[data-tag]'))b.setAttribute('aria-pressed',String(b.dataset.tag===tag))
 subset=list.filter(m=>(!filter||m.kind===filter)&&(!tag||m.tags.includes(tag))&&search.every(k=>m.search.some(word=>word.startsWith(k))))
 $('empty').hidden=subset.length>0;$('count').textContent=subset.length
 viewport.scrollTop=0
 updateNavigation()
 paintTiles()
}
function markSize(group,size){
 for(const el of group.children)el.setAttribute('aria-pressed',+el.dataset.size===size)
}
for(const el of $('sizes').children){
 const size=+el.dataset.size
 el.onclick=()=>{
   if(!current||resolution===size)return
   resolution=size
   select(current,true)
 }
 const option=el.cloneNode(true)
 option.innerHTML='<b>'+sizeLabel(size)+'</b><small>'+size+' × '+size+'</small>'
 option.onclick=()=>{$('resolution').value=size;format()}
 $('exportSizes').append(option)
}
async function select(m,resizing=false){
 let index=++seq
 request?.abort();request=new AbortController()
 const initial=!current
 current=m
 if(!resizing)restore(m,initial)
 const size=resolution
 markSize($('sizes'),size)
 refresh(false)
 $('title').textContent=$('short').textContent=m.name
 $('category').textContent=label(m.kind)
 chips('tags',m.tags)
 $('spec').innerHTML='<span>'+size+' px</span><span>'+m.size.toFixed(2)+' m</span><span>16-bit height</span>'
 if(!initial||new URLSearchParams(location.search).has('m'))document.title=m.name+' · Free '+label(m.kind)+' PBR Material'
 updateNavigation()
 revealSelection()
 $('loading').textContent='Loading '+m.name+'…';$('loading').hidden=false
 $('export').disabled=false
 if(!initial)history.replaceState(null,'',resizing?link():'?m='+m.id+(size===2048?'':'&size='+size))
 closeDrawers()
 try{
   if(!stage){$('loading').textContent='WebGL 2 unavailable. Open Export to download maps.';return}
   const signal=request.signal
   async function show(level){
     const bits=[]
     let disposed=false
     try{
       await Promise.all(['albedo','normal','arm','height'].map(async (channel,i)=>{
         const path=level===512||level===2048?previewPath(m.id,channel,level):mapPath(m.id,channel,level)
         const r=await asset(path,signal)
         if(!r.ok)throw mapError(r,channel)
         const bit=await createImageBitmap(await r.blob(),{imageOrientation:'flipY',colorSpaceConversion:'none',premultiplyAlpha:'none'})
         if(disposed||signal.aborted||bit.width!==level||bit.height!==level){bit.close();throw Error('Invalid texture size')}
         bits[i]=bit
       }))
       if(index!==seq)return
       stage.install(bits)
       bits.length=0
       refresh(false)
     }finally{disposed=true;bits.forEach(bit=>bit.close())}
   }
   $('loading').classList.remove('progress')
   if(!resizing)await show(512).catch(()=>{})
   if(index!==seq)return
   $('loading').classList.add('progress')
   $('loading').textContent='Loading '+sizeLabel(size)+'…'
   await show(size)
   if(index===seq)$('loading').hidden=true
 }catch(error){
   if(index===seq){$('loading').classList.remove('progress');$('loading').textContent=error.retryAfter?busyMessage(error.retryAfter):'Could not load maps. Select the material again to retry.';console.error(error)}
 }
}
function busyMessage(seconds){
 return 'Texture downloads are busy. Try again in '+seconds+(seconds===1?' second.':' seconds.')
}
function format(){
 let type=$('kind').value,raw=type==='original'
 const size=+$('resolution').value
 markSize($('exportSizes'),size)
 $('what').textContent=current.name
 $('sourceSize').textContent=current.inputMB[sizes.indexOf(size)]+' MB of source maps · '+sizeLabel(size)
 $('includes').textContent=raw?'Unedited base color, OpenGL normal, packed ARM and 16-bit height. All four maps are lossless PNGs.':
 'Base color, '+(type==='gl'?'OpenGL':'DirectX')+' normal, 16-bit height and '+(type==='unreal'?'packed occlusion, roughness and metallic (ARM)':'separate occlusion, roughness and metallic maps')+'. Surface edits are baked into PNGs. Scale, tiling and preview settings are saved in settings.json.'
}
$('kind').onchange=$('resolution').onchange=format
$('export').onclick=()=>{
 $('resolution').value=resolution
 format();$('save').showModal()
}
$('download').onclick=()=>{
 const btn=$('download'), kind=$('kind').value,size=Number($('resolution').value),m=current
 btn.disabled=true;btn.textContent='Loading '+sizeLabel(size)+' maps…'
 $('kind').disabled=true
 for(const el of $('exportSizes').children)el.disabled=true
 const job=new Worker('/export.js',{type:'module'})
 function finish(msg){
   job.terminate()
   btn.disabled=$('kind').disabled=false
   for(const el of $('exportSizes').children)el.disabled=false
   btn.textContent='Download ZIP'
   $('save').onclose=null
   if(msg)toast(msg)
 }
 $('save').onclose=()=>finish()
 job.onerror=e=>{finish();$('sourceSize').textContent='Export failed. Retry or choose a smaller size.';console.error(e)}
 job.onmessage=({data})=>{
   if(data.packing){btn.textContent='Packing '+sizeLabel(size)+' maps…';return}
   if(data.error){finish();$('sourceSize').textContent=data.retryAfter?busyMessage(data.retryAfter):'Export failed. Retry or choose a smaller size.';return}
   const a=document.createElement('a')
   a.download=m.id+'-'+kind+'-'+size+'.zip'
   a.href=URL.createObjectURL(new Blob([data.bytes],{type:'application/zip'}))
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   $('save').close();finish('Export ready')
 }
 job.postMessage({m,s,kind,size})
}
let list=[]
async function init(){
 const r=await asset('/maps/index.json')
 if(!r.ok)throw Error('Catalog not found')
 list=await r.json()
 for(const m of list){
   m.tags??=[m.kind]
   m.search=terms([m.name,m.kind,m.id,...m.tags].join(' ')).map(k=>aliases[k]??k)
 }
 const tags=[...new Set(list.flatMap(m=>m.tags))].sort()
 for(const k of tags)$('tag').add(new Option(label(k),k))
 chips('popular',['wood','metal','sci-fi','grunge'].filter(t=>tags.includes(t)))
 const pins=['cryogen','ironclad','oxidant','armaturefield','refinery','isotope','patchbay','surplus','hydraulic','scrub','comb','servicebay','hull','basin','grip','flare','tundra','oiled','sulfur','oilskin','bulkhead','strata']
 function rank(m){let i=pins.indexOf(m.id);return i<0?100:i}
 list.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name))
 for(let k of [...new Set(list.map(m=>m.kind))].sort())$('family').add(new Option(label(k),k))
 $('library').insertAdjacentHTML('beforeend','<p id="empty" style="grid-column:1/-1">No matching materials.</p>')
 $('filter').oninput=$('family').onchange=$('tag').onchange=showTiles
 showTiles()
 await select(list.find(m=>m.id===q.get('m'))||list[0])
}
init().catch(e=>{console.error(e);$('loading').textContent='Unable to open the library. Reload to retry.'})
