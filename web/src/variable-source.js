export const displayValue=v=>String(v??'')
export function observeRun(output){
 // Keep the text of the actual result, including aggregation and empty selections.
 const rows=[]
 let query
 for(const line of output.split('\n')){
  const m=line.match(/^▶ (?:\d+|Loki) · (.*)/)
  if(m)query=m[1]
  else if(line.startsWith('▶'))query=null
  else if(query&&/^ +\S/.test(line))rows.push({query,value:line.trim()})
 }
 return rows
}
export function inspectVariable({files,references,observations},file,pos,side=1){
 const read=path=>files[path]??references[path]?.text
 const text=read(file)
 if(!text)return
 const token=Array.from(text.matchAll(/[a-z_]\w*/gi)).find(m=>pos>=m.index&&pos<m.index+m[0].length+(side<0))
 if(!token)return
 const [name]=token,from=token.index,to=from+name.length
 const current=text.slice(0,from).split('\n').length
 const line=text.split('\n')[current-1]
 const log=file.endsWith('.logql')||file.endsWith('.alloy')
 const config='infra/prometheus.yml',source='infra/sources.yml',portal='infra/portal.py',alloy='infra/config.alloy'
 function card(host,path,match,kind,value){
  const lines=read(path)?.split('\n')
  if(!lines)return
  const i=typeof match==='number'?match-1:lines.findIndex(l=>l.includes(match))
  if(i<0)return
  const rows=[{host,value:value??lines[i].trim(),source:{file:path,line:i+1,kind}}]
  const expr=line.match(/"expr"\s*:\s*"((?:\\.|[^"\\])*)"/)?.[1].replaceAll('\\"','"')
  const hits=observations?.filter(r=>r.query===(expr||line.trim()))
  for(const hit of hits?.slice(0,3)||[])rows.push({host:'Результат запроса',value:hit.value,source:{kind:hit.query},observed:true})
  return {name,from,to,rows,note:hits?.length>3?'Показаны первые три строки. Остальные — в терминале.':''}
 }
 if(log&&['job','env','portal','node','__path__','lab','forward_to','loki'].includes(name)){
  return card('Alloy',alloy,name==='forward_to'?'forward_to':name==='loki'?'url =':'__path__','Фактические настройки потока. Сравни со своим фильтром.')
 }
 if(['status','path','reason','request_id','level','campus_memory_bytes','campus_requests_total','container'].includes(name)){
  const event=log||file.endsWith('diagnosis.json')||['reason','request_id','level'].includes(name)
  const match=event?(name==='level'?'level=':name==='request_id'?'request_id=':'event ='):['container','campus_memory_bytes'].includes(name)?'campus_memory_bytes{':'campus_requests_total{'
  return card('Портал',portal,match,event?'Поле JSON-события':'Метрика и её метки в /metrics')
 }
 if(name==='role'||name==='targets'||name==='labels'&&file.endsWith('targets.json')){
  const path=file.endsWith('targets.json')?file:'targets.json'
  return card('Цель',path,'"'+name+'"','Значение в описании целей')||card('Prometheus',config,'targets-*','Чтение дополнительных целей')
 }
 if(name==='up')return card('Prometheus',config,'scrape_configs','Результат последнего опроса каждой цели','1 — успешный опрос, 0 — ошибка')
 if(['job','practice','portal','node','instance'].includes(name)||name.startsWith('node_')){
  const group=name.startsWith('node_')?'node':['node','practice','portal'].includes(name)?name:line.match(/job\s*=\s*\\?"(node|practice|portal)/)?.[1]
  return card('Prometheus',config,group?'job_name: '+group:'scrape_configs',group==='node'?'Опрос Node Exporter':'Группы целей. По умолчанию instance — адрес цели.')
 }
 if(['prom','prometheus','loki','proxy','access','url'].includes(name)||file.endsWith('source.json')&&name==='type'){
  const group=/\bloki\b/.test(file.endsWith('source.json')?text:line)?'loki':'prometheus'
  return card('Grafana',source,'url: http://'+group+':','Адрес из настроек источника '+group)
 }
 if(file.endsWith('.json')&&['title','type','expr','unit','alert','for','severity','labels'].includes(name)){
  return card('JSON',file,current,'Поле текущего объекта')
 }
}
