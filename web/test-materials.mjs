import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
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
 assert.equal(slides[4].visual,experiments[i])
 const task=md.split('## Входные данные')[1]
 for(const file of readdirSync('../starters/'+id)){
  const read=root=>readFileSync('../'+root+'/'+id+'/'+file,'utf8').trim()
  assert.ok(task.includes(read('starters')))
  assert.ok(!task.includes(read('solutions')),id+' discloses a solution')
  if(file.endsWith('.json'))for(const root of ['starters','solutions'])JSON.parse(read(root))
 }
}
console.log('Lesson dependencies, starter files, practice, example coverage and timing OK')
