// Capture the site's actual sphere previews for the Open Graph card.
import {chromium} from 'playwright'
const site=process.argv[2]||'http://127.0.0.1:5341/'
const ids=['flare','cryogen','brake','hammerbronze','oiled','armaturefield','oxidant','refinery']
const records=await (await fetch(site+'maps/index.json')).json()
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1200,height:630}})
 await page.addInitScript(()=>{
   const get=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,options){
     if(type==='webgl2')options={...options,preserveDrawingBuffer:true}
     return get.call(this,type,options)
   }
 })
 await page.route('**/maps/index.json',r=>r.fulfill({json:ids.map(id=>({...records.find(x=>x.id===id),name:id}))}))
 await page.goto(site+'?m=cryogen&shape=Sphere&scale=2.5')
 await page.waitForFunction(()=>document.querySelector('#loading').hidden)
 await page.addStyleTag({content:'#stage{position:fixed;inset:0;width:620px;height:620px} #left,#right{display:none}'})
 await page.evaluate(async ids=>{
   const get=id=>document.getElementById(id)
   const frame=()=>new Promise(done=>requestAnimationFrame(done))
   const images={}
   for(let i=0;i<ids.length;i++){
     if(i)get('next').click()
     const id=get('title').textContent
     const range=get('scale')
     range.value=id==='brake'?3.4:id==='oiled'?1.6:2.7
     range.dispatchEvent(new Event('input'))
     const deadline=performance.now()+20000
     while(!get('loading').hidden){
       if(performance.now()>deadline)throw Error('Failed to load '+id)
       await frame()
     }
     await frame();await frame()
     images[id]=get('viewport').toDataURL()
   }
   document.body.innerHTML='<main style="display:block;position:relative;width:1200px;height:630px;overflow:hidden;background:radial-gradient(ellipse at 83% 34%,#3c4349,#1b2025 54%,#111315 87%);padding:62px 68px"><div style="display:flex;align-items:center;gap:14px;font:750 29px Manrope"><img src="/mark.svg" width="40">Surface library</div><div style="color:#ffb669;font:800 191px/1.1 Manrope;letter-spacing:-12px;margin:30px 0 0 -10px">667</div><div style="font:800 77px/1.1 Manrope;letter-spacing:-4px;margin-left:-4px">PBR materials</div><div style="font:600 32px Manrope;letter-spacing:-.8px;margin-top:32px">Free & open source</div><div style="font:500 21px Plex;color:#ffbd79;margin-top:48px">1K &nbsp; / &nbsp; 2K &nbsp; / &nbsp; 4K</div></main>'
   for(const [i,[x,y]] of [[858,173],[1149,174],[858,466],[1149,467],[858,759],[1149,760],[858,-120],[1149,-119]].entries()){
     if(!images[ids[i]])throw Error('Missing '+ids[i])
     const im=new Image()
     im.src=images[ids[i]]
     im.style.cssText='position:absolute;filter:drop-shadow(0 13px 11px #000a);width:403px;left:'+(x-202)+'px;top:'+(y-202)+'px'
     document.querySelector('main').append(im)
     await im.decode()
   }
   await document.fonts.ready
 },ids)
 await page.screenshot({path:process.env.CARD||'og-image.jpg',quality:94})
}finally{await browser.close()}
