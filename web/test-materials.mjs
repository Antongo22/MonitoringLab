import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {syntax} from './src/syntax.js'
import {topics} from './src/topics.js'
import {practice} from './src/course.js'
import {experiments} from './src/experiments.js'
import {full,lessonPlan,address} from './src/deck.js'
for(const list of [practice,topics,experiments])assert.equal(list.length,15)
assert.equal(new Set(full.map(address)).size,full.length)
for(const [i,l] of lessonPlan.entries())assert.equal(l.minute,i*2)
for(const [i,t] of topics.entries()){
 const id=String(i+1).padStart(2,'0')
 const md=readFileSync('../lessons/'+id+'.md','utf8')
 for(const text of ['## Теория','### Минимальный пример','## Входные данные','## Что нужно сделать','## Ожидаемый результат','### Самопроверка','## Подсказка',...t.quiz,...t.lines.flat(),...practice[i].steps])
  assert.ok(md.includes(text),id+' '+text)
 assert.ok(md.indexOf('## Теория')<md.indexOf('## Что нужно сделать'))
 const slides=full.filter(p=>p.id===id)
 assert.deepEqual(slides.map(p=>p.key),[1,2,3,4,6,5,7])
 assert.equal(slides[2].visual.example,syntax[id][0])
 for(const {title,lang,rows,code,input,out,ask,answer} of syntax[id]){
  assert.ok(rows.length>=3)
  for(const part of [title,code,input,out,ask,answer,...rows.flat()])assert.ok(part&&md.includes(part),id+' '+part)
  if(lang==='json')JSON.parse(code)
 }
 assert.equal(slides[4].visual,experiments[i])
 const task=md.split('## Входные данные')[1]
 for(const file of readdirSync('../starters/'+id)){
  const read=root=>readFileSync('../'+root+'/'+id+'/'+file,'utf8').trim()
  assert.ok(task.includes(read('starters')))
  for(const {code,lang} of syntax[id]){
   const normalize=text=>file.endsWith('.json')?JSON.stringify(JSON.parse(text)):text.trim()
   if(file.endsWith('.'+lang))
    assert.notEqual(normalize(code),normalize(read('solutions')),id+' syntax discloses a solution')
  }
  assert.ok(!task.includes(read('solutions')),id+' discloses a solution')
  if(file.endsWith('.json'))for(const root of ['starters','solutions'])JSON.parse(read(root))
 }
}
console.log('Lesson dependencies, starter files, practice, example coverage and timing OK')
