import {JSDOM} from 'jsdom'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {terms} from './src/terms.js'
import {full,lessonPlan,sections,address} from './src/deck.js'

const read=f=>readFileSync(f,'utf8')
const dom=new JSDOM(read('index.html'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://unit.invalid/'})
const w=dom.window,d=w.document,$=id=>d.getElementById(id)
w.HTMLDialogElement.prototype.showModal ??= function(){this.open=true}
w.Range.prototype.getClientRects=()=>[]
w.Range.prototype.getBoundingClientRect=()=>new w.DOMRect()
w.fetch=async path=>({ok:true,json:async()=>path==='/api/state'?{passed:[]}:
 {text:read('../lessons/01.md'),files:{'query.promql':'up'},outputs:{}}})
try {
 w.eval(read('dist/app.js'))
 await delay(50)
 assert.equal(lessonPlan.length,45)
 assert.equal(new Set(lessonPlan.map(address)).size,45)
 assert.equal(sections.reduce((sum,s)=>sum+s.minutes,0),90)
 $('openDocs').click()
 for(const page of full){
  assert.equal($('slideTitle').textContent,page.title)
  assert.ok(page.question && page.notes && page.answer)
  assert.ok(!d.querySelector('#docPage').textContent.includes('undefined'))
  $('docReveal').click()
  assert.equal($('docAnswer').hidden,false)
  $('docReveal').click()
  if(page.visual.type==='walk'){
   const lines=page.visual.text.split('\n')
   for(let i=1;i<=lines.length;i++){
    const line=d.querySelector('[data-line="'+i+'"]')
    line.click()
    assert.ok(line.classList.contains('marked'),page.title+' line '+i)
   }
  }
  if(page.visual.type==='model'){
   const v=page.visual
   for(const [l,x] of v.left.slice(1).entries())for(const [r,y] of v.right.slice(1).entries()){
    d.querySelector('[data-left="'+l+'"]').click()
    d.querySelector('[data-right="'+r+'"]').click()
    assert.equal($('vValue').textContent,String(v.compute(x,y)[1]))
   }
   $('vReset').click()
   assert.equal($('vValue').textContent,String(v.compute(v.left[1],v.right[1])[1]))
  }
  if(page.visual.type==='experiment'){
   const alarm=page.visual.alarm
   d.querySelector(alarm?'[data-amount="6"]':'[data-amount="120"]').click()
   assert.equal($('vValue').textContent,alarm?'firing':'4')
   $('vReset').click()
   assert.equal($('vValue').textContent,alarm?'pending':'2')
  }
  $('docNext').click()
 }
 $('docClass').click()
 for(const page of lessonPlan){
  assert.equal($('slideTitle').textContent,page.title)
  $('docDeep').click()
  $('docClass').click()
  assert.equal($('slideTitle').textContent,page.title)
  $('docNext').click()
 }
 $('docTerms').click()
 assert.equal(d.querySelectorAll('#termList dt').length,terms.length)
 console.log(full.length+' slides, 45-slide class, navigation, examples and glossary OK')
} finally {w.close()}
