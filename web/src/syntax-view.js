import {syntax} from './syntax.js'
import './syntax.css'

const language={bash:'Терминал',promql:'PromQL',logql:'LogQL',json:'JSON',alloy:'Alloy'}

export function setupSyntax({esc,closeIcon}){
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
    <pre class="syntax-code"><code>${esc(code)}</code></pre>
    <div id="${prefix}Explain">
     <dl>${rows.map(([token,text])=>`<dt><code>${esc(token)}</code></dt><dd>${esc(text)}</dd>`).join('')}</dl>
    </div>
    <div id="${prefix}Result" hidden>
     <b>Исходные данные</b><p>${esc(input)}</p>
     <b>Результат примера</b><p>${esc(out)}</p>
    </div>
    ${inline?'':`<details><summary>${esc(ask)}</summary><p>${esc(answer)}</p></details>`}
   </div>`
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
 return {open,mount,dialog}
}
