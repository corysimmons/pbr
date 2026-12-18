import {chromium} from 'playwright'
import {decode} from 'fast-png'
import assert from 'node:assert/strict'

const url=process.argv[2]||'http://127.0.0.1:5341/'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-quic']})
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1170,height:750}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  // A flat normal map makes the rendered plane easy to locate, independent of lighting.
  await page.goto(url+'?m=cryogen&shape=Plane&channel=normal&bump=0&depthScale=0')
  await page.waitForFunction(()=>document.getElementById('loading').hidden)
  const canvas=page.locator('#viewport')
  const box=await canvas.boundingBox()
  const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2)
  const measure=async()=>{
   const {width,height,channels,data}=decode(await canvas.screenshot())
   let left=width,right=0,top=height,bottom=0
   for(let i=0;i<width*height;i++){
    if(data[i*channels+2]<245||data[i*channels]>145||data[i*channels+1]>145)continue
    left=Math.min(left,i%width);right=Math.max(right,i%width)
    top=Math.min(top,Math.floor(i/width));bottom=Math.max(bottom,Math.floor(i/width))
   }
   assert(right>left&&bottom>top,'missing preview plane')
   return {x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top}
  }
  const start=await measure()
  const client=await page.context().newCDPSession(page)
  const touch=(type,dx,dy,span)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:
   type==='touchEnd'?[]:[{x:x+dx-span,y:y+dy,id:1},{x:x+dx+span,y:y+dy,id:2}]})
  if(mobile){
   await touch('touchStart',0,0,55)
   for(let i=1;i<=6;i++)await touch('touchMove',i*4,-i*6,55)
   await touch('touchEnd')
  }else{
   await page.evaluate(()=>window.addEventListener('contextmenu',e=>window.prevented=e.defaultPrevented,{once:true}))
   await page.mouse.move(x,y)
   await page.mouse.down({button:'right'})
   await page.mouse.move(x+24,y-36,{steps:6})
   await page.mouse.up({button:'right'})
   assert(await page.evaluate(()=>window.prevented),'context menu was not suppressed')
  }
  const moved=await measure()
  console.log({mobile,start,moved})
  assert(moved.x>start.x+7&&moved.y<start.y-10,'pan direction')
  assert(Math.abs(moved.w-start.w)<4&&Math.abs(moved.h-start.h)<4,'pan changed size')
  await page.click('#center')
  const reset=await measure()
  assert(Math.abs(reset.x-start.x)<2&&Math.abs(reset.y-start.y)<2,'reset after pan')
  if(mobile){
   await touch('touchStart',0,0,55)
   await touch('touchMove',0,0,68)
   await touch('touchEnd')
  }else{
   await page.mouse.move(x,y)
   await page.mouse.wheel(0,-350)
  }
  await page.waitForTimeout(250)
  assert((await measure()).w>start.w*1.1,'zoom')
  assert.deepEqual(errors,[])
  console.log(mobile?'Touch':'Mouse','pan, reset and zoom passed')
  await page.close()
 }
}finally{await browser.close()}
