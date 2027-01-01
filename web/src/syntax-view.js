import {ranges} from './ranges.js'
import {copyText} from './linked-code.js'
import {Copy} from 'lucide'
import {syntax} from './syntax.js'
import './syntax.css'

const language={bash:'Терминал',promql:'PromQL',logql:'LogQL',json:'JSON',alloy:'Alloy'}

export function setupSyntax({esc,icon,closeIcon}){
 const dialog=document.createElement('dialog')
 dialog.id='syntaxGuide'
 dialog.setAttribute('aria-labelledby','syntaxTitle')
 dialog.innerHTML=`
  <div class="modalHead"><h2 id="syntaxTitle"></h2>
   <button class="icon" aria-label="Закрыть разбор">${closeIcon}</button></div>
  <div class="syntax-layout">
   <nav aria-label="Темы разбора"></nav>
   <div class="syntax-main"></div>
  </div>`
 const nav=dialog.querySelector('nav')
 const main=dialog.querySelector('.syntax-main')
 dialog.querySelector('button').onclick=()=>dialog.close()

 // Keep the example visible while the student reads the symbols.
 function mount(container,item,inline=false){
  const prefix=inline?'slide':'guide'
  const {lang,input,code,out,rows,ask,answer}=item
  container.innerHTML=`
   <div class="syntax-tabs">
    <button aria-pressed="true" aria-controls="${prefix}Explain">Разбор</button>
    <button aria-pressed="false" aria-controls="${prefix}Result">Код и вывод</button>
    <span>${language[lang]}</span>
   </div>
   <div class="syntax-content">
    <div class="syntax-source"><pre class="syntax-code"><code>${esc(code)}</code></pre>
     <button class="copy-source" aria-label="Скопировать код" title="Скопировать код">${icon(Copy,16)}</button></div>
    <div id="${prefix}Explain">
     <dl>${rows.map(([token,text])=>`<dt><code>${esc(token)}</code></dt><dd>${esc(text)}</dd>`).join('')}</dl>
    </div>
    <div id="${prefix}Result" hidden>
     <b>Исходные данные</b><p>${esc(input)}</p>
     <b>Результат примера</b><p>${esc(out)}</p>
    </div>
    ${inline?'':`<details><summary>${esc(ask)}</summary><p>${esc(answer)}</p></details>`}
   </div>`
  const source=container.querySelector('.syntax-code code')
  copyText(container.querySelector('.copy-source'),code,icon)
  function show(key){
   const spans=ranges(code,key)
   let text='',offset=0
   for(const [a,b] of spans){
    text+=esc(code.slice(offset,a))+'<mark>'+esc(code.slice(a,b))+'</mark>'
    offset=b
   }
   source.innerHTML=text+esc(code.slice(offset))
  }
  for(const term of container.querySelectorAll('dt')){
   term.tabIndex=0
   if(!ranges(code,term.textContent).length){
    term.title='Для сравнения. Этой записи в примере нет.'
    term.classList.add('comparison')
   }
   const pair=[term,term.nextElementSibling]
   const paint=active=>{
    pair.forEach(el=>el.classList.toggle('linked-row',active))
    show(active?term.textContent:'')
   }
   for(const el of pair){
    el.onpointerenter=el.onfocus=el.onclick=()=>paint(true)
    el.onpointerleave=el.onblur=()=>paint(false)
   }
  }
  const tabs=container.querySelectorAll('.syntax-tabs button')
  tabs.forEach(btn=>btn.onclick=()=>{
   for(const tab of tabs){
    tab.setAttribute('aria-pressed',String(tab===btn))
    container.querySelector('#'+tab.getAttribute('aria-controls')).hidden=tab!==btn
   }
   container.querySelector('.syntax-content').scrollTop=0
  })
 }
 function open(id,host=document.body,selected=syntax[id][0]){
  const cards=syntax[id]
  dialog.querySelector('h2').textContent='Разбор синтаксиса'+(/^\d+$/.test(id)?' · Урок '+id:'')
  nav.innerHTML=cards.map(item=>`<button>${esc(item.title)}</button>`).join('')
  const buttons=nav.querySelectorAll('button')
  buttons.forEach((btn,i)=>btn.onclick=()=>{
   for(const b of buttons)b.setAttribute('aria-pressed',String(b===btn))
   mount(main,cards[i])
  })
  const initial=buttons[cards.indexOf(selected)]
  initial.click()
  // Fullscreen presentations require the dialog inside the fullscreen element.
  host.append(dialog)
  dialog.showModal()
  initial.scrollIntoView?.({block:'nearest',inline:'nearest'})
 }
 function move(delta){
  const active=nav.querySelector('[aria-pressed=true]')
  const next=delta>0?active.nextElementSibling:active.previousElementSibling
  if(next){next.click();next.focus()}
 }
 return {open,mount,dialog,move}
}
