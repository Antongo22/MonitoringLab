// Run the built browser UI against a disposable checkout. No personal files or progress.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {mkdtempSync,cpSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {syntax} from './src/syntax.js'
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
 await page.locator('#syntax').click()
 await page.locator('#syntaxGuide[open]').waitFor()
 await capture('syntax')
 await page.keyboard.press('Escape')
 await page.locator('#syntaxGuide[open]').waitFor({state:'hidden'})
 await page.locator('#tabs button').nth(2).click()
 await page.locator('#answer').click()
 await page.locator('#solutionSyntax').click()
 await page.locator('#syntaxGuide .syntax-tabs button').last().click()
 assert.ok(await page.locator('#guideResult').isVisible())
 await page.keyboard.press('Escape')
 assert.ok(await page.locator('#modal[open] #demo').isVisible())
 await page.locator('#close').click()
 await page.locator('#tabs button').first().click()
 await page.locator('#openDocs').click()
 await page.locator('#docPresent').click()
 for(const [mode,pages] of [['full',full],['class',lessonPlan]]){
  if(mode==='class')await page.locator('#docClass').click()
  for(const [i,p] of pages.entries()){
   assert.equal(await page.locator('#slideTitle').textContent(),p.title)
   await page.evaluate(()=>document.fonts.ready)
   const errors=await page.evaluate(cards=>{
    const $=id=>document.getElementById(id)
    const result=new Set()
    const hit=()=>{
     for(const el of document.querySelectorAll('#docScroll,.d-table,.d-code,.v-pane,.d-top,.d-head,.d-foot,.v-line,.v-text,.d-slide,.d-copy')){
      if(el.scrollWidth>el.clientWidth+2)result.add((el.id||el.className)+' wide '+(el.scrollWidth-el.clientWidth))
      if(el.id==='docScroll'&&el.scrollHeight>el.clientHeight+2)result.add('height +'+(el.scrollHeight-el.clientHeight))
     }
    }
    hit()
    const before=location.hash
    $('docSyntax').click()
    const guide=$('syntaxGuide')
    if(!guide.open)result.add('guide missing')
    const buttons=guide.querySelectorAll('nav button')
    if(buttons.length!==cards.length)result.add('guide topic count')
    buttons.forEach((btn,index)=>{
     btn.click()
     if(guide.querySelector('code').textContent!==cards[index].code)result.add('wrong code')
     for(const tab of guide.querySelectorAll('.syntax-tabs button')){
      tab.click()
      if($(tab.getAttribute('aria-controls')).hidden)result.add('guide tab hidden')
      for(const el of guide.querySelectorAll('.syntax-content,pre,.syntax-tabs,nav')){
       if(el.scrollWidth>el.clientWidth+2)result.add('guide too wide')
      }
     }
     if(!$('guideResult').textContent.includes(cards[index].out))result.add('wrong output')
    })
    guide.querySelector('.modalHead button').click()
    if(guide.open||location.hash!==before)result.add('lost position')
    $('docReveal').click()
    for(const tab of document.querySelectorAll('.syntax-slide .syntax-tabs button')){
     tab.click()
     hit()
    }
    document.querySelector('.syntax-slide .syntax-tabs button')?.click()
    hit()
    for(const selector of ['[data-frame]','[data-left]','[data-right]','[data-duration]','[data-amount]']){
     for(const el of document.querySelectorAll(selector)){el.click();hit()}
    }
    $('docReveal').click()
    $('vReset')?.click()
    document.querySelector('[data-frame="0"]')?.click()
    $('docScroll').scrollTop=0
    return [...result]
   },syntax[p.id])
   if(mode==='class'&&i===11){
    await page.locator('#docSyntax').click()
    assert.match(await page.locator('#syntaxGuide code').first().textContent(),/MemTotal/)
    await page.keyboard.press('Escape')
   }
   if(mode==='class'&&i===42){
    await page.locator('#docSyntax').click()
    await capture('syntax-final')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#slideTitle').textContent(),p.title)
   }
   if(errors.length)issues.push([mode,i+1,p.title,errors])
   if(errors.length||[1,5,16,24,28,37,44,55,78,94,105].includes(i+1))await capture(mode+(i+1))
   if(i+1<pages.length)await page.evaluate(()=>document.getElementById('docNext').click())
  }
 }
 console.log('1280×720',full.length,lessonPlan.length,JSON.stringify(issues))
 assert.equal(issues.length,0)
 // Smoke-test the links in the disposable editor and the independent recordings.
 await page.goto('about:blank')
 await page.goto('http://127.0.0.1:18768/#01')
 await page.waitForSelector('#filePath span')
 await page.evaluate(()=>document.fonts.ready)
 await page.click('#filePicker')
 await page.click('[data-file="infra/prometheus.yml"]')
 assert.ok(await page.isDisabled('#reset'))
 assert.equal(await page.locator('.cm-content').getAttribute('contenteditable'),'false')
 await page.click('#backToWork')
 const mark=page.locator('.cm-line').getByText('up',{exact:true}).first()
 await mark.hover()
 await page.click('#variableHelp .var-link',{timeout:5000})
 assert.match(await page.locator('#filePath').innerText(),/prometheus.yml/)
 await page.click('#backToWork')
 await page.locator('.cm-line').getByText('up',{exact:true}).first().dblclick()
 await page.waitForSelector('#editorHelp',{timeout:5000})
 await page.keyboard.press('Escape')
 await page.locator('#tabs button').nth(1).click()
 assert.ok(await page.locator('#jumpTheory option').count()>2)
 await page.click('#lessonSlides')
 await page.click('#docLessons')
 await page.fill('#docPicker input','01')
 await page.keyboard.press('Enter')
 await page.keyboard.press('s')
 await page.hover('#syntaxGuide dt')
 assert.equal(await page.locator('#syntaxGuide mark').first().textContent(),'up')
 await page.keyboard.press('Escape')
 await page.click('#docOutput')
 assert.match(await page.locator('#lessonView').innerText(),/\.\/lab run 1/)
 for(const view of ['files','bash','theory']){
  await page.click('[data-view="'+view+'"]')
  await page.waitForSelector('#lessonView '+(view==='theory'?'.reading h3':'pre'),{timeout:5000})
 }
 await page.keyboard.press('Escape')
 await page.click('#docClose')
 assert.deepEqual(issues,[])
 console.log('Read-only files, hover, selection, search, syntax, files, Bash and theory OK')
} finally {
 await browser?.close()
 server.kill()
 rmSync(root,{recursive:true,force:true})
}
