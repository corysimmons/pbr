import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {unzipSync} from 'fflate'
const url=process.argv[2]||'http://127.0.0.1:5341/'
const out=process.env.S||'qa'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-quic']})
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:1376,height:880},acceptDownloads:true})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
 if(process.env.PBR_FIXTURE){
   await page.route('**/maps/cryogen/**/*.png',route=>route.fulfill({path:process.env.PBR_FIXTURE+new URL(route.request().url()).pathname,contentType:'image/png'}))
 }
 const ready=()=>page.waitForFunction(()=>document.querySelector('#loading')?.hidden,null,{timeout:150000})
 const pressed=id=>page.getAttribute('#'+id+' [aria-pressed=true]','data-size')
 async function test(size,kind,depth){
   const value=String(size)
   await ready()
   assert.equal(await pressed('sizes'),value)
   await page.click('#export')
   assert.equal(await pressed('exportSizes'),value)
   assert.equal(await page.inputValue('#resolution'),value)
   await page.selectOption('#kind',kind)
   if(size===2048)await page.screenshot({path:out+'/export.png'})
   const download=page.waitForEvent('download',{timeout:240000})
   await page.click('#download')
   const file=await download
   assert.equal(file.suggestedFilename(),'cryogen-'+kind+'-'+size+'.zip')
   const files=unzipSync(readFileSync(await file.path()))
   const maps=Object.entries(files).filter(([name])=>name.endsWith('.png'))
   assert.equal(maps.length,['gl','dx'].includes(kind)?6:4)
   assert.equal(JSON.parse(Buffer.from(files['settings.json'])).resolution,size)
   for(const [name,bytes] of maps){
     const view=new DataView(bytes.buffer,bytes.byteOffset)
     assert.equal(view.getUint32(16),size)
     assert.equal(view.getUint32(20),size)
     assert.equal(bytes[24],/height/i.test(name)?depth:8)
   }
   console.log('Verified',file.suggestedFilename(),maps.length,'PNGs')
 }
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await ready()
 await page.screenshot({path:out+'/desktop.png'})
 await test(2048,'unreal',16)
 await page.click('#sizes [data-size="1024"]')
 await test(1024,'gl',16)
 await page.click('#sizes [data-size="4096"]')
 await test(4096,'original',16)
 await page.click('#sizes [data-size="2048"]')
 await page.click('#next');await ready()
 assert.equal(await pressed('sizes'),'2048')
 await page.click('#prev');await ready()
 for(const width of [810,390,320]){
   await page.setViewportSize({width,height:810})
   assert(await page.evaluate(()=>document.querySelector('header').scrollWidth<=innerWidth))
   if(width===390){
     await page.waitForTimeout(500)
     await page.screenshot({path:out+'/phone.png'})
     await page.click('#export')
     await page.click('#exportSizes [data-size="4096"]')
     assert.equal(await page.inputValue('#resolution'),'4096')
     assert.equal(await pressed('exportSizes'),'4096')
     await page.screenshot({path:out+'/phone-export.png',animations:'disabled'})
     await page.click('#save .close')
   }
 }
 assert.deepEqual(errors,[])
 console.log('Passed desktop, mobile and size controls')
}finally{await browser.close()}
