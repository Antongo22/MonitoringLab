import {prepare} from './src/preparation.js'
import {guideMarkdown} from './src/guide.js'
// Offline component test. Uses local files with an in-memory data source only.
import {syntax} from './src/syntax.js'
import {JSDOM} from 'jsdom'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'

const read=f=>readFileSync(f,'utf8')
const dom=new JSDOM(read('index.html'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://unit.invalid/'})
const w=dom.window, d=w.document, $=id=>d.getElementById(id)
w.Range.prototype.getClientRects=()=>[]
w.Range.prototype.getBoundingClientRect=()=>new w.DOMRect()
w.scrollTo=()=>{}
w.HTMLDialogElement.prototype.showModal ??= function(){this.open=true}
w.HTMLDialogElement.prototype.close ??= function(){this.open=false}
let passed=[], runs=0
const solutions=[]
function files(root,id){
 const dir='../'+root+'/'+id+'/'
 return Object.fromEntries(readdirSync(dir,{recursive:true}).sort().filter(f=>/\.(json|promql|logql)$/.test(f)).map(f=>[f,read(dir+f)]))
}
w.fetch=async (path,options)=>{
 const req=JSON.parse(options.body),id=req.lesson
 let result
 switch(path){
 case '/api/state':result={hosts:{},passed,completed:passed.length===15?1780000000:null};break
 case '/api/lesson':result={text:read('../lessons/'+id+'.md'),files:files('starters',id),original:files('starters',id),hasSolution:true,revision:'a',outputs:{}};break
 case '/api/solution':solutions.push(id);result=files('solutions',id);break
 case '/api/guide':result={text:read('../GUIDE.md')};break
 case '/api/start':
  runs++
  result={id:'job',action:req.action,lesson:id,output:'ok: [localhost]',code:0}
  if(req.action==='check')passed=[id]
  break
 case '/api/outputs':result={};break
 default:throw Error(path)
 }
 return {ok:true,json:async()=>result}
}
try {
 w.eval(read('dist/app.js'))
 await delay(50)
 assert.equal($('toast').hidden,true,$('toast').textContent)
 assert.equal(d.querySelectorAll('button.lesson').length,15)
 assert.equal($('title').textContent,'Портал на связи?')
 assert.match($('editor').textContent,/up/)
 $('run').click()
 await delay(15)
 assert.match($('output').textContent,/ok: /)
 $('check').click()
 await delay(15)
 assert.equal(runs,2)
 assert.equal($('count').textContent,'1 / 15')
 for(let i=0;i<15;i++){
  d.querySelectorAll('button.lesson')[i].click()
  await delay(10)
  assert.equal($('num').textContent,'Урок '+String(i+1).padStart(2,'0'))
  const lesson=prepare(i+1)
  assert.ok(read('../lessons/'+String(i+1).padStart(2,'0')+'.md').includes(guideMarkdown(lesson)))
  assert.equal($('guideNav').children.length,4)
  assert.equal(d.querySelectorAll('.guide-section').length,4)
  assert.equal(d.querySelectorAll('.guide-section:first-of-type dt').length,3)
  assert.equal(d.querySelector('.guide-transfer').textContent,lesson.transfer)
  assert.ok($('reading').textContent.includes(lesson.check))
  assert.ok($('reading').textContent.includes(lesson.out))
  assert.ok(d.querySelector('.guide-code span'))
  assert.ok(!$('solution').hidden)
  const choices=d.querySelectorAll('[data-guess]')
  assert.equal(choices.length,2)
  assert.notEqual(lesson.choices[0],lesson.choices[1])
  choices[1-lesson.correct].click()
  assert.equal($('guessResult').textContent,'Проверь ещё раз. '+lesson.why)
  choices[lesson.correct].click()
  assert.equal($('guessResult').textContent,'Верно. '+lesson.why)
  assert.equal(solutions.length,i)
  assert.ok(d.querySelector('[data-work]'))
  assert.equal(d.querySelectorAll('.steps li').length,3)
  assert.ok($('docExample')&&$('docMistake')&&$('syntax')&&$('experiment'))
  function checkSyntax(id='syntax'){
   $(id).click()
   assert.ok($('syntaxGuide').open)
   assert.match($('syntaxTitle').textContent,new RegExp('Урок '+String(i+1).padStart(2,'0')))
   $('syntaxGuide').querySelector('.modalHead button').click()
   assert.ok(!$('syntaxGuide').open)
  }
  checkSyntax()
  $('basics').click()
  checkSyntax()
  assert.match($('reading').textContent,/Минимальный пример/)
  const cards=syntax[String(i+1).padStart(2,'0')]
  assert.deepEqual([...$('reading').querySelectorAll('details summary')].map(el=>el.textContent),cards.slice(1).map(c=>c.title))
  assert.ok($('reading').textContent.includes('Где попробовать пример'))
  $('tabs').children[0].click()
  for(const name of Array.from($('fileTabs').children).map(b=>b.title)){
   Array.from($('fileTabs').children).find(b=>b.title===name).click()
   assert.equal($('fileTabs').querySelector('.active').title,name)
  }
  $('tabs').children[1].click()
  assert.ok($('reading').textContent.length>500)
  assert.ok(!$('answer')&&!$('opt-answer'))
  const editor=$('editor').textContent
  const id=String(i+1).padStart(2,'0')
  $('tabs').children[2].click()
  checkSyntax()
  assert.equal(solutions.length,i)
  assert.ok(!$('modal').open&&!$('opt-answer'))
  assert.equal($('answer').textContent,'Показать решение')
  assert.ok($('reading').querySelector('p').textContent.length>30)
  assert.ok(!$('reading').querySelector('pre'))
  $('answer').click()
  await delay(10)
  assert.equal(solutions.length,i+1)
  assert.equal(solutions[i],id)
  assert.ok($('modal').open&&$('demo'))
  checkSyntax('solutionSyntax')
  assert.ok($('modal').open)
  const expected=files('solutions',id)
  assert.ok(d.querySelector('#modalBody .change [data-jump]'))
  for(const button of d.querySelectorAll('[data-solution]')){
   button.click()
   assert.equal(d.querySelector('[data-panel]:not([hidden])').dataset.panel,button.dataset.solution)
  }
  assert.deepEqual(Array.from(d.querySelectorAll('#modalBody h3'),h=>h.textContent),Object.keys(expected))
  assert.deepEqual(Array.from(d.querySelectorAll('#modalBody pre code'),el=>el.textContent),Object.values(expected))
  $('close').click()
  assert.equal($('editor').textContent,editor)
  assert.equal($('count').textContent,'1 / 15')
  assert.equal(runs,2)
  $('tabs').children[0].click()
  $('tabs').children[2].click()
  assert.ok(!$('modal').open&&$('answer'))
  $('tabs').children[0].click()
 }
 $('submit').click()
 await delay(15)
 assert.ok($('missing')&&!d.querySelector('.complete'))
 assert.equal(d.querySelectorAll('.scoreRow.ok').length,1)
 $('close').click()
 passed=Array.from({length:15},(_,i)=>String(i+1).padStart(2,'0'))
 const last=passed.pop()
 $('submit').click()
 await delay(15)
 assert.equal(d.querySelectorAll('.scoreRow.ok').length,14)
 assert.ok(!d.querySelector('.complete')&&!$('studentName'))
 $('close').click()
 passed.push(last)
 $('submit').click()
 await delay(15)
 assert.ok(d.querySelector('.complete'))
 assert.match($('modalBody').textContent,/Курс пройден/)
 assert.equal(d.querySelectorAll('.scoreRow.ok').length,15)
 assert.ok($('studentName')&&$('studentGroup'))
 $('close').click()
 $('openDocs').click()
 $('docClass').click()
 d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'End'}))
 assert.equal(d.querySelectorAll('.v-done').length,15)
 assert.equal($('docPractice').textContent,'Итоги курса')
 $('docPractice').click()
 await delay(15)
 assert.ok($('docs').hidden&&$('modal').open&&d.querySelector('.complete'))
 $('close').click()
 $('guide').click()
 await delay(15)
 assert.equal($('toast').hidden,true,$('toast').textContent)
 assert.ok($('modalBody').textContent.includes('Prometheus'))
 console.log('15 lessons, file tabs, hints, on-demand solutions, console, progress and guide OK')
} finally {w.close()}
