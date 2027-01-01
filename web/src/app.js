import {setupEditorFiles} from './editor-files.js'
import {setupEditorHelp} from './editor-help.js'
import {references,describeTreePath} from './file-tree-guide.js'
import {observeRun} from './variable-source.js'
import './style.css'
import {workshop,exampleCode} from './workshop.js'
import {prepare} from './preparation.js'
import {solutionView,bindSolution} from './solution.js'
import {setupDocs} from './docs'
import {course,practice} from './course'
import MarkdownIt from 'markdown-it'
import {EditorState} from '@codemirror/state'
import {EditorView,keymap,lineNumbers,highlightActiveLine,highlightActiveLineGutter,drawSelection} from '@codemirror/view'
import {history,defaultKeymap,historyKeymap,indentWithTab} from '@codemirror/commands'
import {highlightSelectionMatches,searchKeymap} from '@codemirror/search'
import {StreamLanguage} from '@codemirror/language'

const queryLanguage = StreamLanguage.define({
 token(stream) {
  if(stream.eatSpace()) return null
  if(stream.match(/#.*/)) return 'comment'
  if(stream.match(/"(?:[^"\\]|\\.)*"(?=\s*:)/)) return 'propertyName'
  if(stream.match(/(?:node|campus)_\w+|\bup\b/)) return 'propertyName'
  if(stream.match(/"(?:[^"\\]|\\.)*"|'[^']*'/)) return 'string'
  if(stream.match(/\$\w+/)) return 'propertyName'
  if(stream.match(/[{}[\]();|,:=~!+*/<>-]/)) return 'punctuation'
  if(stream.match(/\d+(?:\.\d+)?(?:ms|[smhdkg])?\b/i)) return 'number'
  if(stream.match(/[a-z_][\w-]*\b/i)) return 'keyword'
  stream.next()
  return null
 }
})
import {syntaxHighlighting,HighlightStyle,indentUnit,bracketMatching} from '@codemirror/language'
import {tags} from '@lezer/highlight'
import {PanelLeft,ChevronRight,BookOpen,Moon,Sun,Laptop,Check,Clock3,ListChecks,Lightbulb,ChevronLeft,ArrowRight,FileCode2,RotateCcw,Maximize2,Minimize2,Play,CircleCheck,Ellipsis,SquareTerminal,FolderOpen,Trash2,ChevronDown,ChevronUp,X,Copy,Settings2,BookOpenText,Square,LoaderCircle,CloudCheck,Cloud,Code2,CircleAlert,Info,Monitor,CheckCheck} from 'lucide'

const $=id=>document.getElementById(id)
const html=(id,content)=>$(id).innerHTML=content
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=(svg,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg.map(([tag,attr])=>`<${tag} ${Object.entries(attr).map(([k,v])=>`${k}="${v}"`).join(' ')}/>`).join('')}</svg>`
const md=new MarkdownIt({html:false,linkify:false})
const num=n=>String(n).padStart(2,'0')
const token=document.querySelector('[name="lab-token"]').content
let n=1, lab, progress=[], tab=0, editor, file, states={}, timer, saving, busy=false, job, loading=false, consoleMode=0
let completed=null, noticeTimer, lastOutput='', finalMessage=''
async function api(path,body={}){
 const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Lab-Token':token},body:JSON.stringify(body)})
 const value=await response.json()
 if(!response.ok) throw Error(value.error||'Ошибка подключения')
 return value
}
function notice(msg){
 clearTimeout(noticeTimer)
 $('toast').textContent=msg
 $('toast').hidden=false
 noticeTimer=setTimeout(()=>$('toast').hidden=true,5300)
}
const report=error=>notice(error.message==='Failed to fetch'?'Сервер недоступен. Запусти ./lab web и обнови страницу.':error.message)
const click=(id,fn)=>$(id).onclick=async e=>{try{await fn(e)}catch(error){report(error)}}
function modal(title,content){
 $('modalTitle').textContent=title
 html('modalBody',content)
 if(!$('modal').open)$('modal').showModal()
 $('modalBody').scrollTop=0
 enhance($('modalBody'))
}
function close(){$('modal').close()}
function codebox(code){return `<pre><code>${esc(code)}</code></pre>`}
function enhance(el){
 el.querySelectorAll('pre').forEach(pre=>{
  const copy=document.createElement('button')
  copy.className='copy icon'
  copy.title='Скопировать'
  copy.setAttribute('aria-label','Скопировать')
  copy.innerHTML=icon(Copy,16)
  copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(pre.querySelector('code').textContent);copy.innerHTML=icon(Check,16);setTimeout(()=>copy.innerHTML=icon(Copy,16),1600)}
   catch{notice('Выдели текст и скопируй его вручную.')}
  }
  pre.append(copy)
 })
 el.querySelectorAll('a[href]').forEach(a=>{
  const href=a.getAttribute('href')
  a.onclick=async e=>{
   e.preventDefault()
   if(href.startsWith('https://')||href==='http://127.0.0.1:19098/query'){window.open(href,'_blank','noopener');return}
   if(href.includes('work/')){
    const name=Object.keys(lab.files).find(name=>href.endsWith('/'+name))
    if(name){close();switchFile(name);return}
   }
   const lesson=href.match(/^(\d\d)\.md$/)
   if(lesson){close();go(+lesson[1]);return}
   notice('Относительный путь в MonitoringLab • '+href)
  }
 })
}

const highlight=HighlightStyle.define([
 {tag:[tags.propertyName,tags.attributeName,tags.labelName],color:'#83baff'},
 {tag:[tags.string,tags.special(tags.string)],color:'#a7e6bd'},
 {tag:[tags.keyword,tags.bool,tags.null],color:'#cfabff'},
 {tag:tags.number,color:'#ffca90'},
 {tag:[tags.comment],color:'#8997af',fontStyle:'italic'},
 {tag:[tags.punctuation,tags.separator,tags.operator,tags.meta],color:'#abbad6'}
])
const selectionHelp=setupEditorHelp({icon,esc,
 context:()=>({lesson:num(n),files:lab.files,references:lab.references,params:{},observations:lab.observations}),
 openSource(name,line){
  if(loading||busy)return
  switchFile(name)
  const doc=editor.state.doc
  const anchor=doc.line(Math.max(1,Math.min(line,doc.lines))).from
  editor.dispatch({selection:{anchor},effects:EditorView.scrollIntoView(anchor,{y:'center'})})
  editor.focus()
 }
})
const editorFiles=setupEditorFiles({icon,esc,select:switchFile})
let lastWork,scrolls={}
function stateFor(name){
 const ref=lab.references[name]
 return EditorState.create({doc:ref?ref.text:lab.files[name],extensions:[
  selectionHelp.extension(name),
  ref?[EditorState.readOnly.of(true),EditorView.editable.of(false),EditorView.contentAttributes.of({tabindex:'0','aria-readonly':'true'})]:[],
  lineNumbers(),highlightActiveLineGutter(),highlightActiveLine(),drawSelection(),history(),highlightSelectionMatches(),bracketMatching(),indentUnit.of('  '),
  queryLanguage,syntaxHighlighting(highlight),
  keymap.of([{key:'Mod-s',run(){save().catch(report);return true}},{key:'Mod-Enter',run(){start('run');return true}},...defaultKeymap,...historyKeymap,...searchKeymap,indentWithTab]),
  EditorView.lineWrapping,EditorView.darkTheme.of(true),EditorView.contentAttributes.of({'aria-label':'Редактор '+name,'aria-describedby':ref?'refMode refDescription selectionTip':'selectionTip',spellcheck:'false'}),
  EditorView.updateListener.of(u=>{
   if(ref||!u.docChanged)return
   delete lab.observations
   lab.files[name]=u.state.doc.toString()
   updateSaved()
   clearTimeout(timer)
   timer=setTimeout(()=>save().catch(report),550)
  })
 ]})
}
function switchFile(name){
 if(!Object.hasOwn(lab.files,name)&&!Object.hasOwn(lab.references,name))return
 selectionHelp.dismiss(editor)
 if(name===file){editorFiles.activate(name);return}
 if(editor&&file){states[file]=editor.state;scrolls[file]=editor.scrollSnapshot()}
 file=name
 const state=states[name]||stateFor(name)
 if(!editor)editor=new EditorView({state,parent:$('editor')})
 else{
  editor.setState(state)
  editor.dispatch({effects:scrolls[name]||EditorView.scrollIntoView(0,{y:'start'})})
 }
 const locked=!!lab.references[name]
 if(!locked)lastWork=name
 editorFiles.activate(name)
 $('reset').disabled=busy||locked
 $('refBar').hidden=!locked
 if(locked){
  $('backToWork').textContent='К работе · '+lastWork
  $('backToWork').onclick=()=>switchFile(lastWork)
  $('refDescription').textContent=describeTreePath(name,num(n))[1]+' «Запустить» использует work.'
 }
 $('type').textContent=({json:'JSON',promql:'PromQL',logql:'LogQL',py:'Python',alloy:'Alloy',yml:'YAML',conf:'Nginx',css:'CSS',html:'HTML'})[name.split('.').pop()]||'Текст'
}
const dirty=()=>lab&&JSON.stringify(lab.files)!==lab.saved
function updateSaved(){
 const s=dirty()
 html('saved',icon(s?Cloud:CloudCheck,16)+`<span>${s?'Сохранить':'Сохранено'}</span>`)
 $('saved').classList.toggle('dirty',s)
}
async function save(){
 clearTimeout(timer)
 if(saving)await saving
 if(!dirty()||job)return
 const now=JSON.stringify(lab.files)
 saving=api('save',{lesson:num(n),revision:lab.revision,files:lab.files}).then(({revision,passed})=>{
  progress=passed;completed=null;renderNav()
  lab.revision=revision
  lab.saved=now;updateSaved()
 }).finally(()=>{saving=null})
 await saving
 if(dirty())return save()
}
window.addEventListener('beforeunload',event=>{
 if(dirty()){event.preventDefault();event.returnValue=true}
})
function renderNav(){
 $('submit').classList.toggle('allDone',progress.length===15)
 html('count',`${progress.length}<span> / 15</span>`)
 $('fill').style.width=progress.length/15*100+'%'
 html('course',course.map(([label],i)=>{
  const done=progress.includes(num(i+1))
  const heading=i===0?'Сбор метрик':i===5?'Grafana':i===10?'Журналы и алерты':''
  return (heading?`<h3>${heading}</h3>`:'')+`<button class="lesson ${n===i+1?'active':''} ${done?'done':''}" aria-current="${n===i+1?'step':'false'}">
    <i>${done?icon(Check,12):n===i+1?icon(Play,9):''}</i><span>${num(i+1)}</span>${label}</button>`
 }).join(''))
 $('course').querySelectorAll('button').forEach((btn,i)=>btn.onclick=()=>go(i+1))
 html('env',`<i></i>Стенд${icon(ChevronDown,14)}`)
 $('env').title='Среда выполнения'
}
function highlighted(text,name){
 return exampleCode(text,queryLanguage.parser,highlight,esc)
}
function renderReading(){
 const [title,mins,summary,steps,expected,tip]=course[n-1]
 const [text,hint]=lab.text.split('## Подсказка')
 const theory=text.split('## Теория')[1].split('## Входные данные')[0]
 const task=practice[n-1]
 const syntaxButton='<button id="syntax" aria-haspopup="dialog">Разбор синтаксиса</button>'
 const labels=['Задание','Теория','Подсказка']
 html('tabs',labels.map((l,i)=>`<button class="${tab===i?'on':''}">${icon([ListChecks,BookOpen,Lightbulb][i],17)}${l}</button>`).join(''))
 Array.from($('tabs').children).forEach((btn,i)=>btn.onclick=()=>{tab=i;renderReading()})
 if(tab===0){
  html('reading',`<p class="summary">${md.renderInline(summary)}</p>
    <div class="lesson-links">
     <button id="basics" class="secondary">${icon(BookOpen,16)}С нуля</button>
     ${syntaxButton}
     <button id="experiment">Опыт</button>
     <button id="docExample">${icon(BookOpenText,16)}Пример по шагам</button>
     <button id="docMistake">${icon(Lightbulb,16)}Частая ошибка</button>
    </div>
    <details><summary>Как читать пример</summary>
     <p>Если встречаешь тему впервые, открой «С нуля». Для запроса ищи результат в терминале. Для файла настроек сравни структуру примера с заготовкой. Вставлять команды терминала в файл не нужно.</p>
    </details>
    <h2>Входные данные</h2>
    <p>${esc(task.input)}</p>
    <details><summary>Что передаёт тренажёр</summary>
     <p>Открой файлы урока в редакторе. Стенд читает все вкладки из work/${num(n)}. Дополнительные параметры, переменные и файлы не нужны.</p>
     ${Object.entries(lab.original).map(([name,value])=>'<h3>'+esc(name)+'</h3>'+codebox(value)).join('')}
    </details>
    <h2>Что нужно сделать</h2>
    <ol class="steps">${steps.map(step=>`<li>${md.renderInline(step)}</li>`).join('')}</ol>
    <h2>Ожидаемый результат</h2>
    ${codebox(expected)}
    <h2>Как проверить результат</h2><p>${esc(task.verify)}</p>
    <div class="tip">${icon(Info,18)}<div>${md.renderInline(tip)}</div></div>`)
  click('basics',()=>{tab=1;renderReading()})
  click('experiment',()=>docs.example(n,6))
  click('docExample',()=>docs.example(n,4))
  click('docMistake',()=>docs.example(n,5))
 }else if(tab===1){
  // Render the generator's collapsible examples without enabling arbitrary HTML in Markdown.
  const sections=theory.split(/<details><summary>([^<]+)<\/summary>\n([^]*?)\n<\/details>/)
  let body=md.render(sections[0])
  for(let i=1;i<sections.length;i+=3){
   body+=`<details><summary>${esc(sections[i])}</summary>${md.render(sections[i+1])}</details>`+md.render(sections[i+2])
  }
  html('reading',`<div class="lesson-links">${syntaxButton}</div>`+body)
 }else {
  html('reading',`<h2>Подсказка к уроку ${num(n)}</h2><div class="lesson-links">${syntaxButton}</div>${md.render(hint)}`)
  if(lab.hasSolution){
   const next=$('reading').querySelector('p:last-child > a:only-child')?.parentElement
   const button=`<p><button class="secondary" id="answer" aria-haspopup="dialog">${icon(Code2)}Показать решение</button></p>`
   if(next)next.insertAdjacentHTML('beforebegin',button)
   else $('reading').insertAdjacentHTML('beforeend',button)
   click('answer',showAnswer)
  }
 }
 click('syntax',()=>docs.syntax(n))
 if(tab===1){
  $('reading').insertAdjacentHTML('afterbegin','<select id="jumpTheory" aria-label="Разделы теории"></select>')
  const headings=Array.from($('reading').querySelectorAll('h3,h4'))
  $('jumpTheory').innerHTML='<option value="">Разделы теории</option>'+headings.map((el,i)=>`<option value="${i}">${el.tagName==='H4'?'↳ ':''}${esc(el.textContent)}</option>`).join('')
  $('jumpTheory').onchange=e=>{
   const target=headings[e.target.value]
   if(target)$('reading').scrollTop+=target.getBoundingClientRect().top-$('jumpTheory').getBoundingClientRect().bottom-12
   else $('reading').scrollTop=0
  }
 }
 $('solution').hidden=!(lab.hasSolution)
 $('reading').onscroll=null
 if(tab===0)workshop({root:$('reading'),n,lab,switchFile,esc,codebox,highlighted,
  showHint:()=>$('tabs').children[2].click()})
 enhance($('reading'));$('reading').scrollTop=0
}
async function showAnswer(event){
 if(loading||busy||!lab)return
 const button=event.currentTarget,current=lab
 button.disabled=true
 try{
  const files=await api('solution',{lesson:num(n)})
  if(lab!==current||busy||loading||!$('docs').hidden||$('modal').open)return
  const code=solutionView({lesson:prepare(n),files,work:lab.files,esc,highlighted})
  const target='Пример применится на учебном стенде без зачёта.'
  modal('Решение · '+course[n-1][0],`<p>Сравни пример со своим кодом. Для зачёта вернись в редактор и нажми «Проверить».</p>
   <div class="lesson-links"><button id="solutionSyntax" aria-haspopup="dialog">Разбор синтаксиса</button></div>
   ${code}<p>${target} Твой код в редакторе сохранится.</p>
   <button class="primary" id="demo">${icon(Play,16)}Запустить пример</button>`)
  click('solutionSyntax',()=>docs.syntax(n))
  bindSolution($('modalBody'),file,(name,line)=>{
   close()
   switchFile(name)
   if(line){
    const anchor=editor.state.doc.line(Math.min(line,editor.state.doc.lines)).from
    editor.dispatch({selection:{anchor},effects:EditorView.scrollIntoView(anchor,{y:'center'})})
   }
   editor.focus()
  })
  click('demo',()=>{close();start('demo')})
 }finally{button.disabled=false}
}
function present(){
 const [title,mins]=course[n-1]
 document.title=title+' · MonitoringLab'
 $('title').textContent=title
 $('num').textContent='Урок '+num(n)
 html('duration',icon(Clock3,14)+mins+' мин')
 $('crumbNum').textContent='Урок '+num(n)
 $('pager').textContent=`${n} из 15`
 $('previous').disabled=n===1
 html('next',(n===15?'К итогам':'Следующий урок')+icon(ArrowRight,16))
 renderNav();renderReading();file=null;states={};scrolls={}
 editorFiles.setFiles(num(n),Object.keys(lab.files),lab.references)
 switchFile(Object.keys(lab.files).sort().at(-1))
 updateSaved()
 lastOutput='';finalMessage='';refreshMenu();displayConsole(0);paintOutput()
}
async function go(index,initial=false){
 if(loading||busy){notice('Сначала дождись завершения запуска.');return}
 document.body.classList.remove('drawer','full')
 if(index===n&&lab)return
 loading=true
 $('editor').inert=true
 try{
  await save()
  const data=await api('lesson',{lesson:num(index)})
  n=index;lab=data;lab.references=references(num(n),data.original||{});lab.saved=JSON.stringify(data.files);tab=0
  localStorage.lastLesson=n
  if(!initial&&location.hash!=='#'+num(n))historyPush(n)
  present()
  if(!initial&&innerWidth<=820)window.scrollTo(0,0)
  const active=$('course').querySelector('.active')
  if(active.offsetTop+active.offsetHeight>$('course').scrollTop+$('course').clientHeight||active.offsetTop<$('course').scrollTop)$('course').scrollTop=active.offsetTop-70
 }catch(err){report(err)}finally{loading=false;$('editor').inert=false}
}
function historyPush(index){window.history.pushState(null,'','#'+num(index))}
const docs=setupDocs({icon,esc,current:()=>n,openLesson:go,progress:()=>progress,results:()=>showSubmission().catch(report)})
window.onpopstate=()=>{
 if(!docs.fromURL())go(validIndex(location.hash.slice(1))||1,true)
}
function validIndex(v){return +v>=1&&+v<=15&&Number.isInteger(+v)?+v:null}


function refreshMenu(){
 const options=[
  ['Разобрать без применения',()=>start('plan')],
  ['Цели Prometheus',()=>window.open('http://127.0.0.1:19098/targets','_blank','noopener')],
  ['Алерты',()=>window.open('http://127.0.0.1:19098/alerts','_blank','noopener')],
  ['Grafana',()=>window.open('http://127.0.0.1:13008/dashboards','_blank','noopener')]
 ]
 html('extras',options.map(([label],i)=>`<button id="opt-${i}">${icon(i?Monitor:ListChecks,16)}${label}</button>`).join(''))
 options.forEach(([,fn],i)=>click('opt-'+i,fn))
}
function displayConsole(mode){
 consoleMode=mode
 $('ide').classList.remove('collapsed')
 html('collapse',icon(ChevronDown,17))
 $('terminalTab').classList.toggle('on',!mode)
 $('artifactsTab').classList.toggle('on',!!mode)
 $('artifacts').hidden=!mode
 $('output').hidden=$('result').hidden=!!mode
 if(mode){
  html('artifacts',Object.entries(lab.outputs).map(([f,v])=>`<h4>${esc(f)}</h4>${codebox(v)}`).join('')||
    'Здесь появятся показания и события последнего запуска.')
  enhance($('artifacts'))
 }
}
function paintOutput(){
 const colors=line=>/^(ok:|✓|.*SUCCESS)|Лаборатория запущена/.test(line)?'green':/failed|fatal:|ERROR|^✗/.test(line)&&!line.includes('failed=0')?'red':line.startsWith('   ')?'yellow':/^(▶|    \$)/.test(line)?'sky':''
 html('output',lastOutput?lastOutput.split('\n').map(l=>`<span class="${colors(l)}">${esc(l).replace(/http:\/\/127\.0\.0\.1:(?:13008|19098)(?:\/d\/lab-\d\d\/campus)?/g,url=>`<a href="${url}" target="_blank" rel="noopener">${url}</a>`)}</span>`).join('\n'):
 `<div class="prompt"><span>❯</span> ${busy?'Выполняется…':'Готов к запуску'} <b></b></div>`)
 html('result',finalMessage)
 if($('continue'))click('continue',nextLesson)
 if(!consoleMode)$('console').scrollTop=$('console').scrollHeight
}
function buttons(){
 html('run',busy?icon(Square,15)+'Остановить':icon(Play,16)+'Запустить')
 html('check',icon(CircleCheck,17)+'Проверить')
 $('run').classList.toggle('stop',busy)
 $('solution').disabled=$('submit').disabled=$('check').disabled=$('extra').disabled=busy
 $('reset').disabled=busy||!!lab?.references[file]
 $('run').disabled=busy&&!job
 $('editor').inert=busy
}
const labels={run:'Запуск',demo:'Эталон',check:'Проверка',plan:'Разбор файла'}
async function sync(){
 const state=await api('state')
 progress=state.passed;completed=state.completed
 renderNav()
 return state.running
}
async function start(action,existing=null){
 if(busy||loading||!lab)return
 selectionHelp.dismiss(editor)
 if(action==='run')delete lab.observations
 busy=true;buttons()
 displayConsole(0)
 lastOutput='';finalMessage='';paintOutput()
 try{
  await save()
  job=existing||await api('start',{action,lesson:num(n),revision:lab.revision})
  buttons()
  const cmd='./lab '+action+' '+n
  do{
   lastOutput=`❯ ${cmd}\n${job.output}`
   paintOutput()
   if(job.code!==null)break
   await new Promise(resolve=>setTimeout(resolve,240))
   job=await api('job',{id:job.id})
  }while(true)
  const success=job.code===0
  if(action==='run'&&success&&!existing)lab.observations=observeRun(job.output)
  finalMessage=`<div class="finish ${success?'green':'red'}">${icon(success?CircleCheck:CircleAlert,16)}${success?(action==='check'?'Урок пройден':labels[action]+' • готово'):(job.code<0?'Остановлено':'Проверь вывод выше')}${success&&action==='check'?'<button id="continue">Дальше →</button>':''}</div>`
  await sync()
  lab.outputs=await api('outputs',{lesson:num(n)})
  if(consoleMode)displayConsole(consoleMode)
  if(success&&action==='check'&&progress.length===15)handinDialog()
 }catch(err){
  lastOutput+='\n✗ '+err.message
  report(err)
 }finally{
  job=null;busy=false;buttons();paintOutput()
  if(dirty())save().catch(report)
 }
}
function nextLesson(){
 if(n<15)return go(n+1)
 return showSubmission()
}
async function showSubmission(){
 if(busy||loading||!lab)return
 document.body.classList.remove('drawer')
 await save()
 if(await sync()){notice('Сначала дождись завершения запуска.');return}
 handinDialog()
}
function handinDialog(){
 const missing=course.map(([label],i)=>({label,id:num(i+1)})).filter(item=>!progress.includes(item.id))
 const done=missing.length===0
 const date=done?new Date(completed*1000).toLocaleDateString('ru-RU',{year:'numeric',month:'long',day:'numeric'}):''
 const rows=course.map(([label],i)=>{
  const id=num(i+1),ok=progress.includes(id)
  return `<div class="scoreRow ${ok?'ok':''}">${icon(ok?CircleCheck:Clock3,15)}<span>${id}</span>${esc(label)}</div>`
 })
 modal('MonitoringLab · Итоги курса',`<div class="score ${done?'complete':''}">
  <div class="scoreTop"><div><strong>${done?'Курс пройден':'Курс в процессе'}</strong>
  <div>${done?'Все задания зачтены · '+date:'Для зачёта выполни все 15 заданий'}</div></div>
  <b>${progress.length}<small> / 15</small></b></div>
  ${done?`<div class="student">
   <label>Имя и фамилия<input id="studentName" autocomplete="off" maxlength="45" placeholder="Введи имя и фамилию"></label>
   <label>Группа<input id="studentGroup" autocomplete="off" maxlength="18" placeholder="Номер группы"></label>
  </div>`:''}
  <div class="scoreGrid"><div><b>Метрики и источники</b>${rows.slice(0,7).join('')}</div>
  <div><b>Графики и диагностика</b>${rows.slice(7).join('')}</div></div>
  ${done?`<div class="scoreFoot">Впиши имя и группу и сделай скриншот этого окна для сдачи.</div>`:
  `<button class="primary" id="missing">К уроку ${missing[0].id} ${icon(ArrowRight,16)}</button>`}
 </div>`)
 if(done){
  for(const key of ['studentName','studentGroup']){
   const input=$(key)
   input.value=sessionStorage.getItem(key)||''
   input.oninput=()=>sessionStorage.setItem(key,input.value)
  }
 }else click('missing',()=>{close();go(+missing[0].id)})
}
function showEnv(){
 modal('Среда выполнения',`<h3>${icon(Monitor)} MonitoringLab в Docker</h3>
 <p>Первый запуск поднимет локальный стенд. Можно подготовить его заранее командой <code>./lab up</code>. Показания и события обновляются автоматически.</p>
 <p>Редактор сохраняет файлы в work/${num(n)}. В меню «…» доступны Prometheus и Grafana. Панели сохраняются при запуске, включая запуск решения.</p>
 <p>Останови редактор через <code>./lab stop</code>. Для удаления контейнеров и временных данных стенда выполни <code>./lab down</code>. Работы и прогресс останутся.</p>`)
}
function theme(dark){
 document.body.classList.toggle('dark',dark);html('theme',icon(dark?Sun:Moon,19))
 localStorage.dark=dark?'1':'0'
}
theme(localStorage.dark==='1')
const icons={menu:PanelLeft,right:ChevronRight,previous:ChevronLeft,reset:RotateCcw,expand:Maximize2,extra:Ellipsis,clear:Trash2,collapse:ChevronDown,close:X}
for(const [id,svg] of Object.entries(icons))html(id,icon(svg,id==='right'?15:18))
html('terminalTab',icon(SquareTerminal,16)+'Терминал')
html('artifactsTab',icon(FolderOpen,16)+'Данные')
$('guide').setAttribute('aria-label','Справочник')
html('guide',icon(BookOpen,17)+'<span>Справочник</span>')
buttons()
click('theme',()=>theme(!document.body.classList.contains('dark')))
click('menu',()=>document.body.classList.toggle(innerWidth<=1100?'drawer':'folded'))
click('shade',()=>document.body.classList.remove('drawer'))
click('guide',async()=>modal('Справочник MonitoringLab',md.render((await api('guide')).text.split('\n').slice(4).join('\n'))))
html('submit',icon(CheckCheck,18)+'Итоги курса')
click('submit',showSubmission)
click('env',showEnv)
click('close',close)
click('previous',()=>go(n-1))
click('next',nextLesson)
click('run',()=>busy&&job?api('stop',{id:job.id}):start('run'))
click('check',()=>start('check'))
html('solution',icon(Code2,16)+'Решение')
click('solution',showAnswer)
click('saved',async()=>{await save();notice('Файлы сохранены в work/'+num(n))})
click('extra',()=>{$('extras').hidden=!$('extras').hidden})
click('terminalTab',()=>displayConsole(0))
click('artifactsTab',()=>displayConsole(1))
click('clear',()=>{lastOutput=finalMessage='';displayConsole(0);paintOutput()})
click('expand',()=>{const full=document.body.classList.toggle('full');html('expand',icon(full?Minimize2:Maximize2,18))})
click('collapse',()=>{const collapsed=$('ide').classList.toggle('collapsed');html('collapse',icon(collapsed?ChevronUp:ChevronDown,17))})
click('reset',()=>{
 if(busy||!Object.hasOwn(lab.files,file))return
 modal('Вернуть заготовку?',`<p>Изменения в файле <code>${esc(file)}</code> будут заменены исходным кодом урока. Остальные файлы останутся прежними.</p><button class="primary" id="restore">Восстановить файл</button>`)
 click('restore',async()=>{
  close()
  editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:lab.original[file]}})
  await save();notice('Файл восстановлен. Для отмены нажми Ctrl+Z или ⌘Z.')
 })
})
document.addEventListener('click',event=>{if(!event.target.closest('#extra'))$('extras').hidden=true})
document.addEventListener('keydown',e=>{
 if(!$('docs').hidden||$('syntaxGuide')?.open)return
 if(e.key==='Escape'){
  if(selectionHelp.dismiss(editor)||editorFiles.dismiss())return
  $('extras').hidden=true
  if(!$('modal').open){
   document.body.classList.remove('drawer')
   if(document.body.classList.contains('full'))$('expand').click()
  }
 }
 if((e.metaKey||e.ctrlKey)&&e.key==='s'){e.preventDefault();save().catch(report)}
})
for(const id of ['handle','grip']){
 const h=$(id)
 h.onpointerdown=e=>{
  h.setPointerCapture(e.pointerId)
  const bounds=$(id==='handle'?'handle':'console').getBoundingClientRect()
  const rect=h.parentNode.getBoundingClientRect()
  h.onpointermove=me=>{
   if(id==='handle')document.documentElement.style.setProperty('--reading',Math.max(33,Math.min(62,100*(me.clientX-rect.x)/rect.width))+'%')
   else $('ide').style.setProperty('--console',Math.min(60,Math.max(12,(bounds.bottom-me.clientY-45)/rect.height*100))+'%')
  }
  h.onlostpointercapture=()=>h.onpointermove=null
 }
}
async function init(){
 const running=await sync()
 await go(validIndex(running?.lesson)||validIndex(location.hash.slice(1))||validIndex(localStorage.lastLesson)||1,true)
 if(running)start(running.action,running)
 docs.fromURL()
}
init().catch(report)
