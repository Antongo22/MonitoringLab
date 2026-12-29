// Run the built browser UI against a disposable checkout. No personal files or progress.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {mkdtempSync,cpSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {full,lessonPlan} from './src/deck.js'
const root=mkdtempSync(join(tmpdir(),'monitoring-screen-'))
for(const folder of ['web/index.html','web/dist','tools','lessons','starters','solutions','GUIDE.md'])
 cpSync('../'+folder,join(root,folder),{recursive:true})
cpSync('../starters',join(root,'work'),{recursive:true})
const server=spawn('python3',['tools/webapp.py','--port','18768'],{cwd:root,stdio:['ignore','pipe','inherit']})
let browser
try {
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server unavailable')})])
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome'})
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 const issues=[]
 page.on('pageerror',err=>issues.push(err.message))
 const capture=async name=>{
  if(process.env.CAPTURES)await page.screenshot({path:join(process.env.CAPTURES,name+'.png')})
 }
 await page.goto('http://127.0.0.1:18768/')
 await page.locator('#basics').waitFor()
 await page.evaluate(()=>document.fonts.ready)
 await capture('editor')
 await page.locator('#openDocs').click()
 await page.locator('#docPresent').click()
 for(const [mode,pages] of [['full',full],['class',lessonPlan]]){
  if(mode==='class')await page.locator('#docClass').click()
  for(const [i,p] of pages.entries()){
   assert.equal(await page.locator('#slideTitle').textContent(),p.title)
   await page.evaluate(()=>document.fonts.ready)
   const errors=await page.evaluate(()=>{
    const $=id=>document.getElementById(id)
    const result=new Set()
    const hit=()=>{
     for(const el of document.querySelectorAll('#docScroll,.d-table,.d-code,.v-pane,.d-top,.d-head,.d-foot,.v-line,.v-text,.d-slide,.d-copy')){
      if(el.scrollWidth>el.clientWidth+2)result.add((el.id||el.className)+' wide '+(el.scrollWidth-el.clientWidth))
      if(el.id==='docScroll'&&el.scrollHeight>el.clientHeight+2)result.add('height +'+(el.scrollHeight-el.clientHeight))
     }
    }
    hit()
    $('docReveal').click()
    hit()
    for(const selector of ['[data-frame]','[data-left]','[data-right]','[data-duration]','[data-amount]']){
     for(const el of document.querySelectorAll(selector)){el.click();hit()}
    }
    $('docReveal').click()
    $('vReset')?.click()
    document.querySelector('[data-frame="0"]')?.click()
    $('docScroll').scrollTop=0
    return [...result]
   })
   if(errors.length)issues.push([mode,i+1,p.title,errors])
   if(errors.length||[1,5,16,24,28,37,44,55,78,94,105].includes(i+1))await capture(mode+(i+1))
   if(i+1<pages.length)await page.evaluate(()=>document.getElementById('docNext').click())
  }
 }
 console.log('1280×720',full.length,lessonPlan.length,JSON.stringify(issues))
 assert.equal(issues.length,0)
} finally {
 await browser?.close()
 server.kill()
 rmSync(root,{recursive:true,force:true})
}
