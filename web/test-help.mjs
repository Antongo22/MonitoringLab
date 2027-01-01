import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {inspectVariable,observeRun} from './src/variable-source.js'
import {explainSelection} from './src/editor-lookup.js'
import samples from './src/samples.json' with {type:'json'}
import {syntax} from './src/syntax.js'
import {ranges} from './src/ranges.js'

const read=path=>readFileSync('../'+path,'utf8')
const references=Object.fromEntries(readdirSync('../infra',{withFileTypes:true}).filter(entry=>entry.isFile())
 .map(({name})=>['infra/'+name,{text:read('infra/'+name)}]))
const bash=JSON.parse(read('web/src/lesson-view.js').split('export const bash=')[1].split('export function')[0])
assert.equal(samples.length,15)
assert.equal(bash.length,15)
for(const [i,sample] of samples.entries()){
 const id=String(i+1).padStart(2,'0')
 execFileSync('bash',['-n','-c',bash[i][0]])
 const files=readdirSync('../starters/'+id)
 assert.deepEqual(Object.keys(sample.files).sort(),files.sort())
 for(const file of files)assert.equal(sample.files[file],read('starters/'+id+'/'+file))
 assert.ok(sample.log.includes('Запуск · '+id))
 assert.equal(sample.log.includes('✗'),[7,13].includes(i+1))
 for(const {rows,code} of syntax[id]){
  for(const [key] of rows){
   for(const [a,b] of ranges(code,key))assert.ok(a>=0&&b>a&&b<=code.length)
  }
 }
}
const observations=observeRun(samples[0].log)
function inspect(file,text,name){
 return inspectVariable({files:{[file]:text},references,observations},file,text.indexOf(name))
}
const up=inspect('query.promql','up','up')
assert.equal(up.rows[0].source.file,'infra/prometheus.yml')
assert.ok(up.rows[1].observed)
assert.equal(inspect('query.promql','sum(up)','up').rows.length,1)
assert.equal(inspect('events.logql','{job="portal"}','job').rows[0].source.file,'infra/config.alloy')
assert.equal(inspect('query.promql','campus_requests_total','campus').rows[0].source.file,'infra/portal.py')
assert.ok(explainSelection('query.promql','rate',0,4,'05').example.includes('[1m]'))
assert.deepEqual(ranges('up{job="node"}','{ }'),[[2,3],[13,14]])
assert.ok(observeRun(samples[11].log).some(r=>r.query.includes('| json')))
console.log('15 recordings, Bash syntax, linked examples and source lookup OK')
