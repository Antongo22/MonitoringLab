import MarkdownIt from 'markdown-it'
import {Copy, X} from 'lucide'
import {copyText} from './linked-code.js'
import samples from './samples.json' with {type:'json'}

import {references} from './file-tree-guide.js'

export const bash=[
 [
  "for job in portal node; do echo \"up{job=\\\"$job\\\"}\"; done",
  "Цикл строит два селектора. Обратная косая черта сохраняет внутренние кавычки. Выражения можно вставить в Prometheus."
 ],
 [
  "printf \"%s\\n\" user idle user | grep -c \"^user$\"",
  "printf выводит режимы по одному на строку. grep -c считает строки с точным совпадением. Сравни с count после отбора рядов."
 ],
 [
  "target=node:9100\nprintf '[\"%s\"]\\n' \"$target\"",
  "Знак %s заменяется адресом. Квадратные скобки в результате образуют список JSON."
 ],
 [
  "role=demo\necho \"role=$role\"",
  "Имя метки остаётся прежним при смене значения. Укажи другое значение и сравни вывод."
 ],
 [
  "before=20\nafter=80\necho \"$(((after - before) / 30)) запросов/с\"",
  "Для ровного роста получаем среднюю скорость за 30 секунд. Bash делит целые числа, rate учитывает также сбросы счётчика."
 ],
 [
  "title=Портал\nexpr=up\nprintf \"%s → %s\\n\" \"$title\" \"$expr\"",
  "Заголовок и запрос — два независимых поля. Поменяй title и проверь, что справа остался up."
 ],
 [
  "service=loki\nport=3100\necho \"http://$service:$port\"",
  "Имя службы и порт образуют URL. В сети Compose адрес читает сервер Grafana."
 ],
 [
  "printf \"%s\\n\" 200 200 404 | sort | uniq -c",
  "sort собирает одинаковые строки рядом, uniq -c считает повторения. Сравни группировку по status. Здесь считаются записи, без деления на время."
 ],
 [
  "for panel in Память Доступность; do echo \"$panel\"; done",
  "Цикл читает названия по порядку. В массиве панелей JSON каждому названию соответствует свой объект."
 ],
 [
  "bytes=2097152\necho \"$((bytes / 1048576)) МиБ\"",
  "Делим байты на 1024 × 1024. При целочисленном делении Bash отбрасывает дробную часть."
 ],
 [
  "printf \"%s\\n\" \"portal lab\" \"node lab\" | grep \"^portal \"",
  "Вертикальная черта передаёт строки в grep. Якорь ^ ищет начало строки. Loki выбирает поток по меткам до чтения текста."
 ],
 [
  "printf \"%s\\n\" '{\"status\":200}' '{\"status\":404}' | grep '\"status\":200'",
  "grep ищет буквальную подстроку. Добавь пробел после двоеточия. В LogQL этап json позволяет сравнить уже извлечённое поле."
 ],
 [
  "errors=3\nif [ \"$errors\" -gt 0 ]; then echo \"Условие истинно\"; fi",
  "Ключ -gt сравнивает числа. В правиле оповещения for дополнительно проверяет, как долго выполняется условие."
 ],
 [
  "path=/old\nstatus=404\nreason=\"page missing\"\nprintf \"%s → %s (%s)\\n\" \"$path\" \"$status\" \"$reason\"",
  "Три значения относятся к одному событию. В журнале их можно связать по request_id."
 ],
 [
  "printf \"%s\\n\" 200 404 503 | grep -E \"^(200|404)$\"",
  "Флаг -E включает расширенные регулярные выражения. Внутри кавычек | означает выбор варианта, снаружи передаёт вывод другой программе."
 ]
]
export function setupLessonView({root,icon,esc,formatCode}){
 const dialog=document.createElement('dialog')
 dialog.id='lessonView'
 dialog.setAttribute('aria-labelledby','viewHeading')
 root.append(dialog)
 const md=new MarkdownIt({html:false})
 let n
 const $=s=>dialog.querySelector(s)
 function panel(title,text,highlight=false){
  return `<div class="d-code"><div class="d-caption"><span>${esc(title)}</span><button aria-label="Скопировать" class="d-compact">${icon(Copy,16)}</button></div><pre tabindex="0">${highlight?formatCode(text):esc(text)}</pre></div>`
 }
 function theory(){
  const id=String(n).padStart(2,'0')
  const raw=require('../../lessons/'+id+'.md').replaceAll('\r\n','\n')
  const chapters=raw.split('## Теория')[1].split(/^## /m)[0].replace(/<details><summary>(.*?)<\/summary>/g,'**$1**').replaceAll('</details>','').trim().split(/^### /m).filter(Boolean)
  const labels=chapters.map(s=>s.split('\n')[0])
  $('.view-body').innerHTML=`<select aria-label="Раздел теории">${labels.map((v,i)=>`<option value="${i}">${esc(v)}</option>`).join('')}</select><div class="reading"></div>`
  const picker=$('select')
  picker.onchange=()=>{
   const section=+picker.value
   $('.reading').innerHTML=md.render('### '+chapters[section])
   $('.reading').scrollTop=0
  }
  picker.onchange()
 }
 function paint(mode){
  dialog.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',mode===b.dataset.view))
  if(mode==='theory')return theory()
  const data=samples[n-1]
  const body=$('.view-body')
  if(mode==='bash'){
   const [script,description]=bash[n-1]
   body.innerHTML=`<p>Выполни пример в Bash из корня MonitoringLab. Это аналогия, команды не меняют работу.</p>${panel('Bash · пример для сравнения',script)}<p>${esc(description)}</p>
    <details><summary>Как читать знаки Bash</summary><p>Знак = без пробелов задаёт значение, $ читает его. Кавычки сохраняют строку целиком. echo печатает текст. Внутри [ ] знак = с пробелами сравнивает строки. if проверяет условие, then открывает действия, fi завершает выбор. Точка с запятой разделяет команды одной строки. Символы && требуют успеха предыдущей команды. Цикл for берёт значения после in и повторяет команды между do и done.</p></details>`
   copyText(body.querySelector('button'),script,icon)
   return
  }
  const id=String(n).padStart(2,'0')
  const files=Object.entries(data.files).map(([key,text])=>['starters/'+id+'/'+key,text])
  const entries=mode==='files'?[...files,...Object.entries(references(id,{})).map(([path,ref])=>[path,ref.text])]:
   [['Терминал',data.log],...files]
  const command='./lab run '+n
  body.innerHTML=`${mode==='output'?panel('Команда из корня MonitoringLab',command):''}
   <select aria-label="Файл или журнал">${entries.map(([key],i)=>`<option value="${i}">${esc(key)}</option>`).join('')}</select>
   <div class="view-output"></div>
   <small>Запись запуска исходной заготовки. ${data.log.includes('✗')?'Ошибка в заготовке ожидаема. ':''}Команда читает текущие файлы work. Значения метрик и события будут другими.</small>`
  if(mode==='output')copyText(body.querySelector('button'),command,icon)
  const picker=$('select')
  picker.onchange=()=>{
   const [name,text]=entries[+picker.value]
   $('.view-output').innerHTML=panel(name,text,name!=='Терминал')
   copyText($('.view-output button'),text,icon)
  }
  picker.onchange()
 }
 function open(lesson,mode){
  n=lesson
  dialog.innerHTML=`<div class="modalHead"><h2 id="viewHeading">Урок ${String(n).padStart(2,'0')}</h2>
   <div class="v-choices">${[['files','Файлы'],['bash','Bash'],['output','Запуск и вывод'],['theory','Теория']].map(([key,title])=>`<button data-view="${key}">${title}</button>`).join('')}</div>
   <button id="closeView" class="d-compact" aria-label="Закрыть">${icon(X,18)}</button></div>
   <div class="view-body"></div>`
  $('#closeView').onclick=()=>dialog.close()
  dialog.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>paint(b.dataset.view))
  paint(mode)
  dialog.showModal()
  $('#closeView').focus()
 }
 return {open,close:()=>{if(dialog.open)dialog.close()},key:e=>{
  if(!dialog.open)return false
  if(e.key==='Escape'||e.code==='KeyS'){e.preventDefault();e.stopImmediatePropagation();dialog.close()}
  if(e.target.tagName!=='SELECT'&&['ArrowUp','ArrowDown'].includes(e.key)&&$('select')){
   const select=$('select')
   select.selectedIndex=Math.min(select.length-1,Math.max(0,select.selectedIndex+(e.key==='ArrowDown'?1:-1)))
   select.onchange()
   e.preventDefault()
  }
  return true
 }}
}
