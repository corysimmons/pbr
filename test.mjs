import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from "playwright"
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--no-sandbox']})
const out=process.env.S || 'qa'; mkdirSync(out,{recursive:true})
const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
page.on('response',r=>{if(!r.ok()&&r.status()>=400)console.log('http',r.url().slice(0,129),r.status())})
page.on('pageerror',e=>console.log('error',e.message.slice(0,480)))
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('cloudflareinsights'))console.log('console',m.text().slice(-850))})
try{
const url=process.argv[2]||'http://127.0.0.1:5341/'
await page.goto(url,{waitUntil:'domcontentloaded'})
await page.waitForFunction(()=>document.querySelector('#loading').hidden,{timeout:18000})
assert.equal(await page.locator('#shapes button').first().getAttribute('id'),'Cube')
assert.equal(await page.getAttribute('#Cube','aria-pressed'),'true')
await page.waitForTimeout(1000)
console.log(await page.title(),await page.locator('.tile').count())
await page.screenshot({path:out+'/site-screen.png'})
if(process.argv[3]) {
 await page.locator('#Plane').click()
 await page.locator('#relief').fill('2.22')
 await page.locator('#tiles').fill('2')
 await page.waitForTimeout(450)
 await page.screenshot({path:out+'/tiles.png'})
 for(let kind of ['unreal','gl','original','dx']){
  await page.locator('#export').click()
  await page.selectOption('#kind',kind)
  if(kind==='dx')await page.locator('#exportSizes [data-size="1024"]').click()
  let wait=page.waitForEvent('download',{timeout:120000})
  await page.locator('#download').click()
  let dl=await wait
  await dl.saveAs(out+'/'+kind+'.zip')
  console.log(dl.suggestedFilename())
 }
 await page.locator('#Cube').click()
 await page.locator('#light').click()
 await page.selectOption('#rig',{index:2})
 await page.locator('#card_oxidant').click()
 await page.waitForFunction(()=>document.querySelector('#loading').hidden)
 await page.waitForTimeout(400)
 await page.screenshot({path:out+'/cube.png'})
 await page.setViewportSize({width:390,height:844})
 await page.locator('#Sphere').click()
 await page.waitForTimeout(500)
 await page.screenshot({path:out+'/mobile.png'})
}
}finally{await browser.close()}
