import {Copy,ChevronLeft,ChevronRight,RotateCcw,Check,ArrowRight} from 'lucide'

// All examples are local to the slide. Only the editor calls the lab runner.
export function setupVisuals({icon,esc,formatCode,progress}){
 const $=id=>document.getElementById(id)
 let move=()=>{}
 const choice=(name,values)=>`<div class="v-choices">${values.map(([k,label])=>`<button data-${name}="${esc(k)}">${esc(label)}</button>`).join('')}</div>`
 const reset=`<button id="vReset" title="Начать сначала" aria-label="Начать сначала">${icon(RotateCcw,17)}</button>`
 const pane=(title,body)=>`<div class="v-pane"><div class="v-caption">${title}${reset}</div>${body}</div>`
 function html(v){
  switch(v.type){
   case 'walk':return `<div class="d-code v-walk"><div class="d-caption">${esc(v.name)}
    <button class="d-compact" id="docCopy" title="Скопировать пример" aria-label="Скопировать пример">${icon(Copy,17)}</button></div>
    <pre>${v.text.split('\n').map((line,i)=>`<span class="v-line" data-line="${i+1}">${formatCode(line)}</span>`).join('')}</pre></div>`
   case 'fix':return `<div class="d-code v-fix">
    <div class="v-path">${esc(v.name)}</div>
    <div class="v-wrong"><b>До исправления</b><pre>${formatCode(v.before)}</pre></div>
    <div class="v-right"><b>После исправления</b><pre>${formatCode(v.after)}</pre></div>
    <div class="v-outcome">${icon(Check,19)}${esc(v.result)}</div></div>`
   case 'model':return pane(esc(v.title),`<div class="v-body">
    ${['left','right'].map(key=>`<div class="v-pair">${esc(v[key][0])}${choice(key,v[key].slice(1).map((x,i)=>[i,x]))}</div>`).join('')}
    <div class="v-sample" aria-live="polite"><div id="vMatch"></div><strong id="vValue"></strong></div></div>`)
   case 'experiment':return pane(v.alarm?'Условие и выдержка':'Прирост и интервал',`<div class="v-body">
     <div class="v-pair">${v.alarm?'Ошибка длится, с':'Прирост счётчика'}${choice('amount',(v.alarm?[0,2,6,12]:[30,60,120]).map(x=>[x,x]))}</div>
     <div class="v-pair">${v.alarm?'Выдержка, с':'Интервал, с'}${choice('duration',(v.alarm?[4,10]:[15,30,60]).map(x=>[x,x]))}</div>
     <div class="v-strip"><div>Сравнение<b id="vMatch"></b></div>${icon(ArrowRight,19)}<div>${v.alarm?'Состояние':'Запросов в секунду'}<b id="vValue"></b></div></div>
     <div id="vStatus" aria-live="polite"></div></div>`)
   case 'progress':{
    const done=progress()
    return `<div class="v-pane"><div class="v-caption">Прогресс на этом компьютере <strong>${done.length} / 15</strong></div><div class="v-body"><div class="v-grid">${Array.from({length:15},(_,i)=>{
     const n=String(i+1).padStart(2,'0'),ok=done.includes(n)
     return `<button data-lesson="${i+1}" class="${ok?'v-done':''}" aria-label="Урок ${n}${ok?', пройден':''}">${n}${ok?icon(Check,16):''}</button>`
    }).join('')}</div><div class="v-hint">Нажмите на номер для перехода к заданию. Скриншот для сдачи сделайте в «Итогах курса».</div></div></div>`
   }
   default:return ''
  }
 }
 function attach(v,openLesson){
  move=()=>{}
  const area=$('docPage')
  const items=attr=>Array.from(area.querySelectorAll('[data-'+attr+']'))
  const mark=(attr,k)=>items(attr).forEach(b=>b.setAttribute('aria-pressed',b.dataset[attr]===String(k)))
  const set=(id,value)=>$(id).textContent=value
  if(v.type==='walk'){
   const steps=v.steps
   let i=0
   area.querySelector('.d-copy').insertAdjacentHTML('beforeend',`<div class="v-stage">
    <div class="v-bar">
    <button id="vPrev" aria-label="Предыдущий шаг" title="Предыдущий шаг (↑)">${icon(ChevronLeft,18)}</button>
    ${steps.map((s,j)=>`<button data-frame="${j}" aria-label="Шаг ${j+1}">${j+1}</button>`).join('')}
    <button id="vNext" aria-label="Следующий шаг" title="Следующий шаг (↓)">${icon(ChevronRight,18)}</button>
    </div>
    <div aria-live="polite" class="v-text"><b id="vLabel"></b> <span id="vExplain"></span></div>
   </div>`)
   function paint(n){
    i=Math.max(0,Math.min(steps.length-1,n))
    const [a,b,c]=steps[i]
    items('line').forEach(line=>line.classList.toggle('marked',+line.dataset.line>=a&&+line.dataset.line<=b))
    set('vLabel',a===b?'Строка '+a:'Строки '+a+'–'+b)
    set('vExplain',c)
    mark('frame',i)
    $('vPrev').disabled=i===0
    $('vNext').disabled=i===steps.length-1
   }
   move=delta=>{paint(i+delta);return true}
   $('vNext').onclick=()=>move(1)
   $('vPrev').onclick=()=>move(-1)
   for(const btn of items('frame'))btn.onclick=()=>paint(+btn.dataset.frame)
   for(const line of items('line'))line.onclick=()=>paint(steps.findIndex(([a,b])=>+line.dataset.line>=a&&+line.dataset.line<=b))
   paint(0)
  }
  if(v.type==='model'){
   const selected={left:0,right:0}
   const paint=()=>{
    for(const key in selected)mark(key,selected[key])
    const [label,value]=v.compute(v.left[selected.left+1],v.right[selected.right+1])
    set('vMatch',label)
    set('vValue',value)
   }
   for(const key in selected)for(const el of items(key))el.onclick=()=>{selected[key]=+el.dataset[key];paint()}
   $('vReset').onclick=()=>{selected.left=selected.right=0;paint()}
   paint()
  }
  if(v.type==='experiment'){
   let amount,duration
   function paint(){
    mark('amount',amount);mark('duration',duration)
    set('vMatch',amount+(v.alarm?' с из ':' / ')+duration+(v.alarm?' с':''))
    set('vValue',v.alarm?(!amount?'inactive':amount>=duration?'firing':'pending'):amount/duration)
    set('vStatus',v.alarm?(!amount?'Условие не выполняется.':amount>=duration?'Выдержка прошла.':'Ждём ещё '+(duration-amount)+' с.'):'Делим число новых запросов на число секунд.')
   }
   for(const el of items('amount'))el.onclick=()=>{amount=+el.dataset.amount;paint()}
   for(const el of items('duration'))el.onclick=()=>{duration=+el.dataset.duration;paint()}
   $('vReset').onclick=()=>{amount=v.alarm?2:60;duration=v.alarm?4:30;paint()}
   $('vReset').click()
  }
  if(v.type==='progress')for(const el of items('lesson'))el.onclick=()=>openLesson(+el.dataset.lesson)
 }
 return {html,attach,move:delta=>move(delta)}
}
