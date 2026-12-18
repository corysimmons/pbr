import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const url=process.argv[2]||'http://127.0.0.1:5341/'
const out=process.env.S||'.'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-quic']})
try{
for(const small of [true,false]){
 const page=await browser.newPage({isMobile:small,hasTouch:small,viewport:small?{width:390,height:844}:{width:1340,height:888}})
 const errs=[]
 page.on('pageerror',e=>errs.push(e.message))
 page.setDefaultTimeout(50000)
 await page.goto(url+'?m=cryogen',{waitUntil:'domcontentloaded'})
 const ready=()=>page.waitForFunction(()=>document.querySelector('#loading').hidden)
 await ready()
 const name=()=>page.textContent('#title')
 const browse=async()=>{if(small)await page.click('#browse')}
 const close=async()=>{if(small)await page.click('#left .close')}
 const press=async s=>small?page.tap(s):page.click(s)
 const next=()=>press('#next')
 const prev=()=>press('#prev')
 assert.equal(await name(),'Cryo Blue')
 await page.screenshot({path:out+'/nav-'+(small?'mobile':'desktop')+'.png'})
 await next();assert.equal(await name(),'Hardened Olive')
 await prev();assert.equal(await name(),'Cryo Blue')
 await prev();assert.equal(await name(),'Zinc Wash')
 await browse()
 await page.waitForFunction(()=>!!document.querySelector('.tile.on')?.textContent.includes('Zinc Wash'))
 await page.fill('#filter','Cryo Blue')
 await close()
 await next()
 assert.equal(await name(),'Cryo Blue')
 assert(await page.isDisabled('#next')&&await page.isDisabled('#prev'))
 await browse()
 await page.fill('#filter','notamatch998')
 await close();assert(await page.isDisabled('#next')&&await page.isDisabled('#prev'))
 await browse()
 await page.fill('#filter','')
 await page.selectOption('#family','wood')
 await close()
 await next()
 let one=await name()
 assert.equal(await page.textContent('#category'),'Wood')
 await next();let two=await name()
 assert.notEqual(one,two)
 await prev();assert.equal(await name(),one)
 await ready()
 if(!small){
   await page.press('#next','ArrowRight')
   assert.equal(await name(),two)
   await page.press('#relief','ArrowLeft')
   assert.equal(await name(),two)
   await page.press('#prev','ArrowLeft')
   assert.equal(await name(),one)
   await page.click('#wide')
   await next();assert.equal(await name(),two)
   await page.click('#wide')
 }else{
   await page.setViewportSize({width:320,height:600})
   await next();assert.equal(await name(),two)
 }
 await ready()
 await browse()
 const active=await page.locator('.tile.on').getAttribute('id')
 assert.equal('card_'+new URL(page.url()).searchParams.get('m'),active)
 assert.deepEqual(errs,[])
 console.log(small?'mobile':'desktop','OK',one,two,await page.locator('.tile').count())
 await page.close()
}
}finally{await browser.close()}
