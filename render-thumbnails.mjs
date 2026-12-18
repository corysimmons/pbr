// Run after building and starting the preview server. Drive the real app so
// the material maps, lighting, camera, normals and defaults stay in sync.
import {chromium} from 'playwright'
import {mkdirSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const site='http://127.0.0.1:5341/'
const output=process.env.THUMBNAIL_DIR||'maps'
const requested=new Set(process.argv.slice(2))
const catalog=await (await fetch(site+'maps/index.json')).json()
const selected=catalog.filter(m=>!requested.size||requested.has(m.id))
if(!selected.length||requested.size&&selected.length!==requested.size)throw Error('Unknown material ID or empty catalog')
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL,args:['--enable-gpu','--enable-unsafe-swiftshader','--disk-cache-size=12000000']})
try{
 // Start a fresh page periodically to release decoded maps during bulk renders.
 for(let start=0;start<selected.length;start+=100){
  const batch=selected.slice(start,start+100)
  const page=await browser.newPage({viewport:{width:1280,height:840},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL/i.test(m.text()))errors.push(m.text())})
  // Keep the last WebGL frame accessible after the browser composites it.
  // This affects only the headless capture, never the interactive renderer.
  await page.addInitScript(()=>{
   const get=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,options){
    if(this.id==='viewport'&&type==='webgl2')options={...options,preserveDrawingBuffer:true}
    return get.call(this,type,options)
   }
  })
  await page.route('**/maps/index.json',r=>r.fulfill({json:batch}))
  await page.goto(site+'?preset=1&m='+batch[0].id,{waitUntil:'domcontentloaded'})
  await page.addStyleTag({content:'#stage{position:fixed;inset:0;width:768px;height:768px} #left,#right{display:none}'})
  const seen=new Set()
  for(let i=0;i<batch.length;i++){
   const {id,src}=await page.evaluate(async advance=>{
    const get=id=>document.getElementById(id)
    if(advance)get('next').click()
    const frame=()=>new Promise(done=>requestAnimationFrame(done))
    const deadline=performance.now()+45000
    while(!get('loading').hidden){
     if(performance.now()>deadline||/failed|could not|unavailable/i.test(get('loading').textContent))throw Error(get('loading').textContent)
     await frame()
    }
    await frame()
    get('center').click()
    await frame()
    await frame()
    const canvas=get('viewport')
    if(canvas.width!==768||canvas.height!==768||get('Cube').getAttribute('aria-pressed')!=='true'||get('channel').value!=='render')throw Error('Unexpected preview state')
    const gl=canvas.getContext('webgl2')
    const pixel=new Uint8Array(4)
    gl.readPixels(384,384,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    if(pixel[3]!==255)throw Error('Missing cube for '+location.search)
    const tile=document.createElement('canvas')
    tile.width=tile.height=256
    const ctx=tile.getContext('2d',{alpha:false})
    // Center the projected cube bounds, which sit a little below and
    // left of the orbit target. Keep the studio gradient aligned with it.
    const size=256/.77, left=128-.486*size, top=128-.542*size
    const x=left+.46*size,y=top+.36*size
    const bg=ctx.createRadialGradient(x,y,0,x,y,Math.hypot(.54,.64)*.97*size)
    bg.addColorStop(0,get('back').value)
    bg.addColorStop(1,'#121416')
    ctx.fillStyle=bg
    ctx.fillRect(0,0,256,256)
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(canvas,left,top,size,size)
    return {id:new URL(location.href).searchParams.get('m'),src:tile.toDataURL('image/webp',.9)}
   },i>0)
   assert(!errors.length,errors.join('\n'))
   assert(!seen.has(id)&&batch.some(m=>m.id===id),'Unexpected selection '+id)
   seen.add(id)
   assert(src.startsWith('data:image/webp;base64,'))
   const buf=Buffer.from(src.split(',')[1],'base64')
   assert(buf.length>1000,'Empty preview for '+id)
   const dir=join(output,id)
   mkdirSync(dir,{recursive:true})
   const file=join(dir,'tile.webp')
   writeFileSync(file+'.tmp',buf)
   renameSync(file+'.tmp',file)
   if(i%25===0||i===batch.length-1)console.log(start+i+1,'/',selected.length,id)
  }
  await page.close()
 }
}finally{await browser.close()}
