// Run against the local preview to regenerate the inspector's tiny illustrations.
// The production app loads a single WebP only when a help button is opened.
import {chromium} from 'playwright'
import {build} from 'esbuild'
import {mkdirSync,writeFileSync} from 'node:fs'

const samples={
 relief:['grip',{shape:'Plane',scale:3.5,channel:'height',depthScale:0},.2,1],
 tint:['icecap',{},'#ffffff','#6fbcff'],
 rough:['refinery',{metal:.25},-.27,.34],
 metal:['refinery',{rough:-.12},0,1],
 ao:['chalklattice',{shape:'Plane',scale:1.55,metal:-1,power:.1,env:1.4},0,1],
 bump:['grip',{shape:'Plane',scale:3.5,azimuth:-72,power:5,depthScale:0,env:.38,ev:.4},0,2.6],
 scale:['grip',{shape:'Plane',power:4.5,env:1.2,ev:.45,azimuth:-62},1.6,4],
 tiles:['cryogen',{shape:'Plane'},1,3],
 azimuth:['icecap',{env:.18,power:2.6,elevation:20},-65,65],
 elevation:['icecap',{env:.18,power:2.6,azimuth:-55},5,78],
 power:['oiled',{env:.44},0,5],
 env:['oiled',{power:1.55},.08,1.85],
 ev:['basin',{},-1,1.1],
 back:['cryogen',{},'#222832','#d1a476'],
 rig:['icecap',{env:.34},0,2],
 hdri:['icecap',{rough:-.23,metal:.85,power:.25,env:1.2},'studio_small_09','venice_sunset'],
 sky:['refinery',{hdri:'venice_sunset',env:1.1},false,true]
}
const bundle=await build({
 stdin:{contents:"export {createStage} from './stage.js';export {dimensions} from './dimensions.js';export {previewPath} from './request.js'",resolveDir:process.cwd()},
 bundle:true,write:false,format:'iife',globalName:'Preview'
})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 mkdirSync('help',{recursive:true})
 const page=await browser.newPage({viewport:{width:960,height:600}})
 page.on('pageerror',error=>console.error(error.message))
 await page.route('**/sample.html',r=>r.fulfill({contentType:'text/html',body:'<canvas width="240" height="160" style="width:240px;height:160px"></canvas><div id="figure"></div><div id="scaleLabel"></div><div id="hdprogress"></div>'}))
 await page.goto((process.env.SITE || 'http://127.0.0.1:5341/')+'sample.html')
 await page.addScriptTag({content:bundle.outputFiles[0].text})
 await page.evaluate(()=>{
   const canvas=document.querySelector('canvas')
   // Keep the frame available while the panorama is being processed.
   const context=canvas.getContext.bind(canvas)
   canvas.getContext=(kind,options)=>context(kind,{...options,preserveDrawingBuffer:true})
   window.stage=Preview.createStage(canvas)
 })
 for(const [key,values] of Object.entries(samples)){
  if(process.argv.length>2&&!process.argv.slice(2).includes(key))continue
  const uri=await page.evaluate(async ([key,[id,overrides,low,high]])=>{
   const canvas=document.querySelector('canvas')
   const pair=document.createElement('canvas')
   pair.width=480;pair.height=160
   const ctx=pair.getContext('2d')
   const config={shape:'Sphere',sky:false,hdri:'',back:'#393f48',rig:0,channel:'render',spin:false,
    rough:0,metal:0,ao:1,bump:1,depthScale:.024,relief:1,base:.5,tiles:1,scale:1,tint:'#ffffff',
    power:2.45,env:.72,ev:0,azimuth:-48,elevation:32,...overrides}
   const bits=await Promise.all(['albedo','normal','arm','height'].map(async channel=>{
    const r=await fetch(Preview.previewPath(id,channel,2048))
    if(!r.ok)throw Error(r.url)
    return createImageBitmap(await r.blob(),{imageOrientation:'flipY',colorSpaceConversion:'none',premultiplyAlpha:'none'})
   }))
   stage.install(bits)
   for(const [i,value] of [low,high].entries()){
    config[key]=value
    if(key==='rig'&&value===2)Object.assign(config,{azimuth:-62,elevation:15})
    stage.update(config,Preview.dimensions(config.shape,1,config.tiles),false,id)
    stage.controls.object.position.setLength(config.shape==='Sphere'?3.95:2.1)
    stage.controls.update()
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    while(document.getElementById('hdprogress').textContent){
     if(document.getElementById('hdprogress').textContent.includes('Could not'))throw Error('Missing HDRI')
     await frame()
    }
    await frame()
    stage.update(config,Preview.dimensions(config.shape,1,config.tiles),false,id)
    await frame()
    await frame()
    const x=i*240
    const bg=ctx.createRadialGradient(x+110,67,8,x+110,67,200)
    bg.addColorStop(0,config.back);bg.addColorStop(1,'#101214')
    ctx.fillStyle=bg;ctx.fillRect(x,0,240,160)
    ctx.drawImage(canvas,x,0,240,160)
   }
   return pair.toDataURL('image/webp',.92)
  },[key,values])
  const buffer=Buffer.from(uri.split(',')[1],'base64')
  writeFileSync('help/'+key+'.webp',buffer)
  console.log(key,buffer.length)
 }
}finally{await browser.close()}
